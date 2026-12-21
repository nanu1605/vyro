//! Sound devices through CoreAudio (3.2): each one's name, volume and mute, which is macOS's
//! default for output and input, and changing them. No permission is needed for any of it
//! (only recording sound asks for the microphone).

use std::ffi::c_void;
use std::ptr::NonNull;

use objc2_core_audio::{
    kAudioDevicePropertyDeviceUID, kAudioDevicePropertyMute, kAudioDevicePropertyStreams,
    kAudioDevicePropertyVolumeScalar, kAudioHardwarePropertyDefaultInputDevice,
    kAudioHardwarePropertyDefaultOutputDevice, kAudioHardwarePropertyDevices,
    kAudioObjectPropertyElementMain, kAudioObjectPropertyName, kAudioObjectPropertyScopeGlobal,
    kAudioObjectPropertyScopeInput, kAudioObjectPropertyScopeOutput, kAudioObjectSystemObject,
    AudioObjectGetPropertyData, AudioObjectGetPropertyDataSize, AudioObjectHasProperty,
    AudioObjectID, AudioObjectIsPropertySettable, AudioObjectPropertyAddress,
    AudioObjectSetPropertyData,
};
use objc2_core_foundation::{CFRetained, CFString};

pub use crate::sound::Port;
use crate::sound::{percent, port_id, split_id};

const SYSTEM: AudioObjectID = kAudioObjectSystemObject as AudioObjectID;

fn addr(selector: u32, scope: u32, element: u32) -> AudioObjectPropertyAddress {
    AudioObjectPropertyAddress {
        mSelector: selector,
        mScope: scope,
        mElement: element,
    }
}

fn has(obj: AudioObjectID, a: &AudioObjectPropertyAddress) -> bool {
    // SAFETY: a valid address for the call's duration.
    unsafe { AudioObjectHasProperty(obj, NonNull::from(a)) }
}

fn settable(obj: AudioObjectID, a: &AudioObjectPropertyAddress) -> bool {
    let mut yes: u8 = 0;
    // SAFETY: valid pointers for the call's duration.
    let st =
        unsafe { AudioObjectIsPropertySettable(obj, NonNull::from(a), NonNull::from(&mut yes)) };
    st == 0 && yes != 0
}

/// A fixed-size property (a number, an id).
fn get<T: Copy + Default>(obj: AudioObjectID, a: &AudioObjectPropertyAddress) -> Option<T> {
    if !has(obj, a) {
        return None;
    }
    let mut v = T::default();
    let mut size = std::mem::size_of::<T>() as u32;
    // SAFETY: `v` has room for `size` bytes, which CoreAudio does not exceed.
    let st = unsafe {
        AudioObjectGetPropertyData(
            obj,
            NonNull::from(a),
            0,
            std::ptr::null(),
            NonNull::from(&mut size),
            NonNull::from(&mut v).cast::<c_void>(),
        )
    };
    (st == 0 && size as usize == std::mem::size_of::<T>()).then_some(v)
}

fn set<T: Copy>(obj: AudioObjectID, a: &AudioObjectPropertyAddress, v: T) -> Result<(), String> {
    // SAFETY: `v` is `size_of::<T>()` bytes, as the property takes.
    let st = unsafe {
        AudioObjectSetPropertyData(
            obj,
            NonNull::from(a),
            0,
            std::ptr::null(),
            std::mem::size_of::<T>() as u32,
            NonNull::from(&v).cast::<c_void>(),
        )
    };
    (st == 0)
        .then_some(())
        .ok_or_else(|| format!("CoreAudio refused it ({st})"))
}

/// A string property (CoreAudio hands over a CFString the caller owns).
fn text(obj: AudioObjectID, a: &AudioObjectPropertyAddress) -> Option<String> {
    let raw: *const CFString = get(obj, a)?;
    let raw = NonNull::new(raw.cast_mut())?;
    // SAFETY: a +1 CFString from CoreAudio, released when this drops.
    let s: CFRetained<CFString> = unsafe { CFRetained::from_raw(raw) };
    Some(s.to_string())
}

fn device_ids() -> Vec<AudioObjectID> {
    let a = addr(
        kAudioHardwarePropertyDevices,
        kAudioObjectPropertyScopeGlobal,
        kAudioObjectPropertyElementMain,
    );
    let mut size = 0u32;
    // SAFETY: asks the list's size.
    let st = unsafe {
        AudioObjectGetPropertyDataSize(
            SYSTEM,
            NonNull::from(&a),
            0,
            std::ptr::null(),
            NonNull::from(&mut size),
        )
    };
    if st != 0 || size == 0 {
        return Vec::new();
    }
    let mut ids = vec![0 as AudioObjectID; size as usize / std::mem::size_of::<AudioObjectID>()];
    // SAFETY: `ids` holds `size` bytes.
    let st = unsafe {
        AudioObjectGetPropertyData(
            SYSTEM,
            NonNull::from(&a),
            0,
            std::ptr::null(),
            NonNull::from(&mut size),
            NonNull::new(ids.as_mut_ptr().cast::<c_void>()).expect("a vector's pointer"),
        )
    };
    if st != 0 {
        return Vec::new();
    }
    ids.truncate(size as usize / std::mem::size_of::<AudioObjectID>());
    ids
}

fn scope(output: bool) -> u32 {
    if output {
        kAudioObjectPropertyScopeOutput
    } else {
        kAudioObjectPropertyScopeInput
    }
}

/// Whether a device has streams in a direction (a speaker has output streams).
fn streams(id: AudioObjectID, output: bool) -> bool {
    let a = addr(
        kAudioDevicePropertyStreams,
        scope(output),
        kAudioObjectPropertyElementMain,
    );
    let mut size = 0u32;
    // SAFETY: asks the list's size.
    let st = unsafe {
        AudioObjectGetPropertyDataSize(
            id,
            NonNull::from(&a),
            0,
            std::ptr::null(),
            NonNull::from(&mut size),
        )
    };
    st == 0 && size > 0
}

/// The volume's elements: the main one where the device has it, else its first two channels.
fn volume_elements(id: AudioObjectID, output: bool) -> Vec<u32> {
    let main = addr(
        kAudioDevicePropertyVolumeScalar,
        scope(output),
        kAudioObjectPropertyElementMain,
    );
    if has(id, &main) {
        return vec![kAudioObjectPropertyElementMain];
    }
    (1..=2)
        .filter(|&ch| {
            has(
                id,
                &addr(kAudioDevicePropertyVolumeScalar, scope(output), ch),
            )
        })
        .collect()
}

fn volume(id: AudioObjectID, output: bool) -> Option<u8> {
    let vals: Vec<f32> = volume_elements(id, output)
        .into_iter()
        .filter_map(|el| {
            get::<f32>(
                id,
                &addr(kAudioDevicePropertyVolumeScalar, scope(output), el),
            )
        })
        .collect();
    (!vals.is_empty()).then(|| percent(vals.iter().sum::<f32>() / vals.len() as f32))
}

fn default_device(output: bool) -> Option<AudioObjectID> {
    let sel = if output {
        kAudioHardwarePropertyDefaultOutputDevice
    } else {
        kAudioHardwarePropertyDefaultInputDevice
    };
    get(
        SYSTEM,
        &addr(
            sel,
            kAudioObjectPropertyScopeGlobal,
            kAudioObjectPropertyElementMain,
        ),
    )
}

/// Every speaker and microphone, outputs first.
pub fn ports() -> Vec<Port> {
    let ids = device_ids();
    let defaults = [default_device(true), default_device(false)];
    let mut out = Vec::new();
    for output in [true, false] {
        for &id in &ids {
            if !streams(id, output) {
                continue;
            }
            let global = |sel| {
                addr(
                    sel,
                    kAudioObjectPropertyScopeGlobal,
                    kAudioObjectPropertyElementMain,
                )
            };
            let Some(uid) = text(id, &global(kAudioDevicePropertyDeviceUID)) else {
                continue;
            };
            let name = text(id, &global(kAudioObjectPropertyName)).unwrap_or_else(|| uid.clone());
            let mute = addr(
                kAudioDevicePropertyMute,
                scope(output),
                kAudioObjectPropertyElementMain,
            );
            out.push(Port {
                id: port_id(output, &uid),
                name,
                output,
                default: defaults[usize::from(!output)] == Some(id),
                volume: volume(id, output),
                muted: get::<u32>(id, &mute).map(|m| m != 0),
            });
        }
    }
    out
}

/// The device an id names, and its direction.
fn find(port: &str) -> Result<(AudioObjectID, bool), String> {
    let (output, uid) = split_id(port).ok_or("not a sound device")?;
    let global = |sel| {
        addr(
            sel,
            kAudioObjectPropertyScopeGlobal,
            kAudioObjectPropertyElementMain,
        )
    };
    device_ids()
        .into_iter()
        .find(|&id| {
            streams(id, output)
                && text(id, &global(kAudioDevicePropertyDeviceUID)).as_deref() == Some(uid)
        })
        .map(|id| (id, output))
        .ok_or_else(|| "the device is no longer connected".to_owned())
}

pub fn set_volume(port: &str, pct: u8) -> Result<(), String> {
    let (id, output) = find(port)?;
    let els: Vec<u32> = volume_elements(id, output)
        .into_iter()
        .filter(|&el| {
            settable(
                id,
                &addr(kAudioDevicePropertyVolumeScalar, scope(output), el),
            )
        })
        .collect();
    if els.is_empty() {
        return Err("this device's volume is set on the device itself".into());
    }
    let v = f32::from(pct.min(100)) / 100.0;
    for el in els {
        set(
            id,
            &addr(kAudioDevicePropertyVolumeScalar, scope(output), el),
            v,
        )?;
    }
    Ok(())
}

pub fn set_mute(port: &str, on: bool) -> Result<(), String> {
    let (id, output) = find(port)?;
    let a = addr(
        kAudioDevicePropertyMute,
        scope(output),
        kAudioObjectPropertyElementMain,
    );
    if !settable(id, &a) {
        return Err("this device cannot be muted from here".into());
    }
    set(id, &a, u32::from(on))
}

/// Makes the device macOS's default for its direction.
pub fn set_default(port: &str) -> Result<(), String> {
    let (id, output) = find(port)?;
    let sel = if output {
        kAudioHardwarePropertyDefaultOutputDevice
    } else {
        kAudioHardwarePropertyDefaultInputDevice
    };
    set(
        SYSTEM,
        &addr(
            sel,
            kAudioObjectPropertyScopeGlobal,
            kAudioObjectPropertyElementMain,
        ),
        id,
    )
}
