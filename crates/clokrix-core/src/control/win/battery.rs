//! The battery driver's own figures: each battery interface (`GUID_DEVICE_BATTERY`), its tag
//! (`IOCTL_BATTERY_QUERY_TAG`), then `IOCTL_BATTERY_QUERY_INFORMATION` (capacities, cycles,
//! names) and `IOCTL_BATTERY_QUERY_STATUS` (charge, rate, power state). Documented; no
//! administrator rights.

use std::ffi::c_void;
use std::mem::size_of;

use windows::core::HSTRING;
use windows::Win32::Foundation::{CloseHandle, GENERIC_READ, GENERIC_WRITE, HANDLE};
use windows::Win32::Storage::FileSystem::{
    CreateFileW, FILE_ATTRIBUTE_NORMAL, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING,
};
use windows::Win32::System::Power::{
    BatteryDeviceName, BatteryInformation, BatteryManufactureName, BATTERY_CHARGING,
    BATTERY_INFORMATION, BATTERY_POWER_ON_LINE, BATTERY_QUERY_INFORMATION,
    BATTERY_QUERY_INFORMATION_LEVEL, BATTERY_STATUS, BATTERY_UNKNOWN_CAPACITY,
    BATTERY_UNKNOWN_RATE, BATTERY_WAIT_STATUS, GUID_DEVICE_BATTERY,
    IOCTL_BATTERY_QUERY_INFORMATION, IOCTL_BATTERY_QUERY_STATUS, IOCTL_BATTERY_QUERY_TAG,
};
use windows::Win32::System::IO::DeviceIoControl;

use super::super::battery::{chemistry, health, minutes, BatteryHealth};

/// `BATTERY_CAPACITY_RELATIVE`: capacities are not in mWh.
const RELATIVE: u32 = 0x4000_0000;
/// `BATTERY_SYSTEM_BATTERY`: it powers the PC (not a UPS).
const SYSTEM: u32 = 0x8000_0000;

struct Device(HANDLE);

impl Drop for Device {
    fn drop(&mut self) {
        // SAFETY: a handle opened here, closed once.
        let _ = unsafe { CloseHandle(self.0) };
    }
}

fn ioctl<I, O: Default>(dev: &Device, code: u32, input: &I) -> Option<O> {
    let mut out = O::default();
    let mut got = 0u32;
    // SAFETY: input and output point at live values of the sizes given.
    unsafe {
        DeviceIoControl(
            dev.0,
            code,
            Some((input as *const I).cast::<c_void>()),
            size_of::<I>() as u32,
            Some((&raw mut out).cast::<c_void>()),
            size_of::<O>() as u32,
            Some(&mut got),
            None,
        )
    }
    .ok()?;
    Some(out)
}

fn text(dev: &Device, tag: u32, level: BATTERY_QUERY_INFORMATION_LEVEL) -> Option<String> {
    let q = BATTERY_QUERY_INFORMATION {
        BatteryTag: tag,
        InformationLevel: level,
        AtRate: 0,
    };
    let mut buf = [0u16; 128];
    let mut got = 0u32;
    // SAFETY: the query and a buffer of the size given.
    unsafe {
        DeviceIoControl(
            dev.0,
            IOCTL_BATTERY_QUERY_INFORMATION,
            Some((&raw const q).cast::<c_void>()),
            size_of::<BATTERY_QUERY_INFORMATION>() as u32,
            Some(buf.as_mut_ptr().cast::<c_void>()),
            (buf.len() * 2) as u32,
            Some(&mut got),
            None,
        )
    }
    .ok()?;
    let s = crate::winutil::wide_array(&buf);
    (!s.trim().is_empty()).then(|| s.trim().to_owned())
}

fn read(path: &str) -> Option<BatteryHealth> {
    // SAFETY: opens the battery's interface by its path.
    let h = unsafe {
        CreateFileW(
            &HSTRING::from(path),
            (GENERIC_READ | GENERIC_WRITE).0,
            FILE_SHARE_READ | FILE_SHARE_WRITE,
            None,
            OPEN_EXISTING,
            FILE_ATTRIBUTE_NORMAL,
            None,
        )
    }
    .ok()?;
    let dev = Device(h);
    let wait = 0u32;
    let tag: u32 = ioctl(&dev, IOCTL_BATTERY_QUERY_TAG, &wait)?;
    if tag == 0 {
        return None;
    }
    let q = BATTERY_QUERY_INFORMATION {
        BatteryTag: tag,
        InformationLevel: BatteryInformation,
        AtRate: 0,
    };
    let info: BATTERY_INFORMATION = ioctl(&dev, IOCTL_BATTERY_QUERY_INFORMATION, &q)?;
    if info.Capabilities & SYSTEM == 0 {
        return None;
    }
    let ws = BATTERY_WAIT_STATUS {
        BatteryTag: tag,
        ..Default::default()
    };
    let status: Option<BATTERY_STATUS> = ioctl(&dev, IOCTL_BATTERY_QUERY_STATUS, &ws);
    let known = |v: u32| (v != 0 && v != BATTERY_UNKNOWN_CAPACITY).then_some(v);
    let (designed, full) = (
        known(info.DesignedCapacity),
        known(info.FullChargedCapacity),
    );
    let now = status.and_then(|s| (s.Capacity != BATTERY_UNKNOWN_CAPACITY).then_some(s.Capacity));
    let rate = status.and_then(|s| (s.Rate as u32 != BATTERY_UNKNOWN_RATE).then_some(s.Rate));
    let state = status.map_or(0, |s| s.PowerState);
    Some(BatteryHealth {
        name: text(&dev, tag, BatteryDeviceName),
        maker: text(&dev, tag, BatteryManufactureName),
        chemistry: chemistry(info.Chemistry),
        designed,
        full,
        now,
        relative: info.Capabilities & RELATIVE != 0,
        mah: false,
        health: health(designed, full),
        cycles: (info.CycleCount != 0).then_some(info.CycleCount),
        rate,
        plugged: state & BATTERY_POWER_ON_LINE != 0,
        charging: state & BATTERY_CHARGING != 0,
        minutes: minutes(now, full, rate),
    })
}

/// The PC's own batteries (none on a desktop).
pub fn batteries() -> Vec<BatteryHealth> {
    crate::devices::win::interfaces(&GUID_DEVICE_BATTERY)
        .iter()
        .filter_map(|p| read(p))
        .collect()
}
