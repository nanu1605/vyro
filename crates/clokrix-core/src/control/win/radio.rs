//! Wi-Fi and Bluetooth radios on and off, through the documented `Windows.Devices.Radios`. Airplane
//! mode itself only Windows Settings or the quick settings change.

use windows::Devices::Radios::{Radio, RadioAccessStatus, RadioKind as Kind, RadioState as State};

use super::super::{RadioKind, RadioState};
use super::ControlError;

fn failed(what: &str, e: windows::core::Error) -> ControlError {
    ControlError::Failed(format!("{what}: {}", e.message()))
}

fn kind(k: Kind) -> Option<RadioKind> {
    match k {
        Kind::WiFi => Some(RadioKind::Wifi),
        Kind::Bluetooth => Some(RadioKind::Bluetooth),
        _ => None,
    }
}

fn radios() -> Result<Vec<Radio>, ControlError> {
    let list = Radio::GetRadiosAsync()
        .and_then(|op| op.join())
        .map_err(|e| failed("listing radios", e))?;
    Ok(list.into_iter().collect())
}

pub fn states() -> Vec<RadioState> {
    radios()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|r| {
            let radio = kind(r.Kind().ok()?)?;
            let state = r.State().ok()?;
            Some(RadioState {
                radio,
                on: state == State::On,
                held: state == State::Disabled,
            })
        })
        .collect()
}

pub fn on(radio: RadioKind) -> Result<bool, ControlError> {
    states()
        .into_iter()
        .find(|s| s.radio == radio)
        .map(|s| s.on)
        .ok_or_else(|| ControlError::NotHere(format!("no {radio:?} radio")))
}

pub fn set(radio: RadioKind, on: bool) -> Result<(), ControlError> {
    let access = Radio::RequestAccessAsync()
        .and_then(|op| op.join())
        .map_err(|e| failed("asking for the radios", e))?;
    if access != RadioAccessStatus::Allowed {
        return Err(ControlError::OnlyInSettings(
            "ms-settings:network-airplanemode".into(),
        ));
    }
    let r = radios()?
        .into_iter()
        .find(|r| r.Kind().ok().and_then(kind) == Some(radio))
        .ok_or_else(|| ControlError::NotHere(format!("no {radio:?} radio")))?;
    let to = if on { State::On } else { State::Off };
    let done = r
        .SetStateAsync(to)
        .and_then(|op| op.join())
        .map_err(|e| failed("switching the radio", e))?;
    if done != RadioAccessStatus::Allowed {
        return Err(ControlError::OnlyInSettings(
            "ms-settings:network-airplanemode".into(),
        ));
    }
    Ok(())
}
