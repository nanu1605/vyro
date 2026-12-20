//! Windows settings changed from Clokrix (3.0; the owner, 2026-12-20: "clokrix should be able to
//! do everything, so a user should not go into the Settings app, Everything should be available
//! in clokrix").
//!
//! A change is a [`Setting`]: what to set, and to what. On Windows, `win::apply` writes it with a
//! documented call, Windows' own command, or the value Windows Settings itself writes, then reads
//! it back and returns what Windows holds after; `win::read` gives what it holds now, as the same
//! kind of [`Setting`]. The app keeps each change in its [`log::Log`] with the setting as it was,
//! so Undo is the same write with the old value. The few that need administrator rights
//! ([`Setting::needs_admin`]) go through the service, which takes no other kind. Which call each
//! uses, and how it is tested, is in `docs/control-safety.md`.

pub mod battery;
pub mod gpu_pref;
pub mod log;
pub mod power;
pub mod restarts;
pub mod storage;
pub mod words;

#[cfg(windows)]
pub mod win;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

pub use power::{Button, ButtonAction, PowerMode, PowerSource, Timeout};

/// Which graphics card a program uses (Windows Settings → System → Display → Graphics).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum GpuChoice {
    /// Windows decides (no preference stored).
    #[default]
    Auto,
    /// The power-saving card, usually the one built into the processor.
    Saving,
    /// The high-performance card.
    Performance,
}

/// The DNS servers an adapter asks.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[ts(export)]
pub enum DnsChoice {
    /// From the network (DHCP), as Windows does by default.
    Automatic,
    /// 1.1.1.1 and 1.0.0.1.
    Cloudflare,
    /// 8.8.8.8 and 8.8.4.4.
    Google,
    /// Up to two IPv4 or IPv6 addresses of your own.
    Custom { servers: Vec<String> },
}

impl DnsChoice {
    /// The servers to set, in order; empty for Automatic.
    pub fn servers(&self) -> Vec<String> {
        match self {
            DnsChoice::Automatic => Vec::new(),
            DnsChoice::Cloudflare => vec!["1.1.1.1".into(), "1.0.0.1".into()],
            DnsChoice::Google => vec!["8.8.8.8".into(), "8.8.4.4".into()],
            DnsChoice::Custom { servers } => servers.clone(),
        }
    }

    /// The choice that sets exactly `servers` (what an adapter was found with).
    pub fn of(servers: &[String]) -> DnsChoice {
        let is = |c: DnsChoice| c.servers() == servers;
        if servers.is_empty() {
            DnsChoice::Automatic
        } else if is(DnsChoice::Cloudflare) {
            DnsChoice::Cloudflare
        } else if is(DnsChoice::Google) {
            DnsChoice::Google
        } else {
            DnsChoice::Custom {
                servers: servers.to_vec(),
            }
        }
    }

    /// Refuses anything but one or two IP addresses for Custom.
    pub fn check(&self) -> Result<(), ControlError> {
        if let DnsChoice::Custom { servers } = self {
            if servers.is_empty() || servers.len() > 2 {
                return Err(ControlError::Refused("one or two DNS servers".into()));
            }
            for s in servers {
                if s.trim().parse::<std::net::IpAddr>().is_err() {
                    return Err(ControlError::Refused(format!("{s} is not an IP address")));
                }
            }
        }
        Ok(())
    }
}

/// A radio Windows can turn on and off.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum RadioKind {
    Wifi,
    Bluetooth,
}

/// Windows' own gaming settings, as the Gaming tab shows them.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct WindowsGaming {
    pub game_mode: bool,
    /// Hardware-accelerated GPU scheduling; `None` where no graphics card here supports it.
    pub scheduling: Option<Scheduling>,
    /// Optimisations for windowed games, for every program unless it has its own.
    pub windowed: bool,
    /// Variable refresh rate, for every program unless it has its own.
    pub vrr: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Scheduling {
    /// As set: what Windows uses from the next restart.
    pub on: bool,
    /// What Windows uses now.
    pub active: bool,
}

/// A speaker or microphone Windows has on, with its volume.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SoundDevice {
    /// Core Audio's endpoint id.
    pub id: String,
    pub name: String,
    pub output: bool,
    /// Windows' default for its kind.
    pub default: bool,
    pub volume: u8,
    pub muted: bool,
}

/// A radio and whether it is on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct RadioState {
    pub radio: RadioKind,
    pub on: bool,
    /// Off by a switch on the PC, or Airplane mode: Windows will not turn it on from here.
    pub held: bool,
}

/// A resolution and refresh rate.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct DisplayMode {
    pub width: u32,
    pub height: u32,
    pub hz: u32,
}

/// What can be changed on one display.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct DisplayControls {
    /// `\\.\DISPLAY1`.
    pub display: String,
    pub main: bool,
    pub mode: DisplayMode,
    /// The modes the display and its card offer, largest first.
    pub modes: Vec<DisplayMode>,
    /// HDR on or off; `None` where the display has none.
    pub hdr: Option<bool>,
    /// Brightness; `None` where it cannot be set from here (no DDC/CI, not a laptop's screen).
    pub brightness: Option<u8>,
}

/// The modes as offered: one per resolution and refresh rate, largest first.
pub fn tidy_modes(mut modes: Vec<DisplayMode>) -> Vec<DisplayMode> {
    modes.retain(|m| m.width >= 640 && m.height >= 480 && m.hz > 0);
    modes.sort_by(|a, b| b.cmp(a));
    modes.dedup();
    modes
}

/// A Wi-Fi network in range.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct WifiNetwork {
    /// Its name; empty for a hidden one.
    pub ssid: String,
    /// The saved profile it connects with, if Windows has one.
    pub profile: Option<String>,
    /// Signal 0–100.
    pub signal: u8,
    pub secure: bool,
    pub connected: bool,
}

/// A network adapter and the DNS servers it asks.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct DnsAdapter {
    /// Its GUID.
    pub adapter: String,
    pub name: String,
    pub dns: DnsChoice,
}

/// Wi-Fi networks as offered: one line per name, the strongest, connected and saved first.
pub fn tidy_networks(mut list: Vec<WifiNetwork>) -> Vec<WifiNetwork> {
    list.retain(|n| !n.ssid.is_empty());
    list.sort_by(|a, b| {
        (b.connected, b.profile.is_some(), b.signal).cmp(&(
            a.connected,
            a.profile.is_some(),
            a.signal,
        ))
    });
    let mut seen = std::collections::HashSet::new();
    list.retain(|n| seen.insert(n.ssid.clone()));
    list
}

/// What can be cleared on this PC, as the Storage tab shows it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Cleanup {
    /// The Recycle Bin on every drive; `None` where Windows would not say.
    pub recycle: Option<storage::Tally>,
    /// Your temporary files a week old or more.
    pub temp: storage::Tally,
    /// Windows' own temporary files a week old or more; `None` until the service has looked.
    pub windows_temp: Option<storage::Tally>,
}

/// One Windows setting, and the value to give it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[ts(export)]
pub enum Setting {
    /// Windows 11's power mode: Best power efficiency, Balanced or Best performance.
    PowerMode {
        mode: PowerMode,
    },
    /// The active power plan, by its GUID.
    PowerPlan {
        plan: String,
    },
    /// Minutes until the screen turns off, or the PC sleeps, plugged in or on battery; 0 is never.
    PowerTimeout {
        what: Timeout,
        on: PowerSource,
        minutes: u32,
    },
    /// What closing the lid, or pressing the power button, does.
    PowerButton {
        button: Button,
        on: PowerSource,
        action: ButtonAction,
    },
    /// Game Mode (Windows Settings → Gaming).
    GameMode {
        on: bool,
    },
    /// Hardware-accelerated GPU scheduling; Windows uses it from the next restart.
    GpuScheduling {
        on: bool,
    },
    /// One program's graphics settings: its card, and where it differs from the defaults, its
    /// optimisations for windowed games and variable refresh rate (`None`: the default).
    GameGraphics {
        exe: String,
        gpu: GpuChoice,
        windowed: Option<bool>,
        vrr: Option<bool>,
    },
    /// The defaults for every program: optimisations for windowed games, variable refresh rate.
    GraphicsDefaults {
        windowed: bool,
        vrr: bool,
    },
    /// A display's resolution and refresh rate, by its device name (`\\.\DISPLAY1`).
    DisplayMode {
        display: String,
        width: u32,
        height: u32,
        hz: u32,
    },
    /// HDR on a display that has it.
    Hdr {
        display: String,
        on: bool,
    },
    /// A display's brightness, 0–100: a laptop's screen, or a monitor over DDC/CI.
    Brightness {
        display: String,
        percent: u8,
    },
    /// The main display (where the taskbar's clock and new windows go).
    MainDisplay {
        display: String,
    },
    /// An adapter's DNS servers, by the adapter's GUID.
    Dns {
        adapter: String,
        dns: DnsChoice,
    },
    /// A program that starts when you sign in, by the id the startup list gives it.
    StartupApp {
        id: String,
        on: bool,
    },
    /// A speaker's or microphone's volume, 0–100, by its endpoint id.
    Volume {
        device: String,
        percent: u8,
    },
    Mute {
        device: String,
        on: bool,
    },
    Radio {
        radio: RadioKind,
        on: bool,
    },
}

impl Setting {
    /// Changes Windows takes only from an administrator: done by the service.
    pub fn needs_admin(&self) -> bool {
        match self {
            Setting::GpuScheduling { .. } | Setting::Dns { .. } => true,
            // Entries for every user live in the machine's own keys.
            Setting::StartupApp { id, .. } => startup_for_all(id),
            _ => false,
        }
    }

    /// The same setting (what it applies to) without the value, for comparing two of them.
    pub fn key(&self) -> String {
        match self {
            Setting::PowerMode { .. } => "powerMode".into(),
            Setting::PowerPlan { .. } => "powerPlan".into(),
            Setting::PowerTimeout { what, on, .. } => format!("powerTimeout:{what:?}:{on:?}"),
            Setting::PowerButton { button, on, .. } => format!("powerButton:{button:?}:{on:?}"),
            Setting::GameMode { .. } => "gameMode".into(),
            Setting::GpuScheduling { .. } => "gpuScheduling".into(),
            Setting::GameGraphics { exe, .. } => format!("gameGraphics:{}", exe.to_lowercase()),
            Setting::GraphicsDefaults { .. } => "graphicsDefaults".into(),
            Setting::DisplayMode { display, .. } => format!("displayMode:{display}"),
            Setting::Hdr { display, .. } => format!("hdr:{display}"),
            Setting::Brightness { display, .. } => format!("brightness:{display}"),
            Setting::MainDisplay { .. } => "mainDisplay".into(),
            Setting::Dns { adapter, .. } => format!("dns:{adapter}"),
            Setting::StartupApp { id, .. } => format!("startup:{id}"),
            Setting::Volume { device, .. } => format!("volume:{device}"),
            Setting::Mute { device, .. } => format!("mute:{device}"),
            Setting::Radio { radio, .. } => format!("radio:{radio:?}"),
        }
    }

    /// Refuses values out of range before anything is written.
    pub fn check(&self) -> Result<(), ControlError> {
        let refuse = |why: &str| Err(ControlError::Refused(why.into()));
        match self {
            Setting::PowerTimeout { minutes, .. } if *minutes > power::MAX_MINUTES => {
                refuse("at most 5 hours")
            }
            Setting::PowerPlan { plan } if !is_guid(plan) => refuse("not a power plan"),
            Setting::Dns { adapter, dns } => {
                if !is_guid(adapter) {
                    return refuse("not a network adapter");
                }
                dns.check()
            }
            Setting::Brightness { percent, .. } | Setting::Volume { percent, .. }
                if *percent > 100 =>
            {
                refuse("0 to 100")
            }
            Setting::DisplayMode {
                width, height, hz, ..
            } if *width < 640 || *height < 480 || *hz == 0 || *hz > 1000 => {
                refuse("not a display mode")
            }
            Setting::GameGraphics { exe, .. } if !is_exe_path(exe) => {
                refuse("not a program's full path")
            }
            Setting::StartupApp { id, .. } if !startup::valid_id(id) => {
                refuse("not a startup entry")
            }
            _ => Ok(()),
        }
    }
}

/// `{xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx}`, braces optional.
pub fn is_guid(s: &str) -> bool {
    let s = s
        .strip_prefix('{')
        .and_then(|s| s.strip_suffix('}'))
        .unwrap_or(s);
    let parts: Vec<&str> = s.split('-').collect();
    parts.len() == 5
        && parts
            .iter()
            .zip([8, 4, 4, 4, 12])
            .all(|(p, n)| p.len() == n && p.bytes().all(|b| b.is_ascii_hexdigit()))
}

/// A full path to an `.exe` (`C:\…\game.exe`), as Windows Settings stores programs by.
pub fn is_exe_path(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() > 7
        && b[0].is_ascii_alphabetic()
        && &s[1..3] == ":\\"
        && s.to_ascii_lowercase().ends_with(".exe")
        && !s.contains(['\0', '\n', ';', '"'])
}

/// Whether a startup entry's id names one for every user (a machine key or the common folder).
pub fn startup_for_all(id: &str) -> bool {
    id.starts_with("hklm") || id.starts_with("common")
}

pub mod startup {
    //! Startup entries' ids and the value Task Manager writes to turn one on or off.

    /// Where an entry is listed: `hkcu-run`, `hklm-run`, `hklm-run32`, `user-folder`,
    /// `common-folder`; then `:` and its name.
    pub const PLACES: [&str; 5] = [
        "hkcu-run",
        "hklm-run",
        "hklm-run32",
        "user-folder",
        "common-folder",
    ];

    /// `place:name`, the name non-empty and without path separators.
    pub fn valid_id(id: &str) -> bool {
        id.split_once(':').is_some_and(|(place, name)| {
            PLACES.contains(&place) && !name.is_empty() && !name.contains(['\\', '/', '\0'])
        })
    }

    /// The `StartupApproved` value Task Manager writes: 12 bytes, the first 2 (on) or 3 (off),
    /// then, when off, the time it was turned off (a FILETIME, little-endian).
    pub fn approved_value(on: bool, filetime: u64) -> [u8; 12] {
        let mut v = [0u8; 12];
        v[0] = if on { 2 } else { 3 };
        if !on {
            v[4..].copy_from_slice(&filetime.to_le_bytes());
        }
        v
    }
}

/// Why a change was not made.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", content = "detail", rename_all = "camelCase")]
#[ts(export)]
pub enum ControlError {
    /// The value was refused before anything was written.
    Refused(String),
    /// Windows refused the write, or it failed.
    Failed(String),
    /// The write went through but Windows reads back something else.
    NotKept(String),
    /// This PC has no such thing (no battery, no HDR, no DDC/CI).
    NotHere(String),
    /// Only through Windows Settings (the page to open).
    OnlyInSettings(String),
}

impl std::fmt::Display for ControlError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ControlError::Refused(s) => write!(f, "refused: {s}"),
            ControlError::Failed(s) => write!(f, "failed: {s}"),
            ControlError::NotKept(s) => write!(f, "Windows did not keep it: {s}"),
            ControlError::NotHere(s) => write!(f, "not on this PC: {s}"),
            ControlError::OnlyInSettings(s) => write!(f, "only in Windows Settings ({s})"),
        }
    }
}

impl std::error::Error for ControlError {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn guids_and_paths() {
        assert!(is_guid("381b4222-f694-41f0-9685-ff5bb260df2e"));
        assert!(is_guid("{381B4222-F694-41F0-9685-FF5BB260DF2E}"));
        assert!(!is_guid("381b4222-f694-41f0-9685"));
        assert!(!is_guid("381b4222-f694-41f0-9685-ff5bb260df2g"));
        assert!(is_exe_path(
            r"C:\Games\Cyberpunk 2077\bin\x64\Cyberpunk2077.exe"
        ));
        assert!(!is_exe_path("Cyberpunk2077.exe"));
        assert!(!is_exe_path(r"C:\Games\a.exe;GpuPreference=2"));
        assert!(!is_exe_path(r"C:\Games\notes.txt"));
    }

    #[test]
    fn dns_choices() {
        assert_eq!(DnsChoice::of(&[]), DnsChoice::Automatic);
        assert_eq!(
            DnsChoice::of(&DnsChoice::Cloudflare.servers()),
            DnsChoice::Cloudflare
        );
        assert_eq!(
            DnsChoice::of(&["8.8.8.8".into(), "8.8.4.4".into()]),
            DnsChoice::Google
        );
        // The same servers in another order are the person's own.
        assert!(matches!(
            DnsChoice::of(&["8.8.4.4".into(), "8.8.8.8".into()]),
            DnsChoice::Custom { .. }
        ));
        let custom = |s: &[&str]| DnsChoice::Custom {
            servers: s.iter().map(|s| s.to_string()).collect(),
        };
        assert!(custom(&["9.9.9.9"]).check().is_ok());
        assert!(custom(&["2606:4700:4700::1111", "1.1.1.1"]).check().is_ok());
        assert!(custom(&[]).check().is_err());
        assert!(custom(&["1.1.1.1", "8.8.8.8", "9.9.9.9"]).check().is_err());
        assert!(custom(&["dns.example"]).check().is_err());
    }

    #[test]
    fn admin_only_where_windows_asks() {
        assert!(Setting::GpuScheduling { on: true }.needs_admin());
        assert!(Setting::Dns {
            adapter: "x".into(),
            dns: DnsChoice::Automatic
        }
        .needs_admin());
        assert!(Setting::StartupApp {
            id: "hklm-run:Steam".into(),
            on: false
        }
        .needs_admin());
        assert!(Setting::StartupApp {
            id: "common-folder:Tool.lnk".into(),
            on: false
        }
        .needs_admin());
        assert!(!Setting::StartupApp {
            id: "hkcu-run:Discord".into(),
            on: false
        }
        .needs_admin());
        assert!(!Setting::GameMode { on: true }.needs_admin());
        assert!(!Setting::PowerMode {
            mode: PowerMode::Performance
        }
        .needs_admin());
    }

    #[test]
    fn values_out_of_range_are_refused() {
        let t = |minutes| Setting::PowerTimeout {
            what: Timeout::Sleep,
            on: PowerSource::Ac,
            minutes,
        };
        assert!(t(0).check().is_ok());
        assert!(t(300).check().is_ok());
        assert!(t(301).check().is_err());
        assert!(Setting::Volume {
            device: "d".into(),
            percent: 101
        }
        .check()
        .is_err());
        assert!(Setting::PowerPlan {
            plan: "balanced".into()
        }
        .check()
        .is_err());
        assert!(Setting::DisplayMode {
            display: "x".into(),
            width: 320,
            height: 200,
            hz: 60
        }
        .check()
        .is_err());
        assert!(Setting::StartupApp {
            id: "hkcu-run:..\\x".into(),
            on: true
        }
        .check()
        .is_err());
        assert!(Setting::StartupApp {
            id: "run:Discord".into(),
            on: true
        }
        .check()
        .is_err());
        assert!(Setting::StartupApp {
            id: "hkcu-run:Discord".into(),
            on: true
        }
        .check()
        .is_ok());
    }

    #[test]
    fn task_managers_startup_value() {
        assert_eq!(
            startup::approved_value(true, 123),
            [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        );
        let off = startup::approved_value(false, 0x0102_0304_0506_0708);
        assert_eq!(off[0], 3);
        assert_eq!(&off[4..], &[8, 7, 6, 5, 4, 3, 2, 1]);
        // Read back the way the startup list reads it.
        assert!(!crate::sysinfo::startup::approved_enabled(Some(&off)));
        assert!(crate::sysinfo::startup::approved_enabled(Some(
            &startup::approved_value(true, 0)
        )));
    }

    #[test]
    fn modes_are_offered_once_largest_first() {
        let m = |width, height, hz| DisplayMode { width, height, hz };
        let got = tidy_modes(vec![
            m(1920, 1080, 60),
            m(2560, 1440, 144),
            m(1920, 1080, 60),
            m(320, 200, 60),
            m(2560, 1440, 60),
            m(1920, 1080, 0),
        ]);
        assert_eq!(
            got,
            vec![m(2560, 1440, 144), m(2560, 1440, 60), m(1920, 1080, 60)]
        );
    }

    #[test]
    fn networks_once_each_best_first() {
        let n = |ssid: &str, profile: bool, signal, connected| WifiNetwork {
            ssid: ssid.into(),
            profile: profile.then(|| ssid.to_owned()),
            signal,
            secure: true,
            connected,
        };
        // Windows lists a network once per profile and once without: one line each.
        let got = tidy_networks(vec![
            n("Cafe", false, 90, false),
            n("Home", false, 70, false),
            n("Home", true, 70, true),
            n("", false, 99, false),
            n("Next door", false, 95, false),
        ]);
        let names: Vec<_> = got.iter().map(|n| (n.ssid.as_str(), n.connected)).collect();
        assert_eq!(
            names,
            vec![("Home", true), ("Next door", false), ("Cafe", false)]
        );
    }

    #[test]
    fn keys_ignore_the_value() {
        let a = Setting::Volume {
            device: "spk".into(),
            percent: 10,
        };
        let b = Setting::Volume {
            device: "spk".into(),
            percent: 90,
        };
        assert_eq!(a.key(), b.key());
        let g = |exe: &str| Setting::GameGraphics {
            exe: exe.into(),
            gpu: GpuChoice::Auto,
            windowed: None,
            vrr: None,
        };
        assert_eq!(g(r"C:\G\A.exe").key(), g(r"c:\g\a.EXE").key());
    }
}
