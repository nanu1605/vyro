//! IOReport (3.1): the counters macOS keeps for energy and for the time each cluster and the GPU
//! spend at each clock. A private library, as `powermetrics` and Activity Monitor read it; a
//! subscription is sampled each tick and two samples give the change between them.

use std::ffi::c_void;
use std::ptr::{null, null_mut, NonNull};

use objc2_core_foundation::{
    CFArray, CFDictionary, CFMutableDictionary, CFRetained, CFString, CFType,
};

use super::cf;
use crate::perf::State;

type Subscription = *mut c_void;

#[link(name = "IOReport", kind = "dylib")]
extern "C" {
    fn IOReportCopyChannelsInGroup(
        group: *const CFString,
        subgroup: *const CFString,
        a: u64,
        b: u64,
        c: u64,
    ) -> *mut CFDictionary;
    fn IOReportMergeChannels(
        into: *const CFDictionary,
        from: *const CFDictionary,
        nil: *const c_void,
    );
    fn IOReportCreateSubscription(
        a: *const c_void,
        desired: *mut CFMutableDictionary,
        subbed: *mut *mut CFMutableDictionary,
        channel_id: u64,
        b: *const c_void,
    ) -> Subscription;
    fn IOReportCreateSamples(
        sub: Subscription,
        subbed: *mut CFMutableDictionary,
        a: *const c_void,
    ) -> *mut CFDictionary;
    fn IOReportCreateSamplesDelta(
        prev: *const CFDictionary,
        now: *const CFDictionary,
        a: *const c_void,
    ) -> *mut CFDictionary;
    fn IOReportChannelGetGroup(ch: *const CFDictionary) -> *const CFString;
    fn IOReportChannelGetSubGroup(ch: *const CFDictionary) -> *const CFString;
    fn IOReportChannelGetChannelName(ch: *const CFDictionary) -> *const CFString;
    fn IOReportChannelGetUnitLabel(ch: *const CFDictionary) -> *const CFString;
    fn IOReportSimpleGetIntegerValue(ch: *const CFDictionary, index: i32) -> i64;
    fn IOReportStateGetCount(ch: *const CFDictionary) -> i32;
    fn IOReportStateGetNameForIndex(ch: *const CFDictionary, index: i32) -> *const CFString;
    fn IOReportStateGetResidency(ch: *const CFDictionary, index: i32) -> i64;
}

extern "C" {
    fn CFRelease(cf: *const c_void);
}

/// One channel's change over the interval.
#[derive(Debug, Clone, PartialEq)]
pub struct Channel {
    pub group: String,
    pub subgroup: String,
    pub name: String,
    pub unit: String,
    /// A counter's change (energy): set for channels without states.
    pub value: i64,
    /// Time in each state (clocks): empty for counters.
    pub states: Vec<State>,
}

/// A subscription to some of IOReport's groups.
pub struct Reporter {
    sub: Subscription,
    subbed: CFRetained<CFMutableDictionary>,
    last: Option<CFRetained<CFDictionary>>,
}

impl Drop for Reporter {
    fn drop(&mut self) {
        // SAFETY: the subscription is a CoreFoundation object we created.
        unsafe { CFRelease(self.sub as *const c_void) };
    }
}

fn text(s: *const CFString) -> String {
    // SAFETY: IOReport's getters return a borrowed string or null.
    unsafe { s.as_ref() }
        .map(|s| s.to_string())
        .unwrap_or_default()
}

impl Reporter {
    /// Subscribes to `(group, subgroup)` pairs; `None` if IOReport has none of them.
    pub fn new(groups: &[(&str, Option<&str>)]) -> Option<Self> {
        let mut merged: Option<CFRetained<CFDictionary>> = None;
        for (group, subgroup) in groups {
            let g = cf::string(group);
            let s = subgroup.map(cf::string);
            let sp = s.as_deref().map_or(null(), |s| s as *const CFString);
            // SAFETY: returns a dictionary we own, or null.
            let ch = NonNull::new(unsafe { IOReportCopyChannelsInGroup(&*g, sp, 0, 0, 0) });
            let Some(ch) = ch else { continue };
            // SAFETY: created for us above.
            let ch: CFRetained<CFDictionary> = unsafe { CFRetained::from_raw(ch) };
            match &merged {
                // SAFETY: both are channel dictionaries from IOReport.
                Some(m) => unsafe { IOReportMergeChannels(&**m, &*ch, null()) },
                None => merged = Some(ch),
            }
        }
        let merged = merged?;
        // SAFETY: copies the merged channels into a dictionary the subscription can take.
        let desired = unsafe { CFMutableDictionary::new_copy(None, 0, Some(&merged)) }?;
        let mut subbed: *mut CFMutableDictionary = null_mut();
        // SAFETY: `subbed` receives a dictionary we own.
        let sub = unsafe {
            IOReportCreateSubscription(
                null(),
                CFRetained::as_ptr(&desired).as_ptr(),
                &mut subbed,
                0,
                null(),
            )
        };
        let subbed = NonNull::new(subbed)?;
        if sub.is_null() {
            return None;
        }
        // SAFETY: created for us above.
        let subbed = unsafe { CFRetained::from_raw(subbed) };
        Some(Reporter {
            sub,
            subbed,
            last: None,
        })
    }

    fn sample(&self) -> Option<CFRetained<CFDictionary>> {
        // SAFETY: returns a sample we own, or null.
        let s = unsafe {
            IOReportCreateSamples(self.sub, CFRetained::as_ptr(&self.subbed).as_ptr(), null())
        };
        // SAFETY: created for us.
        NonNull::new(s).map(|s| unsafe { CFRetained::from_raw(s) })
    }

    /// The change in every channel since the last call; empty the first time.
    pub fn delta(&mut self) -> Vec<Channel> {
        let Some(now) = self.sample() else {
            return Vec::new();
        };
        let Some(prev) = self.last.replace(now.clone()) else {
            return Vec::new();
        };
        // SAFETY: two samples of the same subscription; the delta is ours.
        let d = NonNull::new(unsafe { IOReportCreateSamplesDelta(&*prev, &*now, null()) });
        let Some(d) = d else {
            return Vec::new();
        };
        // SAFETY: created for us.
        let d: CFRetained<CFDictionary> = unsafe { CFRetained::from_raw(d) };
        channels(&d)
    }
}

fn channels(sample: &CFDictionary) -> Vec<Channel> {
    // SAFETY: a sample's keys are strings and its values CoreFoundation objects.
    let sample: &CFDictionary<CFString, CFType> = unsafe { sample.cast_unchecked() };
    let key = cf::string("IOReportChannels");
    let Some(list) = sample.get(&key) else {
        return Vec::new();
    };
    let Some(list) = list.downcast_ref::<CFArray>() else {
        return Vec::new();
    };
    // SAFETY: the channels are dictionaries.
    let list: &CFArray<CFDictionary> = unsafe { list.cast_unchecked() };
    list.iter()
        .map(|ch| {
            let p: *const CFDictionary = &*ch;
            // SAFETY: each is a channel dictionary from the delta.
            unsafe {
                let n = IOReportStateGetCount(p);
                let states = (0..n.max(0))
                    .map(|i| State {
                        name: text(IOReportStateGetNameForIndex(p, i)),
                        residency: IOReportStateGetResidency(p, i),
                    })
                    .collect::<Vec<_>>();
                Channel {
                    group: text(IOReportChannelGetGroup(p)),
                    subgroup: text(IOReportChannelGetSubGroup(p)),
                    name: text(IOReportChannelGetChannelName(p)),
                    unit: text(IOReportChannelGetUnitLabel(p)),
                    value: if states.is_empty() {
                        IOReportSimpleGetIntegerValue(p, 0)
                    } else {
                        0
                    },
                    states,
                }
            }
        })
        .collect()
}
