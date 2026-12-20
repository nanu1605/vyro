//! Displays, through documented calls: modes with `EnumDisplaySettingsExW` and
//! `ChangeDisplaySettingsExW` (tested with `CDS_TEST` first; the page asks to keep a new mode and
//! puts the old one back after 15 s otherwise); HDR with `DisplayConfigSetDeviceInfo` (Windows 11
//! 24H2's HDR state where it has it, the advanced colour state before); brightness over DDC/CI
//! (`SetMonitorBrightness`) or, for a laptop's own screen, WMI's `WmiSetBrightness`; and the main
//! display by moving every display so it sits at 0, 0 (`CDS_SET_PRIMARY`).

use std::mem::size_of;

use windows::core::BOOL;
use windows::core::{HSTRING, PCWSTR};
use windows::Win32::Devices::Display::{
    DestroyPhysicalMonitors, DisplayConfigSetDeviceInfo, GetDisplayConfigBufferSizes,
    GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR, GetPhysicalMonitorsFromHMONITOR,
    QueryDisplayConfig, SetMonitorBrightness, DISPLAYCONFIG_DEVICE_INFO_GET_SOURCE_NAME,
    DISPLAYCONFIG_DEVICE_INFO_HEADER, DISPLAYCONFIG_DEVICE_INFO_SET_ADVANCED_COLOR_STATE,
    DISPLAYCONFIG_DEVICE_INFO_TYPE, DISPLAYCONFIG_MODE_INFO, DISPLAYCONFIG_PATH_INFO,
    DISPLAYCONFIG_SET_ADVANCED_COLOR_STATE, DISPLAYCONFIG_SOURCE_DEVICE_NAME, PHYSICAL_MONITOR,
    QDC_ONLY_ACTIVE_PATHS,
};
use windows::Win32::Foundation::{ERROR_SUCCESS, LPARAM, LUID, POINTL, RECT};
use windows::Win32::Graphics::Gdi::{
    ChangeDisplaySettingsExW, EnumDisplayMonitors, EnumDisplaySettingsExW, GetMonitorInfoW,
    CDS_NORESET, CDS_SET_PRIMARY, CDS_TEST, CDS_TYPE, CDS_UPDATEREGISTRY, DEVMODEW,
    DISP_CHANGE_SUCCESSFUL, DM_DISPLAYFREQUENCY, DM_PELSHEIGHT, DM_PELSWIDTH, DM_POSITION,
    ENUM_CURRENT_SETTINGS, ENUM_DISPLAY_SETTINGS_FLAGS, ENUM_DISPLAY_SETTINGS_MODE, HDC, HMONITOR,
    MONITORINFO, MONITORINFOEXW,
};

use super::super::{tidy_modes, DisplayControls, DisplayMode};
use super::ControlError;
use crate::display::win::{advanced_color, device_info};
use crate::winutil::wide_array;

/// Windows 11 24H2's `DISPLAYCONFIG_DEVICE_INFO_SET_HDR_STATE` (not yet in the bindings); it
/// takes the same structure as the advanced colour state.
const SET_HDR_STATE: DISPLAYCONFIG_DEVICE_INFO_TYPE = DISPLAYCONFIG_DEVICE_INFO_TYPE(16);

fn devmode() -> DEVMODEW {
    DEVMODEW {
        dmSize: size_of::<DEVMODEW>() as u16,
        ..Default::default()
    }
}

fn settings(display: &str, i: ENUM_DISPLAY_SETTINGS_MODE) -> Option<DEVMODEW> {
    let mut dm = devmode();
    // SAFETY: a sized DEVMODEW and the display's NUL-terminated name.
    unsafe {
        EnumDisplaySettingsExW(
            &HSTRING::from(display),
            i,
            &mut dm,
            ENUM_DISPLAY_SETTINGS_FLAGS(0),
        )
    }
    .as_bool()
    .then_some(dm)
}

fn mode_of(dm: &DEVMODEW) -> DisplayMode {
    DisplayMode {
        width: dm.dmPelsWidth,
        height: dm.dmPelsHeight,
        hz: dm.dmDisplayFrequency,
    }
}

fn position(dm: &DEVMODEW) -> POINTL {
    // SAFETY: the display member of the union, filled for displays.
    unsafe { dm.Anonymous1.Anonymous2.dmPosition }
}

pub fn mode(display: &str) -> Result<DisplayMode, ControlError> {
    settings(display, ENUM_CURRENT_SETTINGS)
        .map(|d| mode_of(&d))
        .ok_or_else(|| ControlError::NotHere(format!("display {display}")))
}

pub fn modes(display: &str) -> Vec<DisplayMode> {
    let mut out = Vec::new();
    for i in 0..4096 {
        let Some(dm) = settings(display, ENUM_DISPLAY_SETTINGS_MODE(i)) else {
            break;
        };
        if dm.dmBitsPerPel >= 24 {
            out.push(mode_of(&dm));
        }
    }
    tidy_modes(out)
}

fn change(
    display: Option<&str>,
    dm: Option<&DEVMODEW>,
    flags: CDS_TYPE,
) -> Result<(), ControlError> {
    let name = display.map(HSTRING::from);
    let ptr = name.as_ref().map_or(PCWSTR::null(), |n| PCWSTR(n.as_ptr()));
    // SAFETY: the name (or none, to apply what was stored) and a sized DEVMODEW, if any.
    let rc = unsafe {
        ChangeDisplaySettingsExW(ptr, dm.map(|d| d as *const DEVMODEW), None, flags, None)
    };
    if rc == DISP_CHANGE_SUCCESSFUL {
        Ok(())
    } else {
        Err(ControlError::Failed(format!(
            "the display refused it ({})",
            rc.0
        )))
    }
}

pub fn set_mode(display: &str, want: DisplayMode) -> Result<(), ControlError> {
    if !modes(display).contains(&want) {
        return Err(ControlError::Refused(
            "not a mode this display offers".into(),
        ));
    }
    let mut dm = devmode();
    dm.dmPelsWidth = want.width;
    dm.dmPelsHeight = want.height;
    dm.dmDisplayFrequency = want.hz;
    dm.dmFields = DM_PELSWIDTH | DM_PELSHEIGHT | DM_DISPLAYFREQUENCY;
    change(Some(display), Some(&dm), CDS_TEST)?;
    change(Some(display), Some(&dm), CDS_UPDATEREGISTRY)
}

/// Every active display: its name (`\\.\DISPLAYn`), and its target's adapter and id.
fn targets() -> Vec<(String, LUID, u32)> {
    let (mut np, mut nm) = (0u32, 0u32);
    // SAFETY: out-pointers for the two counts.
    if unsafe { GetDisplayConfigBufferSizes(QDC_ONLY_ACTIVE_PATHS, &mut np, &mut nm) }
        != ERROR_SUCCESS
    {
        return Vec::new();
    }
    let mut paths = vec![DISPLAYCONFIG_PATH_INFO::default(); np as usize];
    let mut modes = vec![DISPLAYCONFIG_MODE_INFO::default(); nm as usize];
    // SAFETY: buffers of the sizes Windows asked for.
    if unsafe {
        QueryDisplayConfig(
            QDC_ONLY_ACTIVE_PATHS,
            &mut np,
            paths.as_mut_ptr(),
            &mut nm,
            modes.as_mut_ptr(),
            None,
        )
    } != ERROR_SUCCESS
    {
        return Vec::new();
    }
    paths.truncate(np as usize);
    paths
        .iter()
        .filter_map(|p| {
            let s: DISPLAYCONFIG_SOURCE_DEVICE_NAME = device_info(
                DISPLAYCONFIG_DEVICE_INFO_GET_SOURCE_NAME,
                p.sourceInfo.adapterId,
                p.sourceInfo.id,
            )?;
            Some((
                wide_array(&s.viewGdiDeviceName),
                p.targetInfo.adapterId,
                p.targetInfo.id,
            ))
        })
        .collect()
}

fn target(display: &str) -> Result<(LUID, u32), ControlError> {
    targets()
        .into_iter()
        .find(|(n, ..)| n.eq_ignore_ascii_case(display))
        .map(|(_, a, id)| (a, id))
        .ok_or_else(|| ControlError::NotHere(format!("display {display}")))
}

/// HDR on or off; `None` where the display has none.
pub fn hdr(display: &str) -> Result<Option<bool>, ControlError> {
    let (adapter, id) = target(display)?;
    let c = advanced_color(adapter, id)
        .ok_or_else(|| ControlError::NotHere("colour information".into()))?;
    let has = c.hdr_supported.unwrap_or(c.supported);
    Ok(has.then_some(match c.active_mode {
        Some(m) => m == 2,
        None => c.enabled,
    }))
}

pub fn set_hdr(display: &str, on: bool) -> Result<(), ControlError> {
    let (adapter, id) = target(display)?;
    let c = advanced_color(adapter, id)
        .ok_or_else(|| ControlError::NotHere("colour information".into()))?;
    if !c.hdr_supported.unwrap_or(c.supported) {
        return Err(ControlError::NotHere("HDR on this display".into()));
    }
    let kind = if c.hdr_supported.is_some() {
        SET_HDR_STATE
    } else {
        DISPLAYCONFIG_DEVICE_INFO_SET_ADVANCED_COLOR_STATE
    };
    let mut set = DISPLAYCONFIG_SET_ADVANCED_COLOR_STATE {
        header: DISPLAYCONFIG_DEVICE_INFO_HEADER {
            r#type: kind,
            size: size_of::<DISPLAYCONFIG_SET_ADVANCED_COLOR_STATE>() as u32,
            adapterId: adapter,
            id,
        },
        ..Default::default()
    };
    set.Anonymous.value = u32::from(on);
    // SAFETY: a filled-in request starting with its header.
    let rc = unsafe { DisplayConfigSetDeviceInfo(&set.header) };
    if rc == ERROR_SUCCESS.0 as i32 {
        Ok(())
    } else {
        Err(ControlError::Failed(format!("HDR ({rc})")))
    }
}

fn monitors() -> Vec<(String, HMONITOR, bool)> {
    unsafe extern "system" fn each(m: HMONITOR, _: HDC, _: *mut RECT, out: LPARAM) -> BOOL {
        let mut info = MONITORINFOEXW::default();
        info.monitorInfo.cbSize = size_of::<MONITORINFOEXW>() as u32;
        // SAFETY: a live monitor handle and a sized MONITORINFOEXW; `out` is the Vec below.
        unsafe {
            if GetMonitorInfoW(m, (&raw mut info).cast::<MONITORINFO>()).as_bool() {
                let list = &mut *(out.0 as *mut Vec<(String, HMONITOR, bool)>);
                list.push((
                    wide_array(&info.szDevice),
                    m,
                    info.monitorInfo.dwFlags & 1 != 0,
                ));
            }
        }
        BOOL(1)
    }
    let mut list: Vec<(String, HMONITOR, bool)> = Vec::new();
    // SAFETY: the callback only pushes onto `list`, which outlives the call.
    let _ =
        unsafe { EnumDisplayMonitors(None, None, Some(each), LPARAM((&raw mut list) as isize)) };
    list
}

fn monitor(display: &str) -> Result<HMONITOR, ControlError> {
    monitors()
        .into_iter()
        .find(|(n, ..)| n.eq_ignore_ascii_case(display))
        .map(|(_, m, _)| m)
        .ok_or_else(|| ControlError::NotHere(format!("display {display}")))
}

/// DDC/CI on the monitor's first physical monitor: `(min, current, max)` or the set's success.
fn with_physical<T>(
    m: HMONITOR,
    f: impl FnOnce(windows::Win32::Foundation::HANDLE) -> Option<T>,
) -> Option<T> {
    let mut n = 0u32;
    // SAFETY: a valid monitor and out-pointer.
    unsafe { GetNumberOfPhysicalMonitorsFromHMONITOR(m, &mut n) }.ok()?;
    if n == 0 {
        return None;
    }
    let mut phys = vec![PHYSICAL_MONITOR::default(); n as usize];
    // SAFETY: an array sized to `n`.
    unsafe { GetPhysicalMonitorsFromHMONITOR(m, &mut phys) }.ok()?;
    let out = f(phys[0].hPhysicalMonitor);
    // SAFETY: releasing what GetPhysicalMonitorsFromHMONITOR returned.
    let _ = unsafe { DestroyPhysicalMonitors(&phys) };
    out
}

fn ddc_range(m: HMONITOR) -> Option<(u32, u32, u32)> {
    with_physical(m, |h| {
        let (mut min, mut cur, mut max) = (0u32, 0u32, 0u32);
        // SAFETY: a physical monitor handle and out-pointers.
        (unsafe { GetMonitorBrightness(h, &mut min, &mut cur, &mut max) } != 0 && max > min)
            .then_some((min, cur, max))
    })
}

#[derive(serde::Deserialize)]
#[serde(rename = "WmiMonitorBrightness", rename_all = "PascalCase")]
struct Panel {
    current_brightness: u8,
    active: bool,
}

#[allow(non_camel_case_types, non_snake_case)]
#[derive(serde::Deserialize)]
struct WmiMonitorBrightnessMethods {
    __Path: String,
    Active: bool,
}

#[allow(non_snake_case)]
#[derive(serde::Serialize)]
struct SetBrightness {
    Timeout: u32,
    Brightness: u8,
}

fn wmi() -> Option<wmi::WMIConnection> {
    crate::sysinfo::win::init_com();
    wmi::WMIConnection::with_namespace_path(r"ROOT\WMI").ok()
}

fn panel_brightness() -> Option<u8> {
    let rows: Vec<Panel> = wmi()?.query().ok()?;
    rows.into_iter()
        .find(|r| r.active)
        .map(|r| r.current_brightness)
}

/// Brightness 0–100 over DDC/CI, else the laptop's screen.
pub fn brightness(display: &str) -> Result<u8, ControlError> {
    let m = monitor(display)?;
    if let Some((min, cur, max)) = ddc_range(m) {
        return Ok(((cur.saturating_sub(min) * 100 + (max - min) / 2) / (max - min)) as u8);
    }
    panel_brightness()
        .ok_or_else(|| ControlError::NotHere("brightness control on this display".into()))
}

pub fn set_brightness(display: &str, percent: u8) -> Result<(), ControlError> {
    let m = monitor(display)?;
    if let Some((min, _, max)) = ddc_range(m) {
        let v = min + (u32::from(percent.min(100)) * (max - min) + 50) / 100;
        // SAFETY: a physical monitor handle.
        let ok = with_physical(m, |h| {
            (unsafe { SetMonitorBrightness(h, v) } != 0).then_some(())
        });
        return ok.ok_or_else(|| ControlError::Failed("the monitor refused it over DDC/CI".into()));
    }
    let con =
        wmi().ok_or_else(|| ControlError::NotHere("brightness control on this display".into()))?;
    let rows: Vec<WmiMonitorBrightnessMethods> = con.query().unwrap_or_default();
    let row = rows
        .into_iter()
        .find(|r| r.Active)
        .ok_or_else(|| ControlError::NotHere("brightness control on this display".into()))?;
    con.exec_instance_method::<WmiMonitorBrightnessMethods, ()>(
        &row.__Path,
        "WmiSetBrightness",
        SetBrightness {
            Timeout: 0,
            Brightness: percent.min(100),
        },
    )
    .map_err(|e| ControlError::Failed(format!("brightness: {e}")))
}

/// The main display's name.
pub fn main() -> Result<String, ControlError> {
    monitors()
        .into_iter()
        .find(|(.., primary)| *primary)
        .map(|(n, ..)| n)
        .ok_or_else(|| ControlError::NotHere("a main display".into()))
}

/// Makes `display` the main one: it moves to 0, 0 and every other display moves with it, as
/// Windows Settings does; stored first, then applied together.
pub fn set_main(display: &str) -> Result<(), ControlError> {
    let all: Vec<String> = monitors().into_iter().map(|(n, ..)| n).collect();
    if !all.iter().any(|n| n.eq_ignore_ascii_case(display)) {
        return Err(ControlError::NotHere(format!("display {display}")));
    }
    let origin = settings(display, ENUM_CURRENT_SETTINGS)
        .map(|d| position(&d))
        .ok_or_else(|| ControlError::NotHere(format!("display {display}")))?;
    for name in &all {
        let Some(mut dm) = settings(name, ENUM_CURRENT_SETTINGS) else {
            continue;
        };
        let p = position(&dm);
        dm.Anonymous1.Anonymous2.dmPosition = POINTL {
            x: p.x - origin.x,
            y: p.y - origin.y,
        };
        dm.dmFields = DM_POSITION;
        let primary = name.eq_ignore_ascii_case(display);
        let flags = CDS_UPDATEREGISTRY
            | CDS_NORESET
            | if primary {
                CDS_SET_PRIMARY
            } else {
                CDS_TYPE(0)
            };
        change(Some(name), Some(&dm), flags)?;
    }
    change(None, None, CDS_TYPE(0))
}

/// Everything the Displays tab can change, per display.
pub fn controls() -> Vec<DisplayControls> {
    let main_name = main().ok();
    monitors()
        .into_iter()
        .filter_map(|(name, ..)| {
            Some(DisplayControls {
                main: main_name.as_deref() == Some(name.as_str()),
                mode: mode(&name).ok()?,
                modes: modes(&name),
                hdr: hdr(&name).ok().flatten(),
                brightness: brightness(&name).ok(),
                display: name,
            })
        })
        .collect()
}
