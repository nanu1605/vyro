//! Ambient lighting (2.6): the colour glowing most on the screen ([`colour`]) on the keyboard,
//! mouse and other RGB devices, through OpenRGB ([`openrgb`]), since 2.6.4 through MSI Center's
//! Mystic Light ([`mystic`], in the service), and since 2.6.5 a Royal Kludge keyboard by Clokrix
//! itself ([`royal`]). The app captures the screen and drives the lights; nothing of the screen
//! leaves the PC, and it is kept only as one colour. The keyboards and mice Windows lists that none
//! of these reaches are named too ([`unlit`]).
//!
//! What may be written (docs/control-safety.md, "Lighting through OpenRGB"): only devices the
//! owner picks, only in their "Direct" mode (colours sent, nothing saved to the device), at most
//! 30 times a second, and devices on the memory bus (SMBus/I2C, shared with Clokrix's own
//! readings) at most 5 times a second. Each device's mode is noted before the first colour and put
//! back when lighting stops, Clokrix closes, or at the next start after a crash.

pub mod colour;
pub mod mystic;
pub mod openrgb;
pub mod others;
pub mod royal;
pub mod setup;

use std::collections::BTreeMap;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use ts_rs::TS;

use colour::{Balance, LightSpeed, NoColour, Rgb8};
use openrgb::Controller;

/// How lighting is set (`lighting.json` in the app's folder).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase", default)]
#[ts(export)]
pub struct LightingSettings {
    pub on: bool,
    /// The monitor followed (0: the primary).
    pub monitor: u32,
    /// The devices picked, by [`device_id`]; none until the owner picks.
    pub devices: Vec<String>,
    pub speed: LightSpeed,
    /// 10 to 100: the lights at their brightest.
    pub brightness: u8,
    pub no_colour: NoColour,
    /// Each light's colour balance, by its id, where it is not even (2.6.5).
    pub balance: BTreeMap<String, Balance>,
}

impl Default for LightingSettings {
    fn default() -> Self {
        Self {
            on: false,
            monitor: 0,
            devices: Vec::new(),
            speed: LightSpeed::Auto,
            brightness: 100,
            no_colour: NoColour::White,
            balance: BTreeMap::new(),
        }
    }
}

impl LightingSettings {
    /// Within its bounds, whatever the file or the window said.
    pub fn clamped(mut self) -> Self {
        self.brightness = self.brightness.clamp(10, 100);
        self.monitor = self.monitor.min(15);
        self.devices.truncate(256);
        self.balance = std::mem::take(&mut self.balance)
            .into_iter()
            .map(|(id, b)| (id, b.clamped()))
            .filter(|(id, b)| id.len() <= 256 && *b != Balance::default())
            .take(256)
            .collect();
        self
    }

    /// The colour light `id` is sent when the screen's is `c`: with its balance.
    pub fn balanced(&self, id: &str, c: Rgb8) -> Rgb8 {
        self.balance.get(id).map_or(c, |b| b.apply(c))
    }
}

/// A device's mode before Clokrix chose Direct, to put back.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SavedMode {
    /// [`device_id`].
    pub device: String,
    pub mode: i32,
    pub name: String,
    /// The mode's data as the server gave it, in hex, under protocol `version`.
    pub raw: String,
    pub version: u32,
}

/// What OpenRGB is to Clokrix now.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum LightLink {
    /// Lighting is off.
    #[default]
    Off,
    /// OpenRGB does not answer: not running, or its SDK server is off.
    NotRunning,
    Connected,
    /// OpenRGB is not on this PC (2.6.1): the app can set it up.
    Missing,
    /// The app sets OpenRGB up now ([`LightingStatus::setup`] says which step).
    SettingUp,
    /// OpenRGB is starting: its service, or the program the app started.
    Starting,
}

/// A step of OpenRGB's set-up (2.6.1).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum SetupStep {
    Downloading,
    Installing,
}

/// A device as the Lighting view lists it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LightDevice {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub leds: u32,
    /// It has a Direct mode; without one it is not driven.
    pub direct: bool,
    /// On the memory bus: colours at most 5 times a second.
    pub slow: bool,
    pub picked: bool,
    /// Its headers for fans or strips, whose LED count is the owner's to set (2.6.3; at 0, none
    /// of their LEDs takes a colour): names and counts only.
    pub zones: Vec<LightZone>,
    /// What drives it, when not OpenRGB: "MSI Center" (2.6.4, [`mystic`]).
    pub through: Option<String>,
    /// Why it cannot follow the screen, in words, where its route says (2.6.4: MSI Center's
    /// lights, [`mystic::why_not`]).
    pub note: Option<String>,
}

/// A zone whose LED count is the owner's to set: a board's header for fans or a strip (2.6.3).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LightZone {
    pub name: String,
    pub leds: u32,
    pub min: u32,
    pub max: u32,
}

/// The owner's Set (2.6.3): zone `zone` of device `device` (its [`device_id`]) given `leds` LEDs,
/// within the zone's bounds.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ZoneSize {
    pub device: String,
    pub zone: String,
    pub leds: u32,
}

/// What the Lighting view shows.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LightingStatus {
    pub link: LightLink,
    pub devices: Vec<LightDevice>,
    /// The colour shown now.
    pub colour: Option<Rgb8>,
    /// How the screen is taken ("Desktop Duplication", "GDI", or "with the phone's screen
    /// session").
    pub capture: Option<String>,
    /// Why the lights hold their colour now, if they do.
    pub held: Option<String>,
    /// OpenRGB's set-up step now, with [`LightLink::SettingUp`].
    pub setup: Option<SetupStep>,
    /// The OpenRGB version the app sets up, where it can (Windows).
    pub offer: Option<String>,
    /// Other lighting programs running, which take the lights back (2.6.2).
    pub others: Vec<others::OtherLighting>,
    /// MSI Center's Mystic Light, through Clokrix's service (2.6.4).
    pub mystic: mystic::MysticStatus,
    /// MSI Center's Mystic Light runs on this PC (2.6.4: the view offers to drive through it).
    pub msi_center: bool,
    /// OpenRGB lists an MSI device (2.6.4: likewise).
    pub msi_device: bool,
    /// Keyboards and mice Windows lists that nothing here lights (2.6.5).
    pub unlit: Vec<UnlitDevice>,
}

/// A keyboard or mouse Windows lists that no route reaches (2.6.5): named, with its ids, so the
/// owner knows it was seen and what would be needed to light it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct UnlitDevice {
    pub name: String,
    /// "Keyboard", "Mouse", or "Keyboard and mouse".
    pub kind: String,
    /// Vendor and product, "VVVV:PPPP" in hex, where Windows gives them.
    pub ids: Option<String>,
}

/// The vendor and product ids in where OpenRGB says a device is ("HID: \\?\hid#vid_1532&pid_009c
/// ..."), as [`crate::devices::ids_text`] writes them.
pub fn location_ids(location: &str) -> Option<String> {
    crate::devices::vid_pid(&[location.to_owned()]).map(crate::devices::ids_text)
}

/// The connected keyboards and mice among `windows` (the Devices tab's list) whose ids are not in
/// `reached`, the ids of every device a route lights. A device paired to a receiver counts by the
/// receiver's ids.
pub fn unlit(
    windows: &[crate::devices::DeviceInfo],
    reached: &std::collections::HashSet<String>,
) -> Vec<UnlitDevice> {
    use crate::devices::DeviceKind as K;
    windows
        .iter()
        .filter(|d| d.connected)
        .filter_map(|d| {
            let kind = match d.kind {
                K::Keyboard => "Keyboard",
                K::Mouse => "Mouse",
                K::Input => "Keyboard and mouse",
                _ => return None,
            };
            let ids = d.ids.clone().or_else(|| {
                let p = d.parent.as_ref()?;
                windows.iter().find(|w| &w.id == p)?.ids.clone()
            });
            if ids.as_ref().is_some_and(|i| reached.contains(i)) {
                return None;
            }
            Some(UnlitDevice {
                name: d.name.clone(),
                kind: kind.to_owned(),
                ids,
            })
        })
        .collect()
}

/// A device's lasting name: a hash of its name, maker and where it is, so the same device keeps
/// its choice when OpenRGB numbers its devices anew, and where it is (which can hold a serial
/// number) is never kept.
pub fn device_id(c: &Controller) -> String {
    let d = Sha256::digest(format!(
        "clokrix-light-1:{}\0{}\0{}",
        c.name, c.vendor, c.location
    ));
    d[..8].iter().map(|b| format!("{b:02x}")).collect()
}

/// On the memory bus (OpenRGB names it "I2C: ..."): memory modules, many boards and some cards.
pub fn on_memory_bus(c: &Controller) -> bool {
    c.location
        .get(..3)
        .is_some_and(|l| l.eq_ignore_ascii_case("i2c"))
}

/// An MSI device, as OpenRGB names it (2.6.4).
pub fn is_msi(c: &Controller) -> bool {
    c.vendor.trim().eq_ignore_ascii_case("msi")
        || c.name
            .get(..4)
            .is_some_and(|n| n.eq_ignore_ascii_case("msi "))
}

/// An MSI motherboard in OpenRGB, which MSI Center drives instead while it answers (2.6.4): the
/// two would fight for its controller.
pub fn is_msi_board(c: &Controller) -> bool {
    c.kind == 0 && is_msi(c)
}

/// How often a device takes a colour at most.
pub fn interval(c: &Controller) -> Duration {
    if on_memory_bus(c) {
        Duration::from_millis(200)
    } else {
        Duration::from_millis(33)
    }
}

/// OpenRGB's kinds of device, in words.
pub fn kind_name(kind: i32) -> &'static str {
    match kind {
        0 => "Motherboard",
        1 => "Memory",
        2 => "Graphics card",
        3 => "Cooler",
        4 => "LED strip",
        5 => "Keyboard",
        6 => "Mouse",
        7 => "Mouse mat",
        8 => "Headset",
        9 => "Headset stand",
        10 => "Gamepad",
        11 => "Light",
        12 => "Speaker",
        15 => "Case",
        16 => "Microphone",
        18 => "Keypad",
        _ => "Device",
    }
}

pub fn info(c: &Controller, picked: &[String]) -> LightDevice {
    let id = device_id(c);
    LightDevice {
        picked: picked.contains(&id),
        id,
        name: c.name.clone(),
        kind: kind_name(c.kind).to_owned(),
        leds: c.leds as u32,
        direct: c.direct_mode().is_some(),
        slow: on_memory_bus(c),
        zones: c
            .zones
            .iter()
            .filter(|z| z.min < z.max)
            .map(|z| LightZone {
                name: z.name.clone(),
                leds: z.count,
                min: z.min,
                max: z.max,
            })
            .collect(),
        through: None,
        note: None,
    }
}

/// `c`'s mode now, to put back later.
pub fn saved_mode(c: &Controller, version: u32) -> Option<SavedMode> {
    let i = usize::try_from(c.active_mode).ok()?;
    let m = c.modes.get(i)?;
    Some(SavedMode {
        device: device_id(c),
        mode: c.active_mode,
        name: m.name.clone(),
        raw: m.raw.iter().map(|b| format!("{b:02x}")).collect(),
        version,
    })
}

/// The mode to put `c` back in, from what was saved: as saved when the protocol is the same,
/// else the mode of that name as `c` describes it now. Never Direct: that is Clokrix's own.
pub fn restore_mode(c: &Controller, saved: &SavedMode, version: u32) -> Option<(i32, Vec<u8>)> {
    if saved.name.eq_ignore_ascii_case("direct") {
        return None;
    }
    if saved.version == version {
        let raw = (0..saved.raw.len() / 2)
            .map(|i| u8::from_str_radix(saved.raw.get(i * 2..i * 2 + 2)?, 16).ok())
            .collect::<Option<Vec<u8>>>()?;
        if c.modes.get(usize::try_from(saved.mode).ok()?)?.name == saved.name {
            return Some((saved.mode, raw));
        }
    }
    let i = c.modes.iter().position(|m| m.name == saved.name)?;
    Some((i as i32, c.modes[i].raw.clone()))
}

/// The settings as the picker takes them.
pub fn pick_settings(s: &LightingSettings, game: bool, accent: Rgb8) -> colour::PickSettings {
    colour::PickSettings {
        seconds: s.speed.seconds(game),
        brightness: f32::from(s.brightness.clamp(10, 100)) / 100.0,
        no_colour: s.no_colour,
        accent,
    }
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use super::openrgb::{parse_controller, tests::board, tests::keyboard, VERSION};
    use super::*;

    fn device(location: &str) -> Controller {
        parse_controller(&keyboard(VERSION, 4, location), 0, VERSION).unwrap()
    }

    #[test]
    fn names_a_device_lastingly_without_keeping_where_it_is() {
        let a = device("HID: \\\\?\\hid#vid_1234&pid_5678#SERIAL123");
        let mut moved = a.clone();
        moved.index = 3;
        assert_eq!(device_id(&a), device_id(&moved));
        assert_ne!(device_id(&a), device_id(&device("HID: elsewhere")));
        assert_eq!(device_id(&a).len(), 16);
        let i = info(&a, &[device_id(&a)]);
        assert!(i.picked && i.direct && !i.slow);
        assert_eq!((i.kind.as_str(), i.leds), ("Keyboard", 4));
        assert!(i.zones.is_empty());
        let board = parse_controller(&board(VERSION), 1, VERSION).unwrap();
        assert_eq!(
            info(&board, &[]).zones,
            [LightZone {
                name: "JRAINBOW1".into(),
                leds: 0,
                min: 0,
                max: 240
            }]
        );
        // Nothing of where it is goes to the view or the settings.
        let shown = serde_json::to_string(&i).unwrap();
        assert!(!shown.contains("SERIAL") && !shown.contains("hid#"));
    }

    #[test]
    fn devices_on_the_memory_bus_take_colours_slowly() {
        let ram = device("I2C: PIIX4, address 0x58");
        assert!(on_memory_bus(&ram));
        assert_eq!(interval(&ram), Duration::from_millis(200));
        let usb = device("USB: 1-2");
        assert!(!on_memory_bus(&usb));
        assert!(interval(&usb) <= Duration::from_millis(34));
        assert!(!on_memory_bus(&device("")));
    }

    #[test]
    fn knows_an_msi_board_from_openrgb_s_names() {
        let mut b = parse_controller(&board(VERSION), 1, VERSION).unwrap();
        let k = device("USB: 1-2");
        assert!(!is_msi(&k) && !is_msi_board(&k));
        b.vendor = "MSI".into();
        assert!(is_msi(&b) && is_msi_board(&b));
        b.vendor = "Micro-Star".into();
        b.name = "MSI B650M GAMING PLUS WIFI (MS-7E24)".into();
        assert!(is_msi_board(&b));
        b.name = "MSIX Board".into();
        assert!(!is_msi(&b));
        let mut mouse = device("USB: 1-3");
        mouse.name = "MSI Clutch GM41".into();
        mouse.kind = 6;
        assert!(is_msi(&mouse) && !is_msi_board(&mouse));
    }

    #[test]
    fn puts_a_device_back_in_the_mode_it_was_in() {
        let k = device("USB: 1-2");
        let saved = saved_mode(&k, VERSION).unwrap();
        assert_eq!((saved.mode, saved.name.as_str()), (0, "Static"));
        assert_eq!(
            restore_mode(&k, &saved, VERSION),
            Some((0, k.modes[0].raw.clone()))
        );
        // Under another protocol: the mode of that name as described now.
        let older = parse_controller(&keyboard(3, 4, "USB: 1-2"), 0, 3).unwrap();
        assert_eq!(
            restore_mode(&older, &saved, 3),
            Some((0, older.modes[0].raw.clone()))
        );
        // Never into Direct (Clokrix's own), and nothing from a damaged note.
        let mut direct = saved.clone();
        direct.name = "Direct".into();
        assert_eq!(restore_mode(&k, &direct, VERSION), None);
        let mut bad = saved.clone();
        bad.raw = "zz".into();
        bad.name = "Gone".into();
        assert_eq!(restore_mode(&k, &bad, VERSION), None);
        // A saved note round-trips through the settings file.
        let json = serde_json::to_string(&saved).unwrap();
        assert_eq!(serde_json::from_str::<SavedMode>(&json).unwrap(), saved);
    }

    #[test]
    fn names_the_keyboards_and_mice_nothing_lights() {
        use crate::devices::{Connection, DeviceInfo, DeviceKind, LinkState};
        let dev =
            |id: &str, name: &str, kind, ids: Option<&str>, parent: Option<&str>| DeviceInfo {
                id: id.into(),
                name: name.into(),
                kind,
                manufacturer: None,
                connection: Connection::Usb,
                wireless: false,
                connected: true,
                state: LinkState::Connected,
                battery: None,
                low: None,
                problem: None,
                parent: parent.map(Into::into),
                control: None,
                ids: ids.map(Into::into),
            };
        let mut gone = dev("g", "Old mouse", DeviceKind::Mouse, None, None);
        gone.connected = false;
        let windows = vec![
            // The owner's: the RK61 (before Clokrix drove it) and the Razer receiver OpenRGB has.
            dev("k", "RK61", DeviceKind::Keyboard, Some("258A:004A"), None),
            dev(
                "m",
                "Razer DeathAdder V2 X HyperSpeed",
                DeviceKind::Mouse,
                Some("1532:009C"),
                None,
            ),
            dev(
                "r",
                "Receiver",
                DeviceKind::Receiver,
                Some("046D:C52B"),
                None,
            ),
            dev("p", "MX Master 3", DeviceKind::Mouse, None, Some("r")),
            dev("h", "Headset", DeviceKind::Headset, Some("1038:12AD"), None),
            gone,
        ];
        let reached = location_ids("HID: \\\\?\\hid#vid_1532&pid_009c&mi_02&col03#8&1")
            .into_iter()
            .collect();
        assert_eq!(
            unlit(&windows, &reached),
            [
                UnlitDevice {
                    name: "RK61".into(),
                    kind: "Keyboard".into(),
                    ids: Some("258A:004A".into()),
                },
                UnlitDevice {
                    name: "MX Master 3".into(),
                    kind: "Mouse".into(),
                    ids: Some("046D:C52B".into()),
                },
            ]
        );
        let all: HashSet<String> = ["258A:004A", "046D:C52B", "1532:009C"]
            .map(String::from)
            .into();
        assert!(unlit(&windows, &all).is_empty());
        assert_eq!(location_ids("I2C: PIIX4 #0 0x58"), None);
    }

    #[test]
    fn settings_stay_within_bounds() {
        let s: LightingSettings =
            serde_json::from_str(r#"{"on":true,"brightness":0,"monitor":99}"#).unwrap();
        let s = s.clamped();
        assert!(s.on);
        assert_eq!(
            (s.brightness, s.monitor, s.speed),
            (10, 15, LightSpeed::Auto)
        );
        let p = pick_settings(&LightingSettings::default(), true, Rgb8::default());
        assert_eq!((p.seconds, p.brightness), (0.1, 1.0));
    }

    #[test]
    fn each_light_takes_the_colour_with_its_own_balance() {
        let white = Rgb8 {
            r: 200,
            g: 200,
            b: 200,
        };
        // Saved before 2.6.5: no balance, every light even.
        let s: LightingSettings = serde_json::from_str(r#"{"on":true}"#).unwrap();
        assert!(s.balance.is_empty());
        assert_eq!(s.balanced("mystic:MSI_MB:0", white), white);
        // Two lights whose white is too blue, and one whose balance is even (dropped), or
        // beyond 100 (held to 100).
        let s: LightingSettings = serde_json::from_str(
            r#"{"balance":{
                "mystic:MSI_MB:0":{"r":100,"g":90,"b":70},
                "mystic:MSI_MB:1":{"r":100,"g":100,"b":100},
                "mystic:MSI_MB:2":{"r":250,"g":100,"b":0}
            }}"#,
        )
        .unwrap();
        let s = s.clamped();
        assert_eq!(
            s.balance.keys().collect::<Vec<_>>(),
            ["mystic:MSI_MB:0", "mystic:MSI_MB:2"]
        );
        assert_eq!(
            s.balanced("mystic:MSI_MB:0", white),
            Rgb8 {
                r: 200,
                g: 180,
                b: 140
            }
        );
        assert_eq!(
            s.balanced("mystic:MSI_MB:2", white),
            Rgb8 {
                r: 200,
                g: 200,
                b: 0
            }
        );
        assert_eq!(s.balanced("mystic:MSI_MB:1", white), white);
        // Rounded to the nearest, never past 255.
        let b = Balance { r: 50, g: 1, b: 99 };
        assert_eq!(
            b.apply(Rgb8 {
                r: 255,
                g: 255,
                b: 255
            }),
            Rgb8 {
                r: 128,
                g: 3,
                b: 252
            }
        );
    }
}
