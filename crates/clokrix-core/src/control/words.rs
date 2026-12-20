//! A change in words, for "Changes Clokrix made": "Power mode: Best performance". `name` is
//! what the page calls the thing changed (a speaker, a display, a game), where it has one.

use super::{
    Button, ButtonAction, DnsChoice, GpuChoice, PowerMode, PowerSource, RadioKind, Setting, Timeout,
};

fn on_off(on: bool) -> &'static str {
    if on {
        "on"
    } else {
        "off"
    }
}

fn source(on: PowerSource) -> &'static str {
    match on {
        PowerSource::Ac => "plugged in",
        PowerSource::Dc => "on battery",
    }
}

fn minutes(m: u32) -> String {
    match m {
        0 => "never".into(),
        m if m % 60 == 0 => format!("{} h", m / 60),
        m => format!("{m} min"),
    }
}

fn action(a: ButtonAction) -> &'static str {
    match a {
        ButtonAction::Nothing => "do nothing",
        ButtonAction::Sleep => "sleep",
        ButtonAction::Hibernate => "hibernate",
        ButtonAction::ShutDown => "shut down",
        ButtonAction::DisplayOff => "turn off the display",
    }
}

/// The page's name for a power mode.
pub fn mode(m: PowerMode) -> &'static str {
    match m {
        PowerMode::Efficiency => "Best power efficiency",
        PowerMode::Balanced => "Balanced",
        PowerMode::Performance => "Best performance",
    }
}

fn gpu(g: GpuChoice) -> &'static str {
    match g {
        GpuChoice::Auto => "Let Windows decide",
        GpuChoice::Saving => "Power saving",
        GpuChoice::Performance => "High performance",
    }
}

fn dns(d: &DnsChoice) -> String {
    match d {
        DnsChoice::Automatic => "Automatic".into(),
        DnsChoice::Cloudflare => "Cloudflare".into(),
        DnsChoice::Google => "Google".into(),
        DnsChoice::Custom { servers } => servers.join(", "),
    }
}

/// `\\.\DISPLAY2` as "Display 2".
fn display(d: &str) -> String {
    d.trim_start_matches(r"\\.\").replace("DISPLAY", "Display ")
}

pub fn describe(s: &Setting, name: Option<&str>) -> String {
    let of = |fallback: String| name.map_or(fallback, str::to_owned);
    match s {
        Setting::PowerMode { mode: m } => format!("Power mode: {}", mode(*m)),
        Setting::PowerPlan { plan } => format!("Power plan: {}", of(plan.clone())),
        Setting::PowerTimeout {
            what,
            on,
            minutes: m,
        } => {
            let what = match what {
                Timeout::Screen => "Turn the screen off",
                Timeout::Sleep => "Sleep",
            };
            format!("{what} after: {} ({})", minutes(*m), source(*on))
        }
        Setting::PowerButton {
            button,
            on,
            action: a,
        } => {
            let b = match button {
                Button::Lid => "Closing the lid",
                Button::Power => "The power button",
            };
            format!("{b}: {} ({})", action(*a), source(*on))
        }
        Setting::GameMode { on } => format!("Game Mode {}", on_off(*on)),
        Setting::GpuScheduling { on } => format!(
            "Hardware-accelerated GPU scheduling {} (from the next restart)",
            on_off(*on)
        ),
        Setting::GameGraphics { exe, gpu: g, .. } => {
            let file = exe.rsplit('\\').next().unwrap_or(exe).to_owned();
            format!("{}: graphics {}", of(file), gpu(*g))
        }
        Setting::GraphicsDefaults { windowed, vrr } => format!(
            "Optimisations for windowed games {}, variable refresh rate {}",
            on_off(*windowed),
            on_off(*vrr)
        ),
        Setting::DisplayMode {
            display: d,
            width,
            height,
            hz,
        } => format!("{}: {width} × {height} at {hz} Hz", of(display(d))),
        Setting::Hdr { display: d, on } => format!("{}: HDR {}", of(display(d)), on_off(*on)),
        Setting::Brightness {
            display: d,
            percent,
        } => format!("{}: brightness {percent}%", of(display(d))),
        Setting::MainDisplay { display: d } => format!("Main display: {}", of(display(d))),
        Setting::Dns { adapter, dns: c } => format!("{}: DNS {}", of(adapter.clone()), dns(c)),
        Setting::StartupApp { id, on } => {
            let entry = id
                .split_once(':')
                .map_or(id.as_str(), |(_, n)| n)
                .to_owned();
            format!(
                "{} {} at sign-in",
                of(entry),
                if *on { "starts" } else { "no longer starts" }
            )
        }
        Setting::Volume { device, percent } => format!("{}: volume {percent}%", of(device.clone())),
        Setting::Mute { device, on } => format!(
            "{}: {}",
            of(device.clone()),
            if *on { "muted" } else { "unmuted" }
        ),
        Setting::Radio { radio, on } => {
            let r = match radio {
                RadioKind::Wifi => "Wi-Fi",
                RadioKind::Bluetooth => "Bluetooth",
            };
            format!("{r} {}", on_off(*on))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn changes_in_words() {
        assert_eq!(
            describe(
                &Setting::PowerMode {
                    mode: PowerMode::Performance
                },
                None
            ),
            "Power mode: Best performance"
        );
        assert_eq!(
            describe(
                &Setting::PowerTimeout {
                    what: Timeout::Screen,
                    on: PowerSource::Dc,
                    minutes: 120
                },
                None
            ),
            "Turn the screen off after: 2 h (on battery)"
        );
        assert_eq!(
            describe(
                &Setting::PowerTimeout {
                    what: Timeout::Sleep,
                    on: PowerSource::Ac,
                    minutes: 0
                },
                None
            ),
            "Sleep after: never (plugged in)"
        );
        assert_eq!(
            describe(
                &Setting::Hdr {
                    display: r"\\.\DISPLAY2".into(),
                    on: true
                },
                None
            ),
            "Display 2: HDR on"
        );
        assert_eq!(
            describe(
                &Setting::Hdr {
                    display: r"\\.\DISPLAY2".into(),
                    on: false
                },
                Some("LG ULTRAGEAR")
            ),
            "LG ULTRAGEAR: HDR off"
        );
        assert_eq!(
            describe(
                &Setting::GameGraphics {
                    exe: r"C:\Games\cs2.exe".into(),
                    gpu: GpuChoice::Performance,
                    windowed: None,
                    vrr: None
                },
                None
            ),
            "cs2.exe: graphics High performance"
        );
        assert_eq!(
            describe(
                &Setting::StartupApp {
                    id: "hkcu-run:Discord".into(),
                    on: false
                },
                None
            ),
            "Discord no longer starts at sign-in"
        );
        assert_eq!(
            describe(
                &Setting::Volume {
                    device: "x".into(),
                    percent: 40
                },
                Some("Speakers")
            ),
            "Speakers: volume 40%"
        );
        assert_eq!(
            describe(
                &Setting::Dns {
                    adapter: "g".into(),
                    dns: DnsChoice::Cloudflare
                },
                Some("Ethernet")
            ),
            "Ethernet: DNS Cloudflare"
        );
    }
}
