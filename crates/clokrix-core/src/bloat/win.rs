//! What is on this PC of the list (3.3), and removing it: Store apps through Windows' own
//! `PackageManager`, as Windows Settings removes them for this user, and desktop programs by
//! opening the uninstaller their entry in Installed apps names.

use windows::core::{HSTRING, PCWSTR, PWSTR};
use windows::Management::Deployment::PackageManager;
use windows::Win32::Foundation::{CloseHandle, ERROR_CANCELLED};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::Shell::{ShellExecuteExW, SHELLEXECUTEINFOW};
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

use super::catalogue::KNOWN;
use super::{split_command, OnPc, Package, Process, Program};
use crate::control::win::{service, startup};
use crate::control::ControlError;
use crate::info::{StartupApp, StartupSource};
use crate::winutil::{self, Key, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};

const UNINSTALL: &str = r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall";
const UNINSTALL32: &str = r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall";

/// Everything on this PC the list could match.
pub fn scan() -> OnPc {
    let packages = packages();
    let mut startup = crate::sysinfo::win::startup_apps();
    startup.retain(|s| s.id.is_some());
    startup.extend(package_tasks(&packages));
    OnPc {
        packages: packages.into_iter().map(|(p, _)| p).collect(),
        services: KNOWN
            .iter()
            .flat_map(|k| k.services)
            .filter_map(|name| service::state(name).ok())
            .collect(),
        programs: programs(),
        processes: processes(),
        startup,
    }
}

/// This user's Store apps, each with its family name; frameworks are left out.
fn packages() -> Vec<(Package, String)> {
    let list = PackageManager::new()
        // An empty name is the user this runs as.
        .and_then(|m| m.FindPackagesByUserSecurityId(&HSTRING::new()));
    let list = match list {
        Ok(l) => l,
        Err(e) => {
            log::warn!("bloat: Windows does not list its apps: {}", e.message());
            return Vec::new();
        }
    };
    list.into_iter()
        .filter(|p| !p.IsFramework().unwrap_or(true))
        .filter_map(|p| {
            let id = p.Id().ok()?;
            Some((
                Package {
                    name: id.Name().ok()?.to_string(),
                    full: id.FullName().ok()?.to_string(),
                    path: p.InstalledPath().map(|p| p.to_string()).unwrap_or_default(),
                },
                id.FamilyName().ok()?.to_string(),
            ))
        })
        .collect()
}

/// The Store apps' own startup entries; each names its package as its command.
fn package_tasks(packages: &[(Package, String)]) -> Vec<StartupApp> {
    let mut out = Vec::new();
    for (p, family) in packages {
        let path = format!(r"{}\{family}", startup::PACKAGES);
        let Some(key) = Key::open(HKEY_CURRENT_USER, &path) else {
            continue;
        };
        for task in key.subkeys() {
            // Other things are kept beside them; only a startup entry has a `State`.
            let Some(state) = key.subkey(&task).and_then(|k| k.dword("State")) else {
                continue;
            };
            out.push(StartupApp {
                name: p.name.clone(),
                command: p.name.clone(),
                source: StartupSource::RegistryUser,
                enabled: matches!(state, 2 | 4),
                id: Some(format!("package:{family}!{task}")),
            });
        }
    }
    out
}

/// `text` with each `%NAME%` this process has a value for put in.
fn expand(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some((before, after)) = rest.split_once('%') {
        out.push_str(before);
        match after.split_once('%') {
            Some((name, tail)) if !name.is_empty() => {
                match std::env::var(name) {
                    Ok(v) => out.push_str(&v),
                    Err(_) => {
                        out.push('%');
                        out.push_str(name);
                        out.push('%');
                    }
                }
                rest = tail;
            }
            _ => {
                out.push('%');
                rest = after;
            }
        }
    }
    out.push_str(rest);
    out
}

/// The desktop programs in Windows' Installed apps, for every user and for this one.
fn programs() -> Vec<Program> {
    let mut out = Vec::new();
    for (root, path) in [
        (HKEY_LOCAL_MACHINE, UNINSTALL),
        (HKEY_LOCAL_MACHINE, UNINSTALL32),
        (HKEY_CURRENT_USER, UNINSTALL),
    ] {
        let Some(key) = Key::open(root, path) else {
            continue;
        };
        for sub in key.subkeys() {
            let Some(k) = key.subkey(&sub) else { continue };
            let Some(name) = k.string("DisplayName").filter(|n| !n.is_empty()) else {
                continue;
            };
            // Parts of another program, which Installed apps hides too.
            if k.dword("SystemComponent") == Some(1) {
                continue;
            }
            let msi = (k.dword("WindowsInstaller") == Some(1)
                && crate::control::is_guid(&sub)
                && sub.starts_with('{'))
            .then(|| sub.clone());
            let uninstall = k.string("UninstallString").map(|s| expand(&s));
            if uninstall.is_none() && msi.is_none() {
                continue;
            }
            out.push(Program {
                name,
                uninstall: uninstall.unwrap_or_default(),
                msi,
                location: k
                    .string("InstallLocation")
                    .map(|s| expand(s.trim_matches('"')))
                    .unwrap_or_default(),
            });
        }
    }
    out
}

/// Every process with its path and memory; the path is empty where Windows does not let this
/// user look.
fn processes() -> Vec<Process> {
    crate::live::processes()
        .into_iter()
        .filter(|p| p.pid > 4)
        .map(|p| Process {
            path: path_of(p.pid).unwrap_or_default(),
            pid: p.pid,
            name: p.name,
            ram_mb: p.private_ws as f64 / (1024.0 * 1024.0),
        })
        .collect()
}

fn path_of(pid: u32) -> Option<String> {
    // SAFETY: a plain open; closed below.
    let h = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) }.ok()?;
    let mut buf = [0u16; 1024];
    let mut len = buf.len() as u32;
    // SAFETY: the buffer and its length in characters; the handle is closed once.
    unsafe {
        let named =
            QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len);
        let _ = CloseHandle(h);
        named.ok()?;
    }
    Some(String::from_utf16_lossy(&buf[..len as usize]))
}

/// Takes a Store app off this user's Windows and waits for it.
pub fn remove(p: &Package) -> Result<(), ControlError> {
    let failed = |e: windows::core::Error| ControlError::Failed(e.message());
    let done = PackageManager::new()
        .and_then(|m| m.RemovePackageAsync(&HSTRING::from(&p.full)))
        .and_then(|op| op.join())
        .map_err(failed)?;
    let code = done.ExtendedErrorCode().map_err(failed)?;
    if code.is_err() {
        let why = done.ErrorText().map(|t| t.to_string()).unwrap_or_default();
        let why = why.trim().trim_end_matches('.').to_owned();
        return Err(ControlError::Failed(if why.is_empty() {
            code.message()
        } else {
            why
        }));
    }
    log::info!("bloat: removed {}", p.full);
    Ok(())
}

/// Opens a desktop program's own uninstaller; it asks for whatever it needs itself.
pub fn uninstall(p: &Program) -> Result<(), ControlError> {
    let (exe, args) = match &p.msi {
        Some(code) => {
            let dir = winutil::system_dir()
                .ok_or_else(|| ControlError::Failed("no Windows folder".into()))?;
            let exe = dir.join("msiexec.exe").display().to_string();
            (exe, format!("/X{code}"))
        }
        None => split_command(&p.uninstall)
            .filter(|(exe, _)| std::path::Path::new(exe).is_file())
            .ok_or_else(|| ControlError::OnlyInSettings("ms-settings:appsfeatures".into()))?,
    };
    let file = HSTRING::from(&exe);
    let params = HSTRING::from(&args);
    let mut info = SHELLEXECUTEINFOW {
        cbSize: size_of::<SHELLEXECUTEINFOW>() as u32,
        lpFile: PCWSTR(file.as_ptr()),
        lpParameters: PCWSTR(params.as_ptr()),
        nShow: SW_SHOWNORMAL.0,
        ..Default::default()
    };
    // SAFETY: a filled-in structure whose strings outlive the call.
    unsafe { ShellExecuteExW(&mut info) }.map_err(|e| {
        if e.code() == ERROR_CANCELLED.to_hresult() {
            ControlError::Refused("you said no at Windows' prompt".into())
        } else {
            ControlError::Failed(e.message())
        }
    })?;
    log::info!("bloat: opened the uninstaller of {}", p.name);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn variables_are_put_in_and_stray_signs_kept() {
        let root = std::env::var("SystemRoot").unwrap();
        assert_eq!(expand(r"%SystemRoot%\x.exe"), format!(r"{root}\x.exe"));
        assert_eq!(
            expand("100% %NoSuchClokrixName%"),
            "100% %NoSuchClokrixName%"
        );
        assert_eq!(expand("a%"), "a%");
    }

    /// Reads only: what of the list this runner has. Nothing is stopped or removed.
    #[test]
    fn reads_what_is_on_this_pc() {
        let pc = scan();
        assert!(!pc.processes.is_empty());
        assert!(pc.processes.iter().any(|p| !p.path.is_empty()));
        assert!(!pc.programs.is_empty(), "no installed programs");
        eprintln!(
            "{} packages, {} programs, {} startup entries",
            pc.packages.len(),
            pc.programs.len(),
            pc.startup.len()
        );
        for i in super::super::list(&pc).items {
            eprintln!(
                "{} running {} {:.0} MB services {:?}",
                i.name, i.running, i.ram_mb, i.services
            );
        }
    }
}
