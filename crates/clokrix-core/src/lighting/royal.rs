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
//! Careful first (the owner's choice): neither project says whether the keyboard keeps each report
//! in its memory, where frequent writes could wear it, so the first build sent a colour every 2
//! seconds at most. The owner's field check (2026-11-29) settled it: with the keys in Clokrix's
//! colour, Clokrix ended and the keyboard unplugged and plugged back in, it came back in its own
//! rainbow, so it keeps none of them.
//!
//! Then as smooth as it goes (the owner: "The light change on the keyboard and CPU is not at all
//! smooth"). The second build sent every step of the screen's fade, up to 20 a second, and the
//! owner: "the CPU light is fine but the keyboard lights flicker's". The same colours reached the
//! fans through MSI Center, so the flicker is the keyboard's: each report seems to start its
//! lighting afresh, which shows. So a keyboard takes a colour only once the screen's has moved by
//! [`STEP`] from the last it took, and at most [`A_SECOND`] a second: the screen's small shifts and
//! a fade's last steps make no flicker, and what is left keeps within WCAG 2.3.1's three flashes.
//!
//! Smooth fades need another way in (the owner: "the transition between the colors should be
//! smooth, currently it look like it is flickering"). The keyboard's own per-key colours, its
//! custom mode, might take colours without starting afresh, but whether it keeps them in its
//! memory is not known. So the owner chose a [`Test`] first ("Test custom mode"): on the owner's
//! press only, a fade from red to blue in it (21 colours), then, once the keyboard has been
//! unplugged and plugged back, its custom mode with no colour sent, which shows what it kept.
//! Nothing streams through custom mode until the owner reports both.
//!
//! Only the models in [`MODELS`] are driven, each after its own field check; another keyboard on
//! the same chip maker's id may take other reports, and the wrong one could harm it.

use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::colour::{apart, mix, Rgb8};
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
/// At most this many colours a second: each seems to start the keyboard's lighting afresh, and
/// more than three flashes a second is WCAG 2.3.1's limit.
pub const A_SECOND: u32 = 3;
/// The least time between two colours, so no second holds more than [`A_SECOND`].
pub const PACE: Duration = Duration::from_millis(350);
/// A colour goes only once the screen's has moved this far from the last sent, in [`apart`]'s
/// measure (constructed: a step anyone sees, so a fade takes a few, and the screen's small shifts
/// none).
pub const STEP: f32 = 6.0;
/// How the keyboard is listed in the view.
pub const THROUGH: &str = "its USB cable";

/// The keyboard's own per-key colours, RK's "Customize" effect, which only the [`Test`] turns on.
/// kludgeknight's notes (GPL-3.0, read for behaviour only, no code copied) give it as "usually
/// index 14", and rkcu lists 0x0E, left unused; kludgeknight's mode list also has 0 for it. The
/// test shows whether 0x0E is it.
pub const CUSTOM: u8 = 0x0E;
/// Per-key colours go in this many reports, one after the other, each [`REPORT_LEN`] long: the
/// id, how many, which (1 to 7), then 3 bytes a key, red, green, blue, by the key's place
/// (kludgeknight's notes; rkcu's tests send the same 7, `0a 07 01` to `0a 07 07`).
pub const CUSTOM_REPORTS: usize = 7;
/// The first report's bytes before its colours.
const CUSTOM_FIRST: [u8; 3] = [0x03, 0x7E, 0x01];
/// The colours' bytes: 59 in the first report, 62 in each other.
const CUSTOM_BYTES: usize = (REPORT_LEN - 6) + (REPORT_LEN - 3) * (CUSTOM_REPORTS - 1);
/// The keys a set of reports colours, whole: 143 (the last 2 bytes are left 0).
pub const KEYS: usize = CUSTOM_BYTES / 3;

/// What a keyboard is set to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Look {
    /// The screen's colour on every key.
    Steady(Rgb8),
    /// Its flowing rainbow: what lighting off leaves.
    Rainbow,
    /// Its custom mode, showing the per-key colours it has ([`custom_reports`]).
    Custom,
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
        Look::Custom => (CUSTOM, Rgb8 { r: 0, g: 0, b: 0 }, 0),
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

/// Every key in `c` in the keyboard's custom mode: the [`CUSTOM_REPORTS`] reports, in order.
pub fn custom_reports(c: Rgb8) -> [[u8; REPORT_LEN]; CUSTOM_REPORTS] {
    let mut colours = [0u8; CUSTOM_BYTES];
    for key in colours.as_chunks_mut::<3>().0 {
        *key = [c.r, c.g, c.b];
    }
    let mut out = [[0u8; REPORT_LEN]; CUSTOM_REPORTS];
    let mut at = 0;
    for (i, r) in out.iter_mut().enumerate() {
        r[0] = REPORT_ID;
        r[1] = CUSTOM_REPORTS as u8;
        r[2] = i as u8 + 1;
        let start = if i == 0 {
            r[3..6].copy_from_slice(&CUSTOM_FIRST);
            6
        } else {
            3
        };
        let n = REPORT_LEN - start;
        r[start..].copy_from_slice(&colours[at..at + n]);
        at += n;
    }
    out
}

/// The fade test's colours: red, held a moment, then [`TEST_FRAMES`] steps to blue.
pub const TEST_FROM: Rgb8 = Rgb8 { r: 255, g: 0, b: 0 };
pub const TEST_TO: Rgb8 = Rgb8 { r: 0, g: 0, b: 255 };
/// Red is held this long, then the fade takes [`TEST_FRAMES`] steps this far apart: 2 seconds.
pub const TEST_HOLD: Duration = Duration::from_secs(1);
pub const TEST_GAP: Duration = Duration::from_millis(100);
pub const TEST_FRAMES: usize = 20;
/// The check shows what the keyboard kept this long; then it follows the screen again, or its
/// rainbow goes back on.
pub const CHECK_HOLD: Duration = Duration::from_secs(15);
/// After the fade, the keyboard is held for the check this long at most, so a test left there
/// does not keep it from the screen's colour.
pub const FADED_HOLD: Duration = Duration::from_secs(600);

/// What the owner asks of the test.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "RoyalTestAsk")]
pub enum TestAsk {
    /// "Fade red to blue".
    Fade,
    /// "Check", once the keyboard has been unplugged and plugged back.
    Check,
}

/// Where the test is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "RoyalTestStep")]
pub enum TestStep {
    /// Red, then the fade to blue, in its custom mode.
    Fading,
    /// Blue held until the check, while the keyboard is unplugged and plugged back; at most
    /// [`FADED_HOLD`].
    Faded,
    /// Its custom mode with no colour sent, for [`CHECK_HOLD`]: what it shows is what it kept.
    Checking,
    /// Over: the keyboard follows the screen again, or its rainbow is back.
    Done,
}

/// The test as the view shows it.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "RoyalTestStatus")]
pub struct TestStatus {
    pub step: Option<TestStep>,
    /// The fade's colours sent, up to [`TEST_FRAMES`] + 1 (one late loop can skip a step).
    pub colours: u32,
    /// The longest a colour, all its reports, took to reach the keyboard, in ms.
    pub slowest_ms: Option<u32>,
    /// The test was checked: the custom mode's report reached the keyboard.
    pub checked: bool,
    /// Why it stopped short.
    pub failed: Option<String>,
}

/// The fade's step due `elapsed` after it started: 0 (red) for [`TEST_HOLD`], then one more
/// every [`TEST_GAP`], up to [`TEST_FRAMES`] (blue).
pub fn fade_frame(elapsed: Duration) -> usize {
    match elapsed.checked_sub(TEST_HOLD) {
        None => 0,
        Some(e) => ((e.as_millis() / TEST_GAP.as_millis()) as usize).min(TEST_FRAMES),
    }
}

/// The fade's colour at step `k`, mixed as the lights ease.
pub fn fade_colour(k: usize) -> Rgb8 {
    mix(TEST_FROM, TEST_TO, k as f32 / TEST_FRAMES as f32)
}

/// The fade test, on the owner's press only: what is due, and how it went. What it sends is
/// bounded: a fade is 1 mode report and at most 21 colours of [`CUSTOM_REPORTS`] reports each
/// (148 reports), and a check 1 mode report.
#[derive(Debug, Clone)]
pub struct Test {
    status: TestStatus,
    started: Instant,
    /// The fade's step last sent.
    sent: Option<usize>,
    /// When the fade ended, and when the check's report went.
    faded_at: Option<Instant>,
    checked_at: Option<Instant>,
}

impl Test {
    /// A fade, from `now`.
    pub fn fade(now: Instant) -> Self {
        Self {
            status: TestStatus {
                step: Some(TestStep::Fading),
                ..TestStatus::default()
            },
            started: now,
            sent: None,
            faded_at: None,
            checked_at: None,
        }
    }

    pub fn status(&self) -> &TestStatus {
        &self.status
    }

    pub fn step(&self) -> Option<TestStep> {
        self.status.step
    }

    /// The test holds the keyboard: a fade, the wait for the check, or the check.
    pub fn holds(&self) -> bool {
        matches!(
            self.status.step,
            Some(TestStep::Fading | TestStep::Faded | TestStep::Checking)
        )
    }

    /// The owner's ask: a fade starts afresh unless one or a check is under way; a check only
    /// follows a fade.
    pub fn ask(test: &mut Option<Self>, ask: TestAsk, now: Instant) {
        let busy = test
            .as_ref()
            .is_some_and(|t| matches!(t.status.step, Some(TestStep::Fading | TestStep::Checking)));
        if busy {
            return;
        }
        match ask {
            TestAsk::Fade => *test = Some(Self::fade(now)),
            TestAsk::Check => {
                if let Some(t) = test.as_mut().filter(|t| t.status.colours > 0) {
                    t.status.step = Some(TestStep::Checking);
                    t.status.checked = false;
                    t.status.failed = None;
                    t.checked_at = None;
                }
            }
        }
    }

    /// The reports due now, in order, for each keyboard found; none when nothing is due. The
    /// test moves on as if they were sent: [`Self::failed`] says otherwise.
    pub fn next(&mut self, now: Instant) -> Vec<[u8; REPORT_LEN]> {
        match self.status.step {
            Some(TestStep::Fading) => {
                let k = fade_frame(now.saturating_duration_since(self.started));
                let mut due = Vec::new();
                match self.sent {
                    None => due.push(report(Look::Custom)),
                    Some(s) if k <= s => return due,
                    Some(_) => {}
                }
                due.extend(custom_reports(fade_colour(k)));
                self.sent = Some(k);
                self.status.colours += 1;
                if k == TEST_FRAMES {
                    self.status.step = Some(TestStep::Faded);
                    self.faded_at = Some(now);
                }
                due
            }
            Some(TestStep::Faded) => {
                if self
                    .faded_at
                    .is_some_and(|at| now.saturating_duration_since(at) >= FADED_HOLD)
                {
                    self.status.step = Some(TestStep::Done);
                    self.status.failed = Some("Check wasn't pressed within 10 minutes".into());
                }
                Vec::new()
            }
            Some(TestStep::Checking) => match self.checked_at {
                None => {
                    self.checked_at = Some(now);
                    self.status.checked = true;
                    vec![report(Look::Custom)]
                }
                Some(at) => {
                    if now.saturating_duration_since(at) >= CHECK_HOLD {
                        self.status.step = Some(TestStep::Done);
                    }
                    Vec::new()
                }
            },
            _ => Vec::new(),
        }
    }

    /// A colour (or the check's report) took this long to reach the keyboard.
    pub fn took(&mut self, took: Duration) {
        let ms = u32::try_from(took.as_millis()).unwrap_or(u32::MAX);
        self.status.slowest_ms = Some(self.status.slowest_ms.map_or(ms, |s| s.max(ms)));
    }

    /// A report did not reach the keyboard: the test is over.
    pub fn failed(&mut self, e: String) {
        if self.status.step == Some(TestStep::Checking) {
            self.status.checked = false;
        }
        self.status.failed = Some(e);
        self.status.step = Some(TestStep::Done);
    }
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
    /// The first colour at once; after that, [`PACE`] after the last and only once it moved by
    /// [`STEP`].
    pub fn due(&self, colour: Rgb8, now: Instant) -> bool {
        self.last.is_none_or(|(was, at)| {
            now.saturating_duration_since(at) >= PACE && apart(was, colour) >= STEP
        })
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
            "a colour as the screen's changes, up to {A_SECOND} a second so its lights don't \
             flicker, kept by it only until it is unplugged"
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
            self.send_report(f, &report(look))
        }

        /// One report, as built here (the fade test's per-key colours).
        pub fn send_report(&mut self, f: &Found, r: &[u8; REPORT_LEN]) -> Result<(), String> {
            self.0.set(r, f.len.max(REPORT_LEN))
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
    fn colours_every_key_in_its_custom_mode_in_seven_reports() {
        let r = report(Look::Custom);
        assert_eq!(
            r[..14],
            [0x0A, 0x01, 0x01, 0x02, 0x29, 0x0E, 0, 3, 5, 0, 0, 0, 0, 5]
        );
        let c = Rgb8 {
            r: 0x12,
            g: 0x34,
            b: 0x56,
        };
        let all = custom_reports(c);
        assert_eq!(all.len(), 7);
        assert_eq!(
            all[0][..9],
            [0x0A, 0x07, 0x01, 0x03, 0x7E, 0x01, 0x12, 0x34, 0x56]
        );
        for (i, r) in all.iter().enumerate().skip(1) {
            assert_eq!(r[..3], [0x0A, 0x07, i as u8 + 1]);
        }
        // The colours run on across the reports, 3 bytes a key: 59 bytes in the first, 62 in
        // each other, 143 keys, the last 2 bytes 0.
        let bytes: Vec<u8> = all
            .iter()
            .enumerate()
            .flat_map(|(i, r)| r[if i == 0 { 6 } else { 3 }..].to_vec())
            .collect();
        assert_eq!(bytes.len(), 431);
        assert_eq!(KEYS, 143);
        let (keys, rest) = bytes[..429].as_chunks::<3>();
        assert!(rest.is_empty());
        for key in keys {
            assert_eq!(*key, [0x12, 0x34, 0x56]);
        }
        assert_eq!(bytes[429..], [0, 0]);
    }

    #[test]
    fn the_fade_test_sends_a_bounded_fade_then_only_the_check() {
        let t = Instant::now();
        let mut test = None;
        // A check before any fade: nothing.
        Test::ask(&mut test, TestAsk::Check, t);
        assert!(test.is_none());
        Test::ask(&mut test, TestAsk::Fade, t);
        let test_ = test.as_mut().unwrap();
        assert!(test_.holds());
        // The custom mode, then red on every key, at once.
        let first = test_.next(t);
        assert_eq!(first.len(), 8);
        assert_eq!(first[0], report(Look::Custom));
        assert_eq!(first[1..], custom_reports(TEST_FROM));
        // Red held for a second: nothing more.
        assert!(test_.next(t + Duration::from_millis(999)).is_empty());
        // Then a colour every 100 ms, each only once.
        let step = test_.next(t + Duration::from_millis(1100));
        assert_eq!(step[..], custom_reports(fade_colour(1)));
        assert!(test_.next(t + Duration::from_millis(1150)).is_empty());
        // A late loop skips to the newest step.
        assert_eq!(
            test_.next(t + Duration::from_millis(1450))[..],
            custom_reports(fade_colour(4))
        );
        let mut sent = 3;
        let mut at = 1450;
        while test_.step() == Some(TestStep::Fading) {
            at += 16;
            let due = test_.next(t + Duration::from_millis(at));
            assert!(due.is_empty() || due.len() == 7);
            sent += usize::from(!due.is_empty());
            assert!(at < 3100, "the fade ends at 3 s");
        }
        assert_eq!(test_.step(), Some(TestStep::Faded));
        assert_eq!(test_.status().colours as usize, sent);
        assert!(sent <= TEST_FRAMES + 1);
        assert_eq!(fade_colour(TEST_FRAMES), TEST_TO);
        assert_eq!(fade_colour(0), TEST_FROM);
        // Blue held while the keyboard is unplugged: nothing more.
        assert!(test_.next(t + Duration::from_secs(300)).is_empty());
        assert!(test_.holds());
        // Unplugged and plugged back: the check.
        Test::ask(&mut test, TestAsk::Check, t + Duration::from_secs(600));
        let test_ = test.as_mut().unwrap();
        assert_eq!(test_.step(), Some(TestStep::Checking));
        // The check: the custom mode's report alone, once.
        let c = t + Duration::from_secs(601);
        assert_eq!(test_.next(c), vec![report(Look::Custom)]);
        assert!(test_.status().checked);
        assert!(test_.next(c + Duration::from_secs(1)).is_empty());
        Test::ask(&mut test, TestAsk::Fade, c + Duration::from_secs(2));
        let test_ = test.as_mut().unwrap();
        assert_eq!(
            test_.step(),
            Some(TestStep::Checking),
            "not during the check"
        );
        // 15 seconds on, it is over and lets the keyboard go.
        assert!(test_.next(c + CHECK_HOLD).is_empty());
        assert_eq!(test_.step(), Some(TestStep::Done));
        assert!(!test_.holds());
        test_.took(Duration::from_millis(9));
        test_.took(Duration::from_millis(4));
        assert_eq!(test_.status().slowest_ms, Some(9));
        // Over, a fade can be run again.
        Test::ask(&mut test, TestAsk::Fade, c + Duration::from_secs(20));
        assert_eq!(test.as_ref().unwrap().step(), Some(TestStep::Fading));
    }

    #[test]
    fn a_fade_left_unchecked_lets_the_keyboard_go_after_ten_minutes() {
        let t = Instant::now();
        let mut test = Test::fade(t);
        let mut at = t;
        while test.step() == Some(TestStep::Fading) {
            at += Duration::from_millis(16);
            test.next(at);
        }
        assert!(test
            .next(at + FADED_HOLD - Duration::from_secs(1))
            .is_empty());
        assert!(test.holds());
        assert!(test.next(at + FADED_HOLD).is_empty());
        assert!(!test.holds());
        assert_eq!(
            test.status().failed.as_deref(),
            Some("Check wasn't pressed within 10 minutes")
        );
        assert_eq!(FADED_HOLD, Duration::from_secs(600));
    }

    #[test]
    fn the_fade_test_ends_when_a_report_does_not_reach_the_keyboard() {
        let t = Instant::now();
        let mut test = Test::fade(t);
        assert!(!test.next(t).is_empty());
        test.failed("The device is not connected.".into());
        assert_eq!(test.step(), Some(TestStep::Done));
        assert!(!test.holds());
        assert!(test.next(t + Duration::from_secs(2)).is_empty());
        assert_eq!(
            test.status().failed.as_deref(),
            Some("The device is not connected.")
        );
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
    fn takes_a_colour_only_as_the_screen_s_visibly_changes_up_to_three_a_second() {
        let t = Instant::now();
        let mut p = Pace::default();
        assert!(p.due(RED, t), "the first at once");
        p.sent(RED, t);
        // A fade's last steps and the screen's small shifts: never sent, however long they last.
        for near in [
            Rgb8 { r: 254, g: 1, b: 0 },
            Rgb8 { r: 250, g: 4, b: 3 },
            RED,
        ] {
            assert!(!p.due(near, t + Duration::from_secs(60)), "{near:?}");
        }
        // A step anyone sees: sent once 350 ms have passed, not before.
        let orange = Rgb8 {
            r: 255,
            g: 90,
            b: 0,
        };
        assert!(apart(RED, orange) >= STEP);
        assert!(!p.due(orange, t + Duration::from_millis(349)));
        assert!(p.due(orange, t + PACE));
        // A dim colour changing hue is seen too.
        let (dim_red, dim_blue) = (Rgb8 { r: 40, g: 0, b: 0 }, Rgb8 { r: 0, g: 0, b: 40 });
        assert!(apart(dim_red, dim_blue) >= STEP);
        // No second holds more than three: the 4th could come only past a second.
        assert_eq!(A_SECOND, 3);
        assert!(PACE * A_SECOND > Duration::from_secs(1));
        // A fade from red to blue, eased over 0.4 s as the lights are (mixed in sRGB here) and
        // stepped by the lighting loop's frames: a few colours, each at least PACE after the
        // last, and the keyboard is left within a step of where the fade ends.
        let blue = Rgb8 { r: 0, g: 0, b: 255 };
        let (mut p, mut sent) = (Pace::default(), Vec::new());
        let mut shown = RED;
        for frame in 0..200u64 {
            let at = t + Duration::from_millis(frame * 16);
            let k = 1.0 - (-(frame as f32 * 0.016) / 0.4).exp();
            let mix = |a: u8, b: u8| (f32::from(a) + (f32::from(b) - f32::from(a)) * k) as u8;
            shown = Rgb8 {
                r: mix(RED.r, blue.r),
                g: 0,
                b: mix(RED.b, blue.b),
            };
            if p.due(shown, at) {
                p.sent(shown, at);
                sent.push((shown, at));
            }
        }
        assert!((3..=8).contains(&sent.len()), "{} colours", sent.len());
        for w in sent.windows(2) {
            assert!(w[1].1 - w[0].1 >= PACE);
        }
        assert!(apart(sent.last().unwrap().0, shown) < STEP);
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
            Some(
                "a colour as the screen's changes, up to 3 a second so its lights don't \
                 flicker, kept by it only until it is unplugged"
            )
        );
        assert!(info(0x0060, &[]).is_none());
    }
}
