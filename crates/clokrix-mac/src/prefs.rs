//! What macOS's own commands say of its settings (3.2), as plain values: `pmset`,
//! `networksetup`, `launchctl`, launch agents' property lists, System Events' login items,
//! `last`, `softwareupdate`, `defaults` and `system_profiler`. None needs administrator rights
//! to read.

use std::collections::BTreeMap;

// --- Energy (`pmset -g custom`) ------------------------------------------------------------

/// The power sources `pmset` keeps settings for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Source {
    Battery,
    Ac,
}

impl Source {
    /// `pmset`'s flag for it.
    pub fn flag(self) -> &'static str {
        match self {
            Source::Battery => "-b",
            Source::Ac => "-c",
        }
    }
}

/// Each source's settings, by `pmset`'s names (`displaysleep`, `sleep`, `lowpowermode`).
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Pm {
    pub by_source: BTreeMap<Source, BTreeMap<String, String>>,
}

impl Pm {
    pub fn text(&self, source: Source, key: &str) -> Option<&str> {
        self.by_source.get(&source)?.get(key).map(String::as_str)
    }

    pub fn number(&self, source: Source, key: &str) -> Option<u32> {
        self.text(source, key)?.parse().ok()
    }

    pub fn has(&self, source: Source) -> bool {
        self.by_source.contains_key(&source)
    }
}

/// `pmset -g custom`: "Battery Power:" and "AC Power:", then a setting a line, its name (which
/// may have spaces) before its value.
pub fn parse_pmset(text: &str) -> Pm {
    let mut pm = Pm::default();
    let mut current: Option<Source> = None;
    for line in text.lines() {
        let t = line.trim();
        if let Some(head) = t.strip_suffix(':') {
            current = match head {
                "Battery Power" => Some(Source::Battery),
                "AC Power" => Some(Source::Ac),
                _ => None,
            };
            continue;
        }
        let (Some(source), Some((key, value))) = (current, t.rsplit_once(char::is_whitespace))
        else {
            continue;
        };
        pm.by_source
            .entry(source)
            .or_default()
            .insert(key.trim().to_owned(), value.trim().to_owned());
    }
    pm
}

// --- Network services (`networksetup`) -------------------------------------------------------

/// A network service as System Settings → Network lists it.
#[derive(Debug, Clone, PartialEq)]
pub struct Service {
    pub name: String,
    pub enabled: bool,
    /// Its interface (`en0`), where `-listnetworkserviceorder` names one.
    pub device: Option<String>,
}

/// `networksetup -listnetworkserviceorder`: `(1) Wi-Fi`, then `(Hardware Port: Wi-Fi, Device:
/// en0)`; a disabled service's number is `(*)`.
pub fn parse_service_order(text: &str) -> Vec<Service> {
    let mut out: Vec<Service> = Vec::new();
    for line in text.lines().map(str::trim) {
        if let Some(rest) = line.strip_prefix("(Hardware Port:") {
            if let (Some(last), Some((_, dev))) = (out.last_mut(), rest.split_once("Device:")) {
                let dev = dev.trim().trim_end_matches(')').trim();
                last.device = (!dev.is_empty()).then(|| dev.to_owned());
            }
        } else if let Some(rest) = line.strip_prefix('(') {
            let Some((num, name)) = rest.split_once(')') else {
                continue;
            };
            let num = num.trim();
            if num == "*" || num.bytes().all(|b| b.is_ascii_digit()) {
                let name = name.trim();
                if !name.is_empty() {
                    out.push(Service {
                        name: name.to_owned(),
                        enabled: num != "*",
                        device: None,
                    });
                }
            }
        }
    }
    out
}

/// `networksetup -getdnsservers <service>`: the servers set by hand; none ("There aren't any
/// DNS Servers set on …") when they come from the network.
pub fn parse_dns_servers(text: &str) -> Vec<String> {
    text.lines()
        .map(str::trim)
        .filter(|l| l.parse::<std::net::IpAddr>().is_ok())
        .map(str::to_owned)
        .collect()
}

/// A network service's name `networksetup` may be given: printable, without newlines.
pub fn valid_service(name: &str) -> bool {
    !name.trim().is_empty() && name.len() <= 64 && !name.chars().any(char::is_control)
}

// --- Login items and launch agents -------------------------------------------------------------

/// An app that opens at login, as System Events lists it.
#[derive(Debug, Clone, PartialEq)]
pub struct LoginItem {
    pub path: String,
    pub name: String,
    pub hidden: bool,
}

/// [`crate::admin::scripts::LOGIN_ITEMS`]'s answer.
pub fn parse_login_items(text: &str) -> Vec<LoginItem> {
    text.lines()
        .filter_map(|l| {
            let mut parts = l.split('\t');
            let path = parts.next()?.trim();
            let name = parts.next()?.trim();
            let hidden = parts.next().map(str::trim) == Some("true");
            valid_app_path(path).then(|| LoginItem {
                path: path.to_owned(),
                name: if name.is_empty() {
                    app_name(path)
                } else {
                    name.to_owned()
                },
                hidden,
            })
        })
        .collect()
}

/// A full path to an app or program, as login items keep them.
pub fn valid_app_path(p: &str) -> bool {
    p.starts_with('/') && p.len() > 1 && p.len() <= 1024 && !p.chars().any(char::is_control)
}

/// "Discord" from "/Applications/Discord.app".
pub fn app_name(path: &str) -> String {
    let last = path
        .trim_end_matches('/')
        .rsplit('/')
        .next()
        .unwrap_or(path);
    last.strip_suffix(".app").unwrap_or(last).to_owned()
}

/// A launch agent's label: reverse-DNS letters, digits, dots, dashes and underscores.
pub fn valid_label(label: &str) -> bool {
    !label.is_empty()
        && label.len() <= 255
        && label
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_'))
}

/// A launch agent from its property list.
#[derive(Debug, Clone, PartialEq)]
pub struct Agent {
    pub label: String,
    /// The program it starts.
    pub program: Option<String>,
    /// The list itself says it is off (`Disabled`).
    pub disabled: bool,
}

/// A launch agent's property list (XML or binary).
pub fn parse_agent(bytes: &[u8]) -> Option<Agent> {
    let v = plist::Value::from_reader(std::io::Cursor::new(bytes)).ok()?;
    let d = v.as_dictionary()?;
    let label = d.get("Label")?.as_string()?.to_owned();
    if !valid_label(&label) {
        return None;
    }
    let program = d
        .get("Program")
        .and_then(plist::Value::as_string)
        .map(str::to_owned)
        .or_else(|| {
            d.get("ProgramArguments")?
                .as_array()?
                .first()?
                .as_string()
                .map(str::to_owned)
        });
    Some(Agent {
        label,
        program,
        disabled: d
            .get("Disabled")
            .and_then(plist::Value::as_boolean)
            .unwrap_or(false),
    })
}

/// `launchctl print-disabled gui/<uid>`: the labels turned off or on for this user, `true`
/// for off. macOS 13 and later print "disabled" and "enabled"; earlier, `true` for off.
pub fn parse_disabled(text: &str) -> BTreeMap<String, bool> {
    let mut out = BTreeMap::new();
    let mut inside = false;
    for line in text.lines().map(str::trim) {
        if line.starts_with("disabled services") {
            inside = true;
            continue;
        }
        if !inside {
            continue;
        }
        if line.starts_with('}') {
            break;
        }
        let Some((label, state)) = line.split_once("=>") else {
            continue;
        };
        let label = label.trim().trim_matches('"');
        let off = match state.trim() {
            "disabled" | "true" => true,
            "enabled" | "false" => false,
            _ => continue,
        };
        out.insert(label.to_owned(), off);
    }
    out
}

/// Whether an agent runs at login: what launchctl says for it, else its own list's `Disabled`.
pub fn agent_on(agent: &Agent, disabled: &BTreeMap<String, bool>) -> bool {
    disabled
        .get(&agent.label)
        .map_or(!agent.disabled, |off| !off)
}

// --- Restarts (`last`) -------------------------------------------------------------------

/// `last reboot` or `last shutdown`: each line's time, as local wall-clock values without the
/// year (`last` leaves it out): month 1–12, day, hour, minute.
pub fn parse_last(text: &str, word: &str) -> Vec<(u32, u32, u32, u32)> {
    const MONTHS: [&str; 12] = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    text.lines()
        .filter(|l| l.split_whitespace().next() == Some(word))
        .filter_map(|l| {
            // "reboot time   Mon Dec 16 08:43": the last three words are the date.
            let w: Vec<&str> = l.split_whitespace().collect();
            let [mon, day, hm] = w.get(w.len().checked_sub(3)?..)? else {
                return None;
            };
            let month = MONTHS.iter().position(|m| m == mon)? as u32 + 1;
            let day: u32 = day.parse().ok()?;
            let (h, m) = hm.split_once(':')?;
            Some((month, day, h.parse().ok()?, m.parse().ok()?))
        })
        .collect()
}

/// Days from 1970-01-01 to a date (Howard Hinnant's `days_from_civil`).
fn days_from_civil(y: i64, m: u32, d: u32) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let mp = (i64::from(m) + 9) % 12;
    let doy = (153 * mp + 2) / 5 + i64::from(d) - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

/// The year a 0-based day count falls in.
fn year_of(days: i64) -> i64 {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    yoe + era * 400 + i64::from(m <= 2)
}

/// A `last` time in Unix seconds: in this year, or last year if that would be in the future.
/// `offset` is the local time's distance from UTC in seconds.
pub fn last_time(t: (u32, u32, u32, u32), now: i64, offset: i64) -> i64 {
    let (month, day, h, m) = t;
    let local_now = now + offset;
    let year = year_of(local_now.div_euclid(86_400));
    let at = |y: i64| {
        days_from_civil(y, month, day) * 86_400 + i64::from(h) * 3600 + i64::from(m) * 60 - offset
    };
    let this = at(year);
    if this > now + 86_400 {
        at(year - 1)
    } else {
        this
    }
}

// --- Updates (`softwareupdate --list`) ---------------------------------------------------------

#[derive(Debug, Clone, PartialEq)]
pub struct Update {
    pub label: String,
    pub title: String,
    pub version: Option<String>,
    /// In KiB, as `softwareupdate` says.
    pub size_kib: Option<u64>,
    pub recommended: bool,
    /// Installing it restarts the Mac.
    pub restart: bool,
}

pub fn parse_updates(text: &str) -> Vec<Update> {
    let mut out: Vec<Update> = Vec::new();
    for line in text.lines() {
        let t = line.trim();
        if let Some(label) = t.strip_prefix("* Label:") {
            out.push(Update {
                label: label.trim().to_owned(),
                title: label.trim().to_owned(),
                version: None,
                size_kib: None,
                recommended: false,
                restart: false,
            });
        } else if let (Some(u), true) = (out.last_mut(), t.starts_with("Title:")) {
            for field in t.split(", ") {
                let Some((k, v)) = field.split_once(':') else {
                    continue;
                };
                let v = v.trim().trim_end_matches(',').trim();
                match k.trim() {
                    "Title" => u.title = v.to_owned(),
                    "Version" => u.version = Some(v.to_owned()),
                    "Size" => u.size_kib = v.trim_end_matches("KiB").trim().parse().ok(),
                    "Recommended" => u.recommended = v == "YES",
                    "Action" => u.restart = v == "restart",
                    _ => {}
                }
            }
        }
    }
    out
}

// --- Appearance and Bluetooth -------------------------------------------------------------------

/// macOS's appearance (System Settings → Appearance).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Look {
    Light,
    Dark,
    /// Auto: macOS changes it through the day; `dark` is what it shows now.
    Auto {
        dark: bool,
    },
}

/// From `defaults read -g AppleInterfaceStyle` ("Dark", or nothing) and
/// `AppleInterfaceStyleSwitchesAutomatically` ("1", or nothing).
pub fn look(style: Option<&str>, auto: Option<&str>) -> Look {
    let dark = style.map(str::trim) == Some("Dark");
    if auto.map(str::trim) == Some("1") {
        Look::Auto { dark }
    } else if dark {
        Look::Dark
    } else {
        Look::Light
    }
}

/// Bluetooth on or off, from `system_profiler SPBluetoothDataType -json`'s
/// `controller_state`; `None` without a controller.
pub fn bluetooth_on(json: &str) -> Option<bool> {
    let at = json.find("\"controller_state\"")?;
    let rest = &json[at + "\"controller_state\"".len()..];
    let value = rest.split('"').nth(1)?;
    match value {
        "attrib_on" => Some(true),
        "attrib_off" => Some(false),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Constructed answers in each command's own layout.
    const PMSET: &str = "Battery Power:
 Sleep On Power Button 1
 lowpowermode         0
 standby              1
 powernap             1
 displaysleep         2
 womp                 0
 sleep                1
AC Power:
 Sleep On Power Button 1
 lowpowermode         0
 displaysleep         10
 womp                 1
 sleep                0
";

    #[test]
    fn energy_settings() {
        let pm = parse_pmset(PMSET);
        assert_eq!(pm.number(Source::Battery, "displaysleep"), Some(2));
        assert_eq!(pm.number(Source::Ac, "displaysleep"), Some(10));
        assert_eq!(pm.number(Source::Ac, "sleep"), Some(0));
        assert_eq!(pm.number(Source::Battery, "Sleep On Power Button"), Some(1));
        assert_eq!(pm.number(Source::Ac, "powermode"), None);
        // A desktop Mac has only AC Power.
        let desk = parse_pmset("AC Power:\n displaysleep 10\n sleep 1\n");
        assert!(desk.has(Source::Ac) && !desk.has(Source::Battery));
        assert_eq!(Source::Battery.flag(), "-b");
    }

    #[test]
    fn network_services() {
        let order = "An asterisk (*) denotes that a network service is disabled.
(1) Wi-Fi
(Hardware Port: Wi-Fi, Device: en0)

(2) Bob's iPhone
(Hardware Port: iPhone USB, Device: en5)

(*) Thunderbolt Bridge
(Hardware Port: Thunderbolt Bridge, Device: bridge0)

(3) VPN (IKEv2)
(Hardware Port: com.wireguard.macos, Device: )
";
        let s = parse_service_order(order);
        let names: Vec<_> = s
            .iter()
            .map(|s| (s.name.as_str(), s.enabled, s.device.as_deref()))
            .collect();
        assert_eq!(
            names,
            vec![
                ("Wi-Fi", true, Some("en0")),
                ("Bob's iPhone", true, Some("en5")),
                ("Thunderbolt Bridge", false, Some("bridge0")),
                ("VPN (IKEv2)", true, None),
            ]
        );
        assert!(parse_dns_servers("There aren't any DNS Servers set on Wi-Fi.").is_empty());
        assert_eq!(
            parse_dns_servers("1.1.1.1\n2606:4700:4700::1111\n"),
            vec!["1.1.1.1", "2606:4700:4700::1111"]
        );
        assert!(valid_service("Bob's iPhone"));
        assert!(!valid_service("Wi-Fi\n-setairportpower"));
        assert!(!valid_service(" "));
    }

    #[test]
    fn login_items_and_agents() {
        let items = parse_login_items(
            "/Applications/Discord.app\tDiscord\tfalse\n/Applications/Rectangle.app\t\ttrue\n\
             not a path\tX\tfalse\n",
        );
        assert_eq!(items.len(), 2);
        assert_eq!(items[1].name, "Rectangle");
        assert!(items[1].hidden);
        assert_eq!(app_name("/Applications/Discord.app/"), "Discord");

        let xml = br#"<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>Label</key><string>com.google.keystone.agent</string>
<key>ProgramArguments</key><array><string>/Library/Google/Keystone</string><string>-x</string></array>
<key>RunAtLoad</key><true/>
</dict></plist>"#;
        let a = parse_agent(xml).expect("an agent");
        assert_eq!(a.label, "com.google.keystone.agent");
        assert_eq!(a.program.as_deref(), Some("/Library/Google/Keystone"));
        assert!(!a.disabled);
        assert!(
            parse_agent(b"<plist><dict><key>Label</key><string>a b</string></dict></plist>")
                .is_none()
        );

        let disabled = parse_disabled(
            "disabled services = {
\t\"com.google.keystone.agent\" => disabled
\t\"com.apple.Siri.agent\" => enabled
\t\"com.old.style\" => true
}
login item associations = {
\t\"com.x\" => disabled
}",
        );
        assert_eq!(disabled.get("com.google.keystone.agent"), Some(&true));
        assert_eq!(disabled.get("com.apple.Siri.agent"), Some(&false));
        assert_eq!(disabled.get("com.old.style"), Some(&true));
        assert!(!disabled.contains_key("com.x"));
        assert!(!agent_on(&a, &disabled));
        let off_in_list = Agent {
            disabled: true,
            ..a.clone()
        };
        assert!(!agent_on(&off_in_list, &BTreeMap::new()));
        assert!(agent_on(
            &off_in_list,
            &BTreeMap::from([(a.label.clone(), false)])
        ));
        assert!(valid_label("com.apple.Siri.agent"));
        assert!(!valid_label("com/../x"));
        assert!(!valid_label(""));
    }

    #[test]
    fn restarts_without_a_year() {
        let reboots = parse_last(
            "reboot time                                Mon Dec 16 08:43
reboot time                                Fri Jan  3 18:20

wtmp begins Mon Dec  2 09:01",
            "reboot",
        );
        assert_eq!(reboots, vec![(12, 16, 8, 43), (1, 3, 18, 20)]);
        // 2026-12-21 12:00 UTC, in India (UTC+5:30).
        let now = days_from_civil(2026, 12, 21) * 86_400 + 12 * 3600;
        let ist = 19_800;
        let dec = last_time((12, 16, 8, 43), now, ist);
        assert_eq!(
            dec,
            days_from_civil(2026, 12, 16) * 86_400 + 8 * 3600 + 43 * 60 - ist
        );
        // 3 January is in the future this year: it was last year's.
        let jan = last_time((1, 3, 18, 20), now, ist);
        assert_eq!(year_of(jan.div_euclid(86_400)), 2026);
        let feb = last_time((2, 1, 0, 0), now, 0);
        assert_eq!(year_of(feb.div_euclid(86_400)), 2026);
        let late = last_time((12, 30, 0, 0), now, 0);
        assert_eq!(year_of(late.div_euclid(86_400)), 2025);
        assert_eq!(days_from_civil(1970, 1, 1), 0);
        assert_eq!(year_of(days_from_civil(2024, 2, 29)), 2024);
    }

    #[test]
    fn updates() {
        let u = parse_updates(
            "Software Update Tool

Finding available software
Software Update found the following new or updated software:
* Label: macOS Sequoia 15.2-24C101
\tTitle: macOS Sequoia 15.2, Version: 15.2, Size: 3112345KiB, Recommended: YES, Action: restart,
* Label: Safari18.2VenturaAuto-18.2
\tTitle: Safari, Version: 18.2, Size: 140421KiB, Recommended: YES,
",
        );
        assert_eq!(u.len(), 2);
        assert_eq!(u[0].title, "macOS Sequoia 15.2");
        assert_eq!(u[0].version.as_deref(), Some("15.2"));
        assert_eq!(u[0].size_kib, Some(3_112_345));
        assert!(u[0].restart && u[0].recommended);
        assert!(!u[1].restart);
        assert!(parse_updates("No new software available.").is_empty());
    }

    #[test]
    fn appearance_and_bluetooth() {
        assert_eq!(look(Some("Dark\n"), None), Look::Dark);
        assert_eq!(look(None, None), Look::Light);
        assert_eq!(look(Some("Dark"), Some("1")), Look::Auto { dark: true });
        assert_eq!(look(None, Some("1\n")), Look::Auto { dark: false });
        let on = r#"{"SPBluetoothDataType":[{"controller_properties":{"controller_address":"x","controller_state":"attrib_on"}}]}"#;
        assert_eq!(bluetooth_on(on), Some(true));
        assert_eq!(
            bluetooth_on(&on.replace("attrib_on", "attrib_off")),
            Some(false)
        );
        assert_eq!(bluetooth_on("{}"), None);
    }
}
