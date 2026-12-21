//! macOS's appearance (3.1): the accent colour chosen in System Settings → Appearance.

use objc2_app_kit::{NSColor, NSColorSpace};

/// The accent colour as `#rrggbb`, in sRGB; `None` if macOS gives none.
pub fn accent_colour() -> Option<String> {
    let c = NSColor::controlAccentColor();
    let c = c.colorUsingColorSpace(&NSColorSpace::sRGBColorSpace())?;
    let byte = |v: f64| (v.clamp(0.0, 1.0) * 255.0).round() as u8;
    Some(format!(
        "#{:02x}{:02x}{:02x}",
        byte(c.redComponent()),
        byte(c.greenComponent()),
        byte(c.blueComponent())
    ))
}
