//! "Why did my PC restart": the System event log's own records of each restart Windows did not
//! plan, or a person or program asked for, in plain words. Kernel-Power 41 (Windows started again
//! without shutting down first, with the stop code if there was a blue screen), the bug check
//! report (WER-SystemErrorReporting 1001), EventLog 6008 (the last shutdown was unexpected) and
//! User32 1074 (a program or a person restarted or shut down the PC).

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::sysinfo::events::{attr, data, parse_utc, text};

/// The events [`classify`] reads, as an event log query.
pub const QUERY: &str = "*[System[\
(Provider[@Name='Microsoft-Windows-Kernel-Power'] and EventID=41) or \
(Provider[@Name='Microsoft-Windows-WER-SystemErrorReporting'] and EventID=1001) or \
(Provider[@Name='User32'] and EventID=1074) or \
(Provider[@Name='EventLog'] and EventID=6008)]]";

/// Records of one restart are this close together, or less.
const SAME_RESTART_SECS: i64 = 15 * 60;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[ts(export)]
pub enum Why {
    /// A blue screen: the stop code, its name and what usually causes it.
    StopCode {
        code: u32,
        name: String,
        words: String,
    },
    /// Windows started again with no shutdown and no stop code: the power was cut, the power
    /// button held, or the PC froze and was reset.
    PowerLost,
    /// A program or a person restarted or shut it down.
    Asked {
        by: String,
        reason: String,
        restart: bool,
    },
    /// Windows says the last shutdown was unexpected, and nothing more.
    Unexpected,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Restart {
    /// Unix seconds: when Windows wrote it down (at the next start for the unplanned ones).
    #[ts(type = "number")]
    pub at: i64,
    pub why: Why,
}

/// A Mac's restarts (3.2) from `last`'s boots and shutdowns (Unix seconds, any order): each
/// boot, newest first, at most `limit`. A boot that came after a shutdown, with no other boot
/// between, was asked for (a restart when within five minutes); one without was unexpected.
pub fn from_boots(boots: &[i64], shutdowns: &[i64], limit: usize) -> Vec<Restart> {
    let mut boots = boots.to_vec();
    boots.sort_unstable();
    boots.dedup();
    let mut out: Vec<Restart> = boots
        .iter()
        .enumerate()
        .map(|(i, &at)| {
            let before = if i == 0 { i64::MIN } else { boots[i - 1] };
            let shut = shutdowns
                .iter()
                .copied()
                .filter(|&s| s > before && s <= at)
                .max();
            let why = match shut {
                Some(s) => Why::Asked {
                    by: String::new(),
                    reason: String::new(),
                    restart: at - s <= 300,
                },
                None => Why::Unexpected,
            };
            Restart { at, why }
        })
        .collect();
    // The oldest boot has nothing before it to judge by.
    if out.first().is_some_and(|r| r.why == Why::Unexpected) {
        out.remove(0);
    }
    out.reverse();
    out.truncate(limit);
    out
}

/// One event, as `EvtRender` gives it, if it is one of [`QUERY`]'s.
pub fn classify(xml: &str) -> Option<Restart> {
    let provider = attr(xml, "Provider", "Name")?;
    let id: u32 = text(xml, "EventID")?.parse().ok()?;
    let at = parse_utc(attr(xml, "TimeCreated", "SystemTime")?)?;
    let why = match (provider, id) {
        ("Microsoft-Windows-Kernel-Power", 41) => {
            match data(xml, "BugcheckCode").and_then(|c| c.parse::<u32>().ok()) {
                Some(code) if code != 0 => stop(code),
                _ => Why::PowerLost,
            }
        }
        ("Microsoft-Windows-WER-SystemErrorReporting", 1001) => {
            // "0x00000124 (0x0000000000000000, …)"
            let p = data(xml, "param1")?;
            let hex = p.split_whitespace().next()?.trim_start_matches("0x");
            stop(u32::from_str_radix(hex, 16).ok()?)
        }
        ("User32", 1074) => {
            // "C:\Windows\System32\winlogon.exe (NAME)": the program's file, never the PC's name.
            let program = data(xml, "param1").unwrap_or("");
            let path = program.split(" (").next().unwrap_or(program);
            let file = path.rsplit(['\\', '/']).next().unwrap_or(path).to_owned();
            let reason = data(xml, "param3").unwrap_or("").to_owned();
            let restart = data(xml, "param5").is_some_and(|t| t.eq_ignore_ascii_case("restart"));
            Why::Asked {
                by: asker(&file),
                reason,
                restart,
            }
        }
        ("EventLog", 6008) => Why::Unexpected,
        _ => return None,
    };
    Some(Restart { at, why })
}

fn stop(code: u32) -> Why {
    let (name, words) = explain(code);
    Why::StopCode {
        code,
        name: name.to_owned(),
        words: words.to_owned(),
    }
}

/// Who a program file stands for.
fn asker(file: &str) -> String {
    match file.to_ascii_lowercase().as_str() {
        "winlogon.exe" | "explorer.exe" | "startmenuexperiencehost.exe" => "You, from Start".into(),
        "trustedinstaller.exe"
        | "mousocoreworker.exe"
        | "usoclient.exe"
        | "musnotification.exe"
        | "musnotificationux.exe"
        | "wuauclt.exe" => "Windows Update".into(),
        "shutdown.exe" => "The shutdown command".into(),
        "" => "A program".into(),
        _ => file.to_owned(),
    }
}

/// Joins the records of one restart: a stop code wins over "power lost" (the bug check report can
/// come in after Kernel-Power's record), and "unexpected" adds nothing to either. Newest first.
pub fn merge(mut events: Vec<Restart>) -> Vec<Restart> {
    events.sort_by_key(|e| e.at);
    let mut out: Vec<Restart> = Vec::new();
    for e in events {
        let near = out.last_mut().filter(|l| e.at - l.at <= SAME_RESTART_SECS);
        match (near, &e.why) {
            (Some(l), Why::StopCode { .. })
                if matches!(
                    l.why,
                    Why::PowerLost | Why::Unexpected | Why::StopCode { .. }
                ) =>
            {
                l.why = e.why.clone();
            }
            (Some(l), Why::PowerLost | Why::Unexpected) if !matches!(l.why, Why::Asked { .. }) => {
                if matches!(l.why, Why::Unexpected) {
                    l.why = e.why.clone();
                }
            }
            _ => out.push(e),
        }
    }
    out.reverse();
    out
}

/// A stop code's name, and in plain words what usually causes it.
pub fn explain(code: u32) -> (&'static str, &'static str) {
    match code {
        0x0A => ("IRQL_NOT_LESS_OR_EQUAL", "A driver used memory it should not have. Often a network, graphics or USB driver; update it, or undo a recent memory overclock."),
        0x1A => ("MEMORY_MANAGEMENT", "Windows found its memory in a state it should never be in. Often a RAM fault or an unstable memory overclock (XMP or EXPO); try the memory at its stock speed."),
        0x1E => ("KMODE_EXCEPTION_NOT_HANDLED", "A driver crashed. Update the driver installed or changed most recently."),
        0x3B => ("SYSTEM_SERVICE_EXCEPTION", "A driver or a part of Windows crashed. Often the graphics driver or antivirus; update them."),
        0x50 => ("PAGE_FAULT_IN_NONPAGED_AREA", "Memory was read that was not there. A driver, antivirus or faulty RAM."),
        0x7A => ("KERNEL_DATA_INPAGE_ERROR", "Windows could not read its memory back from the drive. Check the drive's health in Storage, and its cable."),
        0x7E => ("SYSTEM_THREAD_EXCEPTION_NOT_HANDLED", "A driver crashed. Update the driver installed or changed most recently."),
        0x9F => ("DRIVER_POWER_STATE_FAILURE", "A driver did not go to sleep or wake in time. Often graphics, Wi-Fi or USB drivers; update them."),
        0xBE => ("ATTEMPTED_WRITE_TO_READONLY_MEMORY", "A driver wrote where it may not. Update the driver installed most recently."),
        0xC2 => ("BAD_POOL_CALLER", "A driver misused Windows' memory. Update the driver installed most recently."),
        0xD1 => ("DRIVER_IRQL_NOT_LESS_OR_EQUAL", "A driver used memory it should not have. Often the network or graphics driver; update it."),
        0xEF => ("CRITICAL_PROCESS_DIED", "A process Windows cannot run without stopped. Damaged system files or a failing drive; check the drive in Storage."),
        0xF4 => ("CRITICAL_OBJECT_TERMINATION", "A process Windows cannot run without stopped. Often the system drive; check its health in Storage."),
        0xFC => ("ATTEMPTED_EXECUTE_OF_NOEXECUTE_MEMORY", "A driver ran code from memory that is not code. A driver, or faulty RAM."),
        0x101 => ("CLOCK_WATCHDOG_TIMEOUT", "A processor core stopped answering. Often an unstable CPU overclock or undervolt, or heat."),
        0x116 => ("VIDEO_TDR_FAILURE", "The graphics driver stopped responding and could not recover. Update or reinstall it; undo a GPU overclock."),
        0x119 => ("VIDEO_SCHEDULER_INTERNAL_ERROR", "The graphics card's work queue failed. Update the graphics driver; undo a GPU overclock."),
        0x124 => ("WHEA_UNCORRECTABLE_ERROR", "The hardware reported an error it could not correct. Often CPU or memory instability from an overclock or undervolt, or heat; set them back to stock."),
        0x133 => ("DPC_WATCHDOG_VIOLATION", "A driver took too long. Often a storage driver or an SSD's firmware; update them."),
        0x139 => ("KERNEL_SECURITY_CHECK_FAILURE", "A driver corrupted data Windows checks. A driver, or faulty RAM."),
        0x13A => ("KERNEL_MODE_HEAP_CORRUPTION", "A driver corrupted Windows' memory. Often the graphics or audio driver; update it."),
        0x144 => ("BUGCODE_USB3_DRIVER", "The USB driver failed. Try another port, or update the chipset driver."),
        0x154 => ("UNEXPECTED_STORE_EXCEPTION", "Windows' compressed memory failed. Often the system drive or RAM; check the drive in Storage."),
        0x1E2 | 0xE2 => ("MANUALLY_INITIATED_CRASH", "Someone or something asked for this crash on purpose (a debugging key, or a tool)."),
        _ => ("", "A stop code Clokrix has no words for. Its number can be looked up on Microsoft's bug check reference."),
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_macs_boots_and_shutdowns() {
        // Constructed: a restart, a crash, and a shutdown overnight.
        let boots = [1_000, 5_000, 9_000, 50_000];
        let shutdowns = [4_900, 20_000];
        let r = from_boots(&boots, &shutdowns, 10);
        let got: Vec<_> = r.iter().map(|r| (r.at, r.why.clone())).collect();
        let asked = |restart| Why::Asked {
            by: String::new(),
            reason: String::new(),
            restart,
        };
        assert_eq!(
            got,
            vec![
                (50_000, asked(false)),
                (9_000, Why::Unexpected),
                (5_000, asked(true)),
            ]
        );
        assert_eq!(from_boots(&boots, &shutdowns, 1).len(), 1);
        assert!(from_boots(&[], &[], 5).is_empty());
    }

    use super::*;

    fn ev(provider: &str, id: u32, at: &str, data: &[(&str, &str)]) -> String {
        let d: String = data
            .iter()
            .map(|(k, v)| format!("<Data Name='{k}'>{v}</Data>"))
            .collect();
        format!(
            "<Event><System><Provider Name='{provider}' Guid='{{x}}'/><EventID>{id}</EventID>\
             <TimeCreated SystemTime='{at}'/></System><EventData>{d}</EventData></Event>"
        )
    }

    #[test]
    fn a_blue_screen_with_its_stop_code() {
        let k = classify(&ev(
            "Microsoft-Windows-Kernel-Power",
            41,
            "2026-12-19T10:00:05.0000000Z",
            &[("BugcheckCode", "292")],
        ))
        .unwrap();
        let Why::StopCode { code, name, words } = k.why else {
            panic!()
        };
        assert_eq!(code, 0x124);
        assert_eq!(name, "WHEA_UNCORRECTABLE_ERROR");
        assert!(words.contains("overclock"));
        let w = classify(&ev(
            "Microsoft-Windows-WER-SystemErrorReporting",
            1001,
            "2026-12-19T10:01:00Z",
            &[("param1", "0x00000116 (0xffff, 0x0)")],
        ))
        .unwrap();
        assert!(matches!(w.why, Why::StopCode { code: 0x116, .. }));
    }

    #[test]
    fn power_lost_and_asked_for() {
        let p = classify(&ev(
            "Microsoft-Windows-Kernel-Power",
            41,
            "2026-12-19T10:00:05Z",
            &[("BugcheckCode", "0")],
        ))
        .unwrap();
        assert_eq!(p.why, Why::PowerLost);
        let a = classify(&ev(
            "User32",
            1074,
            "2026-12-18T22:00:00Z",
            &[
                (
                    "param1",
                    r"C:\Windows\servicing\TrustedInstaller.exe (DESKTOP-NAME)",
                ),
                ("param3", "Operating System: Upgrade (Planned)"),
                ("param5", "restart"),
            ],
        ))
        .unwrap();
        assert_eq!(
            a.why,
            Why::Asked {
                by: "Windows Update".into(),
                reason: "Operating System: Upgrade (Planned)".into(),
                restart: true
            }
        );
        // The PC's name in the record is never kept.
        assert!(!format!("{a:?}").contains("DESKTOP-NAME"));
        let me = classify(&ev(
            "User32",
            1074,
            "2026-12-18T22:00:00Z",
            &[
                ("param1", r"C:\Windows\System32\winlogon.exe (PC)"),
                ("param5", "power off"),
            ],
        ))
        .unwrap();
        assert!(
            matches!(me.why, Why::Asked { ref by, restart: false, .. } if by == "You, from Start")
        );
        assert!(classify(&ev(
            "Microsoft-Windows-Kernel-General",
            12,
            "2026-12-18T22:00:00Z",
            &[]
        ))
        .is_none());
    }

    #[test]
    fn one_restart_is_one_line() {
        let at = |s: i64| Restart {
            at: 1_000_000 + s,
            why: Why::Unexpected,
        };
        let lost = |s: i64| Restart {
            at: 1_000_000 + s,
            why: Why::PowerLost,
        };
        let code = |s: i64| Restart {
            at: 1_000_000 + s,
            why: stop(0x124),
        };
        // Unexpected, then Kernel-Power, then the bug check report: one blue screen.
        let m = merge(vec![code(120), at(0), lost(5)]);
        assert_eq!(m.len(), 1);
        assert!(matches!(m[0].why, Why::StopCode { code: 0x124, .. }));
        // Two restarts a day apart stay two, newest first.
        let m = merge(vec![lost(0), lost(86_400)]);
        assert_eq!(m.len(), 2);
        assert_eq!(m[0].at, 1_086_400);
        // Unexpected and power lost: power lost, at the first record of it.
        let m = merge(vec![at(0), lost(3)]);
        assert_eq!(m, vec![lost(0)]);
    }

    #[test]
    fn unknown_codes_still_say_something() {
        let (name, words) = explain(0xDEAD);
        assert!(name.is_empty());
        assert!(!words.is_empty());
    }
}
