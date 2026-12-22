//! The sensor screen (3.5; the owner, 2026-12-22, chose "Sensor screen"): a small display in the
//! case, or a second one, filled with the readings the owner picked. What is kept of it, and which
//! of the displays connected now is the one it was put on; the app makes its window
//! (`src-tauri/src/sensor_screen.rs`).

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// The most readings it shows.
pub const MOST: usize = 8;
/// The dimmest it goes, %.
pub const DIMMEST: u8 = 20;

/// A display, as the settings remember it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "SensorDisplay")]
pub struct Display {
    /// As the system names it (`\\.\DISPLAY2`), which may change when displays are plugged in
    /// again.
    pub name: String,
    /// Its size in pixels, as it stands.
    pub width: u32,
    pub height: u32,
}

/// A display connected now.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "SensorDisplayNow")]
pub struct Connected {
    #[serde(flatten)]
    #[ts(flatten)]
    pub display: Display,
    /// The main display, with the taskbar or menu bar.
    pub main: bool,
}

/// What is kept (`sensor-screen.json`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase", default)]
#[ts(export)]
pub struct SensorScreen {
    pub on: bool,
    /// Where it shows; none until one is chosen.
    pub display: Option<Display>,
    /// Reading ids, as the Dashboard's, in their order.
    pub readings: Vec<String>,
    /// The time and date beside them.
    pub clock: bool,
    /// The frame rate too, while a game is measured.
    pub game: bool,
    /// How bright it is drawn, 20–100 %.
    pub brightness: u8,
    /// Kept in front of other windows on its display.
    pub on_top: bool,
}

impl Default for SensorScreen {
    fn default() -> Self {
        Self {
            on: false,
            display: None,
            readings: [
                "cpu.usage",
                "cpu.temp",
                "gpu.0.usage",
                "gpu.0.temp",
                "mem.load",
            ]
            .map(str::to_owned)
            .to_vec(),
            clock: true,
            game: true,
            brightness: 100,
            on_top: true,
        }
    }
}

fn valid_reading(s: &str) -> bool {
    (1..=40).contains(&s.len())
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-'))
}

impl SensorScreen {
    /// Checked and tidied, from the page or the file: each reading once, at most [`MOST`], and
    /// nothing on without a display.
    pub fn tidy(mut self) -> Self {
        let mut seen = Vec::new();
        for r in self.readings {
            if valid_reading(&r) && !seen.contains(&r) && seen.len() < MOST {
                seen.push(r);
            }
        }
        self.readings = seen;
        self.brightness = self.brightness.clamp(DIMMEST, 100);
        self.display = self
            .display
            .filter(|d| d.name.len() <= 200 && d.width > 0 && d.height > 0);
        self.on &= self.display.is_some();
        self
    }
}

/// Which of the displays connected is the one kept: its name and size, else the only one with its
/// size (names move when displays are plugged in again), else its name with another size (its
/// resolution was changed, or it was turned). Never the main display in place of another: a case's
/// screen unplugged must not leave the readings over the desktop.
pub fn find(kept: &Display, now: &[Connected]) -> Option<usize> {
    let size = |d: &Display| (d.width, d.height);
    if let Some(i) = now.iter().position(|c| c.display == *kept) {
        return Some(i);
    }
    let same: Vec<usize> = (0..now.len())
        .filter(|&i| !now[i].main && size(&now[i].display) == size(kept))
        .collect();
    if let [one] = same[..] {
        return Some(one);
    }
    now.iter()
        .position(|c| !c.main && c.display.name == kept.name)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn display(name: &str, width: u32, height: u32) -> Display {
        Display {
            name: name.into(),
            width,
            height,
        }
    }

    fn at(name: &str, width: u32, height: u32, main: bool) -> Connected {
        Connected {
            display: display(name, width, height),
            main,
        }
    }

    #[test]
    fn finds_its_display_again() {
        let kept = display("D2", 1920, 480);
        let desk = at("D1", 2560, 1440, true);
        let case = at("D2", 1920, 480, false);
        assert_eq!(find(&kept, &[desk.clone(), case]), Some(1));
        // Under another name, after a restart.
        let moved = at("D3", 1920, 480, false);
        let other = at("D2", 1920, 1080, false);
        assert_eq!(
            find(&kept, &[desk.clone(), other.clone(), moved.clone()]),
            Some(2)
        );
        // Turned upright: the same name, another size.
        let turned = at("D2", 480, 1920, false);
        assert_eq!(find(&kept, &[desk.clone(), turned]), Some(1));
        // Two alike, neither by its name: not guessed at.
        let twin = at("D4", 1920, 480, false);
        assert_eq!(find(&kept, &[desk.clone(), moved, twin]), None);
        // Unplugged: never over the main display, even one now by its name or size.
        assert_eq!(find(&kept, &[desk]), None);
        assert_eq!(find(&kept, &[at("D2", 2560, 1440, true)]), None);
        assert_eq!(find(&kept, &[at("D9", 1920, 480, true)]), None);
        // The main display, when that is the one chosen.
        let main = at("D1", 2560, 1440, true);
        assert_eq!(find(&main.display.clone(), &[main]), Some(0));
    }

    #[test]
    fn keeps_what_makes_sense() {
        let s = SensorScreen {
            on: true,
            readings: [
                "cpu.temp", "cpu.temp", "bad id", "a", "b", "c", "d", "e", "f", "g", "h",
            ]
            .map(str::to_owned)
            .to_vec(),
            brightness: 3,
            ..SensorScreen::default()
        }
        .tidy();
        assert_eq!(s.readings, ["cpu.temp", "a", "b", "c", "d", "e", "f", "g"]);
        assert_eq!((s.on, s.brightness), (false, DIMMEST));
        let on = SensorScreen {
            on: true,
            display: Some(display("D2", 1920, 480)),
            ..SensorScreen::default()
        };
        assert!(on.clone().tidy().on);
        let none = SensorScreen {
            display: Some(display("D2", 0, 480)),
            ..on
        }
        .tidy();
        assert!(!none.on && none.display.is_none());
        // A file from another version, with parts missing.
        let s: SensorScreen = serde_json::from_str(r#"{"clock":false}"#).unwrap();
        assert!(!s.clock && s.game && s.brightness == 100 && !s.readings.is_empty());
    }
}
