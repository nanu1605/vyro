//! The kernel's counts (mach) and settings (sysctl).

use std::ffi::{c_void, CString};
use std::mem::size_of;
use std::ptr::null_mut;

use crate::memory::Pages;

/// `mach_timebase_info_data_t`.
#[repr(C)]
struct Timebase {
    numer: u32,
    denom: u32,
}

extern "C" {
    // Declared here rather than taken from libc, which points to the `mach2` crate for them.
    static mach_task_self_: libc::mach_port_t;
    fn mach_host_self() -> libc::mach_port_t;
    fn mach_timebase_info(info: *mut Timebase) -> libc::kern_return_t;
}

/// This task's port.
pub(crate) fn task_self() -> libc::mach_port_t {
    // SAFETY: set by the system before main and never changed.
    unsafe { mach_task_self_ }
}

/// The host's port, asked for once.
pub struct Host(libc::mach_port_t);

impl Host {
    pub fn new() -> Self {
        // SAFETY: no arguments; returns a send right to the host port.
        Host(unsafe { mach_host_self() })
    }

    /// Each core's ticks (user, system, idle, nice) since start.
    pub fn cpu_ticks(&self) -> Vec<[u32; 4]> {
        let mut count: libc::natural_t = 0;
        let mut info: libc::processor_info_array_t = null_mut();
        let mut info_count: libc::mach_msg_type_number_t = 0;
        // SAFETY: the kernel fills the three; the array is ours to deallocate.
        let kr = unsafe {
            libc::host_processor_info(
                self.0,
                libc::PROCESSOR_CPU_LOAD_INFO,
                &mut count,
                &mut info,
                &mut info_count,
            )
        };
        if kr != 0 || info.is_null() {
            return Vec::new();
        }
        let n = libc::CPU_STATE_MAX as usize;
        // SAFETY: `info_count` integers, `n` per core.
        let all = unsafe { std::slice::from_raw_parts(info, info_count as usize) };
        let out = all
            .chunks_exact(n)
            .take(count as usize)
            .map(|c| [c[0] as u32, c[1] as u32, c[2] as u32, c[3] as u32])
            .collect();
        // SAFETY: the array came from the kernel for this task.
        unsafe {
            libc::vm_deallocate(
                task_self(),
                info as libc::vm_address_t,
                info_count as usize * size_of::<libc::integer_t>(),
            );
        }
        out
    }

    /// The kernel's page counts.
    pub fn pages(&self) -> Option<Pages> {
        // SAFETY: plain data, all zeros is valid.
        let mut vm: libc::vm_statistics64 = unsafe { std::mem::zeroed() };
        let mut count = libc::HOST_VM_INFO64_COUNT;
        // SAFETY: the kernel fills up to `count` integers of `vm`.
        let kr = unsafe {
            libc::host_statistics64(
                self.0,
                libc::HOST_VM_INFO64,
                (&mut vm as *mut libc::vm_statistics64).cast(),
                &mut count,
            )
        };
        (kr == 0).then(|| Pages {
            free: u64::from(vm.free_count),
            active: u64::from(vm.active_count),
            inactive: u64::from(vm.inactive_count),
            speculative: u64::from(vm.speculative_count),
            wired: u64::from(vm.wire_count),
            purgeable: u64::from(vm.purgeable_count),
            external: u64::from(vm.external_page_count),
            internal: u64::from(vm.internal_page_count),
            compressor: u64::from(vm.compressor_page_count),
        })
    }
}

impl Default for Host {
    fn default() -> Self {
        Self::new()
    }
}

fn sysctl_bytes(name: &str) -> Option<Vec<u8>> {
    let name = CString::new(name).ok()?;
    let mut len = 0usize;
    // SAFETY: asks for the size first.
    if unsafe { libc::sysctlbyname(name.as_ptr(), null_mut(), &mut len, null_mut(), 0) } != 0 {
        return None;
    }
    let mut buf = vec![0u8; len];
    // SAFETY: `buf` holds `len` bytes.
    let r = unsafe {
        libc::sysctlbyname(
            name.as_ptr(),
            buf.as_mut_ptr().cast::<c_void>(),
            &mut len,
            null_mut(),
            0,
        )
    };
    (r == 0).then(|| {
        buf.truncate(len);
        buf
    })
}

/// A sysctl that is text (e.g. `machdep.cpu.brand_string`).
pub fn sysctl_text(name: &str) -> Option<String> {
    let b = sysctl_bytes(name)?;
    let end = b.iter().position(|&c| c == 0).unwrap_or(b.len());
    String::from_utf8(b[..end].to_vec())
        .ok()
        .filter(|s| !s.is_empty())
}

/// A sysctl that is a number of 4 or 8 bytes (e.g. `hw.memsize`, `hw.perflevel0.physicalcpu`).
pub fn sysctl_u64(name: &str) -> Option<u64> {
    let b = sysctl_bytes(name)?;
    match b.len() {
        8 => Some(u64::from_ne_bytes(b.try_into().ok()?)),
        4 => Some(u64::from(u32::from_ne_bytes(b.try_into().ok()?))),
        _ => None,
    }
}

/// Swap in use and in total, in bytes.
pub fn swap() -> Option<(u64, u64)> {
    let b = sysctl_bytes("vm.swapusage")?;
    if b.len() < size_of::<libc::xsw_usage>() {
        return None;
    }
    // SAFETY: the bytes are an `xsw_usage`, read unaligned.
    let x: libc::xsw_usage = unsafe { std::ptr::read_unaligned(b.as_ptr().cast()) };
    Some((x.xsu_used, x.xsu_total))
}

/// When the Mac started, Unix seconds.
pub fn boot_time() -> Option<i64> {
    let b = sysctl_bytes("kern.boottime")?;
    if b.len() < size_of::<libc::timeval>() {
        return None;
    }
    // SAFETY: the bytes are a `timeval`, read unaligned.
    let t: libc::timeval = unsafe { std::ptr::read_unaligned(b.as_ptr().cast()) };
    Some(t.tv_sec)
}

/// The local time now: weekday (Monday 0), hour, minute and second. None if it can't be read.
pub fn local_time() -> Option<(u32, u32, u32, u32)> {
    // SAFETY: `time` with no out-pointer returns the time; `localtime_r` fills the `tm` given.
    let now = unsafe { libc::time(null_mut()) };
    let mut tm: libc::tm = unsafe { std::mem::zeroed() };
    if unsafe { libc::localtime_r(&now, &mut tm) }.is_null() {
        return None;
    }
    let n = |v: libc::c_int| u32::try_from(v).unwrap_or(0);
    Some((
        n((tm.tm_wday + 6) % 7),
        n(tm.tm_hour),
        n(tm.tm_min),
        n(tm.tm_sec),
    ))
}

/// Mach absolute time units in nanoseconds (125/3 on Apple silicon).
pub fn timebase() -> (u32, u32) {
    let mut t = Timebase { numer: 0, denom: 0 };
    // SAFETY: fills the two numbers.
    let r = unsafe { mach_timebase_info(&mut t) };
    if r != 0 || t.denom == 0 {
        (1, 1)
    } else {
        (t.numer, t.denom)
    }
}
