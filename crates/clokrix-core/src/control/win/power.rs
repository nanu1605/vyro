//! Power settings through powrprof.dll: plans with `PowerEnumerate`, `PowerGetActiveScheme` and
//! `PowerSetActiveScheme`; times and buttons with `PowerRead/WriteAC/DCValueIndex` on the active
//! plan (then made active again, which applies them), all documented. Windows 11's power mode has
//! no documented call: Windows Settings uses `PowerSetActiveOverlayScheme`, which is looked up at
//! run time and read back with `PowerGetEffectiveOverlayScheme`; without it the page offers
//! Windows Settings instead.

use windows::core::{GUID, PCSTR};
use windows::Win32::Foundation::{LocalFree, ERROR_SUCCESS, HLOCAL, WIN32_ERROR};
use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
use windows::Win32::System::Power::{
    GetPwrCapabilities, PowerEnumerate, PowerGetActiveScheme, PowerReadACValueIndex,
    PowerReadDCValueIndex, PowerReadFriendlyName, PowerSetActiveScheme, PowerWriteACValueIndex,
    PowerWriteDCValueIndex, ACCESS_SCHEME, SYSTEM_POWER_CAPABILITIES,
};

use super::super::power::{
    minutes, seconds, Actions, Button, ButtonAction, PowerMode, PowerPlan, PowerSettings,
    PowerSource, Timeout, Times,
};
use super::{guid_of, guid_str, ControlError};

fn failed(what: &str, rc: WIN32_ERROR) -> ControlError {
    ControlError::Failed(format!("{what} ({})", rc.0))
}

/// The active plan's GUID.
pub fn active() -> Result<GUID, ControlError> {
    let mut p: *mut GUID = std::ptr::null_mut();
    // SAFETY: `p` receives a LocalAlloc'd GUID, copied and freed here.
    let rc = unsafe { PowerGetActiveScheme(None, &mut p) };
    if rc != ERROR_SUCCESS || p.is_null() {
        return Err(failed("reading the power plan", rc));
    }
    // SAFETY: Windows returned a valid GUID pointer.
    let g = unsafe { *p };
    // SAFETY: freed once, after the copy.
    unsafe { LocalFree(Some(HLOCAL(p.cast()))) };
    Ok(g)
}

fn name(plan: &GUID) -> String {
    let mut size = 0u32;
    // SAFETY: the first call sizes the buffer, the second fills it.
    unsafe {
        let _ = PowerReadFriendlyName(None, Some(plan), None, None, None, &mut size);
        let mut buf = vec![0u8; size as usize];
        if size == 0
            || PowerReadFriendlyName(
                None,
                Some(plan),
                None,
                None,
                Some(buf.as_mut_ptr()),
                &mut size,
            ) != ERROR_SUCCESS
        {
            return guid_str(plan);
        }
        crate::winutil::utf16_bytes(&buf)
    }
}

/// The plans Windows lists, the active one marked.
pub fn plans() -> Vec<PowerPlan> {
    let on = active().ok();
    let mut out = Vec::new();
    for i in 0..64 {
        let mut g = GUID::zeroed();
        let mut size = std::mem::size_of::<GUID>() as u32;
        // SAFETY: the buffer is one GUID, its size passed.
        let rc = unsafe {
            PowerEnumerate(
                None,
                None,
                None,
                ACCESS_SCHEME,
                i,
                Some((&mut g as *mut GUID).cast()),
                &mut size,
            )
        };
        if rc != ERROR_SUCCESS {
            break;
        }
        out.push(PowerPlan {
            guid: guid_str(&g),
            name: name(&g),
            active: on == Some(g),
        });
    }
    out
}

pub fn set_plan(plan: &str) -> Result<(), ControlError> {
    let g = guid_of(plan)?;
    if !plans().iter().any(|p| p.guid == guid_str(&g)) {
        return Err(ControlError::Refused("not a plan Windows lists".into()));
    }
    // SAFETY: a valid GUID.
    let rc = unsafe { PowerSetActiveScheme(None, Some(&g)) };
    (rc == ERROR_SUCCESS)
        .then_some(())
        .ok_or_else(|| failed("setting the power plan", rc))
}

fn index(sub: &str, setting: &str, on: PowerSource) -> Result<u32, ControlError> {
    let (plan, sub, setting) = (active()?, guid_of(sub)?, guid_of(setting)?);
    let mut v = 0u32;
    // SAFETY: valid GUIDs; `v` receives the index.
    let rc = unsafe {
        match on {
            PowerSource::Ac => {
                PowerReadACValueIndex(None, Some(&plan), Some(&sub), Some(&setting), &mut v).0
            }
            PowerSource::Dc => {
                PowerReadDCValueIndex(None, Some(&plan), Some(&sub), Some(&setting), &mut v)
            }
        }
    };
    (rc == 0)
        .then_some(v)
        .ok_or_else(|| failed("reading a power setting", WIN32_ERROR(rc)))
}

fn set_index(sub: &str, setting: &str, on: PowerSource, value: u32) -> Result<(), ControlError> {
    let (plan, sub, setting) = (active()?, guid_of(sub)?, guid_of(setting)?);
    // SAFETY: valid GUIDs.
    let rc = unsafe {
        match on {
            PowerSource::Ac => {
                PowerWriteACValueIndex(None, &plan, Some(&sub), Some(&setting), value).0
            }
            PowerSource::Dc => {
                PowerWriteDCValueIndex(None, &plan, Some(&sub), Some(&setting), value)
            }
        }
    };
    if rc != 0 {
        return Err(failed("writing a power setting", WIN32_ERROR(rc)));
    }
    // Making the plan active again applies what was written.
    // SAFETY: a valid GUID.
    let rc = unsafe { PowerSetActiveScheme(None, Some(&plan)) };
    (rc == ERROR_SUCCESS)
        .then_some(())
        .ok_or_else(|| failed("applying the power plan", rc))
}

pub fn timeout(what: Timeout, on: PowerSource) -> Result<u32, ControlError> {
    let (sub, setting) = what.guids();
    index(sub, setting, on).map(minutes)
}

pub fn set_timeout(what: Timeout, on: PowerSource, mins: u32) -> Result<(), ControlError> {
    let (sub, setting) = what.guids();
    set_index(sub, setting, on, seconds(mins))
}

pub fn action(button: Button, on: PowerSource) -> Result<ButtonAction, ControlError> {
    let (sub, setting) = button.guids();
    let i = index(sub, setting, on)?;
    ButtonAction::from_index(i).ok_or_else(|| ControlError::NotHere(format!("button action {i}")))
}

pub fn set_action(button: Button, on: PowerSource, a: ButtonAction) -> Result<(), ControlError> {
    if button == Button::Lid && !capabilities().LidPresent {
        return Err(ControlError::NotHere("no lid".into()));
    }
    let (sub, setting) = button.guids();
    set_index(sub, setting, on, a.index())
}

fn capabilities() -> SYSTEM_POWER_CAPABILITIES {
    let mut c = SYSTEM_POWER_CAPABILITIES::default();
    // SAFETY: fills a structure of the right size.
    let _ = unsafe { GetPwrCapabilities(&mut c) };
    c
}

type GetOverlay = unsafe extern "system" fn(*mut GUID) -> u32;
type SetOverlay = unsafe extern "system" fn(GUID) -> u32;

/// Windows 11's overlay calls, if powrprof.dll has them.
fn overlay() -> Option<(GetOverlay, SetOverlay)> {
    // SAFETY: loads a system DLL by name, and looks up two exports, typed as Windows Settings
    // calls them (a GUID out, a GUID in; a Win32 error back).
    unsafe {
        let dll = LoadLibraryW(windows::core::w!("powrprof.dll")).ok()?;
        let get = GetProcAddress(
            dll,
            PCSTR(c"PowerGetEffectiveOverlayScheme".as_ptr().cast()),
        )?;
        let set = GetProcAddress(dll, PCSTR(c"PowerSetActiveOverlayScheme".as_ptr().cast()))?;
        Some((
            std::mem::transmute::<unsafe extern "system" fn() -> isize, GetOverlay>(get),
            std::mem::transmute::<unsafe extern "system" fn() -> isize, SetOverlay>(set),
        ))
    }
}

pub fn mode() -> Result<Option<PowerMode>, ControlError> {
    let (get, _) =
        overlay().ok_or_else(|| ControlError::OnlyInSettings("ms-settings:powersleep".into()))?;
    let mut g = GUID::zeroed();
    // SAFETY: `g` receives one GUID.
    let rc = unsafe { get(&mut g) };
    if rc != 0 {
        return Err(failed("reading the power mode", WIN32_ERROR(rc)));
    }
    Ok(PowerMode::from_guid(&guid_str(&g)))
}

pub fn set_mode(m: PowerMode) -> Result<(), ControlError> {
    let (_, set) =
        overlay().ok_or_else(|| ControlError::OnlyInSettings("ms-settings:powersleep".into()))?;
    let g = guid_of(m.guid())?;
    // SAFETY: one of Windows' own overlay GUIDs, passed by value.
    let rc = unsafe { set(g) };
    if rc != 0 {
        return Err(ControlError::OnlyInSettings(
            "ms-settings:powersleep".into(),
        ));
    }
    Ok(())
}

/// Everything the Power card shows.
pub fn state() -> PowerSettings {
    let c = capabilities();
    let battery = c.SystemBatteriesPresent;
    let time = |w| Times {
        ac: timeout(w, PowerSource::Ac).unwrap_or(0),
        dc: battery.then(|| timeout(w, PowerSource::Dc).ok()).flatten(),
    };
    let acts = |b| -> Option<Actions> {
        Some(Actions {
            ac: action(b, PowerSource::Ac).ok()?,
            dc: battery.then(|| action(b, PowerSource::Dc).ok()).flatten(),
        })
    };
    let mode = mode();
    PowerSettings {
        modes: mode.is_ok(),
        mode: mode.ok().flatten(),
        plans: plans(),
        screen: time(Timeout::Screen),
        sleep: time(Timeout::Sleep),
        lid: if c.LidPresent {
            acts(Button::Lid)
        } else {
            None
        },
        button: acts(Button::Power).unwrap_or(Actions {
            ac: ButtonAction::ShutDown,
            dc: None,
        }),
        battery,
    }
}
