//! The reads and writes on Windows, one module per kind of setting. [`apply`] checks the value,
//! writes it, reads it back and refuses to call it done unless Windows holds it.

pub mod battery;
pub mod display;
pub mod gaming;
pub mod health;
pub mod net;
pub mod power;
pub mod radio;
pub mod restore;
pub mod service;
pub mod sound;
pub mod startup;
pub mod storage;

use windows::core::GUID;

use super::{ControlError, Setting};

/// `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`, lower case.
pub fn guid_str(g: &GUID) -> String {
    let v = g.to_u128();
    let h = format!("{v:032x}");
    format!(
        "{}-{}-{}-{}-{}",
        &h[..8],
        &h[8..12],
        &h[12..16],
        &h[16..20],
        &h[20..]
    )
}

/// A GUID from its text, braces optional.
pub fn guid_of(s: &str) -> Result<GUID, ControlError> {
    if !super::is_guid(s) {
        return Err(ControlError::Refused(format!("{s} is not a GUID")));
    }
    let hex: String = s.chars().filter(char::is_ascii_hexdigit).collect();
    u128::from_str_radix(&hex, 16)
        .map(GUID::from_u128)
        .map_err(|_| ControlError::Refused(format!("{s} is not a GUID")))
}

/// What Windows holds now for the setting `like` names (its value is ignored).
pub fn read(like: &Setting) -> Result<Setting, ControlError> {
    use Setting as S;
    Ok(match like {
        S::PowerMode { .. } => S::PowerMode {
            mode: power::mode()?
                .ok_or_else(|| ControlError::NotHere("a power mode other than the three".into()))?,
        },
        S::PowerPlan { .. } => S::PowerPlan {
            plan: guid_str(&power::active()?),
        },
        S::PowerTimeout { what, on, .. } => S::PowerTimeout {
            what: *what,
            on: *on,
            minutes: power::timeout(*what, *on)?,
        },
        S::PowerButton { button, on, .. } => S::PowerButton {
            button: *button,
            on: *on,
            action: power::action(*button, *on)?,
        },
        S::GameMode { .. } => S::GameMode {
            on: gaming::game_mode(),
        },
        S::GpuScheduling { .. } => S::GpuScheduling {
            on: gaming::scheduling_set()
                .ok_or_else(|| ControlError::NotHere("GPU scheduling as set".into()))?,
        },
        S::GameGraphics { exe, .. } => {
            let (gpu, windowed, vrr) = gaming::graphics(exe);
            S::GameGraphics {
                exe: exe.clone(),
                gpu,
                windowed,
                vrr,
            }
        }
        S::GraphicsDefaults { .. } => {
            let (windowed, vrr) = gaming::defaults();
            S::GraphicsDefaults { windowed, vrr }
        }
        S::DisplayMode { display, .. } => {
            let m = display::mode(display)?;
            S::DisplayMode {
                display: display.clone(),
                width: m.width,
                height: m.height,
                hz: m.hz,
            }
        }
        S::Hdr { display, .. } => S::Hdr {
            display: display.clone(),
            on: display::hdr(display)?
                .ok_or_else(|| ControlError::NotHere("HDR on this display".into()))?,
        },
        S::Brightness { display, .. } => S::Brightness {
            display: display.clone(),
            percent: display::brightness(display)?,
        },
        S::MainDisplay { .. } => S::MainDisplay {
            display: display::main()?,
        },
        S::StartupApp { id, .. } => S::StartupApp {
            id: id.clone(),
            on: startup::enabled(id)?,
        },
        S::Volume { device, .. } => S::Volume {
            device: device.clone(),
            percent: sound::level(device)?.0,
        },
        S::Mute { device, .. } => S::Mute {
            device: device.clone(),
            on: sound::level(device)?.1,
        },
        S::Radio { radio, .. } => S::Radio {
            radio: *radio,
            on: radio::on(*radio)?,
        },
        S::Dns { adapter, .. } => S::Dns {
            adapter: adapter.clone(),
            dns: net::dns(adapter)?,
        },
        S::Service { name, .. } => {
            let s = service::state(name)?;
            S::Service {
                name: name.clone(),
                start: s.start,
                running: s.running,
            }
        }
        // A Mac's own settings (3.2).
        _ => return Err(ControlError::NotHere("a Mac's setting".into())),
    })
}

fn write(s: &Setting) -> Result<(), ControlError> {
    use Setting as S;
    match s {
        S::PowerMode { mode } => power::set_mode(*mode),
        S::PowerPlan { plan } => power::set_plan(plan),
        S::PowerTimeout { what, on, minutes } => power::set_timeout(*what, *on, *minutes),
        S::PowerButton { button, on, action } => power::set_action(*button, *on, *action),
        S::GameMode { on } => gaming::set_game_mode(*on),
        S::GpuScheduling { on } => gaming::set_scheduling(*on),
        S::GameGraphics {
            exe,
            gpu,
            windowed,
            vrr,
        } => gaming::set_graphics(exe, *gpu, *windowed, *vrr),
        S::GraphicsDefaults { windowed, vrr } => gaming::set_defaults(*windowed, *vrr),
        S::DisplayMode {
            display,
            width,
            height,
            hz,
        } => display::set_mode(
            display,
            super::DisplayMode {
                width: *width,
                height: *height,
                hz: *hz,
            },
        ),
        S::Hdr { display, on } => display::set_hdr(display, *on),
        S::Brightness { display, percent } => display::set_brightness(display, *percent),
        S::MainDisplay { display } => display::set_main(display),
        S::StartupApp { id, on } => startup::set(id, *on),
        S::Volume { device, percent } => sound::set_volume(device, *percent),
        S::Mute { device, on } => sound::set_mute(device, *on),
        S::Radio { radio, on } => radio::set(*radio, *on),
        S::Dns { adapter, dns } => net::set_dns(adapter, dns),
        S::Service {
            name,
            start,
            running,
        } => service::set(name, *start, *running),
        // A Mac's own settings (3.2).
        _ => Err(ControlError::NotHere("a Mac's setting".into())),
    }
}

/// Whether Windows holds `want`: the same, or within its own rounding (a volume of 49.6%).
pub fn holds(want: &Setting, now: &Setting) -> bool {
    use Setting as S;
    match (want, now) {
        (S::Volume { percent: a, .. }, S::Volume { percent: b, .. })
        | (S::Brightness { percent: a, .. }, S::Brightness { percent: b, .. }) => {
            a.abs_diff(*b) <= 1
        }
        (S::PowerPlan { plan: a }, S::PowerPlan { plan: b }) => a
            .trim_matches(['{', '}'])
            .eq_ignore_ascii_case(b.trim_matches(['{', '}'])),
        _ => want == now,
    }
}

/// Writes `s`, then reads it back: what Windows holds after, or why it does not hold `s`.
pub fn apply(s: &Setting) -> Result<Setting, ControlError> {
    s.check()?;
    write(s)?;
    let now = read(s)?;
    if holds(s, &now) {
        Ok(now)
    } else {
        Err(ControlError::NotKept(format!("{now:?}")))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn guids_round_trip() {
        let s = "381b4222-f694-41f0-9685-ff5bb260df2e";
        assert_eq!(guid_str(&guid_of(s).unwrap()), s);
        assert_eq!(
            guid_str(&guid_of("{381B4222-F694-41F0-9685-FF5BB260DF2E}").unwrap()),
            s
        );
        assert!(guid_of("not one").is_err());
    }

    /// Reads only: what the runner has of everything else, none of it changed.
    #[test]
    fn reads_the_rest() {
        let g = gaming::state();
        eprintln!("gaming {g:?}");
        eprintln!("sound {:?}", sound::devices());
        eprintln!("radios {:?}", radio::states());
        let d = display::controls();
        eprintln!("displays {d:?}");
        for c in &d {
            assert!(c.modes.contains(&c.mode) || c.modes.is_empty(), "{c:?}");
        }
        eprintln!("dns {:?}", net::dns_adapters());
        eprintln!("wifi {:?}", net::networks());
        eprintln!("batteries {:?}", battery::batteries());
        eprintln!("recycle {:?}", storage::recycle());
        eprintln!("restarts {:?}", health::restarts(10));
        eprintln!("update restart {}", health::update_restart());
        assert!(storage::windows_temp().is_some());
    }

    /// Reads only: the runner's power settings as Windows holds them.
    #[test]
    fn reads_the_power_settings() {
        let st = power::state();
        assert!(!st.plans.is_empty(), "no power plans listed");
        assert_eq!(st.plans.iter().filter(|p| p.active).count(), 1);
        let plan = read(&Setting::PowerPlan {
            plan: String::new(),
        })
        .unwrap();
        let Setting::PowerPlan { plan } = plan else {
            panic!()
        };
        assert!(st.plans.iter().any(|p| p.guid == plan && p.active));
        assert!(read(&Setting::PowerTimeout {
            what: super::super::Timeout::Screen,
            on: super::super::PowerSource::Ac,
            minutes: 0
        })
        .is_ok());
        eprintln!("{st:?}");
    }
}
