//! Bloatware (3.3; the owner, 2026-12-22: "Clokrix should say how many bloatware's are currently
//! running on Windows, and if user want to clean those bloatware's, they should be able to select
//! which one they want to remove or stop if it is a service").
//!
//! What counts is a fixed list ([`catalogue::KNOWN`]), never a guess: extras that came with
//! Windows or the PC, each with what it is and what stops working without it. [`list`] matches
//! that list against what is on the PC ([`OnPc`], read by `win::scan`), so everything here is
//! pure but `win`.
//!
//! - **Stop** ends its processes, turns its services off and keeps it from starting at sign-in.
//!   The last two are [`crate::control::Setting`]s, so each is kept with its Undo. The service
//!   takes only the services this list names ([`known_service`]).
//! - **Remove** takes a Store app off this user's Windows, as Windows Settings does, and opens a
//!   desktop program's own uninstaller. Neither can be undone from Clokrix.
//!
//! The page asks by an entry's id only: what that means is found again here, never sent.

pub mod catalogue;
#[cfg(windows)]
pub mod win;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::actions::process::file_name;
use crate::control::ServiceStart;
use crate::info::StartupApp;
use catalogue::KNOWN;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "BloatGroup")]
pub enum Group {
    /// Windows' own extras.
    Windows,
    /// Security trials that came with the PC.
    Trials,
    /// The PC maker's.
    Maker,
    /// Helpers other programs leave running.
    Helpers,
    /// Other apps put on new PCs.
    Preloaded,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "BloatCare")]
pub enum Care {
    /// Most people miss nothing.
    Fine,
    /// Many people use it: look at what goes first.
    Check,
}

/// One extra Clokrix knows.
#[derive(Debug, Clone, Copy)]
pub struct Known {
    pub id: &'static str,
    pub name: &'static str,
    pub group: Group,
    pub care: Care,
    /// What it is.
    pub what: &'static str,
    /// What stops working without it.
    pub without: &'static str,
    /// Its Store packages, by name (the part before the first `_`).
    pub packages: &'static [&'static str],
    /// Its Windows services, by the name Windows runs them under.
    pub services: &'static [&'static str],
    /// How its entries in Windows' installed apps begin.
    pub programs: &'static [&'static str],
    /// Its processes, in lower case.
    pub exes: &'static [&'static str],
}

/// Whether Clokrix's service may change the Windows service `name`: one the list has.
pub fn known_service(name: &str) -> bool {
    KNOWN
        .iter()
        .flat_map(|k| k.services)
        .any(|s| s.eq_ignore_ascii_case(name))
}

/// A Store app on this PC, for this user.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Package {
    pub name: String,
    /// Name, version, architecture and publisher: what removes it.
    pub full: String,
    pub path: String,
}

/// A Windows service on this PC.
#[derive(Debug, Clone, PartialEq)]
pub struct Service {
    pub name: String,
    pub start: ServiceStart,
    pub running: bool,
    pub pid: u32,
}

/// A desktop program in Windows' installed apps.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Program {
    pub name: String,
    /// The command its entry gives for removing it.
    pub uninstall: String,
    /// Its Windows Installer product code, when that installed it.
    pub msi: Option<String>,
    /// Its folder; empty when the entry does not say.
    pub location: String,
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Process {
    pub pid: u32,
    pub name: String,
    /// Its full path; empty for one Windows does not let Clokrix look at.
    pub path: String,
    pub ram_mb: f64,
}

/// What is on the PC, for [`list`] to match.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct OnPc {
    pub packages: Vec<Package>,
    pub services: Vec<Service>,
    pub programs: Vec<Program>,
    pub processes: Vec<Process>,
    pub startup: Vec<StartupApp>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct BloatService {
    pub name: String,
    pub start: ServiceStart,
    pub running: bool,
}

/// One extra found on this PC.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct BloatItem {
    pub id: String,
    pub name: String,
    pub group: Group,
    pub care: Care,
    pub what: String,
    pub without: String,
    /// A process or a service of its runs now.
    pub running: bool,
    pub processes: u32,
    /// What its processes hold.
    #[serde(rename = "ramMB")]
    pub ram_mb: f64,
    pub services: Vec<BloatService>,
    /// How many of its startup entries are on.
    pub at_sign_in: u32,
    /// There is something to stop: it runs, or would start by itself.
    pub can_stop: bool,
    /// It is a Store app Windows removes at once.
    pub store: bool,
    /// Removing it opens its own uninstaller.
    pub uninstaller: bool,
}

/// The extras on this PC: those running first, the most memory first.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Bloat {
    pub items: Vec<BloatItem>,
    /// How many of them run now.
    pub running: u32,
    #[serde(rename = "ramMB")]
    pub ram_mb: f64,
}

/// What of the PC belongs to one entry of the list.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Parts {
    pub packages: Vec<Package>,
    pub services: Vec<Service>,
    pub programs: Vec<Program>,
    pub processes: Vec<Process>,
    pub startup: Vec<StartupApp>,
}

impl Parts {
    /// Nothing of it is installed. A process alone does not count: another program may share its
    /// name.
    pub fn is_empty(&self) -> bool {
        self.packages.is_empty() && self.services.is_empty() && self.programs.is_empty()
    }
}

/// `path` is inside `folder` (a drive's root, or no folder, holds nothing here).
fn inside(path: &str, folder: &str) -> bool {
    let folder = folder.trim().trim_end_matches(['\\', '/']);
    if folder.matches('\\').count() < 2 {
        return false;
    }
    let (p, f) = (path.to_lowercase(), folder.to_lowercase());
    p.len() > f.len() && p.starts_with(&f) && p[f.len()..].starts_with('\\')
}

/// `name` begins with `with`, and the next character does not go on with the word.
fn begins(name: &str, with: &str) -> bool {
    let (n, w) = (name.trim().to_lowercase(), with.to_lowercase());
    n.strip_prefix(&w)
        .is_some_and(|rest| !rest.starts_with(char::is_alphanumeric))
}

/// The program a command runs: the quoted part, or up to `.exe`; and the rest of it.
pub fn split_command(command: &str) -> Option<(String, String)> {
    let c = command.trim();
    if let Some(rest) = c.strip_prefix('"') {
        let (exe, args) = rest.split_once('"')?;
        return (!exe.is_empty()).then(|| (exe.to_owned(), args.trim().to_owned()));
    }
    // An unquoted path may have spaces: it ends at the first `.exe` before a space or the end.
    let lower = c.to_ascii_lowercase();
    let mut from = 0;
    while let Some(at) = lower[from..].find(".exe") {
        let end = from + at + 4;
        if c[end..].is_empty() || c[end..].starts_with([' ', ',']) {
            let args = c[end..].trim_start_matches(',').trim();
            return Some((c[..end].to_owned(), args.to_owned()));
        }
        from = end;
    }
    None
}

/// What of `pc` belongs to `k`.
pub fn parts(k: &Known, pc: &OnPc) -> Parts {
    let packages: Vec<Package> = pc
        .packages
        .iter()
        .filter(|p| k.packages.iter().any(|n| n.eq_ignore_ascii_case(&p.name)))
        .cloned()
        .collect();
    let services: Vec<Service> = pc
        .services
        .iter()
        .filter(|s| k.services.iter().any(|n| n.eq_ignore_ascii_case(&s.name)))
        .cloned()
        .collect();
    let programs: Vec<Program> = pc
        .programs
        .iter()
        .filter(|p| k.programs.iter().any(|n| begins(&p.name, n)))
        .cloned()
        .collect();
    let folders: Vec<&str> = packages
        .iter()
        .map(|p| p.path.as_str())
        .chain(programs.iter().map(|p| p.location.as_str()))
        .collect();
    let its_exe = |name: &str| k.exes.iter().any(|e| e.eq_ignore_ascii_case(name));
    let processes = pc
        .processes
        .iter()
        .filter(|p| {
            // A service's own process counts; one several services share (svchost) is not its.
            let service = services
                .iter()
                .any(|s| s.running && s.pid != 0 && s.pid == p.pid)
                && !p.name.eq_ignore_ascii_case("svchost.exe");
            service || its_exe(&p.name) || folders.iter().any(|f| inside(&p.path, f))
        })
        .cloned()
        .collect();
    let startup = pc
        .startup
        .iter()
        .filter(|s| {
            s.id.is_some()
                && (packages
                    .iter()
                    .any(|p| s.command.eq_ignore_ascii_case(&p.name))
                    || split_command(&s.command).is_some_and(|(exe, _)| {
                        its_exe(file_name(&exe)) || folders.iter().any(|f| inside(&exe, f))
                    }))
        })
        .cloned()
        .collect();
    Parts {
        packages,
        services,
        programs,
        processes,
        startup,
    }
}

/// The entry `id` names, and what of the PC belongs to it; `None` for one not on this PC.
pub fn find(id: &str, pc: &OnPc) -> Option<(&'static Known, Parts)> {
    let k = KNOWN.iter().find(|k| k.id == id)?;
    let p = parts(k, pc);
    (!p.is_empty()).then_some((k, p))
}

fn item(k: &Known, p: &Parts) -> BloatItem {
    let services: Vec<BloatService> = p
        .services
        .iter()
        .map(|s| BloatService {
            name: s.name.clone(),
            start: s.start,
            running: s.running,
        })
        .collect();
    let at_sign_in = p.startup.iter().filter(|s| s.enabled).count();
    let running = !p.processes.is_empty() || services.iter().any(|s| s.running);
    let starts = at_sign_in > 0
        || services
            .iter()
            .any(|s| matches!(s.start, ServiceStart::Automatic | ServiceStart::Delayed));
    BloatItem {
        id: k.id.into(),
        name: k.name.into(),
        group: k.group,
        care: k.care,
        what: k.what.into(),
        without: k.without.into(),
        running,
        processes: u32::try_from(p.processes.len()).unwrap_or(u32::MAX),
        ram_mb: p.processes.iter().map(|x| x.ram_mb).sum(),
        services,
        at_sign_in: u32::try_from(at_sign_in).unwrap_or(u32::MAX),
        can_stop: running || starts,
        store: !p.packages.is_empty(),
        uninstaller: !p.programs.is_empty(),
    }
}

/// The extras on this PC.
pub fn list(pc: &OnPc) -> Bloat {
    let mut items: Vec<BloatItem> = KNOWN
        .iter()
        .filter_map(|k| {
            let p = parts(k, pc);
            // A service turned off and not running, with nothing to remove, is dealt with.
            let off = p.packages.is_empty()
                && p.programs.is_empty()
                && p.services
                    .iter()
                    .all(|s| !s.running && s.start == ServiceStart::Disabled);
            (!p.is_empty() && !off).then(|| item(k, &p))
        })
        .collect();
    items.sort_by(|a, b| {
        b.running
            .cmp(&a.running)
            .then(b.ram_mb.total_cmp(&a.ram_mb))
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    Bloat {
        running: u32::try_from(items.iter().filter(|i| i.running).count()).unwrap_or(u32::MAX),
        ram_mb: items.iter().map(|i| i.ram_mb).sum(),
        items,
    }
}

#[cfg(test)]
mod tests;
