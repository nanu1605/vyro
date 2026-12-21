//! Volume and mute of each speaker and microphone, through Core Audio's documented
//! `IAudioEndpointVolume`. Which device is the default only Windows Settings changes.

use windows::core::HSTRING;
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{IMMDeviceEnumerator, MMDeviceEnumerator, DEVICE_STATE_ACTIVE};
use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_ALL};

use super::super::SoundDevice;
use super::ControlError;

fn failed(what: &str, e: windows::core::Error) -> ControlError {
    ControlError::Failed(format!("{what}: {}", e.message()))
}

fn endpoint(id: &str) -> Result<IAudioEndpointVolume, ControlError> {
    crate::sysinfo::win::init_com();
    // SAFETY: Core Audio's entry point, then the device by its id and its volume interface.
    unsafe {
        let en: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
            .map_err(|e| failed("Core Audio", e))?;
        let dev = en
            .GetDevice(&HSTRING::from(id))
            .map_err(|_| ControlError::NotHere("that sound device".into()))?;
        dev.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None)
            .map_err(|e| failed("its volume", e))
    }
}

/// Volume 0–100 and mute.
pub fn level(id: &str) -> Result<(u8, bool), ControlError> {
    let v = endpoint(id)?;
    // SAFETY: COM calls on a live interface.
    let (scalar, muted) = unsafe { (v.GetMasterVolumeLevelScalar(), v.GetMute()) };
    let scalar = scalar.map_err(|e| failed("reading the volume", e))?;
    let muted = muted.map_err(|e| failed("reading mute", e))?.as_bool();
    Ok(((scalar * 100.0).round().clamp(0.0, 100.0) as u8, muted))
}

pub fn set_volume(id: &str, percent: u8) -> Result<(), ControlError> {
    let v = endpoint(id)?;
    // SAFETY: COM call; no event context.
    unsafe { v.SetMasterVolumeLevelScalar(f32::from(percent.min(100)) / 100.0, std::ptr::null()) }
        .map_err(|e| failed("setting the volume", e))
}

pub fn set_mute(id: &str, on: bool) -> Result<(), ControlError> {
    let v = endpoint(id)?;
    // SAFETY: COM call; no event context.
    unsafe { v.SetMute(on, std::ptr::null()) }.map_err(|e| failed("setting mute", e))
}

/// The devices Windows has on, with their levels.
pub fn devices() -> Vec<SoundDevice> {
    crate::devices::win::endpoints()
        .into_iter()
        .filter(|e| e.state == DEVICE_STATE_ACTIVE.0)
        .filter_map(|e| {
            let (volume, muted) = level(&e.id).ok()?;
            Some(SoundDevice {
                id: e.id,
                name: e.name,
                output: e.output,
                default: e.default,
                volume,
                muted,
                fixed: false,
            })
        })
        .collect()
}
