//! The displays macOS has active (3.1.2), from CoreGraphics, and their names from AppKit.

use objc2::MainThreadMarker;
use objc2_app_kit::NSScreen;
use objc2_core_foundation::CFRetained;
use objc2_core_foundation::{CFArray, CFBoolean, CFDictionary, CFString};
use objc2_core_graphics::{
    kCGDisplayShowDuplicateLowResolutionModes, CGBeginDisplayConfiguration,
    CGCancelDisplayConfiguration, CGCompleteDisplayConfiguration, CGConfigureDisplayOrigin,
    CGConfigureDisplayWithDisplayMode, CGConfigureOption, CGDirectDisplayID, CGDisplayBounds,
    CGDisplayConfigRef, CGDisplayCopyAllDisplayModes, CGDisplayCopyDisplayMode, CGDisplayIsBuiltin,
    CGDisplayIsMain, CGDisplayMode, CGDisplayModelNumber, CGDisplayRotation, CGDisplayScreenSize,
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

/// Every mode the display offers, Retina ("HiDPI") ones included, as CoreGraphics' own.
fn mode_refs(id: CGDirectDisplayID) -> Vec<CFRetained<CGDisplayMode>> {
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
    list.iter().collect()
}

fn modes(id: CGDirectDisplayID) -> Vec<Mode> {
    mode_refs(id).iter().map(|m| mode(m)).collect()
}

/// A configuration change, completed permanently (kept across restarts, as System Settings
/// does), or cancelled.
fn configure(change: impl FnOnce(CGDisplayConfigRef) -> Result<(), String>) -> Result<(), String> {
    let mut config: CGDisplayConfigRef = std::ptr::null_mut();
    // SAFETY: CoreGraphics fills `config`, ended below by completing or cancelling it.
    let err = unsafe { CGBeginDisplayConfiguration(&mut config) };
    if err.0 != 0 || config.is_null() {
        return Err(format!("CoreGraphics would not start a change ({})", err.0));
    }
    if let Err(e) = change(config) {
        // SAFETY: the configuration begun above.
        unsafe { CGCancelDisplayConfiguration(config) };
        return Err(e);
    }
    // SAFETY: the configuration begun above.
    let err = unsafe { CGCompleteDisplayConfiguration(config, CGConfigureOption::Permanently) };
    if err.0 != 0 {
        return Err(format!("CoreGraphics did not make the change ({})", err.0));
    }
    Ok(())
}

/// Sets a display's mode: the size in points and refresh rate given, Retina where it can be.
pub fn set_mode(id: CGDirectDisplayID, width: u32, height: u32, hz: u32) -> Result<(), String> {
    let refs = mode_refs(id);
    let plain: Vec<Mode> = refs.iter().map(|m| mode(m)).collect();
    let i = crate::displays::pick(&plain, width, height, hz)
        .ok_or_else(|| format!("the display has no {width} × {height} at {hz} Hz"))?;
    configure(|config| {
        // SAFETY: a mode of this display, in a configuration begun for it.
        let err = unsafe { CGConfigureDisplayWithDisplayMode(config, id, Some(&refs[i]), None) };
        (err.0 == 0)
            .then_some(())
            .ok_or_else(|| format!("CoreGraphics refused the mode ({})", err.0))
    })
}

/// Makes a display the main one (the menu bar's), keeping the arrangement's shape.
pub fn set_main(id: CGDirectDisplayID) -> Result<(), String> {
    let at: Vec<(u32, i32, i32)> = list()
        .iter()
        .map(|d| (d.id, d.bounds[0].round() as i32, d.bounds[1].round() as i32))
        .collect();
    let origins = crate::displays::origins_for_main(&at, id)
        .ok_or_else(|| "no such display is active".to_owned())?;
    configure(|config| {
        for (d, x, y) in origins {
            // SAFETY: an active display, in a configuration begun for them.
            let err = unsafe { CGConfigureDisplayOrigin(config, d, x, y) };
            if err.0 != 0 {
                return Err(format!("CoreGraphics refused the arrangement ({})", err.0));
            }
        }
        Ok(())
    })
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
