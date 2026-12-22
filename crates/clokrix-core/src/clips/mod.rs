//! Game clips (3.6; the owner, 2026-12-22, chose "Game clips"): while a game is in front, its last
//! seconds are kept in memory, and a key saves them as a video in the owner's Videos folder.
//! Nothing is written to a disk before that, and nothing leaves the PC.
//!
//! A second copy of the app's own program records ([`child`], Windows only), started for the game
//! and ended with it: Windows lets a program duplicate a display once, and ambient lighting and
//! the phone's view may already be doing it; a graphics driver's encoder that fails cannot take
//! the app with it; and the memory is given back when the game closes. The app tells it what to do
//! on its standard input ([`Order`]) and hears from it on its standard output ([`Event`]).

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[cfg(windows)]
mod gpu;
pub mod mp4;
#[cfg(windows)]
pub mod record;
pub mod ring;
#[cfg(windows)]
mod sound;
#[cfg(windows)]
pub mod win;

/// The argument that makes the app's program record a game instead of opening.
pub const ARG: &str = "--game-clips";
/// The folder of clips, in the owner's Videos.
pub const FOLDER: &str = "Clokrix";

/// How long a clip can be, in seconds.
pub const LENGTHS: [u32; 4] = [15, 30, 60, 120];
/// The tallest a clip can be; a smaller game is kept as it is.
pub const HEIGHTS: [u32; 3] = [720, 1080, 1440];
pub const RATES: [u32; 2] = [30, 60];
/// The keys on offer. F12 is Windows' own for debuggers, and Alt+F9, Alt+F10, Ctrl+Shift+S and
/// Win+Alt+G are what NVIDIA, AMD and the Xbox Game Bar record with.
pub const KEYS: [&str; 8] = [
    "Alt+F8",
    "Alt+F7",
    "Ctrl+Shift+F8",
    "Ctrl+Shift+F9",
    "F8",
    "F9",
    "Pause",
    "ScrollLock",
];

/// What the owner chose.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase", default)]
#[ts(export, rename = "ClipSettings")]
pub struct Settings {
    pub on: bool,
    /// One of [`LENGTHS`].
    pub secs: u32,
    /// One of [`HEIGHTS`].
    pub height: u32,
    /// One of [`RATES`].
    pub fps: u32,
    /// With what the PC plays.
    pub sound: bool,
    /// One of [`KEYS`]; empty: only the button in Clokrix saves.
    pub key: String,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            on: false,
            secs: 30,
            height: 1080,
            fps: 60,
            sound: true,
            key: KEYS[0].into(),
        }
    }
}

impl Settings {
    /// What is not on offer becomes what it is by default.
    #[must_use]
    pub fn tidy(self) -> Self {
        let d = Self::default();
        let one = |v: u32, of: &[u32], or: u32| if of.contains(&v) { v } else { or };
        Self {
            on: self.on,
            secs: one(self.secs, &LENGTHS, d.secs),
            height: one(self.height, &HEIGHTS, d.height),
            fps: one(self.fps, &RATES, d.fps),
            sound: self.sound,
            key: if self.key.is_empty() || KEYS.contains(&self.key.as_str()) {
                self.key
            } else {
                d.key
            },
        }
    }

    /// Bits a second for a clip this size: about 16 million at 1080p and 60 a second.
    pub fn bitrate(width: u32, height: u32, fps: u32) -> u32 {
        // Half the pictures need two thirds of the bits, each being less like the last.
        let fps = if fps > 30 { 60 } else { 40 };
        let bits = u64::from(width) * u64::from(height) * fps * 13 / 100;
        bits.clamp(3_000_000, 50_000_000) as u32
    }

    /// Roughly what the last seconds take in memory, in MB, for a 16:9 display.
    pub fn memory(&self) -> u32 {
        let video = Self::bitrate(self.height * 16 / 9, self.height, self.fps) / 8;
        let sound = if self.sound { 192_000 } else { 0 };
        // Up to two seconds more, back to a keyframe.
        (video + sound) / 1_000_000 * (self.secs + 2)
    }
}

/// A key's modifiers and its Windows virtual-key code.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Shortcut {
    pub ctrl: bool,
    pub alt: bool,
    pub shift: bool,
    pub code: u32,
}

/// One of [`KEYS`] as Windows takes it.
pub fn shortcut(key: &str) -> Option<Shortcut> {
    let mut parts: Vec<&str> = key.split('+').collect();
    let code = match parts.pop()? {
        "Pause" => 0x13,
        "ScrollLock" => 0x91,
        f => {
            let n: u32 = f.strip_prefix('F')?.parse().ok()?;
            (1..=11).contains(&n).then_some(0x6f + n)?
        }
    };
    parts
        .iter()
        .all(|p| matches!(*p, "Ctrl" | "Alt" | "Shift"))
        .then(|| Shortcut {
            ctrl: parts.contains(&"Ctrl"),
            alt: parts.contains(&"Alt"),
            shift: parts.contains(&"Shift"),
            code,
        })
}

/// What the recorder is started for: the first line it reads.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Job {
    pub pid: u32,
    /// What the clips are called.
    pub game: String,
    pub folder: PathBuf,
    pub settings: Settings,
}

/// What the app asks of it, a line each. Its input closing ends it too.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Order {
    Save,
    Stop,
}

/// What it says, a line each.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "event")]
pub enum Event {
    /// It records, at this size.
    Recording {
        width: u32,
        height: u32,
        fps: u32,
        /// The graphics card's encoder does it, by its name; `None`: the processor.
        encoder: Option<String>,
    },
    /// The game is not in front: nothing is recorded, and what there is stays.
    Away,
    Saved {
        file: String,
        secs: f64,
    },
    /// A clip was not saved.
    NotSaved {
        why: String,
    },
    /// It cannot record at all, and has ended.
    Failed {
        why: String,
    },
    /// Another program has the key.
    KeyTaken,
    Log {
        warn: bool,
        text: String,
    },
}

/// A saved clip.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Clip {
    /// Its name in the clips' folder.
    pub file: String,
    pub game: String,
    /// Unix seconds, when it was saved.
    #[ts(type = "number")]
    pub at: i64,
    pub secs: Option<f64>,
    #[ts(type = "number")]
    pub bytes: u64,
}

/// The time at the end of a clip's name: "2026-12-22 18-30-05".
const STAMP: usize = 19;

fn stamped(s: &str) -> bool {
    s.len() == STAMP
        && s.bytes().enumerate().all(|(i, b)| match i {
            4 | 7 | 13 | 16 => b == b'-',
            10 => b == b' ',
            _ => b.is_ascii_digit(),
        })
}

/// A game's name as part of a file's: without what Windows does not allow, and not too long.
fn plain(game: &str) -> String {
    let game = game.strip_suffix(".exe").unwrap_or(game);
    let s: String = game
        .chars()
        .map(|c| {
            if c.is_control() || r#"<>:"/\|?*"#.contains(c) {
                ' '
            } else {
                c
            }
        })
        .collect();
    let s = s.split_whitespace().collect::<Vec<_>>().join(" ");
    let s: String = s.chars().take(80).collect();
    let s = s.trim_matches(['.', ' ']);
    if s.is_empty() { "Game" } else { s }.to_owned()
}

/// A new clip's path in `folder`, beside any saved in the same second. `now` is the PC's own time
/// as [`STAMP`] has it.
pub fn new_path(folder: &Path, game: &str, now: &str) -> PathBuf {
    let stem = format!("{} {now}", plain(game));
    let mut path = folder.join(format!("{stem}.mp4"));
    let mut n = 2;
    while path.exists() {
        path = folder.join(format!("{stem} ({n}).mp4"));
        n += 1;
    }
    path
}

/// The game in a clip's name; a file named by hand is called what it is called.
fn game_of(file: &str) -> String {
    let stem = file.rsplit_once('.').map_or(file, |(s, _)| s);
    let base = match stem.rsplit_once(" (") {
        Some((b, n)) if n.trim_end_matches(')').bytes().all(|c| c.is_ascii_digit()) => b,
        _ => stem,
    };
    base.len()
        .checked_sub(STAMP + 1)
        .filter(|&i| i > 0 && base.is_char_boundary(i))
        .and_then(|i| {
            base[i..]
                .strip_prefix(' ')
                .filter(|s| stamped(s))
                .map(|_| &base[..i])
        })
        .unwrap_or(stem)
        .to_owned()
}

fn is_clip(file: &str) -> bool {
    file.to_ascii_lowercase().ends_with(".mp4") && !file.starts_with('.')
}

/// The clips in `folder`, newest first; none when there is no such folder yet.
pub fn list(folder: &Path) -> Vec<Clip> {
    let Ok(dir) = std::fs::read_dir(folder) else {
        return Vec::new();
    };
    let mut clips: Vec<Clip> = dir
        .flatten()
        .filter_map(|e| {
            let file = e.file_name().into_string().ok().filter(|f| is_clip(f))?;
            let meta = e.metadata().ok().filter(std::fs::Metadata::is_file)?;
            let at = meta
                .modified()
                .ok()?
                .duration_since(std::time::UNIX_EPOCH)
                .ok()?;
            Some(Clip {
                game: game_of(&file),
                at: i64::try_from(at.as_secs()).ok()?,
                secs: std::fs::File::open(e.path())
                    .ok()
                    .and_then(|mut f| mp4::length(&mut f)),
                bytes: meta.len(),
                file,
            })
        })
        .collect();
    clips.sort_by(|a, b| b.at.cmp(&a.at).then_with(|| b.file.cmp(&a.file)));
    clips
}

/// The clip the page named, if it is one in `folder`: a plain name, never a path elsewhere.
pub fn find(folder: &Path, file: &str) -> Option<PathBuf> {
    let name = Path::new(file).file_name()?.to_str()?;
    (name == file && !file.contains(['/', '\\', ':']) && is_clip(file))
        .then(|| folder.join(file))
        .filter(|p| p.is_file())
}

/// Where in a display's picture a window is: left, top, width and height, even and within it.
/// A game that fills its display is all of it.
pub fn crop(
    window: crate::gaming::foreground::Rect,
    display: crate::gaming::foreground::Rect,
    picture: (u32, u32),
) -> Option<(u32, u32, u32, u32)> {
    let side = |a: i32, b: i32, from: i32, to: i32, size: u32| {
        let span = f64::from(to - from);
        let at = |v: i32| (f64::from(v.clamp(from, to) - from) / span * f64::from(size)) as u32;
        let (a, b) = (at(a) & !1, at(b) & !1);
        (b >= a + 64).then_some((a, b - a))
    };
    if display.right <= display.left || display.bottom <= display.top {
        return None;
    }
    let (x, w) = side(
        window.left,
        window.right,
        display.left,
        display.right,
        picture.0,
    )?;
    let (y, h) = side(
        window.top,
        window.bottom,
        display.top,
        display.bottom,
        picture.1,
    )?;
    Some((x, y, w, h))
}

/// Where a `w`×`h` picture goes in a clip of `to`: as large as it fits, centred, with black
/// around it when its shape is another (the game's window changed).
pub fn place(w: u32, h: u32, to: (u32, u32)) -> (u32, u32, u32, u32) {
    let scale = (f64::from(to.0) / f64::from(w.max(1))).min(f64::from(to.1) / f64::from(h.max(1)));
    let even = |v: f64, most: u32| ((v.round() as u32) & !1).clamp(2, most);
    let (dw, dh) = (
        even(f64::from(w) * scale, to.0),
        even(f64::from(h) * scale, to.1),
    );
    // The last pixel or two are the picture's own, not a black line.
    let dw = if to.0 - dw <= 2 { to.0 } else { dw };
    let dh = if to.1 - dh <= 2 { to.1 } else { dh };
    (((to.0 - dw) / 2) & !1, ((to.1 - dh) / 2) & !1, dw, dh)
}

/// An NV12 picture as large as `at` says, put where it says on a black one of `size`.
pub fn boxed(nv12: Vec<u8>, at: (u32, u32, u32, u32), size: (u32, u32)) -> Vec<u8> {
    let (x, y, w, h) = (at.0 as usize, at.1 as usize, at.2 as usize, at.3 as usize);
    let (sw, sh) = (size.0 as usize, size.1 as usize);
    if (w, h) == (sw, sh) {
        return nv12;
    }
    let mut out = vec![16u8; sw * sh];
    out.resize(sw * sh * 3 / 2, 128);
    // The brightness of each pixel, then the colour of each two rows.
    for (from, to, rows, down) in [(0, 0, h, y), (w * h, sw * sh, h / 2, y / 2)] {
        for r in 0..rows {
            let (a, b) = (from + r * w, to + (down + r) * sw + x);
            if let (Some(a), Some(b)) = (nv12.get(a..a + w), out.get_mut(b..b + w)) {
                b.copy_from_slice(a);
            }
        }
    }
    out
}

#[cfg(test)]
mod tests;
