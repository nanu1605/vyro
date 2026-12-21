//! A Mac's network adapters (3.1.2): interfaces and addresses from `getifaddrs`, names from
//! `networksetup`, the router from `route`, DNS from `scutil` (all no administrator rights), and
//! Wi-Fi's numbers from CoreWLAN. The Wi-Fi network's name needs Location access, so it is not
//! read.

use std::collections::BTreeMap;
use std::ffi::CStr;
use std::net::{Ipv4Addr, Ipv6Addr};
use std::process::Command;

use objc2_core_wlan::CWWiFiClient;

use crate::netinfo::{mac_text, parse_default_route, parse_dns, parse_ports, prefix};
pub use crate::netinfo::{Addrs, Dns, Port, Wifi};

fn run(path: &str, args: &[&str]) -> Option<String> {
    let out = Command::new(path).args(args).output().ok()?;
    out.status
        .success()
        .then(|| String::from_utf8_lossy(&out.stdout).into_owned())
}

/// The hardware ports System Settings lists.
pub fn ports() -> Vec<Port> {
    run("/usr/sbin/networksetup", &["-listallhardwareports"])
        .map(|t| parse_ports(&t))
        .unwrap_or_default()
}

/// The default route's router and interface.
pub fn default_route() -> Option<(String, String)> {
    run("/sbin/route", &["-n", "get", "default"]).and_then(|t| parse_default_route(&t))
}

pub fn dns() -> Dns {
    run("/usr/sbin/scutil", &["--dns"])
        .map(|t| parse_dns(&t))
        .unwrap_or_default()
}

/// The bytes of a socket address's IP and of its netmask.
///
/// # Safety
/// `addr` and `mask` are null or point at socket addresses of `family`.
unsafe fn ip(
    family: i32,
    addr: *const libc::sockaddr,
    mask: *const libc::sockaddr,
) -> Option<String> {
    if addr.is_null() {
        return None;
    }
    if family == libc::AF_INET {
        // SAFETY: an AF_INET address (the caller's promise).
        let a = unsafe { &*(addr as *const libc::sockaddr_in) };
        let ip = Ipv4Addr::from(u32::from_be(a.sin_addr.s_addr));
        let len = if mask.is_null() {
            32
        } else {
            // SAFETY: its netmask, of the same family.
            let m = unsafe { &*(mask as *const libc::sockaddr_in) };
            prefix(&m.sin_addr.s_addr.to_ne_bytes())
        };
        Some(format!("{ip}/{len}"))
    } else {
        // SAFETY: an AF_INET6 address (the caller's promise).
        let a = unsafe { &*(addr as *const libc::sockaddr_in6) };
        let mut b = a.sin6_addr.s6_addr;
        // A link-local address carries its interface's index in its second word here.
        if b[0] == 0xFE && b[1] & 0xC0 == 0x80 {
            b[2] = 0;
            b[3] = 0;
        }
        let len = if mask.is_null() {
            128
        } else {
            // SAFETY: its netmask, of the same family.
            let m = unsafe { &*(mask as *const libc::sockaddr_in6) };
            prefix(&m.sin6_addr.s6_addr)
        };
        Some(format!("{}/{len}", Ipv6Addr::from(b)))
    }
}

/// Every interface but the loopback, with its state and addresses.
pub fn addresses() -> Vec<Addrs> {
    let mut head: *mut libc::ifaddrs = std::ptr::null_mut();
    // SAFETY: fills a list we free below.
    if unsafe { libc::getifaddrs(&mut head) } != 0 {
        return Vec::new();
    }
    let mut by_name: BTreeMap<String, Addrs> = BTreeMap::new();
    let mut at = head;
    while !at.is_null() {
        // SAFETY: a node of the list from getifaddrs.
        let ifa = unsafe { &*at };
        at = ifa.ifa_next;
        if ifa.ifa_flags & libc::IFF_LOOPBACK as u32 != 0 || ifa.ifa_addr.is_null() {
            continue;
        }
        // SAFETY: a NUL-terminated name.
        let name = unsafe { CStr::from_ptr(ifa.ifa_name) }
            .to_string_lossy()
            .into_owned();
        let entry = by_name.entry(name.clone()).or_insert_with(|| Addrs {
            name,
            ..Default::default()
        });
        entry.up = ifa.ifa_flags & libc::IFF_UP as u32 != 0;
        entry.running = ifa.ifa_flags & libc::IFF_RUNNING as u32 != 0;
        // SAFETY: not null (checked above).
        let family = i32::from(unsafe { (*ifa.ifa_addr).sa_family });
        match family {
            libc::AF_LINK => {
                if !ifa.ifa_data.is_null() {
                    // SAFETY: for AF_LINK entries `ifa_data` is the interface's `if_data`.
                    let data = unsafe { &*(ifa.ifa_data as *const libc::if_data) };
                    entry.mtu = (data.ifi_mtu > 0).then_some(data.ifi_mtu);
                    entry.baud = (data.ifi_baudrate > 0).then_some(u64::from(data.ifi_baudrate));
                }
                // SAFETY: an AF_LINK address is a sockaddr_dl.
                let dl = unsafe { &*(ifa.ifa_addr as *const libc::sockaddr_dl) };
                let (start, len) = (usize::from(dl.sdl_nlen), usize::from(dl.sdl_alen));
                // The address follows the name, within the sockaddr's own length.
                let room = usize::from(dl.sdl_len).saturating_sub(8);
                if len == 6 && start + len <= room {
                    // SAFETY: `start + len` bytes are within the sockaddr (checked above).
                    let bytes = unsafe {
                        std::slice::from_raw_parts(
                            (dl.sdl_data.as_ptr() as *const u8).add(start),
                            len,
                        )
                    };
                    entry.mac = mac_text(bytes);
                }
            }
            libc::AF_INET | libc::AF_INET6 => {
                // SAFETY: the address and netmask of this entry, of this family.
                if let Some(text) = unsafe { ip(family, ifa.ifa_addr, ifa.ifa_netmask) } {
                    if family == libc::AF_INET {
                        entry.ipv4.push(text);
                    } else {
                        entry.ipv6.push(text);
                    }
                }
            }
            _ => {}
        }
    }
    // SAFETY: the list from getifaddrs above.
    unsafe { libc::freeifaddrs(head) };
    by_name.into_values().collect()
}

/// The Wi-Fi interface's numbers, if this Mac has Wi-Fi and it is on.
pub fn wifi() -> Option<Wifi> {
    // SAFETY: CoreWLAN's shared client and its interface, read on any thread.
    unsafe {
        let iface = CWWiFiClient::sharedWiFiClient().interface()?;
        let device = iface.interfaceName()?.to_string();
        if !iface.powerOn() {
            return Some(Wifi {
                device,
                ..Default::default()
            });
        }
        let channel = iface.wlanChannel();
        let rssi = iface.rssiValue() as i64;
        let tx = iface.transmitRate();
        Some(Wifi {
            device,
            rssi: (rssi != 0).then_some(rssi),
            noise: Some(iface.noiseMeasurement() as i64).filter(|&n| n != 0),
            tx_rate: (tx > 0.0).then_some(tx),
            channel: channel
                .as_ref()
                .map(|c| c.channelNumber())
                .filter(|&n| n > 0)
                .map(|n| n as u32),
            band: channel.as_ref().map(|c| c.channelBand().0 as u32),
            phy: Some(iface.activePHYMode().0 as u32).filter(|&p| p > 0),
            security: Some(iface.security().0)
                .filter(|&s| (0..=15).contains(&s))
                .map(|s| s as u32),
        })
    }
}
