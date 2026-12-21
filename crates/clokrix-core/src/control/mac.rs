//! A Mac's settings from Clokrix (3.2; the owner, 2026-12-21: "add macOS settings to
//! Clokrix"). As on Windows, a change is read as it was, written, and read back. How each is
//! made (`docs/control-safety.md`):
//! - Apple's documented calls where there is one: CoreAudio for sound, CoreGraphics for
//!   displays, CoreWLAN for Wi-Fi, `launchctl` for your launch agents.
//! - macOS's password window for what only an administrator changes: energy (`pmset`) and DNS
//!   (`networksetup`), with fixed commands and checked values.
//! - System Events and Finder for Light or Dark, login items and the Trash; macOS asks once
//!   before Clokrix controls each.
//! - Otherwise System Settings' own page (Bluetooth, brightness, Night Shift): no public way.

use clokrix_mac::admin::{ScriptError, Tool};
use clokrix_mac::prefs::{Look, Source};
use clokrix_mac::sys::{audio, displays, settings};

use super::{
    mac_display, mac_modes, restarts::Restart, ControlError, DisplayControls, DnsAdapter,
    DnsChoice, MacAgent, MacAppearance, MacEnergy, MacEnergySource, MacLoginItem, MacLook,
    MacStartup, MacUpdate, PowerSource, RadioKind, RadioState, Setting, SoundDevice,
};

/// System Settings' pages Clokrix opens for what only System Settings changes.
pub const BLUETOOTH_PAGE: &str = "x-apple.systempreferences:com.apple.preferences.Bluetooth";
pub const DISPLAYS_PAGE: &str = "x-apple.systempreferences:com.apple.preference.displays";
pub const AUTOMATION_PAGE: &str =
    "x-apple.systempreferences:com.apple.preference.security?Privacy_Automation";

fn source(on: PowerSource) -> Source {
    match on {
        PowerSource::Ac => Source::Ac,
        PowerSource::Dc => Source::Battery,
    }
}

fn script_error(e: ScriptError) -> ControlError {
    match e {
        ScriptError::Cancelled => {
            ControlError::Refused("you cancelled macOS's password window".into())
        }
        ScriptError::NotAllowed => ControlError::NotAllowed(AUTOMATION_PAGE.into()),
        ScriptError::Other(s) => ControlError::Failed(s),
    }
}

fn failed(e: impl std::fmt::Display) -> ControlError {
    ControlError::Failed(e.to_string())
}

fn display_id(d: &str) -> Result<u32, ControlError> {
    mac_display(d).ok_or_else(|| ControlError::Refused("not a display".into()))
}

/// What macOS holds now for the setting `like` names (its value is ignored).
pub fn read(like: &Setting) -> Result<Setting, ControlError> {
    use Setting as S;
    let not_here = |what: &str| ControlError::NotHere(what.into());
    Ok(match like {
        S::MacEnergy { what, on, .. } => S::MacEnergy {
            what: *what,
            on: *on,
            value: settings::pmset()
                .number(source(*on), what.key())
                .ok_or_else(|| not_here("such an energy setting"))?,
        },
        S::Appearance { .. } => S::Appearance {
            dark: matches!(settings::look(), Look::Dark | Look::Auto { dark: true }),
        },
        S::LoginItem { path, .. } => S::LoginItem {
            path: path.clone(),
            on: settings::login_items()
                .map_err(script_error)?
                .iter()
                .any(|i| i.path == *path),
        },
        S::LaunchAgent { label, .. } => S::LaunchAgent {
            label: label.clone(),
            on: settings::agents()
                .iter()
                .find(|a| a.agent.label == *label)
                .ok_or_else(|| not_here("such a launch agent"))?
                .on,
        },
        S::DisplayMode { display, .. } => {
            let id = display_id(display)?;
            let d = displays::list()
                .into_iter()
                .find(|d| d.id == id)
                .ok_or_else(|| not_here("such a display"))?;
            let m = d.mode.ok_or_else(|| not_here("a mode for this display"))?;
            S::DisplayMode {
                display: display.clone(),
                width: m.width,
                height: m.height,
                hz: m.hz.round() as u32,
            }
        }
        S::MainDisplay { .. } => S::MainDisplay {
            display: displays::list()
                .iter()
                .find(|d| d.main)
                .map(|d| crate::mac::lists::display_id(d.id))
                .ok_or_else(|| not_here("a main display"))?,
        },
        S::Volume { device, .. } => S::Volume {
            device: device.clone(),
            percent: port(device)?
                .volume
                .ok_or_else(|| not_here("a volume of its own on this device"))?,
        },
        S::Mute { device, .. } => S::Mute {
            device: device.clone(),
            on: port(device)?
                .muted
                .ok_or_else(|| not_here("mute on this device"))?,
        },
        S::DefaultSound { device } => {
            let output = !device.starts_with("in:");
            S::DefaultSound {
                device: audio::ports()
                    .into_iter()
                    .find(|p| p.output == output && p.default)
                    .map(|p| p.id)
                    .ok_or_else(|| not_here("a default device"))?,
            }
        }
        S::Radio {
            radio: RadioKind::Wifi,
            ..
        } => S::Radio {
            radio: RadioKind::Wifi,
            on: settings::wifi_power().ok_or_else(|| not_here("Wi-Fi"))?,
        },
        S::Radio {
            radio: RadioKind::Bluetooth,
            ..
        } => S::Radio {
            radio: RadioKind::Bluetooth,
            on: settings::bluetooth_on().ok_or_else(|| not_here("Bluetooth"))?,
        },
        S::Dns { adapter, .. } => S::Dns {
            adapter: adapter.clone(),
            dns: DnsChoice::of(
                &settings::dns_servers(adapter)
                    .ok_or_else(|| not_here("such a network service"))?,
            ),
        },
        _ => return Err(not_here("this setting on a Mac")),
    })
}

fn port(device: &str) -> Result<audio::Port, ControlError> {
    audio::ports()
        .into_iter()
        .find(|p| p.id == device)
        .ok_or_else(|| ControlError::NotHere("this sound device now".into()))
}

const ENERGY_PROMPT: &str = "Clokrix needs an administrator's password to change this Mac's \
                             energy settings.";
const DNS_PROMPT: &str = "Clokrix needs an administrator's password to change the DNS servers.";
const FLUSH_PROMPT: &str = "Clokrix needs an administrator's password to clear the DNS cache.";

fn write(s: &Setting) -> Result<(), ControlError> {
    use Setting as S;
    match s {
        S::MacEnergy { what, on, value } => {
            // Only what this Mac has: a setting `pmset` doesn't list for the source is refused.
            if settings::pmset().number(source(*on), what.key()).is_none() {
                return Err(ControlError::NotHere("such an energy setting".into()));
            }
            let args = vec![
                source(*on).flag().to_owned(),
                what.key().to_owned(),
                value.to_string(),
            ];
            settings::as_admin(ENERGY_PROMPT, &[(Tool::Pmset, args)]).map_err(script_error)
        }
        S::Dns { adapter, dns } => {
            dns.check()?;
            if !settings::services().iter().any(|v| v.name == *adapter) {
                return Err(ControlError::Refused(
                    "not one of this Mac's network services".into(),
                ));
            }
            let mut args = vec!["-setdnsservers".to_owned(), adapter.clone()];
            let servers = dns.servers();
            if servers.is_empty() {
                args.push("Empty".into());
            } else {
                args.extend(servers.into_iter().map(|s| s.trim().to_owned()));
            }
            settings::as_admin(DNS_PROMPT, &[(Tool::Networksetup, args)]).map_err(script_error)
        }
        S::Appearance { dark } => settings::set_dark(*dark).map_err(script_error),
        S::LoginItem { path, on } => settings::set_login_item(path, *on).map_err(script_error),
        S::LaunchAgent { label, on } => {
            if !settings::agents().iter().any(|a| a.agent.label == *label) {
                return Err(ControlError::Refused(
                    "not one of your launch agents".into(),
                ));
            }
            settings::set_agent(label, *on).map_err(failed)
        }
        S::DisplayMode {
            display,
            width,
            height,
            hz,
        } => displays::set_mode(display_id(display)?, *width, *height, *hz).map_err(failed),
        S::MainDisplay { display } => displays::set_main(display_id(display)?).map_err(failed),
        S::Volume { device, percent } => audio::set_volume(device, *percent).map_err(failed),
        S::Mute { device, on } => audio::set_mute(device, *on).map_err(failed),
        S::DefaultSound { device } => audio::set_default(device).map_err(failed),
        S::Radio {
            radio: RadioKind::Wifi,
            on,
        } => settings::set_wifi_power(*on).map_err(failed),
        S::Radio {
            radio: RadioKind::Bluetooth,
            ..
        } => Err(ControlError::OnlyInSettings(BLUETOOTH_PAGE.into())),
        S::Brightness { .. } | S::Hdr { .. } => {
            Err(ControlError::OnlyInSettings(DISPLAYS_PAGE.into()))
        }
        _ => Err(ControlError::NotHere("this setting on a Mac".into())),
    }
}

/// Whether macOS holds `want`: the same, or within a point of volume.
fn holds(want: &Setting, now: &Setting) -> bool {
    match (want, now) {
        (Setting::Volume { percent: a, .. }, Setting::Volume { percent: b, .. }) => {
            a.abs_diff(*b) <= 1
        }
        _ => want == now,
    }
}

pub fn apply(s: &Setting) -> Result<Setting, ControlError> {
    s.check()?;
    write(s)?;
    // CoreAudio and CoreGraphics take a moment to report what they now hold.
    std::thread::sleep(std::time::Duration::from_millis(150));
    let now = read(s)?;
    if holds(s, &now) {
        Ok(now)
    } else {
        Err(ControlError::NotKept(format!("{now:?}")))
    }
}

// --- What each card shows -----------------------------------------------------------------------

pub fn energy() -> Vec<MacEnergySource> {
    let pm = settings::pmset();
    [PowerSource::Dc, PowerSource::Ac]
        .into_iter()
        .filter(|on| pm.has(source(*on)))
        .map(|on| {
            let n = |what: MacEnergy| pm.number(source(on), what.key());
            MacEnergySource {
                on: Some(on),
                low_power: n(MacEnergy::LowPower).map(|v| v == 1),
                power_mode: n(MacEnergy::PowerMode),
                display_sleep: n(MacEnergy::DisplaySleep),
                sleep: n(MacEnergy::Sleep),
                wake_for_network: n(MacEnergy::WakeForNetwork).map(|v| v == 1),
            }
        })
        .collect()
}

pub fn displays() -> Vec<DisplayControls> {
    displays::list()
        .iter()
        .filter_map(|d| {
            let m = d.mode?;
            Some(DisplayControls {
                display: crate::mac::lists::display_id(d.id),
                main: d.main,
                mode: super::DisplayMode {
                    width: m.width,
                    height: m.height,
                    hz: m.hz.round() as u32,
                },
                modes: mac_modes(&d.modes),
                hdr: None,
                brightness: None,
            })
        })
        .collect()
}

pub fn sound() -> Vec<SoundDevice> {
    audio::ports()
        .into_iter()
        .map(|p| SoundDevice {
            fixed: p.volume.is_none(),
            id: p.id,
            name: p.name,
            output: p.output,
            default: p.default,
            volume: p.volume.unwrap_or(0),
            muted: p.muted.unwrap_or(false),
        })
        .collect()
}

pub fn radios() -> Vec<RadioState> {
    let mut v = Vec::new();
    if let Some(on) = settings::wifi_power() {
        v.push(RadioState {
            radio: RadioKind::Wifi,
            on,
            held: false,
        });
    }
    if let Some(on) = settings::bluetooth_on() {
        v.push(RadioState {
            radio: RadioKind::Bluetooth,
            on,
            held: false,
        });
    }
    v
}

/// Each network service that is on, with its DNS servers.
pub fn dns() -> Vec<DnsAdapter> {
    settings::services()
        .into_iter()
        .filter(|s| s.enabled && s.device.is_some())
        .filter_map(|s| {
            let servers = settings::dns_servers(&s.name)?;
            Some(DnsAdapter {
                adapter: s.name.clone(),
                name: s.name,
                dns: DnsChoice::of(&servers),
            })
        })
        .collect()
}

/// Clears macOS's DNS cache, as Apple's support article says, behind the password window.
pub fn flush_dns() -> Result<(), ControlError> {
    settings::as_admin(
        FLUSH_PROMPT,
        &[
            (Tool::Dscacheutil, vec!["-flushcache".into()]),
            (Tool::Killall, vec!["-HUP".into(), "mDNSResponder".into()]),
        ],
    )
    .map_err(script_error)
}

/// Your launch agents, and with `items` the login items (from System Events).
pub fn startup(items: bool) -> MacStartup {
    let read = if items {
        settings::login_items()
    } else {
        Ok(Vec::new())
    };
    let (items, items_error) = match read {
        Ok(items) => (
            items
                .into_iter()
                .map(|i| MacLoginItem {
                    path: i.path,
                    name: i.name,
                    hidden: i.hidden,
                })
                .collect(),
            None,
        ),
        Err(e) => (Vec::new(), Some(script_error(e))),
    };
    MacStartup {
        items,
        items_error,
        agents: settings::agents()
            .into_iter()
            .map(|a| MacAgent {
                label: a.agent.label,
                program: a.agent.program,
                for_all: a.for_all,
                on: a.on,
            })
            .collect(),
    }
}

pub fn appearance() -> MacAppearance {
    match settings::look() {
        Look::Light => MacAppearance {
            look: MacLook::Light,
            dark: false,
        },
        Look::Dark => MacAppearance {
            look: MacLook::Dark,
            dark: true,
        },
        Look::Auto { dark } => MacAppearance {
            look: MacLook::Auto,
            dark,
        },
    }
}

pub fn trash() -> (Option<u64>, Option<ControlError>) {
    match settings::trash_count() {
        Ok(n) => (Some(n), None),
        Err(e) => (None, Some(script_error(e))),
    }
}

pub fn empty_trash() -> Result<(), ControlError> {
    settings::empty_trash().map_err(script_error)
}

pub fn restarts(limit: usize) -> Vec<Restart> {
    let (boots, shutdowns) = settings::boots_and_shutdowns();
    super::restarts::from_boots(&boots, &shutdowns, limit)
}

pub fn updates() -> Result<Vec<MacUpdate>, ControlError> {
    let list = settings::updates()
        .ok_or_else(|| ControlError::Failed("Software Update did not answer".into()))?;
    Ok(list
        .into_iter()
        .map(|u| MacUpdate {
            title: u.title,
            version: u.version,
            size_mb: u.size_kib.map(|k| k as f64 * 1024.0 / 1e6),
            recommended: u.recommended,
            restart: u.restart,
        })
        .collect())
}

/// On a Mac (CI's Mac job runs it): every card's state reads, in shape.
#[cfg(test)]
mod this_mac {
    #[test]
    fn every_card_reads() {
        let energy = super::energy();
        assert!(!energy.is_empty(), "pmset gives a power source's settings");
        for c in super::displays() {
            assert!(c.modes.contains(&c.mode) || c.modes.is_empty(), "{c:?}");
            assert!(super::mac_display(&c.display).is_some());
        }
        for d in super::sound() {
            assert!(clokrix_mac::sound::split_id(&d.id).is_some(), "{d:?}");
            assert!(d.volume <= 100);
        }
        for a in super::dns() {
            assert!(clokrix_mac::prefs::valid_service(&a.adapter));
        }
        let _ = super::radios();
        let _ = super::restarts(5);
        let st = super::startup(false);
        assert!(st.items.is_empty() && st.items_error.is_none());
        assert!(st
            .agents
            .iter()
            .all(|a| clokrix_mac::prefs::valid_label(&a.label)));
    }
}
