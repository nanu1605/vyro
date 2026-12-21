//! IORegistry entries and their properties.

use std::ffi::{c_char, CString};
use std::ptr::{null_mut, NonNull};

use objc2_core_foundation::{CFDictionary, CFMutableDictionary, CFRetained};
use objc2_io_kit::{
    io_iterator_t, io_object_t, kIOMainPortDefault, IOIteratorNext, IOObjectRelease,
    IORegistryEntryCreateCFProperties, IORegistryEntryCreateCFProperty, IORegistryEntryFromPath,
    IORegistryEntryGetName, IOServiceGetMatchingServices, IOServiceMatching,
};

use super::cf;
use crate::value::{Dict, Value};

/// An IORegistry entry, released when dropped.
pub struct Entry(io_object_t);

impl Drop for Entry {
    fn drop(&mut self) {
        IOObjectRelease(self.0);
    }
}

impl Entry {
    pub(crate) fn raw(&self) -> io_object_t {
        self.0
    }

    /// Every property, as plain values.
    pub fn props(&self) -> Option<Dict> {
        let mut out: *mut CFMutableDictionary = null_mut();
        // SAFETY: `out` receives a dictionary we own (+1), or stays null on failure.
        let kr = unsafe { IORegistryEntryCreateCFProperties(self.0, &mut out, None, 0) };
        let out = NonNull::new(out).filter(|_| kr == 0)?;
        // SAFETY: created for us above.
        let d: CFRetained<CFMutableDictionary> = unsafe { CFRetained::from_raw(out) };
        Some(cf::dict(&d))
    }

    /// One property, as a plain value: cheaper than all of them, for a reading taken each tick.
    pub fn prop(&self, key: &str) -> Option<Value> {
        let k = cf::string(key);
        // SAFETY: returns a copy of the property that we own, or nothing.
        let v = unsafe { IORegistryEntryCreateCFProperty(self.0, Some(&k), None, 0) }?;
        cf::value(&v)
    }

    /// The entry's name in the service plane.
    pub fn name(&self) -> Option<String> {
        let mut buf = [0 as c_char; 128];
        // SAFETY: the buffer is the 128 bytes IOKit writes the name into.
        let kr = unsafe { IORegistryEntryGetName(self.0, &mut buf) };
        (kr == 0).then(|| text(&buf)).flatten()
    }
}

fn text(buf: &[c_char]) -> Option<String> {
    let bytes: Vec<u8> = buf
        .iter()
        .take_while(|&&c| c != 0)
        .map(|&c| c as u8)
        .collect();
    String::from_utf8(bytes).ok().filter(|s| !s.is_empty())
}

/// Every service of an IOKit class (e.g. `AppleSmartBattery`, `IOAccelerator`).
pub fn services(class: &str) -> Vec<Entry> {
    let Ok(name) = CString::new(class) else {
        return Vec::new();
    };
    // SAFETY: a NUL-terminated class name; the dictionary returned is ours.
    let Some(matching) = (unsafe { IOServiceMatching(name.as_ptr()) }) else {
        return Vec::new();
    };
    // SAFETY: a mutable dictionary is a dictionary.
    let matching: CFRetained<CFDictionary> = unsafe { CFRetained::cast_unchecked(matching) };
    let mut iter: io_iterator_t = 0;
    // SAFETY: the call takes the matching dictionary and fills the iterator.
    let kr = unsafe { IOServiceGetMatchingServices(kIOMainPortDefault, Some(matching), &mut iter) };
    if kr != 0 {
        return Vec::new();
    }
    let mut out = Vec::new();
    loop {
        let e = IOIteratorNext(iter);
        if e == 0 {
            break;
        }
        out.push(Entry(e));
    }
    IOObjectRelease(iter);
    out
}

/// The entry at an IORegistry path (e.g. `IOService:/`).
pub fn at_path(path: &str) -> Option<Entry> {
    let bytes = path.as_bytes();
    if bytes.len() >= 512 || bytes.contains(&0) {
        return None;
    }
    let mut buf = [0 as c_char; 512];
    for (b, &c) in buf.iter_mut().zip(bytes) {
        *b = c as c_char;
    }
    // SAFETY: a NUL-terminated path in the 512-byte buffer IOKit reads.
    let e = unsafe { IORegistryEntryFromPath(kIOMainPortDefault, &mut buf) };
    (e != 0).then_some(Entry(e))
}

/// The platform's properties (`IOPlatformExpertDevice`): its UUID, model and the like.
pub fn platform() -> Option<Dict> {
    services("IOPlatformExpertDevice").first()?.props()
}
