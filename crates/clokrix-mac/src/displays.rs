//! A Mac's displays as CoreGraphics gives them (3.1.2), as plain values.

/// One display mode: its size in points (what macOS calls "looks like"), in pixels, and its
/// refresh rate (0 where macOS gives none, as for some built-in screens).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Mode {
    pub width: u32,
    pub height: u32,
    pub pixel_width: u32,
    pub pixel_height: u32,
    pub hz: f64,
    /// macOS marks it as the panel's own resolution (`kDisplayModeNativeFlag`).
    pub native: bool,
}

impl Mode {
    /// A Retina ("HiDPI") mode: more pixels than points.
    pub fn hidpi(&self) -> bool {
        self.pixel_width > self.width
    }
}

/// An active display.
#[derive(Debug, Clone, PartialEq)]
pub struct Display {
    /// Its `CGDirectDisplayID`.
    pub id: u32,
    pub builtin: bool,
    pub main: bool,
    /// Where it sits in the arrangement, in points: x, y, width, height.
    pub bounds: [f64; 4],
    pub mode: Option<Mode>,
    /// The modes it offers, HiDPI ones included.
    pub modes: Vec<Mode>,
    /// Degrees clockwise.
    pub rotation: f64,
    /// Its physical size in millimetres; zeros where macOS doesn't know it.
    pub size_mm: (f64, f64),
    /// The EDID's manufacturer and product numbers (0 where there are none).
    pub vendor: u32,
    pub model: u32,
}

impl Display {
    /// The panel's own resolution in pixels: the mode macOS marks as native, else the largest
    /// that isn't scaled (a scaled Retina mode can draw more pixels than the panel has).
    pub fn native(&self) -> Option<(u32, u32)> {
        let all = || self.modes.iter().chain(self.mode.as_ref());
        all()
            .find(|m| m.native)
            .or_else(|| {
                all()
                    .filter(|m| !m.hidpi())
                    .max_by_key(|m| u64::from(m.pixel_width) * u64::from(m.pixel_height))
            })
            .map(|m| (m.pixel_width, m.pixel_height))
    }
}

/// The modes to offer: one per size in points and refresh rate (rounded to whole hertz),
/// largest first, at least 640 × 480. Where a size comes both scaled for Retina and not, the
/// Retina one stands for it, as System Settings shows.
pub fn offered(modes: &[Mode]) -> Vec<Mode> {
    let mut out: Vec<Mode> = Vec::new();
    for m in modes.iter().filter(|m| m.width >= 640 && m.height >= 480) {
        let key = |x: &Mode| (x.width, x.height, x.hz.round() as u32);
        match out.iter_mut().find(|o| key(o) == key(m)) {
            Some(o) if m.hidpi() && !o.hidpi() => *o = *m,
            Some(_) => {}
            None => out.push(*m),
        }
    }
    out.sort_by(|a, b| {
        (b.width, b.height, b.hz.round() as u32).cmp(&(a.width, a.height, a.hz.round() as u32))
    });
    out
}

/// Which of `modes` to set for a size in points and a refresh rate: the same size, the rate
/// within half a hertz, the Retina one first.
pub fn pick(modes: &[Mode], width: u32, height: u32, hz: u32) -> Option<usize> {
    let fits =
        |m: &Mode| m.width == width && m.height == height && (m.hz - f64::from(hz)).abs() < 0.5;
    modes
        .iter()
        .position(|m| fits(m) && m.hidpi())
        .or_else(|| modes.iter().position(fits))
}

/// Origins that make `main` the main display: every display moved by the same amount, so the
/// arrangement keeps its shape and `main` sits at (0, 0). `displays` is (id, x, y).
pub fn origins_for_main(displays: &[(u32, i32, i32)], main: u32) -> Option<Vec<(u32, i32, i32)>> {
    let &(_, mx, my) = displays.iter().find(|(id, _, _)| *id == main)?;
    Some(
        displays
            .iter()
            .map(|&(id, x, y)| (id, x - mx, y - my))
            .collect(),
    )
}

/// The EDID's three-letter manufacturer id from CoreGraphics' vendor number (`GSM` for LG,
/// `APP` for Apple); `None` for 0 or a number that isn't three letters.
pub fn pnp_id(vendor: u32) -> Option<String> {
    if vendor == 0 || vendor > 0x7FFF {
        return None;
    }
    let letters = [(vendor >> 10) & 0x1F, (vendor >> 5) & 0x1F, vendor & 0x1F];
    if letters.iter().any(|&c| !(1..=26).contains(&c)) {
        return None;
    }
    Some(
        letters
            .iter()
            .map(|&c| char::from(b'A' - 1 + c as u8))
            .collect(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mode(width: u32, height: u32, pixel_width: u32, pixel_height: u32) -> Mode {
        Mode {
            width,
            height,
            pixel_width,
            pixel_height,
            hz: 60.0,
            native: false,
        }
    }

    #[test]
    fn modes_offered_once_retina_first() {
        let m = |w, h, pw, ph, hz| Mode {
            hz,
            ..mode(w, h, pw, ph)
        };
        let all = [
            m(1920, 1080, 1920, 1080, 60.0),
            m(1920, 1080, 3840, 2160, 60.0),
            m(1920, 1080, 3840, 2160, 59.94),
            m(2560, 1440, 2560, 1440, 144.0),
            m(800, 400, 800, 400, 60.0),
        ];
        let o = offered(&all);
        let sizes: Vec<_> = o.iter().map(|m| (m.width, m.pixel_width, m.hz)).collect();
        // 59.94 and 60 are one rate; the Retina 1920 × 1080 stands for both.
        assert_eq!(sizes, vec![(2560, 2560, 144.0), (1920, 3840, 60.0)]);
        assert_eq!(pick(&all, 1920, 1080, 60), Some(1));
        assert_eq!(pick(&all, 2560, 1440, 144), Some(3));
        assert_eq!(pick(&all, 2560, 1440, 60), None);
        // A built-in screen whose modes have no rate: 0 picks them.
        let built_in = [m(1512, 982, 3024, 1964, 0.0)];
        assert_eq!(pick(&built_in, 1512, 982, 0), Some(0));
    }

    #[test]
    fn a_new_main_display_keeps_the_arrangement() {
        let d = [(1, 0, 0), (2, 1512, -200), (3, -1920, 0)];
        assert_eq!(
            origins_for_main(&d, 2),
            Some(vec![(1, -1512, 200), (2, 0, 0), (3, -3432, 200)])
        );
        assert_eq!(origins_for_main(&d, 9), None);
    }

    #[test]
    fn manufacturer_letters() {
        // LG's EDID id is 0x1E6D, Apple's 0x0610.
        assert_eq!(pnp_id(0x1E6D).as_deref(), Some("GSM"));
        assert_eq!(pnp_id(0x0610).as_deref(), Some("APP"));
        assert_eq!(pnp_id(0), None);
        // A letter of 0 or above 26 is not a PNP id.
        assert_eq!(pnp_id(0x7FFF), None);
        assert_eq!(pnp_id(0x0021), None);
    }

    #[test]
    fn the_largest_mode_is_native() {
        // A constructed 14-inch MacBook Pro: looks like 1512 × 982 on a 3024 × 1964 panel.
        let d = Display {
            id: 1,
            builtin: true,
            main: true,
            bounds: [0.0, 0.0, 1512.0, 982.0],
            mode: Some(mode(1512, 982, 3024, 1964)),
            modes: vec![
                mode(1512, 982, 3024, 1964),
                mode(1800, 1169, 3600, 2338),
                mode(1024, 665, 2048, 1330),
            ],
            rotation: 0.0,
            size_mm: (302.0, 196.0),
            vendor: 0x0610,
            model: 0xA050,
        };
        // No mode marked native: the largest unscaled one.
        assert_eq!(d.native(), None);
        let mut d = d;
        d.modes.push(mode(3024, 1964, 3024, 1964));
        assert_eq!(d.native(), Some((3024, 1964)));
        // The one macOS marks wins.
        d.modes[0].native = true;
        assert_eq!(d.native(), Some((3024, 1964)));
        d.modes.push(Mode {
            native: true,
            ..mode(1728, 1117, 3456, 2234)
        });
        assert_eq!(d.native(), Some((3024, 1964)));
        assert!(d.mode.unwrap().hidpi());
        assert!(!mode(1920, 1080, 1920, 1080).hidpi());
    }
}
