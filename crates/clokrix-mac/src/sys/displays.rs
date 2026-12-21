//! The displays macOS has active (3.1.2), from CoreGraphics, and their names from AppKit.

use objc2::MainThreadMarker;
use objc2_app_kit::NSScreen;
use objc2_core_foundation::{CFArray, CFBoolean, CFDictionary, CFString};
use objc2_core_graphics::{
    kCGDisplayShowDuplicateLowResolutionModes, CGDirectDisplayID, CGDisplayBounds,
    CGDisplayCopyAllDisplayModes, CGDisplayCopyDisplayMode, CGDisplayIsBuiltin, CGDisplayIsMain,
    CGDisplayMode, CGDisplayModelNumber, CGDisplayRotation, CGDisplayScreenSize,
    CGDisplayVendorNumber, CGGetActiveDisplayList,
};
use objc2_foundation::{NSNumber, NSString};

pub use crate::displays::{Display, Mode};

/// `kDisplayModeNativeFlag` (IOKit's IOGraphicsTypes.h).
const NATIVE: u32 = 0x0200_0000;

fn mode(m: &CGDisplayMode) -> Mode {
    let m = Some(m);
    Mode {
        width: CGDisplayMode::width(m) as u32,
        height: CGDisplayMode::height(m) as u32,
        pixel_width: CGDisplayMode::pixel_width(m) as u32,
        pixel_height: CGDisplayMode::pixel_height(m) as u32,
        hz: CGDisplayMode::refresh_rate(m),
        native: CGDisplayMode::io_flags(m) & NATIVE != 0,
    }
}

/// Every mode the display offers, Retina ("HiDPI") ones included.
fn modes(id: CGDirectDisplayID) -> Vec<Mode> {
    // SAFETY: a static key CoreGraphics exports.
    let key: &CFString = unsafe { kCGDisplayShowDuplicateLowResolutionModes };
    let options = CFDictionary::<CFString, CFBoolean>::from_slices(&[key], &[CFBoolean::new(true)]);
    // SAFETY: the options dictionary holds a CFString key and a CFBoolean, as documented.
    let Some(list) = (unsafe { CGDisplayCopyAllDisplayModes(id, Some(options.as_opaque())) })
    else {
        return Vec::new();
    };
    // SAFETY: CGDisplayCopyAllDisplayModes returns an array of CGDisplayModes.
    let list: &CFArray<CGDisplayMode> = unsafe { list.cast_unchecked() };
    list.iter().map(|m| mode(&m)).collect()
}

/// The active displays (not those asleep or mirrored into another), main first.
pub fn list() -> Vec<Display> {
    let mut ids = [0 as CGDirectDisplayID; 32];
    let mut n = 0u32;
    // SAFETY: room for 32 ids; `n` receives how many were written.
    let err = unsafe { CGGetActiveDisplayList(ids.len() as u32, ids.as_mut_ptr(), &mut n) };
    if err.0 != 0 {
        return Vec::new();
    }
    let mut out: Vec<Display> = ids[..(n as usize).min(ids.len())]
        .iter()
        .map(|&id| {
            let b = CGDisplayBounds(id);
            let size = CGDisplayScreenSize(id);
            Display {
                id,
                builtin: CGDisplayIsBuiltin(id),
                main: CGDisplayIsMain(id),
                bounds: [b.origin.x, b.origin.y, b.size.width, b.size.height],
                mode: CGDisplayCopyDisplayMode(id).map(|m| mode(&m)),
                modes: modes(id),
                rotation: CGDisplayRotation(id),
                size_mm: (size.width, size.height),
                vendor: CGDisplayVendorNumber(id),
                model: CGDisplayModelNumber(id),
            }
        })
        .collect();
    out.sort_by_key(|d| !d.main);
    out
}

/// The names, when called on the main thread; `None` on any other.
pub fn names_here() -> Option<Vec<(u32, String)>> {
    MainThreadMarker::new().map(names)
}

/// Each display's name as System Settings shows it ("Built-in Retina Display", "LG ULTRAGEAR"),
/// by its id. AppKit answers only on the main thread, hence the marker.
pub fn names(mtm: MainThreadMarker) -> Vec<(u32, String)> {
    let key = NSString::from_str("NSScreenNumber");
    NSScreen::screens(mtm)
        .iter()
        .filter_map(|s| {
            let id = s.deviceDescription().objectForKey(&key)?;
            let id = id.downcast_ref::<NSNumber>()?.unsignedIntValue();
            Some((id, s.localizedName().to_string()))
        })
        .collect()
}
