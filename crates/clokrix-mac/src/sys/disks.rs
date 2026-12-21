//! Asks `diskutil` (macOS's own command) about a volume or a disk (3.1.2).

use std::process::Command;

pub use crate::disks::Disk;
use crate::disks::{parse_info, physical_of, valid_device};

/// `diskutil info -plist <what>`: a mount point or a device name.
pub fn info(what: &str) -> Option<Disk> {
    let out = Command::new("/usr/sbin/diskutil")
        .args(["info", "-plist", what])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    parse_info(&out.stdout)
}

/// The volume mounted at `mount`, and the whole physical disk it is on (where `diskutil` names
/// one). An APFS container's store is a partition, so its disk is asked for in turn.
pub fn volume_and_disk(mount: &str) -> Option<(Disk, Option<Disk>)> {
    let volume = info(mount)?;
    let mut disk = None;
    let mut next = physical_of(&volume);
    // A partition's whole disk is at most a step or two away; never loop.
    for _ in 0..3 {
        let Some(name) = next.take().filter(|n| valid_device(n)) else {
            break;
        };
        let Some(d) = info(&name) else {
            break;
        };
        if d.whole && d.physical != Some(false) {
            disk = Some(d);
            break;
        }
        next = physical_of(&d);
    }
    Some((volume, disk))
}
