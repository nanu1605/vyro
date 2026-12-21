//! Mounted volumes and their space (`getfsstat`).

use std::ffi::CStr;
use std::mem::size_of;

#[derive(Debug, Clone, PartialEq)]
pub struct Volume {
    pub mount: String,
    pub fs: String,
    pub total: u64,
    /// What programs can still write (APFS volumes share their container's free space).
    pub free: u64,
    pub read_only: bool,
}

fn text(b: &[libc::c_char]) -> String {
    // SAFETY: statfs's names are NUL-terminated within their arrays.
    unsafe { CStr::from_ptr(b.as_ptr()) }
        .to_string_lossy()
        .into_owned()
}

/// The volumes a person would see in Finder: local ones, not those macOS hides (its own
/// Preboot, VM, Update and Data volumes), and not virtual file systems.
pub fn list() -> Vec<Volume> {
    // SAFETY: asks how many there are.
    let n = unsafe { libc::getfsstat(std::ptr::null_mut(), 0, libc::MNT_NOWAIT) };
    if n <= 0 {
        return Vec::new();
    }
    // SAFETY: plain data, all zeros is valid.
    let mut buf: Vec<libc::statfs> = (0..n + 4).map(|_| unsafe { std::mem::zeroed() }).collect();
    let bytes = (buf.len() * size_of::<libc::statfs>()) as i32;
    // SAFETY: `buf` holds `bytes` bytes.
    let n = unsafe { libc::getfsstat(buf.as_mut_ptr(), bytes, libc::MNT_NOWAIT) };
    buf.truncate(n.max(0) as usize);
    buf.iter()
        .filter(|s| {
            s.f_flags & libc::MNT_LOCAL as u32 != 0 && s.f_flags & libc::MNT_DONTBROWSE as u32 == 0
        })
        .filter_map(|s| {
            let fs = text(&s.f_fstypename);
            if matches!(fs.as_str(), "devfs" | "autofs" | "nullfs" | "lifs") {
                return None;
            }
            let bsize = u64::from(s.f_bsize);
            Some(Volume {
                mount: text(&s.f_mntonname),
                fs,
                total: s.f_blocks.saturating_mul(bsize),
                free: s.f_bavail.saturating_mul(bsize),
                read_only: s.f_flags & libc::MNT_RDONLY as u32 != 0,
            })
        })
        .collect()
}
