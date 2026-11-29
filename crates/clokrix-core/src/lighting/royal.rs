//! Royal Kludge keyboards (2.6.5), lit by Clokrix itself: OpenRGB 1.1 knows none of them, and
//! Windows' Dynamic Lighting does not list them. The owner's RK61 (wired) is the first.
//!
//! What a keyboard takes, as two hobby projects worked it out by watching RK's own software (rkcu,
//! no licence stated; Rangoli, GPL-3.0; both read for behaviour only, no code copied): one feature
//! report, id 0x0A, 65 bytes with the id, on the HID collection that declares that report. It sets
//! the whole keyboard's lighting at once: effect, speed, brightness, a colour, a rainbow switch and
//! the sleep time. Nothing reads the keyboard's settings back, so its own effect cannot be noted;
//! lighting off puts its rainbow on instead (the owner's choice).
//!
//! Careful first (the owner's choice), then smooth: neither project says whether the keyboard keeps
//! each report in its memory, where frequent writes could wear it, so the first build sent a colour
//! every 2 seconds at most. The owner's field check (2026-11-29) settled it: with the keys in
//! Clokrix's colour, Clokrix ended and the keyboard unplugged and plugged back in, it came back in
//! its own rainbow, so it keeps none of them. It now takes the colour as the screen's fades, up to
//! [`PACE`] apart, whenever it changes (the owner: "The light change on the keyboard and CPU is not
//! at all smooth"). Only the models in [`MODELS`] are driven, each after its own field check;
//! another keyboard on the same chip maker's id may take other reports, and the wrong one could
//! harm it.

use std::time::{Duration, Instant};

use super::colour::Rgb8;
use super::LightDevice;

/// Sino Wealth, the chip maker whose id Royal Kludge's keyboards (and many other makers') carry.
pub const VENDOR: u16 = 0x258A;
/// The models driven, by product id, with their names: only those field-checked.
pub const MODELS: [(u16, &str); 1] = [(0x004A, "Royal Kludge RK61")];
/// The lighting report's id and length, id included.
pub const REPORT_ID: u8 = 0x0A;
pub const REPORT_LEN: usize = 65;
/// What every lighting report starts with, the id first.
const HEADER: [u8; 5] = [REPORT_ID, 0x01, 0x01, 0x02, 0x29];
/// Effects: one colour on every key, and the flowing rainbow (RK's "neon stream").
pub const STEADY: u8 = 0x11;
pub const NEON_STREAM: u8 = 0x01;
/// The effect's speed (1 to 5), the brightness (0 to 5) and the sleep time (5: never). Clokrix's
/// own brightness is in the colour already.
const SPEED: u8 = 3;
const BRIGHTEST: u8 = 5;
const SLEEP_NEVER: u8 = 5;
/// A colour at most this often: 20 a second, smooth to the eye as the colour fades (constructed;
/// OpenRGB's devices and MSI Center's lights take up to 30).
pub const PACE: Duration = Duration::from_millis(50);
/// How the keyboard is listed in the view.
pub const THROUGH: &str = "its USB cable";

/// What a keyboard is set to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Look {
    /// The screen's colour on every key.
    Steady(Rgb8),
    /// Its flowing rainbow: what lighting off leaves.
    Rainbow,
}

/// The lighting report for `look`, id first: effect, 0, speed, brightness, red, green, blue,
/// rainbow, sleep. Rangoli sends red, green, blue in that order and rkcu green first; the field
/// check's red picture settles it.
pub fn report(look: Look) -> [u8; REPORT_LEN] {
    let mut r = [0u8; REPORT_LEN];
    r[..HEADER.len()].copy_from_slice(&HEADER);
    let (effect, c, rainbow) = match look {
        Look::Steady(c) => (STEADY, c, 0),
        Look::Rainbow => (NEON_STREAM, Rgb8 { r: 0, g: 0, b: 0 }, 1),
    };
    r[5] = effect;
    r[7] = SPEED;
    r[8] = BRIGHTEST;
    r[9] = c.r;
    r[10] = c.g;
    r[11] = c.b;
    r[12] = rainbow;
    r[13] = SLEEP_NEVER;
    r
}

/// The model's name, when Clokrix drives it.
pub fn model(vendor: u16, product: u16) -> Option<&'static str> {
    if vendor != VENDOR {
        return None;
    }
    MODELS.iter().find(|(p, _)| *p == product).map(|(_, n)| *n)
}

/// The collection that takes the lighting report: it declares report [`REPORT_ID`] among its
/// feature reports, and they are long enough for it.
pub fn takes_lighting(feature_ids: &[u8], feature_len: usize) -> bool {
    feature_ids.contains(&REPORT_ID) && feature_len >= REPORT_LEN
}

/// The keyboard's lasting id in the owner's picks.
pub fn device_id(product: u16) -> String {
    format!("royal-{VENDOR:04x}-{product:04x}")
}

/// Its USB ids as the view shows them.
pub fn ids(product: u16) -> String {
    format!("{VENDOR:04X}:{product:04X}")
}

/// When a keyboard takes the next colour.
#[derive(Debug, Clone, Default)]
pub struct Pace {
    last: Option<(Rgb8, Instant)>,
}

impl Pace {
    /// The first colour at once; after that, [`PACE`] after the last and only when it changed.
    pub fn due(&self, colour: Rgb8, now: Instant) -> bool {
        self.last
            .is_none_or(|(was, at)| now.saturating_duration_since(at) >= PACE && was != colour)
    }

    pub fn sent(&mut self, colour: Rgb8, now: Instant) {
        self.last = Some((colour, now));
    }
}

/// The keyboard as the Lighting view lists it.
pub fn info(product: u16, picked: &[String]) -> Option<LightDevice> {
    let name = model(VENDOR, product)?;
    let id = device_id(product);
    Some(LightDevice {
        picked: picked.contains(&id),
        id,
        name: name.to_owned(),
        kind: "Keyboard".to_owned(),
        leds: 0,
        direct: true,
        slow: false,
        zones: Vec::new(),
        through: Some(THROUGH.to_owned()),
        note: Some(format!(
            "up to {} colours a second, kept by it only until it is unplugged",
            1000 / PACE.as_millis()
        )),
    })
}

/// A keyboard's lighting collection, as found.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Found {
    pub path: String,
    pub product: u16,
    /// Its feature report length: the report is padded to it.
    pub len: usize,
}

/// Windows: the keyboards present, and the report sent.
#[cfg(windows)]
pub mod native {
    use super::{model, report, takes_lighting, Found, Look, REPORT_LEN, VENDOR};
    use crate::devices::hid_win;

    /// The driven models' lighting collections, and in words those of a driven model that take
    /// no lighting report (for the log).
    pub fn find() -> (Vec<Found>, Vec<String>) {
        let mut found = Vec::new();
        let mut other = Vec::new();
        for c in hid_win::collections() {
            if model(c.vendor, c.product).is_none() {
                continue;
            }
            if takes_lighting(&c.feature_ids, c.feature_len) {
                found.push(Found {
                    path: c.path,
                    product: c.product,
                    len: c.feature_len,
                });
            } else {
                other.push(format!(
                    "{VENDOR:04X}:{:04X} page {:04X} usage {:04X}, feature reports {:?} of {} bytes",
                    c.product, c.page, c.usage, c.feature_ids, c.feature_len
                ));
            }
        }
        (found, other)
    }

    /// A keyboard's lighting collection, kept open while it takes the screen's colour.
    pub struct Link(hid_win::Feature);

    impl Link {
        pub fn open(f: &Found) -> Result<Self, String> {
            hid_win::Feature::open(&f.path).map(Self)
        }

        /// `look` to the keyboard.
        pub fn send(&mut self, f: &Found, look: Look) -> Result<(), String> {
            self.0.set(&report(look), f.len.max(REPORT_LEN))
        }
    }

    /// `look` to the keyboard, opening it for this one report.
    pub fn send(f: &Found, look: Look) -> Result<(), String> {
        hid_win::set_feature(&f.path, &report(look), f.len.max(REPORT_LEN))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const RED: Rgb8 = Rgb8 { r: 255, g: 0, b: 0 };

    #[test]
    fn sets_every_key_to_one_colour_or_back_to_its_rainbow() {
        let r = report(Look::Steady(Rgb8 {
            r: 0x12,
            g: 0x34,
            b: 0x56,
        }));
        assert_eq!(r.len(), 65);
        assert_eq!(
            r[..14],
            [0x0A, 0x01, 0x01, 0x02, 0x29, 0x11, 0, 3, 5, 0x12, 0x34, 0x56, 0, 5]
        );
        assert!(r[14..].iter().all(|b| *b == 0));
        let r = report(Look::Rainbow);
        assert_eq!(
            r[..14],
            [0x0A, 0x01, 0x01, 0x02, 0x29, 0x01, 0, 3, 5, 0, 0, 0, 1, 5]
        );
        assert!(r[14..].iter().all(|b| *b == 0));
    }

    #[test]
    fn drives_only_the_models_field_checked() {
        assert_eq!(model(0x258A, 0x004A), Some("Royal Kludge RK61"));
        // Another RK61 (Rangoli lists several) or another maker on the same chip: not yet.
        assert_eq!(model(0x258A, 0x0060), None);
        assert_eq!(model(0x258A, 0x0049), None);
        assert_eq!(model(0x1532, 0x004A), None);
        assert_eq!(device_id(0x004A), "royal-258a-004a");
        assert_eq!(ids(0x004A), "258A:004A");
    }

    #[test]
    fn writes_only_to_the_collection_that_declares_the_lighting_report() {
        assert!(takes_lighting(&[0x0A], 65));
        assert!(takes_lighting(&[0x05, 0x0A], 520));
        assert!(!takes_lighting(&[0x0A], 64));
        assert!(!takes_lighting(&[0x05], 65));
        assert!(!takes_lighting(&[], 0));
    }

    #[test]
    fn up_to_twenty_colours_a_second_each_one_new() {
        let t = Instant::now();
        let mut p = Pace::default();
        assert!(p.due(RED, t), "the first at once");
        p.sent(RED, t);
        // A fade's next step, one level on: sent once 50 ms have passed, not before.
        let next = Rgb8 { r: 254, g: 1, b: 0 };
        assert!(!p.due(next, t + Duration::from_millis(49)));
        assert!(p.due(next, t + PACE));
        assert_eq!(PACE, Duration::from_millis(50));
        // The same colour again is never sent.
        assert!(!p.due(RED, t + Duration::from_secs(60)));
    }

    #[test]
    fn is_listed_as_a_keyboard_on_its_cable_with_its_pace() {
        let d = info(0x004A, &["royal-258a-004a".into()]).unwrap();
        assert!(d.picked && d.direct);
        assert_eq!(
            (d.name.as_str(), d.kind.as_str()),
            ("Royal Kludge RK61", "Keyboard")
        );
        assert_eq!(d.through.as_deref(), Some(THROUGH));
        assert_eq!(
            d.note.as_deref(),
            Some("up to 20 colours a second, kept by it only until it is unplugged")
        );
        assert!(info(0x0060, &[]).is_none());
    }
}
