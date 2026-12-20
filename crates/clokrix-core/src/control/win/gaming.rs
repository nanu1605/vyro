//! Windows' gaming settings, as the values Windows Settings writes: Game Mode
//! (`HKCU\Software\Microsoft\GameBar` `AutoGameModeEnabled`), hardware-accelerated GPU
//! scheduling (`HKLM\SYSTEM\CurrentControlSet\Control\GraphicsDrivers` `HwSchMode`: 2 on, 1 off;
//! the service writes it, and whether a card supports it and uses it now comes from the
//! documented `D3DKMTQueryAdapterInfo` WDDM 2.7 caps), and graphics settings per program
//! (`gpu_pref`).

use std::ffi::c_void;

use windows::Wdk::Graphics::Direct3D::{
    D3DKMTCloseAdapter, D3DKMTOpenAdapterFromLuid, D3DKMTQueryAdapterInfo, D3DKMT_CLOSEADAPTER,
    D3DKMT_OPENADAPTERFROMLUID, D3DKMT_QUERYADAPTERINFO, D3DKMT_WDDM_2_7_CAPS,
    KMTQAITYPE_WDDM_2_7_CAPS,
};
use windows::Win32::Graphics::Dxgi::{
    CreateDXGIFactory1, IDXGIFactory1, DXGI_ADAPTER_FLAG_SOFTWARE,
};

use super::super::{gpu_pref, GpuChoice, Scheduling, WindowsGaming};
use super::ControlError;
use crate::winutil::{self, Key, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};

const GAME_BAR: &str = r"Software\Microsoft\GameBar";
const GAME_MODE: &str = "AutoGameModeEnabled";
const DRIVERS: &str = r"SYSTEM\CurrentControlSet\Control\GraphicsDrivers";
const HWSCH: &str = "HwSchMode";

fn failed(what: &str, e: windows::core::Error) -> ControlError {
    ControlError::Failed(format!("{what}: {}", e.message()))
}

/// Game Mode; Windows has it on until it is turned off.
pub fn game_mode() -> bool {
    Key::open(HKEY_CURRENT_USER, GAME_BAR).and_then(|k| k.dword(GAME_MODE)) != Some(0)
}

pub fn set_game_mode(on: bool) -> Result<(), ControlError> {
    winutil::set_dword(HKEY_CURRENT_USER, GAME_BAR, GAME_MODE, u32::from(on))
        .map_err(|e| failed("Game Mode", e))
}

/// GPU scheduling as set (2 on, 1 off; not set reads as what the cards use now).
pub fn scheduling_set() -> Option<bool> {
    match Key::open(HKEY_LOCAL_MACHINE, DRIVERS)?.dword(HWSCH)? {
        2 => Some(true),
        1 => Some(false),
        _ => None,
    }
}

/// Writes the scheduling value: run by the service, as administrator.
pub fn set_scheduling(on: bool) -> Result<(), ControlError> {
    winutil::set_dword(HKEY_LOCAL_MACHINE, DRIVERS, HWSCH, if on { 2 } else { 1 })
        .map_err(|e| failed("GPU scheduling", e))
}

/// Whether any card supports GPU scheduling, and whether one uses it now.
fn scheduling_caps() -> (bool, bool) {
    let (mut supported, mut active) = (false, false);
    // SAFETY: plain factory creation.
    let Ok(factory) = (unsafe { CreateDXGIFactory1::<IDXGIFactory1>() }) else {
        return (false, false);
    };
    for i in 0..16 {
        // SAFETY: enumerating until there are no more.
        let Ok(adapter) = (unsafe { factory.EnumAdapters1(i) }) else {
            break;
        };
        // SAFETY: a valid adapter.
        let Ok(desc) = (unsafe { adapter.GetDesc1() }) else {
            continue;
        };
        if desc.Flags & (DXGI_ADAPTER_FLAG_SOFTWARE.0 as u32) != 0 {
            continue;
        }
        let mut open = D3DKMT_OPENADAPTERFROMLUID {
            AdapterLuid: desc.AdapterLuid,
            hAdapter: 0,
        };
        // SAFETY: a valid in/out structure.
        if unsafe { D3DKMTOpenAdapterFromLuid(&mut open) }.is_err() {
            continue;
        }
        let mut caps = D3DKMT_WDDM_2_7_CAPS::default();
        let mut q = D3DKMT_QUERYADAPTERINFO {
            hAdapter: open.hAdapter,
            Type: KMTQAITYPE_WDDM_2_7_CAPS,
            pPrivateDriverData: (&raw mut caps).cast::<c_void>(),
            PrivateDriverDataSize: std::mem::size_of::<D3DKMT_WDDM_2_7_CAPS>() as u32,
        };
        // SAFETY: the private data points at a live structure of the size given.
        if unsafe { D3DKMTQueryAdapterInfo(&mut q) }.is_ok() {
            // SAFETY: the union's only member is the bit field.
            let bits = unsafe { caps.Anonymous.Anonymous._bitfield };
            supported |= bits & 1 != 0;
            active |= bits & 2 != 0;
        }
        // SAFETY: opened above, closed once.
        let _ = unsafe {
            D3DKMTCloseAdapter(&D3DKMT_CLOSEADAPTER {
                hAdapter: open.hAdapter,
            })
        };
    }
    (supported, active)
}

pub fn scheduling() -> Option<Scheduling> {
    let (supported, active) = scheduling_caps();
    supported.then(|| Scheduling {
        on: scheduling_set().unwrap_or(active),
        active,
    })
}

fn prefs() -> Option<Key> {
    Key::open(HKEY_CURRENT_USER, gpu_pref::KEY)
}

pub fn graphics(exe: &str) -> (GpuChoice, Option<bool>, Option<bool>) {
    gpu_pref::read_app(prefs().and_then(|k| k.string(exe)).as_deref())
}

pub fn set_graphics(
    exe: &str,
    gpu: GpuChoice,
    windowed: Option<bool>,
    vrr: Option<bool>,
) -> Result<(), ControlError> {
    let old = prefs().and_then(|k| k.string(exe));
    let value = gpu_pref::app_value(old.as_deref(), gpu, windowed, vrr);
    winutil::set_string(HKEY_CURRENT_USER, gpu_pref::KEY, exe, &value)
        .map_err(|e| failed("graphics settings", e))
}

pub fn defaults() -> (bool, bool) {
    gpu_pref::read_defaults(
        prefs()
            .and_then(|k| k.string(gpu_pref::DEFAULTS))
            .as_deref(),
    )
}

pub fn set_defaults(windowed: bool, vrr: bool) -> Result<(), ControlError> {
    let old = prefs().and_then(|k| k.string(gpu_pref::DEFAULTS));
    let value = gpu_pref::defaults_value(old.as_deref(), windowed, vrr);
    winutil::set_string(HKEY_CURRENT_USER, gpu_pref::KEY, gpu_pref::DEFAULTS, &value)
        .map_err(|e| failed("graphics settings", e))
}

pub fn state() -> WindowsGaming {
    let (windowed, vrr) = defaults();
    WindowsGaming {
        game_mode: game_mode(),
        scheduling: scheduling(),
        windowed,
        vrr,
    }
}

/// A program's full path from its file name: from Windows' own graphics list, else from a
/// running copy of it (`QueryFullProcessImageNameW`).
pub fn find_exe(name: &str) -> Option<String> {
    use crate::actions::process::file_name;
    let name = name.trim();
    if let Some(k) = prefs() {
        if let Some((path, _)) = k
            .values()
            .into_iter()
            .find(|(p, _)| file_name(p).eq_ignore_ascii_case(name) && super::super::is_exe_path(p))
        {
            return Some(path);
        }
    }
    running(name)
}

fn running(name: &str) -> Option<String> {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::ProcessStatus::K32EnumProcesses;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    let mut pids = vec![0u32; 4096];
    let mut got = 0u32;
    // SAFETY: a buffer of pids and its size in bytes.
    if !unsafe { K32EnumProcesses(pids.as_mut_ptr(), (pids.len() * 4) as u32, &mut got) }.as_bool()
    {
        return None;
    }
    pids.truncate(got as usize / 4);
    for pid in pids.into_iter().filter(|p| *p > 4) {
        // SAFETY: a plain open; closed below.
        let Ok(h) = (unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) }) else {
            continue;
        };
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        // SAFETY: the buffer and its length in characters.
        let path = unsafe {
            QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len)
        }
        .ok()
        .map(|()| String::from_utf16_lossy(&buf[..len as usize]));
        // SAFETY: opened above, closed once.
        let _ = unsafe { CloseHandle(h) };
        if let Some(p) =
            path.filter(|p| crate::actions::process::file_name(p).eq_ignore_ascii_case(name))
        {
            return Some(p);
        }
    }
    None
}
