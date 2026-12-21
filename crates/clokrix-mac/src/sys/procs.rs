//! Processes (libproc): each one's name, CPU time and memory. macOS lets a program read the
//! CPU time and memory of the user's own processes; others are listed without them.

use std::ffi::c_void;
use std::mem::size_of;

/// A process as read now.
#[derive(Debug, Clone, PartialEq)]
pub struct Proc {
    pub pid: i32,
    pub name: String,
    /// CPU time since it started, in nanoseconds; `None` where macOS keeps it from us.
    pub cpu_ns: Option<u64>,
    /// Memory it has resident, in bytes.
    pub resident: Option<u64>,
}

fn name_of(pid: i32) -> String {
    let mut buf = [0u8; 256];
    // SAFETY: the buffer is 256 bytes, NUL-terminated by the call.
    let n = unsafe { libc::proc_name(pid, buf.as_mut_ptr().cast::<c_void>(), buf.len() as u32) };
    let name = String::from_utf8_lossy(&buf[..n.max(0) as usize]).into_owned();
    if !name.is_empty() {
        return name;
    }
    let mut path = [0u8; libc::PROC_PIDPATHINFO_MAXSIZE as usize];
    // SAFETY: the buffer is the size the call writes at most.
    let n =
        unsafe { libc::proc_pidpath(pid, path.as_mut_ptr().cast::<c_void>(), path.len() as u32) };
    let p = String::from_utf8_lossy(&path[..n.max(0) as usize]).into_owned();
    p.rsplit('/').next().unwrap_or_default().to_string()
}

/// Every process, with `(numer, denom)` from [`super::host::timebase`] to turn CPU time into
/// nanoseconds.
pub fn list(timebase: (u32, u32)) -> Vec<Proc> {
    // SAFETY: asks how many there are.
    let n = unsafe { libc::proc_listallpids(std::ptr::null_mut(), 0) };
    if n <= 0 {
        return Vec::new();
    }
    let mut pids = vec![0i32; n as usize + 32];
    let bytes = (pids.len() * size_of::<i32>()) as i32;
    // SAFETY: `pids` holds `bytes` bytes.
    let n = unsafe { libc::proc_listallpids(pids.as_mut_ptr().cast::<c_void>(), bytes) };
    pids.truncate(n.max(0) as usize);
    let (numer, denom) = (u64::from(timebase.0), u64::from(timebase.1.max(1)));
    pids.into_iter()
        .filter(|&pid| pid > 0)
        .map(|pid| {
            // SAFETY: plain data, all zeros is valid.
            let mut info: libc::proc_taskinfo = unsafe { std::mem::zeroed() };
            let size = size_of::<libc::proc_taskinfo>() as i32;
            // SAFETY: `info` is `size` bytes.
            let got = unsafe {
                libc::proc_pidinfo(
                    pid,
                    libc::PROC_PIDTASKINFO,
                    0,
                    (&mut info as *mut libc::proc_taskinfo).cast(),
                    size,
                )
            };
            let ok = got == size;
            Proc {
                pid,
                name: name_of(pid),
                cpu_ns: ok.then(|| {
                    (info.pti_total_user + info.pti_total_system).saturating_mul(numer) / denom
                }),
                resident: ok.then_some(info.pti_resident_size),
            }
        })
        .collect()
}
