//! Health extras: why the PC restarted (the System log, `restarts`), and whether Windows Update
//! waits for a restart (the key Windows Update itself sets while it does).

use super::super::restarts::{classify, merge, Restart, QUERY};
use crate::winutil::{Key, HKEY_LOCAL_MACHINE};

/// The latest restarts Windows did not plan, or someone asked for, newest first.
pub fn restarts(limit: usize) -> Vec<Restart> {
    let mut found = Vec::new();
    crate::sysinfo::win::system_log(QUERY, 200, |xml| {
        if let Some(r) = classify(xml) {
            found.push(r);
        }
    });
    let mut list = merge(found);
    list.truncate(limit);
    list
}

/// Windows Update has installed something and waits for a restart.
pub fn update_restart() -> bool {
    Key::open(
        HKEY_LOCAL_MACHINE,
        r"SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired",
    )
    .is_some()
}
