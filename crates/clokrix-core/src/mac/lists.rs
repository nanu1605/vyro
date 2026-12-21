//! A Mac's displays, drives and network adapters as the Displays, Storage and Network views list
//! them (3.1.2), in the types Windows fills. Until 3.1.2 a Mac showed the preview's made-up
//! lists here. The conversions build and are tested anywhere; [`displays`], [`drives`] and
//! [`network`] read a real Mac.

use clokrix_mac::disks::Disk;
use clokrix_mac::displays::{pnp_id, Display};
use clokrix_mac::netinfo::{Addrs, Dns, Port, Wifi};
use clokrix_mac::os::Volume;

use crate::info::{DisplayInfo, DriveInfo, LocalOnly, NetAdapterInfo, VolumeInfo, WifiInfo};
use crate::snapshot::{NetKind, Status, StorageKind};

const MB: f64 = 1024.0 * 1024.0;

/// The id a display goes by in the views (and, from 3.2, in its settings).
pub fn display_id(id: u32) -> String {
    format!("cg{id}")
}

/// One display; `name` is AppKit's, `n` its place in the list (for a name when there is none).
pub fn display_info(d: &Display, name: Option<&str>, n: usize) -> DisplayInfo {
    let name = name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
        .unwrap_or_else(|| {
            if d.builtin {
                "Built-in display".into()
            } else {
                format!("Display {}", n + 1)
            }
        });
    let pnp = pnp_id(d.vendor);
    let native = d.native();
    let (w_mm, h_mm) = d.size_mm;
    let mm = |v: f64| (v >= 1.0).then(|| v.round() as u32);
    let diagonal =
        (w_mm >= 1.0 && h_mm >= 1.0).then(|| ((w_mm.hypot(h_mm) / 25.4) * 10.0).round() / 10.0);
    let mode = d.mode.as_ref();
    DisplayInfo {
        id: display_id(d.id),
        name,
        manufacturer: pnp
            .as_deref()
            .and_then(crate::display::pnp::vendor)
            .map(str::to_owned),
        manufacturer_id: pnp,
        product_code: (d.model != 0).then(|| format!("{:04X}", d.model)),
        primary: d.main,
        connection: d.builtin.then(|| "Built-in".to_owned()),
        internal: d.builtin,
        width: mode.map(|m| m.pixel_width).filter(|&w| w > 0),
        height: mode.map(|m| m.pixel_height).filter(|&h| h > 0),
        native_width: native.map(|n| n.0),
        native_height: native.map(|n| n.1),
        refresh_hz: mode.map(|m| m.hz).filter(|&hz| hz > 0.0),
        max_refresh_hz: native.and_then(|(nw, nh)| {
            d.modes
                .iter()
                .filter(|m| m.pixel_width == nw && m.pixel_height == nh && m.hz > 0.0)
                .map(|m| m.hz)
                .reduce(f64::max)
        }),
        scale_pct: mode
            .filter(|m| m.width > 0)
            .map(|m| (f64::from(m.pixel_width) * 100.0 / f64::from(m.width)).round() as u32),
        dpi: native
            .zip(mm(w_mm))
            .map(|((nw, _), w)| (f64::from(nw) * 25.4 / f64::from(w)).round() as u32),
        orientation: Some((d.rotation.round() as i64).rem_euclid(360) as u32),
        width_mm: mm(w_mm),
        height_mm: mm(h_mm),
        diagonal_in: diagonal,
        rect: Some(d.bounds.map(|v| v.round() as i32)),
        ..Default::default()
    }
}

/// How macOS names the drive's connection, as the views group drives.
fn storage_kind(protocol: Option<&str>) -> StorageKind {
    match protocol.unwrap_or("") {
        // Apple's own SSDs speak NVMe over its fabric.
        "Apple Fabric" | "PCI-Express" | "PCI" | "NVMe" => StorageKind::Nvme,
        "USB" => StorageKind::Usb,
        "SATA" => StorageKind::Sata,
        _ => StorageKind::Other,
    }
}

/// A Finder volume as a drive: `n` is its place in the volume list, which gives it the id the
/// live readings use (`disk<N>`); `volume` and `disk` are what `diskutil` said of it and of
/// the physical disk it is on.
pub fn drive_info(n: usize, v: &Volume, volume: Option<&Disk>, disk: Option<&Disk>) -> DriveInfo {
    let either = |f: fn(&Disk) -> Option<String>| disk.and_then(f).or_else(|| volume.and_then(f));
    let label = volume
        .and_then(|d| d.volume_name.clone())
        .unwrap_or_else(|| {
            if v.mount == "/" {
                "Startup disk".into()
            } else {
                v.mount.rsplit('/').next().unwrap_or(&v.mount).to_owned()
            }
        });
    let protocol = either(|d| d.protocol.clone());
    let smart = either(|d| d.smart.clone());
    let (health, notes, error) = match smart.as_deref() {
        Some("Verified") => (Status::Ok, Vec::new(), None),
        Some("Failing") => (
            Status::Fail,
            vec!["macOS reports this drive's SMART status as Failing".to_owned()],
            None,
        ),
        _ => (
            Status::Unknown,
            Vec::new(),
            Some("macOS gives no SMART status for this drive".to_owned()),
        ),
    };
    let flag = |f: fn(&Disk) -> bool| disk.is_some_and(f) || volume.is_some_and(f);
    let total = v.total as f64 / MB;
    let free = v.free as f64 / MB;
    DriveInfo {
        id: format!("disk{n}"),
        index: n as u32,
        model: either(|d| d.media_name.clone()).unwrap_or_else(|| label.clone()),
        kind: storage_kind(protocol.as_deref()),
        bus: protocol.unwrap_or_default(),
        ssd: disk
            .and_then(|d| d.solid_state)
            .or_else(|| volume.and_then(|d| d.solid_state)),
        removable: flag(|d| d.removable || d.ejectable),
        system: v.mount == "/",
        capacity_mb: Some(total),
        used_mb: Some((total - free).max(0.0)),
        free_mb: Some(free),
        volumes: vec![VolumeInfo {
            letter: String::new(),
            label: Some(label),
            file_system: volume
                .and_then(|d| d.file_system.clone())
                .or_else(|| Some(v.fs.clone()).filter(|f| !f.is_empty())),
            total_mb: Some(total),
            free_mb: Some(free),
        }],
        health,
        health_notes: notes,
        smart_error: error,
        ..Default::default()
    }
}

/// The note on a Mac's Wi-Fi: the one detail macOS keeps back.
pub const WIFI_NAME_NOTE: &str =
    "macOS gives the network's name only to apps with Location access.";

fn wifi_info(w: &Wifi) -> WifiInfo {
    let band = w.band_name();
    WifiInfo {
        standard: w
            .dot11_phy()
            .and_then(|p| crate::network::standard(p, band))
            .map(str::to_owned),
        band: band.map(str::to_owned),
        channel: w.channel,
        frequency_mhz: w.frequency_mhz(),
        signal_pct: w
            .rssi
            .map(|r| crate::network::rssi_quality(r.clamp(-200, 0) as i32)),
        rssi_dbm: w.rssi.map(|r| r as f64),
        tx_mbps: w.tx_rate,
        security: w.security_name().map(str::to_owned),
        note: Some(WIFI_NAME_NOTE.to_owned()),
        ..Default::default()
    }
}

/// The adapters System Settings lists (its hardware ports) that are here: Wi-Fi and Ethernet
/// always, others (Thunderbolt ports and the bridge) only while connected. Primary first.
pub fn adapters(
    ports: &[Port],
    addrs: &[Addrs],
    route: Option<&(String, String)>,
    dns: &Dns,
    wifi: Option<&Wifi>,
) -> Vec<NetAdapterInfo> {
    let mut out: Vec<NetAdapterInfo> = ports
        .iter()
        .filter_map(|p| {
            let a = addrs.iter().find(|a| a.name == p.device)?;
            let is_wifi = p.name.contains("Wi-Fi") || wifi.is_some_and(|w| w.device == p.device);
            let kind = if is_wifi {
                NetKind::Wifi
            } else if p.name.contains("Ethernet") || p.name.contains("LAN") {
                NetKind::Ethernet
            } else {
                NetKind::Other
            };
            let has_ip = !a.ipv4.is_empty() || a.ipv6.iter().any(|ip| !ip.starts_with("fe80:"));
            let connected = a.up && a.running && has_ip;
            if kind == NetKind::Other && !connected {
                return None;
            }
            let primary = route.is_some_and(|(_, dev)| *dev == p.device);
            let w = wifi.filter(|w| is_wifi && w.device == p.device);
            Some(NetAdapterInfo {
                id: p.device.clone(),
                name: p.name.clone(),
                description: p.device.clone(),
                kind,
                connected,
                primary,
                virtual_adapter: p.device.starts_with("bridge"),
                mac: a.mac.clone().map(LocalOnly),
                link_mbps: if is_wifi {
                    w.and_then(|w| w.tx_rate)
                } else {
                    a.baud.map(|b| b as f64 / 1e6)
                }
                .filter(|_| connected),
                mtu: a.mtu,
                ipv4: a.ipv4.clone(),
                ipv6: a.ipv6.iter().cloned().map(LocalOnly).collect(),
                gateways: route
                    .filter(|_| primary)
                    .map(|(gw, _)| vec![gw.clone()])
                    .unwrap_or_default(),
                dns: if connected {
                    dns.of(&p.device, primary)
                } else {
                    Vec::new()
                },
                wifi: w.filter(|_| connected).map(wifi_info),
                ..Default::default()
            })
        })
        .collect();
    crate::network::sort(&mut out);
    out
}

/// The displays macOS has active; `names` from AppKit, by display id.
#[cfg(target_os = "macos")]
pub fn displays(names: &[(u32, String)]) -> Vec<DisplayInfo> {
    clokrix_mac::sys::displays::list()
        .iter()
        .enumerate()
        .map(|(n, d)| {
            let name = names
                .iter()
                .find(|(id, _)| *id == d.id)
                .map(|(_, s)| s.as_str());
            display_info(d, name, n)
        })
        .collect()
}

/// The displays' names, when called on the main thread (AppKit answers only there).
#[cfg(target_os = "macos")]
pub fn display_names_here() -> Option<Vec<(u32, String)>> {
    clokrix_mac::sys::displays::names_here()
}

/// The volumes Finder shows, as drives, in the live readings' order.
#[cfg(target_os = "macos")]
pub fn drives() -> Vec<DriveInfo> {
    clokrix_mac::sys::volumes::list()
        .iter()
        .enumerate()
        .map(|(n, v)| {
            let found = clokrix_mac::sys::disks::volume_and_disk(&v.mount);
            let (volume, disk) = match &found {
                Some((volume, disk)) => (Some(volume), disk.as_ref()),
                None => (None, None),
            };
            drive_info(n, v, volume, disk)
        })
        .collect()
}

#[cfg(target_os = "macos")]
pub fn network() -> Vec<NetAdapterInfo> {
    use clokrix_mac::sys::netinfo;
    adapters(
        &netinfo::ports(),
        &netinfo::addresses(),
        netinfo::default_route().as_ref(),
        &netinfo::dns(),
        netinfo::wifi().as_ref(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use clokrix_mac::displays::Mode;

    fn mode(w: u32, h: u32, pw: u32, ph: u32, hz: f64, native: bool) -> Mode {
        Mode {
            width: w,
            height: h,
            pixel_width: pw,
            pixel_height: ph,
            hz,
            native,
        }
    }

    #[test]
    fn a_macbook_screen_and_a_monitor() {
        // Constructed: a 14-inch MacBook Pro looking like 1512 × 982, and an LG monitor.
        let built_in = Display {
            id: 1,
            builtin: true,
            main: true,
            bounds: [0.0, 0.0, 1512.0, 982.0],
            mode: Some(mode(1512, 982, 3024, 1964, 120.0, false)),
            modes: vec![
                mode(1512, 982, 3024, 1964, 120.0, false),
                mode(3024, 1964, 3024, 1964, 120.0, true),
                mode(3024, 1964, 3024, 1964, 60.0, true),
            ],
            rotation: 0.0,
            size_mm: (302.0, 196.0),
            vendor: 0x0610,
            model: 0xA050,
        };
        let d = display_info(&built_in, Some("Built-in Liquid Retina XDR Display"), 0);
        assert_eq!(d.id, "cg1");
        assert_eq!(d.name, "Built-in Liquid Retina XDR Display");
        assert_eq!(d.manufacturer_id.as_deref(), Some("APP"));
        assert_eq!(d.manufacturer.as_deref(), Some("Apple"));
        assert_eq!(d.product_code.as_deref(), Some("A050"));
        assert!(d.primary && d.internal);
        assert_eq!((d.width, d.height), (Some(3024), Some(1964)));
        assert_eq!((d.native_width, d.native_height), (Some(3024), Some(1964)));
        assert_eq!(d.scale_pct, Some(200));
        assert_eq!(d.refresh_hz, Some(120.0));
        assert_eq!(d.max_refresh_hz, Some(120.0));
        assert_eq!(d.diagonal_in, Some(14.2));
        assert_eq!(d.dpi, Some(254));
        assert_eq!(d.rect, Some([0, 0, 1512, 982]));
        assert_eq!(d.connection.as_deref(), Some("Built-in"));

        let lg = Display {
            id: 2,
            builtin: false,
            main: false,
            bounds: [1512.0, -200.0, 2560.0, 1440.0],
            mode: Some(mode(2560, 1440, 2560, 1440, 144.0, false)),
            modes: vec![],
            rotation: 90.0,
            size_mm: (0.0, 0.0),
            vendor: 0x1E6D,
            model: 0,
        };
        let d = display_info(&lg, None, 1);
        assert_eq!(d.name, "Display 2");
        assert_eq!(d.manufacturer.as_deref(), Some("LG Electronics"));
        assert_eq!(d.product_code, None);
        assert_eq!(d.scale_pct, Some(100));
        assert_eq!(d.orientation, Some(90));
        assert_eq!((d.width_mm, d.diagonal_in, d.dpi), (None, None, None));
        assert_eq!(d.rect, Some([1512, -200, 2560, 1440]));
        // No made-up hardware, ever.
        assert_ne!(d.adapter.as_deref(), Some("Simulated GPU"));
    }

    #[test]
    fn the_startup_volume_as_a_drive() {
        let v = Volume {
            mount: "/".into(),
            fs: "apfs".into(),
            total: 494_384_795_648,
            free: 200_000_000_000,
            read_only: true,
        };
        let volume = Disk {
            device: "disk3s1s1".into(),
            volume_name: Some("Macintosh HD".into()),
            file_system: Some("APFS".into()),
            protocol: Some("Apple Fabric".into()),
            smart: Some("Verified".into()),
            ..Default::default()
        };
        let disk = Disk {
            device: "disk0".into(),
            whole: true,
            media_name: Some("APPLE SSD AP0512Q".into()),
            protocol: Some("Apple Fabric".into()),
            smart: Some("Verified".into()),
            solid_state: Some(true),
            internal: Some(true),
            ..Default::default()
        };
        let d = drive_info(0, &v, Some(&volume), Some(&disk));
        assert_eq!(d.id, "disk0");
        assert_eq!(d.model, "APPLE SSD AP0512Q");
        assert_eq!(d.kind, StorageKind::Nvme);
        assert_eq!(d.bus, "Apple Fabric");
        assert_eq!(d.ssd, Some(true));
        assert!(d.system && !d.removable);
        assert_eq!(d.health, Status::Ok);
        assert_eq!(d.smart_error, None);
        assert_eq!(d.volumes[0].label.as_deref(), Some("Macintosh HD"));
        assert_eq!(d.volumes[0].letter, "");
        assert_eq!(d.volumes[0].file_system.as_deref(), Some("APFS"));
        let used = d.used_mb.unwrap() + d.free_mb.unwrap();
        assert!((used - d.capacity_mb.unwrap()).abs() < 1e-6);

        // An external stick diskutil said nothing useful of: its own name, health unknown.
        let stick = Volume {
            mount: "/Volumes/STICK".into(),
            fs: "exfat".into(),
            total: 64_000_000_000,
            free: 1_000_000_000,
            read_only: false,
        };
        let usb = Disk {
            device: "disk4".into(),
            protocol: Some("USB".into()),
            smart: Some("Not Supported".into()),
            ejectable: true,
            ..Default::default()
        };
        let d = drive_info(1, &stick, None, Some(&usb));
        assert_eq!(d.id, "disk1");
        assert_eq!(d.model, "STICK");
        assert_eq!(d.kind, StorageKind::Usb);
        assert!(d.removable && !d.system);
        assert_eq!(d.health, Status::Unknown);
        assert!(d.smart_error.is_some());
        assert_eq!(d.volumes[0].file_system.as_deref(), Some("exfat"));

        let failing = Disk {
            smart: Some("Failing".into()),
            ..usb.clone()
        };
        assert_eq!(
            drive_info(1, &stick, None, Some(&failing)).health,
            Status::Fail
        );
    }

    #[test]
    fn adapters_as_system_settings_lists_them() {
        let port = |name: &str, device: &str| Port {
            name: name.into(),
            device: device.into(),
        };
        let ports = [
            port("Ethernet", "en0"),
            port("Wi-Fi", "en1"),
            port("Thunderbolt Bridge", "bridge0"),
            port("Thunderbolt 1", "en2"),
        ];
        let addrs = [
            Addrs {
                name: "en0".into(),
                up: true,
                running: false,
                mtu: Some(1500),
                baud: Some(1_000_000_000),
                mac: Some("3c:a6:f6:00:00:01".into()),
                ..Default::default()
            },
            Addrs {
                name: "en1".into(),
                up: true,
                running: true,
                mtu: Some(1500),
                mac: Some("3c:a6:f6:00:00:02".into()),
                ipv4: vec!["192.168.1.31/24".into()],
                ipv6: vec!["fe80::1/64".into()],
                ..Default::default()
            },
            Addrs {
                name: "bridge0".into(),
                up: true,
                ..Default::default()
            },
            Addrs {
                name: "en2".into(),
                up: true,
                ..Default::default()
            },
        ];
        let route = ("192.168.1.1".to_string(), "en1".to_string());
        let dns = Dns {
            global: vec!["192.168.1.1".into()],
            scoped: vec![],
        };
        let wifi = Wifi {
            device: "en1".into(),
            rssi: Some(-55),
            tx_rate: Some(1200.0),
            channel: Some(36),
            band: Some(2),
            phy: Some(6),
            security: Some(11),
            ..Default::default()
        };
        let list = adapters(&ports, &addrs, Some(&route), &dns, Some(&wifi));
        let names: Vec<_> = list.iter().map(|a| a.name.as_str()).collect();
        // Primary first; the bridge and Thunderbolt port only when connected.
        assert_eq!(names, vec!["Wi-Fi", "Ethernet"]);
        let w = &list[0];
        assert_eq!(w.id, "en1");
        assert!(w.primary && w.connected);
        assert_eq!(w.kind, NetKind::Wifi);
        assert_eq!(w.gateways, vec!["192.168.1.1"]);
        assert_eq!(w.dns, vec!["192.168.1.1"]);
        assert_eq!(w.link_mbps, Some(1200.0));
        let info = w.wifi.as_ref().expect("Wi-Fi details");
        assert_eq!(info.standard.as_deref(), Some("Wi-Fi 6 (802.11ax)"));
        assert_eq!(info.frequency_mhz, Some(5180));
        assert_eq!(info.signal_pct, Some(90.0));
        assert_eq!(info.security.as_deref(), Some("WPA3-Personal"));
        assert_eq!(info.ssid, None);
        assert_eq!(info.note.as_deref(), Some(WIFI_NAME_NOTE));
        let e = &list[1];
        // A cable out: listed, not connected, no speed, router or DNS.
        assert!(!e.connected && !e.primary);
        assert_eq!(e.kind, NetKind::Ethernet);
        assert_eq!((e.link_mbps, e.gateways.len(), e.dns.len()), (None, 0, 0));
        // Nothing from the preview's made-up list.
        assert!(list.iter().all(|a| !a.description.contains("Realtek")));
    }
}

/// On a Mac (CI's Mac job runs it): the lists are this Mac's, with nothing from the preview's.
#[cfg(all(test, target_os = "macos"))]
mod this_mac {
    fn made_up(s: &str) -> bool {
        ["Realtek", "MediaTek", "Simulated", "ST2000", "Windows"]
            .iter()
            .any(|m| s.contains(m))
    }

    #[test]
    fn its_own_lists() {
        let drives = super::drives();
        assert!(drives.iter().any(|d| d.system), "the startup volume");
        assert!(drives
            .iter()
            .all(|d| !made_up(&d.model) && d.volumes.iter().all(|v| v.letter.is_empty())));
        assert!(super::network().iter().all(|a| !made_up(&a.description)));
        assert!(super::displays(&[])
            .iter()
            .all(|d| d.adapter.is_none() && d.gdi_name.is_none()));
    }
}
