//! System information (Phase 1): OS, uptime, security posture, startup apps, power history.
//! Decoders are platform-neutral and fixture-tested; Windows collection lives in `win`.

pub mod events;
pub mod os;
pub mod startup;
#[cfg(windows)]
pub(crate) mod win;

use crate::info::SystemInfo;

/// How many power events to keep.
pub const POWER_EVENT_LIMIT: usize = 30;

/// Unexpected shutdowns and hardware errors since `since` from the System event log (the
/// Performance Score's Stability); `None` where it cannot be read.
pub fn stability_counts(since: i64) -> Option<crate::score::StabilityCounts> {
    #[cfg(windows)]
    return win::stability_counts(since);
    #[cfg(not(windows))]
    {
        let _ = since;
        None
    }
}

/// Unexpected shutdowns, display driver resets and GPU hangs since `since` (GPU tuning's crash
/// guard); none where the logs cannot be read.
pub fn gpu_crashes(since: i64) -> Vec<(i64, crate::gpu_tune::CrashKind)> {
    #[cfg(windows)]
    return win::gpu_crashes(since);
    #[cfg(not(windows))]
    {
        let _ = since;
        Vec::new()
    }
}

/// Windows' build number (`CurrentBuildNumber`), e.g. 26100; 0 where it cannot be read or off
/// Windows.
pub fn windows_build() -> u32 {
    #[cfg(windows)]
    {
        use crate::winutil::{Key, HKEY_LOCAL_MACHINE};
        Key::open(
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\Microsoft\Windows NT\CurrentVersion",
        )
        .and_then(|k| {
            k.string("CurrentBuildNumber")
                .or_else(|| k.string("CurrentBuild"))
        })
        .and_then(|b| b.trim().parse().ok())
        .unwrap_or(0)
    }
    #[cfg(not(windows))]
    0
}

/// The system's name and version, for what the checkout is told of the computer: Windows' as
/// Settings shows it, or a Mac's as "macOS 15.2" (3.1).
pub fn os_version() -> Option<String> {
    #[cfg(target_os = "macos")]
    return clokrix_mac::sys::host::sysctl_text("kern.osproductversion")
        .map(|v| format!("macOS {v}"));
    #[cfg(not(target_os = "macos"))]
    windows_version()
}

/// Windows' name and version as Settings shows them, e.g. "Windows 11 Pro 25H2" (2.6: told the
/// checkout with a key). Quick: the registry only. `None` off Windows or where it cannot be read.
pub fn windows_version() -> Option<String> {
    #[cfg(windows)]
    {
        let o = win::os_info();
        let name = o.name?;
        Some(match o.display_version {
            Some(v) => format!("{name} {v}"),
            None => name,
        })
    }
    #[cfg(not(windows))]
    None
}

/// Windows' "Transparency effects" (Settings → Personalisation → Colours); on where it cannot be
/// read, as Windows has it by default. On a Mac (3.1), off when Accessibility → Display's "Reduce
/// transparency" is on.
pub fn transparency_effects() -> bool {
    #[cfg(target_os = "macos")]
    return !clokrix_mac::sys::appearance::reduce_transparency();
    #[cfg(windows)]
    {
        use crate::winutil::{Key, HKEY_CURRENT_USER};
        Key::open(
            HKEY_CURRENT_USER,
            r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",
        )
        .and_then(|k| k.dword("EnableTransparency"))
        .is_none_or(|v| v != 0)
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    true
}

/// Windows' accent colour (Settings → Personalisation → Colours) as `#rrggbb` (3.0: one of the
/// accent's choices), through Windows' own `UISettings`; a Mac's (System Settings → Appearance,
/// 3.1) through AppKit; `None` elsewhere or where it cannot be read.
pub fn accent_colour() -> Option<String> {
    #[cfg(target_os = "macos")]
    return clokrix_mac::sys::appearance::accent_colour();
    #[cfg(windows)]
    {
        use windows::UI::ViewManagement::{UIColorType, UISettings};
        let c = UISettings::new()
            .and_then(|s| s.GetColorValue(UIColorType::Accent))
            .map_err(|e| log::debug!("accent colour: {e}"))
            .ok()?;
        Some(format!("#{:02x}{:02x}{:02x}", c.R, c.G, c.B))
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    None
}

/// The active power plan's name, e.g. "Balanced" (a benchmark run's setup); `None` where it
/// cannot be read.
pub fn power_plan() -> Option<String> {
    #[cfg(windows)]
    return win::power_plan();
    #[cfg(not(windows))]
    None
}

/// Collects system information. Slow-ish (event log, Task Scheduler, WMI): call once, off the
/// UI thread. `hypervisor_present` comes from CPUID (see `hwid`).
pub fn collect(hypervisor_present: Option<bool>) -> SystemInfo {
    let mut info = SystemInfo::default();
    info.os.architecture = Some(std::env::consts::ARCH.to_owned());

    #[cfg(windows)]
    {
        win::init_com();
        let now = crate::unix_now();
        info.os = win::os_info();
        info.boot_time = win::boot_time(now);
        info.elevated = win::elevated();
        info.security = win::security(hypervisor_present, info.elevated == Some(true));
        info.processes = win::processes();
        info.startup_apps = win::startup_apps();
        info.power_events = win::power_events(POWER_EVENT_LIMIT);
    }
    #[cfg(target_os = "macos")]
    {
        info.security.hypervisor_present = hypervisor_present;
        crate::mac::system(&mut info);
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        info.os.name = Some(std::env::consts::OS.to_owned());
        info.security.hypervisor_present = hypervisor_present;
    }
    info
}

/// BitLocker protection of the system drive. Needs administrator rights, so the sensor service
/// answers it for the unelevated UI; `None` when unknown.
pub fn bitlocker_system_drive() -> Option<bool> {
    #[cfg(windows)]
    {
        win::init_com();
        win::bitlocker_system_drive()
    }
    #[cfg(not(windows))]
    None
}

/// Fills the time-dependent fields for a response produced at `now`.
pub fn with_uptime(mut info: SystemInfo, now: i64) -> SystemInfo {
    info.uptime_secs = info.boot_time.map(|b| (now - b).max(0));
    #[cfg(windows)]
    {
        // Process counts are cheap and change constantly; refresh them per request.
        info.processes = win::processes();
    }
    info
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uptime_is_derived_from_boot_time() {
        let info = SystemInfo {
            boot_time: Some(1_000),
            ..Default::default()
        };
        assert_eq!(with_uptime(info, 4_600).uptime_secs, Some(3_600));
        assert_eq!(with_uptime(SystemInfo::default(), 10).uptime_secs, None);
    }

    #[test]
    fn collect_runs_on_any_host() {
        let info = collect(Some(false));
        assert!(info.os.architecture.is_some());
    }

    /// On a real Windows machine (CI), the collectors must produce the basics.
    #[cfg(windows)]
    #[test]
    fn windows_system_info_is_populated() {
        let info = with_uptime(collect(None), crate::unix_now());
        assert!(info
            .os
            .name
            .as_deref()
            .is_some_and(|n| n.starts_with("Windows")));
        assert!(info.os.build.is_some());
        assert_eq!(info.os.architecture.as_deref(), Some("x64"));
        assert!(info.uptime_secs.unwrap() > 0);
        assert!(info.elevated.is_some());
        assert!(info.processes.processes.unwrap() > 0);
        assert!(info.security.uefi.is_some());
    }
}
