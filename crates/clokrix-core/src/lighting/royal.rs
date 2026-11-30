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
//! lighting afresh, which shows. So the third build sent a colour only once the screen's had moved
//! by [`STEP`] from the last, at most 3 a second.
//!
//! The owner then: "the transition between the colors should be smooth, currently it look like it
//! is flickering". The keyboard's own per-key colours, its custom mode, were tried on the owner's
//! press only ("Test custom mode"): unplugged and plugged back in, the keyboard still showed the
//! test's last colour ("the keys were blur after the check", read as blue), so it keeps them in
//! its memory, and Clokrix sends none. Each report blinks the keys, so the owner chose "One change
//! per scene": a keyboard takes a colour once the screen's has settled on one [`STEP`] from the
//! last it took (within [`STILL`] for [`SETTLE`]), at most one a [`GAP`]; a screen whose colour
//! never settles gives it one after [`LONGEST`] away. A fade on the screen is then one blink.
//!
//! Then the owner: "the transition should be smooth, the previous color should slow down and the
//! next color should start like it hsppens in the rainbow colors on the keyboard". RK's own app
//! lists 22 effects for the RK61; its live one, Music, is "not smooth" either, and its Ambilight
//! does not follow the screen, "but the transition is smooth": with one colour picked it "stays
//! red and fades smoothly to blue" (the owner, 2026-11-30). So the screen's colour goes in
//! [`AMBILIGHT`], and the keyboard fades to each one itself, at the same pace.
//!
//! Only the models in [`MODELS`] are driven, each after its own field check; another keyboard on
//! the same chip maker's id may take other reports, and the wrong one could harm it.

use std::time::{Duration, Instant};

use super::colour::{apart, Rgb8};
use super::LightDevice;

/// Sino Wealth, the chip maker whose id Royal Kludge's keyboards (and many other makers') carry.
pub const VENDOR: u16 = 0x258A;
/// The models driven: only those field-checked.
pub const MODELS: [Model; 1] = [Model {
    product: 0x004A,
    name: "Royal Kludge RK61",
    order: Order::Grb,
}];

/// A model driven: its product id, its name, and the order it takes a colour's bytes in.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Model {
    pub product: u16,
    pub name: &'static str,
    pub order: Order,
}

/// The order a model takes a colour's three bytes in. RK's own app reads it per model from its
/// settings (`RGBIndex`; keylume's notes, MIT, read for behaviour only: the RK84's is red, green,
/// blue). rkcu, written for the RK61, sends green first; Rangoli, written for the RK71, red. The
/// owner (2026-11-30), with the RK61 sent red first: "the color on the keyboard and CPU case are
/// different".
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Order {
    Rgb,
    Grb,
}

impl Order {
    fn bytes(self, c: Rgb8) -> [u8; 3] {
        match self {
            Self::Rgb => [c.r, c.g, c.b],
            Self::Grb => [c.g, c.r, c.b],
        }
    }
}
/// The lighting report's id and length, id included.
pub const REPORT_ID: u8 = 0x0A;
pub const REPORT_LEN: usize = 65;
/// What every lighting report starts with, the id first.
const HEADER: [u8; 5] = [REPORT_ID, 0x01, 0x01, 0x02, 0x29];
/// Effects, by their place in RK's own list (keylume's notes, MIT, read for behaviour only, and the
/// owner's screenshot of RK's app agree): RK's "Ambilight", one colour on every key, which the
/// keyboard fades to itself from the last (its "Steady", 0x11, blinks the keys at each instead);
/// and the flowing rainbow (RK's "neon stream").
pub const AMBILIGHT: u8 = 0x0F;
pub const NEON_STREAM: u8 = 0x01;
/// The effect's speed (1 to 5), the brightness (0 to 5) and the sleep time (5: never). Clokrix's
/// own brightness is in the colour already.
const SPEED: u8 = 3;
const BRIGHTEST: u8 = 5;
const SLEEP_NEVER: u8 = 5;
/// A colour goes only once the screen's has moved this far from the last sent, in [`apart`]'s
/// measure (constructed: a step anyone sees, so the screen's small shifts send none).
pub const STEP: f32 = 6.0;
/// The screen's colour has settled once it stays within this of where it stopped (constructed:
/// under a [`STEP`], so a still scene's small shifts don't count as moving).
pub const STILL: f32 = 4.0;
/// For this long (constructed: a fade on the screen ends, and the keys are not far behind).
pub const SETTLE: Duration = Duration::from_millis(400);
/// The least time between two colours: one a second at most, each faded to by the keyboard.
pub const GAP: Duration = Duration::from_secs(1);
/// A screen whose colour keeps moving still gives the keyboard one, once it has been at least a
/// [`STEP`] from the last for this long (constructed).
pub const LONGEST: Duration = Duration::from_secs(2);
/// How the keyboard is listed in the view.
pub const THROUGH: &str = "its USB cable";

/// What a keyboard is set to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Look {
    /// The screen's colour on every key, faded to by the keyboard itself.
    Colour(Rgb8),
    /// Its flowing rainbow: what lighting off leaves.
    Rainbow,
}

/// The lighting report for `look`, id first: effect, 0, speed, brightness, the colour in the
/// model's `order`, rainbow, sleep.
pub fn report(look: Look, order: Order) -> [u8; REPORT_LEN] {
    let mut r = [0u8; REPORT_LEN];
    r[..HEADER.len()].copy_from_slice(&HEADER);
    let (effect, c, rainbow) = match look {
        Look::Colour(c) => (AMBILIGHT, c, 0),
        Look::Rainbow => (NEON_STREAM, Rgb8 { r: 0, g: 0, b: 0 }, 1),
    };
    r[5] = effect;
    r[7] = SPEED;
    r[8] = BRIGHTEST;
    r[9..12].copy_from_slice(&order.bytes(c));
    r[12] = rainbow;
    r[13] = SLEEP_NEVER;
    r
}

/// The model's name, when Clokrix drives it.
pub fn model(vendor: u16, product: u16) -> Option<&'static str> {
    if vendor != VENDOR {
        return None;
    }
    MODELS.iter().find(|m| m.product == product).map(|m| m.name)
}

/// The order `product` takes a colour's bytes in: red first for a model not listed, which is
/// never driven.
pub fn order(product: u16) -> Order {
    MODELS
        .iter()
        .find(|m| m.product == product)
        .map_or(Order::Rgb, |m| m.order)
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

/// When a keyboard takes the next colour: once per scene.
#[derive(Debug, Clone, Default)]
pub struct Pace {
    /// The last colour sent, and when.
    last: Option<(Rgb8, Instant)>,
    /// Where the screen's colour stopped, and since when.
    still: Option<(Rgb8, Instant)>,
    /// Since when it has been at least a [`STEP`] from the last sent.
    away: Option<Instant>,
}

impl Pace {
    /// Called with the screen's colour as each picture comes. The first colour at once; after
    /// that, one at least a [`STEP`] from the last, [`GAP`] after it, once the screen's has
    /// settled ([`SETTLE`]) or has been away [`LONGEST`].
    pub fn due(&mut self, colour: Rgb8, now: Instant) -> bool {
        if self.still.is_none_or(|(at, _)| apart(at, colour) > STILL) {
            self.still = Some((colour, now));
        }
        let Some((was, at)) = self.last else {
            return true;
        };
        if apart(was, colour) < STEP {
            self.away = None;
            return false;
        }
        let away = *self.away.get_or_insert(now);
        let since = |t: Instant| now.saturating_duration_since(t);
        let settled = self.still.is_some_and(|(_, t)| since(t) >= SETTLE);
        since(at) >= GAP && (settled || since(away) >= LONGEST)
    }

    pub fn sent(&mut self, colour: Rgb8, now: Instant) {
        self.last = Some((colour, now));
        self.away = None;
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
        note: Some(
            "the screen's colour each time it settles on a new one, which the keyboard fades to \
             itself"
                .to_owned(),
        ),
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
    use super::{model, order, report, takes_lighting, Found, Look, REPORT_LEN, VENDOR};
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
            self.0
                .set(&report(look, order(f.product)), f.len.max(REPORT_LEN))
        }
    }

    /// `look` to the keyboard, opening it for this one report.
    pub fn send(f: &Found, look: Look) -> Result<(), String> {
        hid_win::set_feature(
            &f.path,
            &report(look, order(f.product)),
            f.len.max(REPORT_LEN),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const RED: Rgb8 = Rgb8 { r: 255, g: 0, b: 0 };

    #[test]
    fn sets_every_key_to_one_colour_it_fades_to_or_back_to_its_rainbow() {
        let c = Rgb8 {
            r: 0x12,
            g: 0x34,
            b: 0x56,
        };
        let r = report(Look::Colour(c), Order::Rgb);
        assert_eq!(r.len(), 65);
        assert_eq!(
            r[..14],
            [0x0A, 0x01, 0x01, 0x02, 0x29, 0x0F, 0, 3, 5, 0x12, 0x34, 0x56, 0, 5]
        );
        assert!(r[14..].iter().all(|b| *b == 0));
        // Green first where the model takes it so.
        let r = report(Look::Colour(c), Order::Grb);
        assert_eq!(r[9..12], [0x34, 0x12, 0x56]);
        let r = report(Look::Rainbow, Order::Grb);
        assert_eq!(
            r[..14],
            [0x0A, 0x01, 0x01, 0x02, 0x29, 0x01, 0, 3, 5, 0, 0, 0, 1, 5]
        );
        assert!(r[14..].iter().all(|b| *b == 0));
    }

    #[test]
    fn sends_the_rk61_its_colour_green_first() {
        assert_eq!(order(0x004A), Order::Grb);
        let r = report(Look::Colour(RED), order(0x004A));
        assert_eq!(r[9..12], [0, 255, 0]);
        // A model not listed is never driven; red first if it were.
        assert_eq!(order(0x0060), Order::Rgb);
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

    /// The screen's colour, picture by picture from `from_ms` (33 ms apart, as the lighting
    /// loop's), through `p`: what it sends, and when, in ms.
    fn run(p: &mut Pace, t: Instant, from_ms: u64, screen: impl Iterator<Item = Rgb8>) -> Sent {
        let mut sent = Vec::new();
        for (i, c) in screen.enumerate() {
            let ms = from_ms + i as u64 * 33;
            let at = t + Duration::from_millis(ms);
            if p.due(c, at) {
                p.sent(c, at);
                sent.push((c, ms));
            }
        }
        sent
    }

    type Sent = Vec<(Rgb8, u64)>;

    #[test]
    fn takes_one_colour_each_time_the_screen_s_settles_on_a_new_one() {
        let ms = |d: Duration| d.as_millis() as u64;
        const { assert!(STILL < STEP) };
        let t = Instant::now();
        let mut p = Pace::default();
        assert!(p.due(RED, t), "the first at once");
        p.sent(RED, t);
        // The screen's small shifts: never sent, however long they last.
        let near = [
            Rgb8 { r: 254, g: 1, b: 0 },
            Rgb8 { r: 250, g: 4, b: 3 },
            RED,
        ];
        assert!(run(&mut p, t, 0, near.into_iter().cycle().take(300)).is_empty());
        // A cut to orange: sent once, when it has held SETTLE, not before.
        let orange = Rgb8 {
            r: 255,
            g: 90,
            b: 0,
        };
        assert!(apart(RED, orange) >= STEP);
        let cut = run(&mut p, t, 10_000, std::iter::repeat_n(orange, 60));
        assert_eq!(cut.len(), 1, "{cut:?}");
        assert_eq!(cut[0].0, orange);
        assert!((ms(SETTLE)..ms(SETTLE) + 33).contains(&(cut[0].1 - 10_000)));
        // A 1-second fade on the screen to blue, then blue: one colour, blue, under half a second
        // after the fade ends, and none on its way.
        let blue = Rgb8 { r: 0, g: 0, b: 255 };
        let lerp = |a: u8, b: u8, k: f32| (f32::from(a) + (f32::from(b) - f32::from(a)) * k) as u8;
        let fade = (0..=30).map(|i| {
            let k = i as f32 / 30.0;
            Rgb8 {
                r: lerp(orange.r, blue.r, k),
                g: lerp(orange.g, blue.g, k),
                b: lerp(orange.b, blue.b, k),
            }
        });
        let faded = run(&mut p, t, 12_000, fade.chain(std::iter::repeat_n(blue, 60)));
        assert_eq!(faded.len(), 1, "{faded:?}");
        assert_eq!(faded[0].0, blue);
        assert!((12_991..=12_990 + 500).contains(&faded[0].1), "{faded:?}");
        // A cut right after: no sooner than GAP after the last.
        let green = Rgb8 { r: 0, g: 200, b: 0 };
        let at = faded[0].1;
        let next = run(&mut p, t, at + 99, std::iter::repeat_n(green, 60));
        assert_eq!(next.len(), 1, "{next:?}");
        assert!((ms(GAP)..ms(GAP) + 33).contains(&(next[0].1 - at)));
        // A screen that never settles, red and blue by turns: one colour, LONGEST after it left
        // green, then none while it keeps on.
        let from = next[0].1 + 3_000;
        let busy = run(&mut p, t, from, [RED, blue].into_iter().cycle().take(300));
        assert_eq!(busy.len(), 1, "{busy:?}");
        assert!((ms(LONGEST)..ms(LONGEST) + 33).contains(&(busy[0].1 - from)));
        // A dim colour changing hue is seen too.
        let (dim_red, dim_blue) = (Rgb8 { r: 40, g: 0, b: 0 }, Rgb8 { r: 0, g: 0, b: 40 });
        assert!(apart(dim_red, dim_blue) >= STEP);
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
                "the screen's colour each time it settles on a new one, which the keyboard fades \
                 to itself"
            )
        );
        assert!(info(0x0060, &[]).is_none());
    }
}
