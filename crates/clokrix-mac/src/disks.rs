//! What `diskutil info -plist` says of a disk or volume (3.1.2), as plain values. `diskutil` is
//! macOS's own command; it needs no administrator rights.

use plist::{Dictionary, Value};

/// A disk, partition or volume as `diskutil info` describes it.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Disk {
    /// `disk3s1s1`.
    pub device: String,
    /// A whole disk, not a partition or volume.
    pub whole: bool,
    /// The whole disk it is part of (`disk3`).
    pub parent: Option<String>,
    pub volume_name: Option<String>,
    pub mount: Option<String>,
    /// "APFS", "ExFAT", "Mac OS Extended (Journaled)".
    pub file_system: Option<String>,
    /// The drive's model, on a whole physical disk ("APPLE SSD AP0512Q").
    pub media_name: Option<String>,
    /// "Apple Fabric", "PCI-Express", "USB", "SATA".
    pub protocol: Option<String>,
    /// "Verified", "Failing", "Not Supported".
    pub smart: Option<String>,
    pub solid_state: Option<bool>,
    pub internal: Option<bool>,
    pub removable: bool,
    pub ejectable: bool,
    /// `false` for a Virtual disk (an APFS container's synthesised one); `true` for any other
    /// kind macOS names (Physical, or Unknown as a virtual Mac's own disk can be).
    pub physical: Option<bool>,
    pub size: Option<u64>,
    /// The partitions an APFS container lives on (`disk0s2`).
    pub stores: Vec<String>,
}

fn text(d: &Dictionary, key: &str) -> Option<String> {
    d.get(key)
        .and_then(Value::as_string)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
}

fn flag(d: &Dictionary, key: &str) -> Option<bool> {
    d.get(key).and_then(Value::as_boolean)
}

fn number(d: &Dictionary, key: &str) -> Option<u64> {
    d.get(key).and_then(Value::as_unsigned_integer)
}

/// `diskutil info -plist`'s answer; `None` if it isn't one.
pub fn parse_info(xml: &[u8]) -> Option<Disk> {
    let v = Value::from_reader_xml(xml).ok()?;
    let d = v.as_dictionary()?;
    let device = text(d, "DeviceIdentifier")?;
    let stores = d
        .get("APFSPhysicalStores")
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter_map(|s| s.as_dictionary().and_then(|s| text(s, "APFSPhysicalStore")))
                .collect()
        })
        .unwrap_or_default();
    Some(Disk {
        whole: flag(d, "WholeDisk").unwrap_or(false),
        parent: text(d, "ParentWholeDisk").filter(|p| *p != device),
        volume_name: text(d, "VolumeName"),
        mount: text(d, "MountPoint"),
        file_system: text(d, "FilesystemUserVisibleName").or_else(|| text(d, "FilesystemName")),
        media_name: text(d, "MediaName"),
        protocol: text(d, "BusProtocol"),
        smart: text(d, "SMARTStatus"),
        solid_state: flag(d, "SolidState"),
        internal: flag(d, "Internal"),
        removable: flag(d, "RemovableMedia")
            .or_else(|| flag(d, "Removable"))
            .unwrap_or(false),
        ejectable: flag(d, "Ejectable").unwrap_or(false),
        physical: text(d, "VirtualOrPhysical").map(|v| v != "Virtual"),
        size: number(d, "Size").or_else(|| number(d, "TotalSize")),
        stores,
        device,
    })
}

/// The whole disk a partition is on: `disk0s2` → `disk0`. `None` for a name that isn't one.
pub fn whole_of(device: &str) -> Option<String> {
    let rest = device.strip_prefix("disk")?;
    let digits = rest.bytes().take_while(u8::is_ascii_digit).count();
    (digits > 0).then(|| format!("disk{}", &rest[..digits]))
}

/// The whole physical disk holding a volume, to ask `diskutil` about next: the first disk its
/// APFS container is stored on, else the disk it is a partition of.
pub fn physical_of(volume: &Disk) -> Option<String> {
    volume
        .stores
        .first()
        .and_then(|s| whole_of(s))
        .or_else(|| volume.parent.clone())
        .or_else(|| whole_of(&volume.device))
        .filter(|d| *d != volume.device)
}

/// A device name `diskutil` may be asked about: `disk` and digits, then optional `s` and
/// digits, as many times as macOS nests them.
pub fn valid_device(device: &str) -> bool {
    let Some(rest) = device.strip_prefix("disk") else {
        return false;
    };
    !rest.is_empty()
        && rest
            .split('s')
            .all(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit()))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A constructed answer for the startup volume of an Apple silicon Mac, with the keys and
    /// value kinds `diskutil info -plist /` gives.
    const STARTUP: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>APFSContainerReference</key>
	<string>disk3</string>
	<key>APFSPhysicalStores</key>
	<array>
		<dict>
			<key>APFSPhysicalStore</key>
			<string>disk0s2</string>
		</dict>
	</array>
	<key>BusProtocol</key>
	<string>Apple Fabric</string>
	<key>DeviceIdentifier</key>
	<string>disk3s1s1</string>
	<key>Ejectable</key>
	<false/>
	<key>FilesystemName</key>
	<string>APFS</string>
	<key>FilesystemUserVisibleName</key>
	<string>APFS</string>
	<key>Internal</key>
	<true/>
	<key>MediaName</key>
	<string></string>
	<key>MountPoint</key>
	<string>/</string>
	<key>ParentWholeDisk</key>
	<string>disk3</string>
	<key>RemovableMedia</key>
	<false/>
	<key>SMARTStatus</key>
	<string>Verified</string>
	<key>Size</key>
	<integer>494384795648</integer>
	<key>SolidState</key>
	<true/>
	<key>VirtualOrPhysical</key>
	<string>Virtual</string>
	<key>VolumeName</key>
	<string>Macintosh HD</string>
	<key>WholeDisk</key>
	<false/>
</dict>
</plist>"#;

    /// The constructed answer for that Mac's whole internal disk (`diskutil info -plist disk0`).
    const INTERNAL: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
	<key>BusProtocol</key>
	<string>Apple Fabric</string>
	<key>DeviceIdentifier</key>
	<string>disk0</string>
	<key>Internal</key>
	<true/>
	<key>MediaName</key>
	<string>APPLE SSD AP0512Q</string>
	<key>ParentWholeDisk</key>
	<string>disk0</string>
	<key>RemovableMedia</key>
	<false/>
	<key>SMARTStatus</key>
	<string>Verified</string>
	<key>Size</key>
	<integer>500277790720</integer>
	<key>SolidState</key>
	<true/>
	<key>VirtualOrPhysical</key>
	<string>Physical</string>
	<key>WholeDisk</key>
	<true/>
</dict>
</plist>"#;

    #[test]
    fn the_startup_volume_and_its_disk() {
        let v = parse_info(STARTUP.as_bytes()).expect("a volume");
        assert_eq!(v.device, "disk3s1s1");
        assert_eq!(v.mount.as_deref(), Some("/"));
        assert_eq!(v.volume_name.as_deref(), Some("Macintosh HD"));
        assert_eq!(v.file_system.as_deref(), Some("APFS"));
        // An empty MediaName is no name.
        assert_eq!(v.media_name, None);
        assert_eq!(v.stores, vec!["disk0s2".to_string()]);
        assert_eq!(v.physical, Some(false));
        // The container is virtual: its store's disk is the drive.
        assert_eq!(physical_of(&v).as_deref(), Some("disk0"));

        let d = parse_info(INTERNAL.as_bytes()).expect("a disk");
        assert!(d.whole);
        // A whole disk names itself as its parent: that is no parent.
        assert_eq!(d.parent, None);
        assert_eq!(d.media_name.as_deref(), Some("APPLE SSD AP0512Q"));
        assert_eq!(d.protocol.as_deref(), Some("Apple Fabric"));
        assert_eq!(d.smart.as_deref(), Some("Verified"));
        assert_eq!(d.solid_state, Some(true));
        assert_eq!(d.internal, Some(true));
        assert_eq!(d.size, Some(500_277_790_720));
        assert_eq!(physical_of(&d), None);

        // A virtual Mac's disk (GitHub's) may say Unknown: still the disk, not a container.
        let unknown = INTERNAL.replace(">Physical<", ">Unknown<");
        assert_eq!(parse_info(unknown.as_bytes()).unwrap().physical, Some(true));
    }

    #[test]
    fn a_usb_stick_is_its_own_parent_disk() {
        // Constructed: an exFAT stick, partition disk4s1 of disk4.
        let v = Disk {
            device: "disk4s1".into(),
            parent: Some("disk4".into()),
            ..Default::default()
        };
        assert_eq!(physical_of(&v).as_deref(), Some("disk4"));
        let v = Disk {
            device: "disk5s1".into(),
            ..Default::default()
        };
        assert_eq!(physical_of(&v).as_deref(), Some("disk5"));
    }

    #[test]
    fn names_and_refusals() {
        assert_eq!(whole_of("disk0s2").as_deref(), Some("disk0"));
        assert_eq!(whole_of("disk12").as_deref(), Some("disk12"));
        assert_eq!(whole_of("disks"), None);
        assert!(valid_device("disk0"));
        assert!(valid_device("disk3s1s1"));
        assert!(!valid_device("disk"));
        assert!(!valid_device("disk0s"));
        assert!(!valid_device("/dev/disk0"));
        assert!(!valid_device("disk0; rm"));
        assert_eq!(parse_info(b"not a plist"), None);
        assert_eq!(
            parse_info(b"<plist version=\"1.0\"><dict></dict></plist>"),
            None
        );
    }
}
