//! What the PC plays, for a clip (3.6): Core Audio's loopback of the device Windows plays
//! through, and Windows' own AAC encoder once a clip is saved. The microphone is never opened.

use std::time::{Duration, Instant};

use windows::core::GUID;
use windows::Win32::Media::Audio::{
    eConsole, eRender, IAudioCaptureClient, IAudioClient, IMMDevice, IMMDeviceEnumerator,
    MMDeviceEnumerator, AUDCLNT_BUFFERFLAGS_SILENT, AUDCLNT_BUFFERFLAGS_TIMESTAMP_ERROR,
    AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM, AUDCLNT_STREAMFLAGS_LOOPBACK,
    AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY, WAVEFORMATEX, WAVE_FORMAT_PCM,
};
use windows::Win32::Media::MediaFoundation::{
    AACMFTEncoder, IMFMediaType, IMFTransform, MFAudioFormat_AAC, MFAudioFormat_PCM,
    MFMediaType_Audio, MFSTARTUP_LITE, MFT_MESSAGE_COMMAND_DRAIN,
    MFT_MESSAGE_NOTIFY_BEGIN_STREAMING, MFT_MESSAGE_NOTIFY_END_OF_STREAM,
    MFT_MESSAGE_NOTIFY_START_OF_STREAM, MFT_OUTPUT_STREAM_CAN_PROVIDE_SAMPLES,
    MFT_OUTPUT_STREAM_PROVIDES_SAMPLES, MF_MT_AAC_PAYLOAD_TYPE, MF_MT_AUDIO_AVG_BYTES_PER_SECOND,
    MF_MT_AUDIO_BITS_PER_SAMPLE, MF_MT_AUDIO_BLOCK_ALIGNMENT, MF_MT_AUDIO_NUM_CHANNELS,
    MF_MT_AUDIO_SAMPLES_PER_SECOND, MF_MT_MAJOR_TYPE, MF_MT_SUBTYPE, MF_VERSION,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, CLSCTX_INPROC_SERVER,
    COINIT_MULTITHREADED,
};

use super::mp4::Audio;
use super::ring::{Clock, Sound, RATE, SECOND};
use crate::screen::encode::{err, mf, output, Out};

/// How often it is asked whether Windows plays through another device now.
const LOOK_EVERY: Duration = Duration::from_secs(2);

/// The sound Windows plays, as it is played.
pub struct Ears {
    devices: IMMDeviceEnumerator,
    client: IAudioClient,
    heard: IAudioCaptureClient,
    id: String,
    looked: Instant,
}

/// # Safety
/// `d` is a live device.
unsafe fn id(d: &IMMDevice) -> windows::core::Result<String> {
    // SAFETY: Windows gives a string to be freed once copied.
    unsafe {
        let p = d.GetId()?;
        let s = p.to_string().unwrap_or_default();
        CoTaskMemFree(Some(p.0.cast()));
        Ok(s)
    }
}

impl Ears {
    pub fn open() -> Result<Self, String> {
        let e = |e: windows::core::Error| err("the PC's sound", &e);
        // SAFETY: plain Core Audio calls; every object is owned by its wrapper.
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let devices: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(e)?;
            let device = devices
                .GetDefaultAudioEndpoint(eRender, eConsole)
                .map_err(e)?;
            let client: IAudioClient = device.Activate(CLSCTX_ALL, None).map_err(e)?;
            let format = WAVEFORMATEX {
                wFormatTag: WAVE_FORMAT_PCM as u16,
                nChannels: 2,
                nSamplesPerSec: RATE as u32,
                nAvgBytesPerSec: RATE as u32 * 4,
                nBlockAlign: 4,
                wBitsPerSample: 16,
                cbSize: 0,
            };
            client
                .Initialize(
                    AUDCLNT_SHAREMODE_SHARED,
                    AUDCLNT_STREAMFLAGS_LOOPBACK
                        | AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM
                        | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY,
                    // A second: a hitch in the game loses nothing.
                    SECOND,
                    0,
                    &format,
                    None,
                )
                .map_err(e)?;
            let heard: IAudioCaptureClient = client.GetService().map_err(e)?;
            client.Start().map_err(e)?;
            Ok(Self {
                id: id(&device).map_err(e)?,
                devices,
                client,
                heard,
                looked: Instant::now(),
            })
        }
    }

    /// Whether Windows plays through another device by now (headphones plugged in).
    pub fn moved(&mut self) -> bool {
        if self.looked.elapsed() < LOOK_EVERY {
            return false;
        }
        self.looked = Instant::now();
        // SAFETY: plain calls on live objects.
        unsafe {
            self.devices
                .GetDefaultAudioEndpoint(eRender, eConsole)
                .and_then(|d| id(&d))
                .is_ok_and(|now| now != self.id)
        }
    }

    /// Everything heard since the last call, put where it belongs on `clock`; what was played
    /// while the game was not in front is left out.
    pub fn listen(&mut self, clock: &Clock, now: i64, sound: &mut Sound) -> Result<(), String> {
        let e = |e: windows::core::Error| err("the PC's sound", &e);
        // SAFETY: each packet is read within its length and given back.
        unsafe {
            while self.heard.GetNextPacketSize().map_err(e)? > 0 {
                let mut p = std::ptr::null_mut();
                let (mut n, mut flags, mut at) = (0u32, 0u32, 0u64);
                self.heard
                    .GetBuffer(&mut p, &mut n, &mut flags, None, Some(&mut at))
                    .map_err(e)?;
                let at = if flags & AUDCLNT_BUFFERFLAGS_TIMESTAMP_ERROR.0 as u32 != 0 {
                    now - i64::from(n) * SECOND / RATE
                } else {
                    at as i64
                };
                if let Some(at) = clock.at(at) {
                    if flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 != 0 || p.is_null() {
                        sound.put(at, &vec![[0; 2]; n as usize]);
                    } else {
                        // The shared engine aligns a packet to its format's frames.
                        let pcm = std::slice::from_raw_parts(p.cast::<[i16; 2]>(), n as usize);
                        sound.put(at, pcm);
                    }
                }
                self.heard.ReleaseBuffer(n).map_err(e)?;
            }
        }
        Ok(())
    }
}

impl Drop for Ears {
    fn drop(&mut self) {
        // SAFETY: a plain call on the live client.
        let _ = unsafe { self.client.Stop() };
    }
}

/// `pcm` (48 kHz, left and right) as AAC frames at 192 kbit/s.
pub fn aac(pcm: &[[i16; 2]]) -> Result<Audio, String> {
    let mf = mf()?;
    let e = |e: windows::core::Error| err("Windows' AAC encoder", &e);
    // SAFETY: plain COM and Media Foundation calls; every object is owned by its wrapper, buffers
    // are locked only while copied into, and MFShutdown pairs the MFStartup.
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        (mf.startup)(MF_VERSION, MFSTARTUP_LITE).ok().map_err(e)?;
        let done = (|| {
            let mft: IMFTransform =
                CoCreateInstance(&AACMFTEncoder, None, CLSCTX_INPROC_SERVER).map_err(e)?;
            let audio = |sub: &GUID, bytes: u32| -> windows::core::Result<IMFMediaType> {
                let t = mf.media_type()?;
                t.SetGUID(&MF_MT_MAJOR_TYPE, &MFMediaType_Audio)?;
                t.SetGUID(&MF_MT_SUBTYPE, sub)?;
                t.SetUINT32(&MF_MT_AUDIO_BITS_PER_SAMPLE, 16)?;
                t.SetUINT32(&MF_MT_AUDIO_SAMPLES_PER_SECOND, RATE as u32)?;
                t.SetUINT32(&MF_MT_AUDIO_NUM_CHANNELS, 2)?;
                t.SetUINT32(&MF_MT_AUDIO_AVG_BYTES_PER_SECOND, bytes)?;
                Ok(t)
            };
            let input = audio(&MFAudioFormat_PCM, RATE as u32 * 4).map_err(e)?;
            input
                .SetUINT32(&MF_MT_AUDIO_BLOCK_ALIGNMENT, 4)
                .map_err(e)?;
            mft.SetInputType(0, &input, 0).map_err(e)?;
            let out = audio(&MFAudioFormat_AAC, 24_000).map_err(e)?;
            // Bare frames, without headers: the file says the rest.
            out.SetUINT32(&MF_MT_AAC_PAYLOAD_TYPE, 0).map_err(e)?;
            mft.SetOutputType(0, &out, 0).map_err(e)?;
            let info = mft.GetOutputStreamInfo(0).map_err(e)?;
            let brings = info.dwFlags
                & (MFT_OUTPUT_STREAM_PROVIDES_SAMPLES.0 as u32
                    | MFT_OUTPUT_STREAM_CAN_PROVIDE_SAMPLES.0 as u32)
                != 0;
            let own = (!brings).then_some(info.cbSize.max(8192));
            mft.ProcessMessage(MFT_MESSAGE_NOTIFY_BEGIN_STREAMING, 0)
                .map_err(e)?;
            mft.ProcessMessage(MFT_MESSAGE_NOTIFY_START_OF_STREAM, 0)
                .map_err(e)?;
            let mut frames = Vec::new();
            let mut take = || -> Result<(), String> {
                loop {
                    match output(&mft, 0, own)? {
                        Out::Data(d, _) => frames.push(d),
                        Out::Empty => {}
                        Out::Done => return Ok(()),
                    }
                }
            };
            let mut at = 0i64;
            // The encoder takes a frame's 1,024 samples at a time as they come out.
            for chunk in pcm.chunks(1024) {
                let len = std::mem::size_of_val(chunk);
                let buf = mf.memory_buffer(len as u32).map_err(e)?;
                let mut p = std::ptr::null_mut();
                buf.Lock(&mut p, None, None).map_err(e)?;
                std::ptr::copy_nonoverlapping(chunk.as_ptr().cast::<u8>(), p, len);
                buf.Unlock().map_err(e)?;
                buf.SetCurrentLength(len as u32).map_err(e)?;
                let s = mf.sample().map_err(e)?;
                s.AddBuffer(&buf).map_err(e)?;
                let long = chunk.len() as i64 * SECOND / RATE;
                s.SetSampleTime(at).map_err(e)?;
                s.SetSampleDuration(long).map_err(e)?;
                at += long;
                mft.ProcessInput(0, &s, 0).map_err(e)?;
                take()?;
            }
            mft.ProcessMessage(MFT_MESSAGE_NOTIFY_END_OF_STREAM, 0)
                .map_err(e)?;
            mft.ProcessMessage(MFT_MESSAGE_COMMAND_DRAIN, 0)
                .map_err(e)?;
            take()?;
            Ok(Audio {
                rate: RATE as u32,
                channels: 2,
                frames,
            })
        })();
        let _ = (mf.shutdown)();
        done
    }
}
