//! macOS's settings through its own commands (3.2): reading them as anyone may, and changing
//! them plainly, through `launchctl` for this user, through System Events or Finder (macOS asks
//! once before Clokrix controls each), or behind macOS's password window.

use std::path::{Path, PathBuf};
use std::process::{Command, Output};

use crate::admin::{classify, shell_line, ScriptError, Tool, ADMIN_SCRIPT};
use crate::prefs::{self, Agent, LoginItem, Look, Pm, Service, Update};

fn output(path: &str, args: &[&str]) -> Option<Output> {
    Command::new(path).args(args).output().ok()
}

fn stdout(path: &str, args: &[&str]) -> Option<String> {
    let out = output(path, args)?;
    out.status
        .success()
        .then(|| String::from_utf8_lossy(&out.stdout).into_owned())
}

/// Runs an AppleScript with `args` as its `argv`.
pub fn osascript(script: &str, args: &[&str]) -> Result<String, ScriptError> {
    let out = Command::new("/usr/bin/osascript")
        .arg("-e")
        .arg(script)
        .args(args)
        .output()
        .map_err(|e| ScriptError::Other(e.to_string()))?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).into_owned())
    } else {
        Err(classify(&String::from_utf8_lossy(&out.stderr)))
    }
}

/// Runs `cmds` as root after macOS's password window, which shows `prompt`.
pub fn as_admin(prompt: &str, cmds: &[(Tool, Vec<String>)]) -> Result<(), ScriptError> {
    osascript(ADMIN_SCRIPT, &[prompt, &shell_line(cmds)]).map(|_| ())
}

// --- Energy --------------------------------------------------------------------------------------

pub fn pmset() -> Pm {
    stdout("/usr/bin/pmset", &["-g", "custom"])
        .map(|t| prefs::parse_pmset(&t))
        .unwrap_or_default()
}

// --- Network -------------------------------------------------------------------------------------

pub fn services() -> Vec<Service> {
    stdout("/usr/sbin/networksetup", &["-listnetworkserviceorder"])
        .map(|t| prefs::parse_service_order(&t))
        .unwrap_or_default()
}

/// The DNS servers set by hand for a service; empty when they come from the network.
pub fn dns_servers(service: &str) -> Option<Vec<String>> {
    stdout("/usr/sbin/networksetup", &["-getdnsservers", service])
        .map(|t| prefs::parse_dns_servers(&t))
}

/// Wi-Fi on or off through CoreWLAN; `None` without Wi-Fi.
pub fn wifi_power() -> Option<bool> {
    use objc2_core_wlan::CWWiFiClient;
    // SAFETY: CoreWLAN's shared client and its interface.
    unsafe { Some(CWWiFiClient::sharedWiFiClient().interface()?.powerOn()) }
}

pub fn set_wifi_power(on: bool) -> Result<(), String> {
    use objc2_core_wlan::CWWiFiClient;
    // SAFETY: CoreWLAN's shared client and its interface.
    unsafe {
        let iface = CWWiFiClient::sharedWiFiClient()
            .interface()
            .ok_or("this Mac has no Wi-Fi")?;
        iface
            .setPower_error(on)
            .map_err(|e| e.localizedDescription().to_string())
    }
}

/// Bluetooth on or off (`system_profiler`, a second or so); `None` without a controller.
pub fn bluetooth_on() -> Option<bool> {
    stdout(
        "/usr/sbin/system_profiler",
        &["SPBluetoothDataType", "-json", "-detailLevel", "mini"],
    )
    .and_then(|t| prefs::bluetooth_on(&t))
}

// --- Login items and launch agents -------------------------------------------------------------

pub fn login_items() -> Result<Vec<LoginItem>, ScriptError> {
    osascript(crate::admin::scripts::LOGIN_ITEMS, &[]).map(|t| prefs::parse_login_items(&t))
}

pub fn set_login_item(path: &str, on: bool) -> Result<(), ScriptError> {
    let script = if on {
        crate::admin::scripts::LOGIN_ITEM_ON
    } else {
        crate::admin::scripts::LOGIN_ITEM_OFF
    };
    osascript(script, &[path]).map(|_| ())
}

fn uid() -> u32 {
    // SAFETY: getuid has no preconditions.
    unsafe { libc::getuid() }
}

/// The folders launch agents live in: yours, and those for every user (both start as you).
pub fn agent_folders() -> Vec<(PathBuf, bool)> {
    let mut v = Vec::new();
    if let Some(home) = std::env::var_os("HOME") {
        v.push((Path::new(&home).join("Library/LaunchAgents"), false));
    }
    v.push((PathBuf::from("/Library/LaunchAgents"), true));
    v
}

/// A launch agent, where its list lives and whether it is for every user.
#[derive(Debug, Clone, PartialEq)]
pub struct FoundAgent {
    pub agent: Agent,
    pub file: PathBuf,
    pub for_all: bool,
    pub on: bool,
}

pub fn agents() -> Vec<FoundAgent> {
    let disabled = stdout(
        "/bin/launchctl",
        &["print-disabled", &format!("gui/{}", uid())],
    )
    .map(|t| prefs::parse_disabled(&t))
    .unwrap_or_default();
    let mut out = Vec::new();
    for (dir, for_all) in agent_folders() {
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for e in entries.flatten() {
            let file = e.path();
            if file.extension().and_then(|x| x.to_str()) != Some("plist") {
                continue;
            }
            let Some(agent) = std::fs::read(&file)
                .ok()
                .and_then(|b| prefs::parse_agent(&b))
            else {
                continue;
            };
            let on = prefs::agent_on(&agent, &disabled);
            out.push(FoundAgent {
                agent,
                file,
                for_all,
                on,
            });
        }
    }
    out.sort_by(|a, b| a.agent.label.cmp(&b.agent.label));
    out
}

/// Turns an agent on or off for you, from your next login (what `launchctl` keeps).
pub fn set_agent(label: &str, on: bool) -> Result<(), String> {
    if !prefs::valid_label(label) {
        return Err("not a launch agent".into());
    }
    let verb = if on { "enable" } else { "disable" };
    let out = output("/bin/launchctl", &[verb, &format!("gui/{}/{label}", uid())])
        .ok_or("launchctl did not run")?;
    out.status
        .success()
        .then_some(())
        .ok_or_else(|| String::from_utf8_lossy(&out.stderr).trim().to_owned())
}

// --- Appearance, the Trash, restarts and updates ------------------------------------------------

pub fn look() -> Look {
    let read = |key| stdout("/usr/bin/defaults", &["read", "-g", key]);
    prefs::look(
        read("AppleInterfaceStyle").as_deref(),
        read("AppleInterfaceStyleSwitchesAutomatically").as_deref(),
    )
}

pub fn set_dark(dark: bool) -> Result<(), ScriptError> {
    osascript(
        crate::admin::scripts::APPEARANCE,
        &[if dark { "dark" } else { "light" }],
    )
    .map(|_| ())
}

/// How many items the Trash holds, from Finder.
pub fn trash_count() -> Result<u64, ScriptError> {
    osascript(crate::admin::scripts::TRASH_COUNT, &[]).map(|t| t.trim().parse().unwrap_or(0))
}

pub fn empty_trash() -> Result<(), ScriptError> {
    osascript(crate::admin::scripts::TRASH_EMPTY, &[]).map(|_| ())
}

/// Each boot and each shutdown `last` has, in Unix seconds.
pub fn boots_and_shutdowns() -> (Vec<i64>, Vec<i64>) {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs() as i64);
    let offset = utc_offset(now);
    let read = |word: &str| {
        stdout("/usr/bin/last", &[word])
            .map(|t| {
                prefs::parse_last(&t, word)
                    .into_iter()
                    .map(|w| prefs::last_time(w, now, offset))
                    .collect()
            })
            .unwrap_or_default()
    };
    (read("reboot"), read("shutdown"))
}

/// The local time's distance from UTC now, in seconds.
fn utc_offset(now: i64) -> i64 {
    let t = now as libc::time_t;
    // SAFETY: plain data, all zeros is valid; localtime_r fills it.
    let mut tm: libc::tm = unsafe { std::mem::zeroed() };
    // SAFETY: valid pointers for the call.
    if unsafe { libc::localtime_r(&t, &mut tm) }.is_null() {
        return 0;
    }
    tm.tm_gmtoff
}

/// The updates Software Update offers (it asks Apple's servers, so it takes a while).
pub fn updates() -> Option<Vec<Update>> {
    let out = output("/usr/sbin/softwareupdate", &["--list"])?;
    // "No new software available." comes on standard error, with success.
    out.status
        .success()
        .then(|| prefs::parse_updates(&String::from_utf8_lossy(&out.stdout)))
}
