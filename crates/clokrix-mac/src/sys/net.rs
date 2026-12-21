//! Network interfaces and their byte counters (`getifaddrs`).

use std::ffi::CStr;

/// An interface's counters, as read now.
#[derive(Debug, Clone, PartialEq)]
pub struct Iface {
    pub name: String,
    pub up: bool,
    /// Bytes received and sent since it came up. 32-bit counters: they wrap at 4 GiB.
    pub rx: u32,
    pub tx: u32,
}

/// Every interface but the loopback, with its counters.
pub fn interfaces() -> Vec<Iface> {
    let mut head: *mut libc::ifaddrs = std::ptr::null_mut();
    // SAFETY: fills a list we free below.
    if unsafe { libc::getifaddrs(&mut head) } != 0 {
        return Vec::new();
    }
    let mut out = Vec::new();
    let mut at = head;
    while !at.is_null() {
        // SAFETY: a node of the list from getifaddrs.
        let ifa = unsafe { &*at };
        at = ifa.ifa_next;
        // SAFETY: an address pointer from the same list, read only when not null.
        let link = !ifa.ifa_addr.is_null()
            && i32::from(unsafe { (*ifa.ifa_addr).sa_family }) == libc::AF_LINK;
        if !link || ifa.ifa_data.is_null() {
            continue;
        }
        // SAFETY: a NUL-terminated name.
        let name = unsafe { CStr::from_ptr(ifa.ifa_name) }
            .to_string_lossy()
            .into_owned();
        if ifa.ifa_flags & libc::IFF_LOOPBACK as u32 != 0 {
            continue;
        }
        // SAFETY: for AF_LINK entries `ifa_data` is the interface's `if_data`.
        let data = unsafe { &*(ifa.ifa_data as *const libc::if_data) };
        out.push(Iface {
            name,
            up: ifa.ifa_flags & libc::IFF_UP as u32 != 0,
            rx: data.ifi_ibytes,
            tx: data.ifi_obytes,
        });
    }
    // SAFETY: the list from getifaddrs above.
    unsafe { libc::freeifaddrs(head) };
    out
}
