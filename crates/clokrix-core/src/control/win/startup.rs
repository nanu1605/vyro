//! Turning a startup program on or off the way Task Manager does: its value under
//! `…\Explorer\StartupApproved\Run`, `Run32` or `StartupFolder` (`startup::approved_value`), in
//! the user's keys for the user's own programs and in the machine's (by the service) for every
//! user's. The program's own entry is never touched. A Store app's entry (3.3) has its switch
//! under its package's own key, as Task Manager and Windows Settings write it ([`PACKAGES`]).

use std::path::PathBuf;

use windows::Win32::Foundation::FILETIME;
use windows::Win32::System::Registry::HKEY;
use windows::Win32::System::SystemInformation::GetSystemTimeAsFileTime;

use super::super::startup::{approved_value, package_task};
use super::ControlError;
use crate::sysinfo::startup::approved_enabled;
use crate::sysinfo::win::APPROVED;
use crate::winutil::{self, Key, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};

const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
/// Where Windows keeps each Store app's startup entries: `<package family>\<entry>`, whose
/// `State` is a `StartupTaskState` (0 off, 1 turned off by you, 2 on; 3 and 4 by policy).
pub const PACKAGES: &str = r"Software\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppModel\SystemAppData";
const RUN32: &str = r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Run";

/// Where an entry's switch is: the hive, the `StartupApproved` subkey and the value's name; and
/// whether the entry itself is there.
fn place(id: &str) -> Result<(HKEY, &'static str, String), ControlError> {
    let (at, name) = id
        .split_once(':')
        .ok_or_else(|| ControlError::Refused("not a startup entry".into()))?;
    let folder = |var: &str| -> Option<PathBuf> {
        Some(
            PathBuf::from(std::env::var(var).ok()?)
                .join(r"Microsoft\Windows\Start Menu\Programs\Startup")
                .join(name),
        )
    };
    let listed = |root, path: &str| Key::open(root, path).is_some_and(|k| k.value(name).is_some());
    let (root, sub, there) = match at {
        "hkcu-run" => (HKEY_CURRENT_USER, "Run", listed(HKEY_CURRENT_USER, RUN)),
        "hklm-run" => (HKEY_LOCAL_MACHINE, "Run", listed(HKEY_LOCAL_MACHINE, RUN)),
        "hklm-run32" => (
            HKEY_LOCAL_MACHINE,
            "Run32",
            listed(HKEY_LOCAL_MACHINE, RUN32),
        ),
        "user-folder" => (
            HKEY_CURRENT_USER,
            "StartupFolder",
            folder("APPDATA").is_some_and(|p| p.is_file()),
        ),
        "common-folder" => (
            HKEY_LOCAL_MACHINE,
            "StartupFolder",
            folder("ProgramData").is_some_and(|p| p.is_file()),
        ),
        _ => return Err(ControlError::Refused("not a startup entry".into())),
    };
    if !there {
        return Err(ControlError::NotHere(format!("no startup entry {name}")));
    }
    Ok((root, sub, name.to_owned()))
}

/// A Store app's startup entry: the key its switch is in.
fn package(id: &str) -> Option<Result<String, ControlError>> {
    let name = id.strip_prefix("package:")?;
    let Some((family, task)) = package_task(name) else {
        return Some(Err(ControlError::Refused("not a startup entry".into())));
    };
    let path = format!(r"{PACKAGES}\{family}\{task}");
    Some(
        Key::open(HKEY_CURRENT_USER, &path)
            .and_then(|k| k.dword("State"))
            .map(|_| path)
            .ok_or_else(|| ControlError::NotHere(format!("no startup entry {name}"))),
    )
}

pub fn enabled(id: &str) -> Result<bool, ControlError> {
    if let Some(path) = package(id) {
        let state = Key::open(HKEY_CURRENT_USER, &path?).and_then(|k| k.dword("State"));
        return Ok(matches!(state, Some(2 | 4)));
    }
    let (root, sub, name) = place(id)?;
    let flag = Key::open(root, &format!(r"{APPROVED}\{sub}"))
        .and_then(|k| k.value(&name))
        .map(|v| v.data);
    Ok(approved_enabled(flag.as_deref()))
}

pub fn set(id: &str, on: bool) -> Result<(), ControlError> {
    if let Some(path) = package(id) {
        return winutil::set_dword(HKEY_CURRENT_USER, &path?, "State", if on { 2 } else { 1 })
            .map_err(|e| ControlError::Failed(format!("startup entry: {}", e.message())));
    }
    let (root, sub, name) = place(id)?;
    // SAFETY: returns the current time.
    let FILETIME {
        dwLowDateTime: lo,
        dwHighDateTime: hi,
    } = unsafe { GetSystemTimeAsFileTime() };
    let value = approved_value(on, (u64::from(hi) << 32) | u64::from(lo));
    winutil::set_binary(root, &format!(r"{APPROVED}\{sub}"), &name, &value)
        .map_err(|e| ControlError::Failed(format!("startup entry: {}", e.message())))
}
