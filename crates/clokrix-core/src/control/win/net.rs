//! Network: Wi-Fi networks in range and connecting to a saved one (the documented Native Wifi
//! API: `WlanGetAvailableNetworkList`, `WlanConnect` with the saved profile); each adapter's DNS
//! servers (`Get/SetInterfaceDnsSettings`, Windows 10 2004 and later; setting them needs
//! administrator rights, so the service does it); and Windows' own `ipconfig /flushdns`.

use std::os::windows::process::CommandExt;
use std::ptr::null_mut;

use windows::core::{GUID, HSTRING, PCWSTR, PWSTR};
use windows::Win32::Foundation::{ERROR_SUCCESS, HANDLE};
use windows::Win32::NetworkManagement::IpHelper::{
    FreeInterfaceDnsSettings, GetAdaptersAddresses, GetInterfaceDnsSettings,
    SetInterfaceDnsSettings, DNS_INTERFACE_SETTINGS, DNS_INTERFACE_SETTINGS_VERSION1,
    DNS_SETTING_IPV6, DNS_SETTING_NAMESERVER, GAA_FLAG_SKIP_ANYCAST, GAA_FLAG_SKIP_DNS_SERVER,
    GAA_FLAG_SKIP_MULTICAST, GAA_FLAG_SKIP_UNICAST, IP_ADAPTER_ADDRESSES_LH,
};
use windows::Win32::NetworkManagement::Ndis::IfOperStatusUp;
use windows::Win32::NetworkManagement::WiFi::{
    dot11_BSS_type_any, wlan_connection_mode_profile, WlanCloseHandle, WlanConnect,
    WlanEnumInterfaces, WlanFreeMemory, WlanGetAvailableNetworkList, WlanOpenHandle,
    WLAN_AVAILABLE_NETWORK_LIST, WLAN_CONNECTION_PARAMETERS, WLAN_INTERFACE_INFO_LIST,
};
use windows::Win32::Networking::WinSock::AF_UNSPEC;

use super::super::{tidy_networks, DnsAdapter, DnsChoice, WifiNetwork};
use super::{guid_of, guid_str, ControlError};
use crate::winutil::wide_array;

/// `WLAN_AVAILABLE_NETWORK_CONNECTED`, `WLAN_AVAILABLE_NETWORK_HAS_PROFILE`.
const CONNECTED: u32 = 1;
const HAS_PROFILE: u32 = 2;
/// `CREATE_NO_WINDOW`: no console flashes up.
const NO_WINDOW: u32 = 0x0800_0000;

struct Wlan(HANDLE);

impl Drop for Wlan {
    fn drop(&mut self) {
        // SAFETY: a handle from WlanOpenHandle, closed once.
        unsafe { WlanCloseHandle(self.0, None) };
    }
}

fn wlan() -> Result<(Wlan, Vec<GUID>), ControlError> {
    let (mut version, mut h) = (0u32, HANDLE::default());
    // SAFETY: out-pointers.
    if unsafe { WlanOpenHandle(2, None, &mut version, &mut h) } != 0 {
        return Err(ControlError::NotHere("Wi-Fi".into()));
    }
    let w = Wlan(h);
    let mut list: *mut WLAN_INTERFACE_INFO_LIST = null_mut();
    // SAFETY: an out-pointer, freed below.
    if unsafe { WlanEnumInterfaces(w.0, None, &mut list) } != 0 || list.is_null() {
        return Err(ControlError::NotHere("a Wi-Fi adapter".into()));
    }
    // SAFETY: dwNumberOfItems entries follow the header.
    let guids = unsafe {
        std::slice::from_raw_parts(
            (*list).InterfaceInfo.as_ptr(),
            (*list).dwNumberOfItems as usize,
        )
    }
    .iter()
    .map(|i| i.InterfaceGuid)
    .collect();
    // SAFETY: allocated by WlanEnumInterfaces.
    unsafe { WlanFreeMemory(list.cast()) };
    Ok((w, guids))
}

pub fn networks() -> Vec<WifiNetwork> {
    let Ok((w, guids)) = wlan() else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for g in &guids {
        let mut list: *mut WLAN_AVAILABLE_NETWORK_LIST = null_mut();
        // SAFETY: an out-pointer, freed below.
        if unsafe { WlanGetAvailableNetworkList(w.0, g, 0, None, &mut list) } != 0 || list.is_null()
        {
            continue;
        }
        // SAFETY: dwNumberOfItems entries follow the header.
        let items = unsafe {
            std::slice::from_raw_parts((*list).Network.as_ptr(), (*list).dwNumberOfItems as usize)
        };
        for n in items {
            let len = (n.dot11Ssid.uSSIDLength as usize).min(32);
            let profile = wide_array(&n.strProfileName);
            out.push(WifiNetwork {
                ssid: String::from_utf8_lossy(&n.dot11Ssid.ucSSID[..len]).into_owned(),
                profile: (n.dwFlags & HAS_PROFILE != 0 && !profile.is_empty()).then_some(profile),
                signal: n.wlanSignalQuality.min(100) as u8,
                secure: n.bSecurityEnabled.as_bool(),
                connected: n.dwFlags & CONNECTED != 0,
            });
        }
        // SAFETY: allocated by WlanGetAvailableNetworkList.
        unsafe { WlanFreeMemory(list.cast()) };
    }
    tidy_networks(out)
}

/// Connects with a saved profile; a network with none is joined from Windows' own list.
pub fn connect(profile: &str) -> Result<(), ControlError> {
    if !networks()
        .iter()
        .any(|n| n.profile.as_deref() == Some(profile))
    {
        return Err(ControlError::OnlyInSettings("ms-availablenetworks:".into()));
    }
    let (w, guids) = wlan()?;
    let name = HSTRING::from(profile);
    let params = WLAN_CONNECTION_PARAMETERS {
        wlanConnectionMode: wlan_connection_mode_profile,
        strProfile: PCWSTR(name.as_ptr()),
        pDot11Ssid: null_mut(),
        pDesiredBssidList: null_mut(),
        dot11BssType: dot11_BSS_type_any,
        dwFlags: 0,
    };
    let g = guids
        .first()
        .ok_or_else(|| ControlError::NotHere("a Wi-Fi adapter".into()))?;
    // SAFETY: filled-in parameters whose profile name outlives the call.
    let rc = unsafe { WlanConnect(w.0, g, &params, None) };
    if rc == 0 {
        Ok(())
    } else {
        Err(ControlError::Failed(format!("connecting ({rc})")))
    }
}

/// Adapters that are up, by GUID and name.
fn adapters() -> Vec<(String, String)> {
    let flags = GAA_FLAG_SKIP_UNICAST
        | GAA_FLAG_SKIP_ANYCAST
        | GAA_FLAG_SKIP_MULTICAST
        | GAA_FLAG_SKIP_DNS_SERVER;
    let mut len = 16 * 1024u32;
    let mut buf: Vec<u64> = Vec::new();
    for _ in 0..4 {
        buf = vec![0u64; (len as usize).div_ceil(8)];
        // SAFETY: `buf` holds `len` writable, 8-byte aligned bytes.
        match unsafe {
            GetAdaptersAddresses(
                u32::from(AF_UNSPEC.0),
                flags,
                None,
                Some(buf.as_mut_ptr().cast()),
                &mut len,
            )
        } {
            0 => break,
            111 => continue,
            _ => return Vec::new(),
        }
    }
    let mut out = Vec::new();
    let mut p = buf.as_ptr().cast::<IP_ADAPTER_ADDRESSES_LH>();
    while !p.is_null() {
        // SAFETY: a linked list inside `buf`, ended by a null Next.
        let a = unsafe { &*p };
        // Ethernet (6) and Wi-Fi (71), up.
        if a.OperStatus == IfOperStatusUp && matches!(a.IfType, 6 | 71) {
            // SAFETY: NUL-terminated strings inside `buf`.
            let (id, name) = unsafe { (a.AdapterName.to_string(), a.FriendlyName.to_string()) };
            if let (Ok(id), Ok(name)) = (id, name) {
                out.push((id.trim_matches(['{', '}']).to_ascii_lowercase(), name));
            }
        }
        p = a.Next;
    }
    out
}

/// The servers set on the adapter (none: from the network).
fn servers(adapter: &GUID) -> Result<Vec<String>, ControlError> {
    let mut out = Vec::new();
    for flags in [0, u64::from(DNS_SETTING_IPV6)] {
        let mut s = DNS_INTERFACE_SETTINGS {
            Version: DNS_INTERFACE_SETTINGS_VERSION1,
            Flags: flags,
            ..Default::default()
        };
        // SAFETY: a versioned structure; Windows fills it and it is freed below.
        let rc = unsafe { GetInterfaceDnsSettings(*adapter, &mut s) };
        if rc != ERROR_SUCCESS {
            return Err(ControlError::Failed(format!("reading DNS ({})", rc.0)));
        }
        // SAFETY: a NUL-terminated string Windows allocated, or null.
        let list = if s.NameServer.is_null() {
            String::new()
        } else {
            unsafe { s.NameServer.to_string() }.unwrap_or_default()
        };
        // SAFETY: frees what GetInterfaceDnsSettings allocated.
        unsafe { FreeInterfaceDnsSettings(&mut s) };
        out.extend(
            list.split([',', ' '])
                .filter(|x| !x.is_empty())
                .map(str::to_owned),
        );
    }
    Ok(out)
}

pub fn dns(adapter: &str) -> Result<DnsChoice, ControlError> {
    Ok(DnsChoice::of(&servers(&guid_of(adapter)?)?))
}

/// Sets an adapter's DNS servers: run by the service, as administrator.
pub fn set_dns(adapter: &str, choice: &DnsChoice) -> Result<(), ControlError> {
    choice.check()?;
    let g = guid_of(adapter)?;
    if !adapters().iter().any(|(id, _)| *id == guid_str(&g)) {
        return Err(ControlError::NotHere("that network adapter".into()));
    }
    let all = choice.servers();
    let (v6, v4): (Vec<&String>, Vec<&String>) = all.iter().partition(|s| s.contains(':'));
    for (list, flags) in [(v4, 0u64), (v6, u64::from(DNS_SETTING_IPV6))] {
        let joined: Vec<u16> = list
            .iter()
            .map(|s| s.as_str())
            .collect::<Vec<_>>()
            .join(",")
            .encode_utf16()
            .chain([0])
            .collect();
        let s = DNS_INTERFACE_SETTINGS {
            Version: DNS_INTERFACE_SETTINGS_VERSION1,
            Flags: u64::from(DNS_SETTING_NAMESERVER) | flags,
            NameServer: PWSTR(joined.as_ptr().cast_mut()),
            ..Default::default()
        };
        // SAFETY: a versioned structure whose string outlives the call; an empty list clears
        // the servers set, back to the network's.
        let rc = unsafe { SetInterfaceDnsSettings(g, &s) };
        if rc != ERROR_SUCCESS {
            return Err(ControlError::Failed(format!("setting DNS ({})", rc.0)));
        }
    }
    Ok(())
}

pub fn dns_adapters() -> Vec<DnsAdapter> {
    adapters()
        .into_iter()
        .filter_map(|(adapter, name)| {
            Some(DnsAdapter {
                dns: dns(&adapter).ok()?,
                adapter,
                name,
            })
        })
        .collect()
}

/// Windows' own `ipconfig /flushdns`.
pub fn flush_dns() -> Result<(), ControlError> {
    let dir =
        crate::winutil::system_dir().ok_or_else(|| ControlError::Failed("no System32".into()))?;
    let status = std::process::Command::new(dir.join("ipconfig.exe"))
        .arg("/flushdns")
        .creation_flags(NO_WINDOW)
        .status()
        .map_err(|e| ControlError::Failed(format!("ipconfig: {e}")))?;
    if status.success() {
        Ok(())
    } else {
        Err(ControlError::Failed(format!(
            "ipconfig ended with {status}"
        )))
    }
}
