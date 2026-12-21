//! The picture of what is behind Clokrix's window (3.1), for the accent that follows it: which
//! display, which part of it, and how big. `sys::behind` takes the picture with ScreenCaptureKit.
//!
//! Frames are in points, in macOS's global space with its top left at the main display's top
//! left, as ScreenCaptureKit gives windows' and displays' frames.

/// A window's or display's frame, in points.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Frame {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

impl Frame {
    fn holds(&self, x: f64, y: f64) -> bool {
        x >= self.x && x < self.x + self.w && y >= self.y && y < self.y + self.h
    }
}

/// A BGRA picture (8-bit sRGB), each row `pitch` bytes after the one before.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Picture {
    pub width: u32,
    pub height: u32,
    pub pitch: usize,
    pub bgra: Vec<u8>,
}

/// The picture's longer side, in pixels: enough for the colour picker's 64 by 36 cells.
pub const LONG_SIDE: f64 = 128.0;

/// The display holding the window's centre, else the first.
pub fn display_of(window: Frame, displays: &[Frame]) -> Option<usize> {
    let (cx, cy) = (window.x + window.w / 2.0, window.y + window.h / 2.0);
    displays
        .iter()
        .position(|d| d.holds(cx, cy))
        .or((!displays.is_empty()).then_some(0))
}

/// The part of `display` the window covers, in the display's own points (its top left 0, 0).
/// `None` if the window is not on it.
pub fn source_rect(window: Frame, display: Frame) -> Option<Frame> {
    let left = window.x.max(display.x);
    let top = window.y.max(display.y);
    let right = (window.x + window.w).min(display.x + display.w);
    let bottom = (window.y + window.h).min(display.y + display.h);
    (right - left >= 1.0 && bottom - top >= 1.0).then_some(Frame {
        x: left - display.x,
        y: top - display.y,
        w: right - left,
        h: bottom - top,
    })
}

/// The picture's size for a part `w` by `h` points: its shape kept, the longer side
/// [`LONG_SIDE`] pixels, the shorter at least 8.
pub fn output_size(w: f64, h: f64) -> (usize, usize) {
    let (w, h) = (w.max(1.0), h.max(1.0));
    let scale = LONG_SIDE / w.max(h);
    let side = |v: f64| ((v * scale).round() as usize).clamp(8, LONG_SIDE as usize);
    (side(w), side(h))
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn f(x: f64, y: f64, w: f64, h: f64) -> Frame {
        Frame { x, y, w, h }
    }

    // Constructed: a 1512 x 982 built-in display and a 2560 x 1440 one to its right.
    const BUILT_IN: Frame = f(0.0, 0.0, 1512.0, 982.0);
    const BESIDE: Frame = f(1512.0, -200.0, 2560.0, 1440.0);

    #[test]
    fn the_display_is_the_one_holding_the_windows_centre() {
        let displays = [BUILT_IN, BESIDE];
        assert_eq!(
            display_of(f(100.0, 100.0, 800.0, 600.0), &displays),
            Some(0)
        );
        // Mostly on the second.
        assert_eq!(
            display_of(f(1300.0, 100.0, 1000.0, 600.0), &displays),
            Some(1)
        );
        // Nowhere (just moved off every display): the first.
        assert_eq!(display_of(f(9000.0, 0.0, 100.0, 100.0), &displays), Some(0));
        assert_eq!(display_of(f(0.0, 0.0, 1.0, 1.0), &[]), None);
    }

    #[test]
    fn the_part_covered_is_in_the_displays_own_points() {
        assert_eq!(
            source_rect(f(100.0, 50.0, 800.0, 600.0), BUILT_IN),
            Some(f(100.0, 50.0, 800.0, 600.0))
        );
        // Across the edge: only the part on the second display, from its own top left.
        assert_eq!(
            source_rect(f(1300.0, 100.0, 1000.0, 600.0), BESIDE),
            Some(f(0.0, 300.0, 788.0, 600.0))
        );
        assert_eq!(source_rect(f(9000.0, 0.0, 100.0, 100.0), BUILT_IN), None);
    }

    #[test]
    fn the_picture_keeps_the_windows_shape() {
        assert_eq!(output_size(1280.0, 720.0), (128, 72));
        assert_eq!(output_size(600.0, 900.0), (85, 128));
        // A sliver still gives the picker rows to read.
        assert_eq!(output_size(1600.0, 20.0), (128, 8));
        assert_eq!(output_size(0.0, 0.0), (128, 128));
    }
}
