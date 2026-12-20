//! The accent following the window behind Clokrix (3.0; the owner, 2026-12-20: "if a YouTube
//! video is running and the clokrix is open just above it the clokrix should change the accent
//! automatically by syncing it with the video").
//!
//! Which window is behind: the one right under Clokrix's that covers a quarter of it or more,
//! else the one covering most of it ([`behind`]). What colour: the lights' own picker
//! (`lighting::colour`), which weighs each pixel by how strongly it glows and keeps a hue until
//! another clearly beats it, made full brightness for an accent ([`Follower`]). The picture is
//! taken on Windows by `screen::behind`; it stays in memory and is never kept or sent.

use std::time::{Duration, Instant};

use crate::lighting::colour::{apart, PickSettings, Picker, Rgb8, Thumb};
use crate::screen::input::Rect;

/// A window covering this share of Clokrix's or more is the one behind, even with a larger one
/// further down.
const COVERS: f64 = 0.25;
/// With nothing behind glowing for this long, the accent goes back to the one picked.
pub const FALLBACK: Duration = Duration::from_secs(10);
/// A new colour is told only when it looks this different from the one told before
/// (`colour::apart`: 2 is about the least anyone sees).
const CHANGE: f32 = 4.0;

/// The part of `a` that `b` covers, if any.
pub fn overlap(a: Rect, b: Rect) -> Option<Rect> {
    let left = a.left.max(b.left);
    let top = a.top.max(b.top);
    let right = (a.left + a.width).min(b.left + b.width);
    let bottom = (a.top + a.height).min(b.top + b.height);
    (right > left && bottom > top).then(|| Rect {
        left,
        top,
        width: right - left,
        height: bottom - top,
    })
}

fn area(r: Rect) -> i64 {
    i64::from(r.width.max(0)) * i64::from(r.height.max(0))
}

/// The window behind `mine` among the windows `below` it, nearest first: the first covering a
/// quarter of it or more, else the one covering most. With the part of `mine` it covers.
pub fn behind<T: Copy>(
    mine: Rect,
    below: impl IntoIterator<Item = (T, Rect)>,
) -> Option<(T, Rect)> {
    let whole = area(mine).max(1) as f64;
    let mut best: Option<(T, Rect, i64)> = None;
    for (id, r) in below {
        let Some(o) = overlap(mine, r) else { continue };
        let a = area(o);
        if a as f64 >= whole * COVERS {
            return Some((id, o));
        }
        if best.is_none_or(|(_, _, b)| a > b) {
            best = Some((id, o, a));
        }
    }
    best.map(|(id, o, _)| (id, o))
}

/// `#rrggbb`.
pub fn hex(c: Rgb8) -> String {
    format!("#{:02x}{:02x}{:02x}", c.r, c.g, c.b)
}

/// Turns pictures of the window behind into the accent colours to tell the page.
#[derive(Debug, Default)]
pub struct Follower {
    picker: Picker,
    /// The colour told last; `None` once the page was told to go back to the picked one.
    told: Option<Rgb8>,
    /// When something behind last glowed.
    glowed: Option<Instant>,
}

impl Follower {
    pub fn new() -> Self {
        Self::default()
    }

    /// Takes the newest picture (`None` when there is no window behind, or it cannot be taken)
    /// and says what to tell the page: `Some(Some(colour))` for a new colour, `Some(None)` to go
    /// back to the picked accent, `None` for nothing new.
    pub fn see(&mut self, picture: Option<&Thumb>, now: Instant) -> Option<Option<String>> {
        let settings = PickSettings {
            brightness: 1.0,
            ..PickSettings::default()
        };
        if let Some(t) = picture.map(|p| self.picker.target(p, &settings)) {
            if t.hue.is_some() {
                self.glowed = Some(now);
                let c = full(t.rgb);
                if self.told.is_none_or(|was| apart(was, c) >= CHANGE) {
                    self.told = Some(c);
                    return Some(Some(hex(c)));
                }
                return None;
            }
        }
        let long_ago = self
            .glowed
            .is_none_or(|t| now.duration_since(t) >= FALLBACK);
        if long_ago && self.told.is_some() {
            self.told = None;
            return Some(None);
        }
        None
    }
}

/// A colour at full brightness, as an accent wants it whatever the scene's (a dark film's
/// colour is as vivid as a bright one's).
fn full(rgb: [f32; 3]) -> Rgb8 {
    let m = rgb.iter().copied().fold(0.0f32, f32::max);
    let k = if m > 1e-6 { 1.0 / m } else { 0.0 };
    let lin = rgb.map(|v| (v * k).clamp(0.0, 1.0));
    let enc = |v: f32| {
        let s = if v <= 0.003_130_8 {
            12.92 * v
        } else {
            1.055 * v.powf(1.0 / 2.4) - 0.055
        };
        (s * 255.0).round().clamp(0.0, 255.0) as u8
    };
    Rgb8 {
        r: enc(lin[0]),
        g: enc(lin[1]),
        b: enc(lin[2]),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rect(left: i32, top: i32, width: i32, height: i32) -> Rect {
        Rect {
            left,
            top,
            width,
            height,
        }
    }

    #[test]
    fn finds_the_part_one_window_covers_of_another() {
        let a = rect(0, 0, 100, 100);
        assert_eq!(
            overlap(a, rect(50, 50, 100, 100)),
            Some(rect(50, 50, 50, 50))
        );
        assert_eq!(overlap(a, rect(100, 0, 10, 10)), None);
        assert_eq!(overlap(a, rect(-10, -10, 200, 200)), Some(a));
    }

    #[test]
    fn the_window_behind_is_the_nearest_covering_a_quarter_else_the_largest() {
        let mine = rect(0, 0, 1000, 800);
        // A small window right under, then a browser filling the screen: the browser.
        let below = [
            (1, rect(10, 10, 200, 150)),
            (2, rect(-8, -8, 1936, 1056)),
            (3, rect(0, 0, 1000, 800)),
        ];
        assert_eq!(behind(mine, below).map(|(id, _)| id), Some(2));
        // Nothing covers a quarter: the largest part.
        let below = [
            (1, rect(0, 0, 100, 100)),
            (2, rect(900, 700, 300, 300)),
            (3, rect(5000, 0, 10, 10)),
        ];
        assert_eq!(behind(mine, below), Some((1, rect(0, 0, 100, 100))));
        // Nothing under at all.
        assert_eq!(behind(mine, [(1, rect(2000, 0, 10, 10))]), None);
        assert_eq!(behind::<u8>(mine, []), None);
    }

    /// A picture: `share` of it one colour, the rest dark grey.
    fn picture(rgb: [f32; 3], share: f32) -> Thumb {
        let mut t = Thumb::solid([0.02, 0.02, 0.02]);
        let n = (t.px.len() as f32 * share) as usize;
        for p in t.px.iter_mut().take(n) {
            *p = rgb;
        }
        t
    }

    #[test]
    fn follows_the_colour_glowing_behind_at_full_brightness() {
        let mut f = Follower::new();
        let now = Instant::now();
        // A dim red film: the accent is a full red all the same.
        let told = f
            .see(Some(&picture([0.30, 0.02, 0.02], 0.5)), now)
            .unwrap()
            .unwrap();
        let r = u8::from_str_radix(&told[1..3], 16).unwrap();
        let g = u8::from_str_radix(&told[3..5], 16).unwrap();
        assert!(r >= 250 && g < 120, "{told}");
        // The same picture again: nothing new to tell.
        assert_eq!(f.see(Some(&picture([0.30, 0.02, 0.02], 0.5)), now), None);
        // A clearly different colour (a blue scene): told.
        let blue = f.see(
            Some(&picture([0.02, 0.05, 0.8], 0.9)),
            now + Duration::from_secs(1),
        );
        assert!(matches!(&blue, Some(Some(c)) if c != &told), "{blue:?}");
    }

    #[test]
    fn goes_back_to_the_picked_accent_after_ten_seconds_without_colour() {
        let mut f = Follower::new();
        let t0 = Instant::now();
        assert!(matches!(
            f.see(Some(&picture([0.0, 0.6, 0.1], 0.6)), t0),
            Some(Some(_))
        ));
        // A grey document behind: the colour stays for a while...
        let grey = Thumb::solid([0.5, 0.5, 0.5]);
        assert_eq!(f.see(Some(&grey), t0 + Duration::from_secs(4)), None);
        // ...then goes back to the picked one, once.
        assert_eq!(f.see(Some(&grey), t0 + FALLBACK), Some(None));
        assert_eq!(
            f.see(Some(&grey), t0 + FALLBACK + Duration::from_secs(1)),
            None
        );
        // No window behind at all counts the same.
        let mut f = Follower::new();
        assert!(matches!(
            f.see(Some(&picture([0.0, 0.6, 0.1], 0.6)), t0),
            Some(Some(_))
        ));
        assert_eq!(f.see(None, t0 + FALLBACK), Some(None));
        // Nothing told yet, nothing to take back.
        assert_eq!(Follower::new().see(None, t0), None);
    }
}
