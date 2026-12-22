//! A game recorded without leaving the graphics card (3.6): Desktop Duplication's picture, the
//! card's video processor cutting the game's window out of it at the clip's size, and the card's
//! own H.264 encoder (NVIDIA, AMD and Intel each bring one to Media Foundation). The processor
//! only passes them on, so the game keeps its frame rate. Where the card brings no encoder, it
//! still makes the picture small and the processor encodes it ([`Halves`]); where it cannot do
//! that either, the recorder ([`super::record`]) goes on with the processor alone.

use std::mem::ManuallyDrop;

use windows::core::{IUnknown, Interface, BOOL, GUID, PWSTR};
use windows::Win32::Foundation::{HMODULE, RECT};
use windows::Win32::Graphics::Direct3D::D3D_DRIVER_TYPE_UNKNOWN;
use windows::Win32::Graphics::Direct3D11::{
    D3D11CreateDevice, ID3D11Device, ID3D11DeviceContext, ID3D11Multithread, ID3D11Texture2D,
    ID3D11VideoContext, ID3D11VideoContext1, ID3D11VideoDevice, ID3D11VideoProcessor,
    ID3D11VideoProcessorEnumerator, ID3D11VideoProcessorInputView, ID3D11VideoProcessorOutputView,
    D3D11_BIND_RENDER_TARGET, D3D11_BIND_SHADER_RESOURCE, D3D11_BIND_VIDEO_ENCODER,
    D3D11_CPU_ACCESS_READ, D3D11_CREATE_DEVICE_BGRA_SUPPORT, D3D11_CREATE_DEVICE_VIDEO_SUPPORT,
    D3D11_MAPPED_SUBRESOURCE, D3D11_MAP_READ, D3D11_SDK_VERSION, D3D11_TEXTURE2D_DESC,
    D3D11_USAGE_DEFAULT, D3D11_USAGE_STAGING, D3D11_VIDEO_COLOR,
    D3D11_VIDEO_FRAME_FORMAT_PROGRESSIVE, D3D11_VIDEO_PROCESSOR_CONTENT_DESC,
    D3D11_VIDEO_PROCESSOR_INPUT_VIEW_DESC, D3D11_VIDEO_PROCESSOR_OUTPUT_VIEW_DESC,
    D3D11_VIDEO_PROCESSOR_STREAM, D3D11_VIDEO_USAGE_OPTIMAL_SPEED, D3D11_VPIV_DIMENSION_TEXTURE2D,
    D3D11_VPOV_DIMENSION_TEXTURE2D,
};
use windows::Win32::Graphics::Dxgi::Common::{
    DXGI_COLOR_SPACE_RGB_FULL_G22_NONE_P709, DXGI_COLOR_SPACE_YCBCR_STUDIO_G22_LEFT_P709,
    DXGI_FORMAT, DXGI_FORMAT_NV12, DXGI_MODE_ROTATION_IDENTITY, DXGI_MODE_ROTATION_UNSPECIFIED,
    DXGI_RATIONAL, DXGI_SAMPLE_DESC,
};
use windows::Win32::Graphics::Dxgi::{
    IDXGIAdapter, IDXGIDevice, IDXGIOutput1, IDXGIOutputDuplication, DXGI_ERROR_WAIT_TIMEOUT,
    DXGI_OUTDUPL_FRAME_INFO,
};
use windows::Win32::Media::MediaFoundation::{
    eAVEncH264VProfile_High, eAVEncH264VProfile_Main, CODECAPI_AVEncMPVDefaultBPictureCount,
    CODECAPI_AVEncVideoForceKeyFrame, ICodecAPI, IMF2DBuffer, IMFActivate, IMFDXGIDeviceManager,
    IMFMediaBuffer, IMFMediaEventGenerator, IMFMediaType, IMFShutdown, IMFTransform,
    METransformHaveOutput, METransformNeedInput, MFMediaType_Video, MFNominalRange_16_235,
    MFT_ENUM_HARDWARE_VENDOR_ID_Attribute, MFT_FRIENDLY_NAME_Attribute, MFVideoFormat_H264,
    MFVideoFormat_NV12, MFVideoInterlace_Progressive, MFVideoPrimaries_BT709, MFVideoTransFunc_709,
    MFVideoTransferMatrix_BT709, MFSTARTUP_LITE, MFT_CATEGORY_VIDEO_ENCODER,
    MFT_ENUM_FLAG_HARDWARE, MFT_ENUM_FLAG_SORTANDFILTER, MFT_MESSAGE_COMMAND_FLUSH,
    MFT_MESSAGE_NOTIFY_BEGIN_STREAMING, MFT_MESSAGE_NOTIFY_END_STREAMING,
    MFT_MESSAGE_NOTIFY_START_OF_STREAM, MFT_MESSAGE_SET_D3D_MANAGER,
    MFT_OUTPUT_STREAM_CAN_PROVIDE_SAMPLES, MFT_OUTPUT_STREAM_PROVIDES_SAMPLES,
    MFT_REGISTER_TYPE_INFO, MF_EVENT_FLAG_NO_WAIT, MF_EVENT_TYPE, MF_E_NO_EVENTS_AVAILABLE,
    MF_MT_AVG_BITRATE, MF_MT_FRAME_RATE, MF_MT_FRAME_SIZE, MF_MT_INTERLACE_MODE, MF_MT_MAJOR_TYPE,
    MF_MT_MPEG2_PROFILE, MF_MT_MPEG_SEQUENCE_HEADER, MF_MT_PIXEL_ASPECT_RATIO, MF_MT_SUBTYPE,
    MF_MT_TRANSFER_FUNCTION, MF_MT_VIDEO_NOMINAL_RANGE, MF_MT_VIDEO_PRIMARIES, MF_MT_YUV_MATRIX,
    MF_TRANSFORM_ASYNC, MF_TRANSFORM_ASYNC_UNLOCK, MF_VERSION,
};
use windows::Win32::System::Com::{CoInitializeEx, CoTaskMemFree, COINIT_MULTITHREADED};
use windows::Win32::System::Variant::VARIANT;

use crate::screen::capture::{
    describe, duplicating, gdi_sees, other, outputs, read, readable, Monitor,
};
use crate::screen::encode::{self, err, mf, output, pack, tune, Encoded, Encoder, Out};
use crate::screen::frames;
use crate::screen::hdr::{self, Hdr};
use crate::screen::producer::CaptureError;

/// Where a window is in its display's picture, and where it goes in the clip's.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Cut {
    pub from: (u32, u32, u32, u32),
    pub to: (u32, u32, u32, u32),
}

fn rect((x, y, w, h): (u32, u32, u32, u32)) -> RECT {
    RECT {
        left: x as i32,
        top: y as i32,
        right: (x + w) as i32,
        bottom: (y + h) as i32,
    }
}

/// The display's latest picture, on the graphics card.
pub struct Eye {
    device: ID3D11Device,
    ctx: ID3D11DeviceContext,
    output: IDXGIOutput1,
    dup: Option<IDXGIOutputDuplication>,
    hdr: Option<Hdr>,
    /// A copy of the latest picture: Desktop Duplication wants its own back at once.
    copy: Option<ID3D11Texture2D>,
    /// What the encoder is given: the copy, or the HDR converter's.
    pub picture: Option<ID3D11Texture2D>,
    pub size: (u32, u32),
    pub monitor: Monitor,
    vendor: u32,
}

impl Eye {
    /// Watches the display called `name` ("\\.\DISPLAY1").
    pub fn open(name: &str) -> Result<Self, CaptureError> {
        let (adapter, out, monitor) = outputs()
            .into_iter()
            .find(|(_, _, m)| m.name == name)
            .ok_or_else(|| CaptureError::Other("no such display".into()))?;
        // SAFETY: a live adapter.
        let vendor = unsafe { adapter.GetDesc1() }.map_or(0, |d| d.VendorId);
        let adapter: IDXGIAdapter = adapter.cast().map_err(|e| other("adapter", &e))?;
        let (device, ctx) = device(&adapter)?;
        let output: IDXGIOutput1 = out.cast().map_err(|e| other("output", &e))?;
        let mut eye = Self {
            device,
            ctx,
            output,
            dup: None,
            hdr: None,
            copy: None,
            picture: None,
            size: (0, 0),
            monitor,
            vendor,
        };
        eye.reopen()?;
        Ok(eye)
    }

    /// Watches it again after [`CaptureError::Lost`]: the display's mode changed, or an
    /// administrator prompt came and went.
    pub fn reopen(&mut self) -> Result<(), CaptureError> {
        self.dup = None;
        // SAFETY: a live output and device.
        let dup =
            unsafe { self.output.DuplicateOutput(&self.device) }.map_err(|e| duplicating(&e))?;
        describe(&self.monitor, &dup);
        // SAFETY: a live duplication.
        let turned = unsafe { dup.GetDesc() }.Rotation;
        if turned != DXGI_MODE_ROTATION_IDENTITY && turned != DXGI_MODE_ROTATION_UNSPECIFIED {
            return Err(CaptureError::Other(
                "the display is turned on its side".into(),
            ));
        }
        self.dup = Some(dup);
        Ok(())
    }

    /// Takes the picture there is now; false when it is still the last one.
    pub fn look(&mut self) -> Result<bool, CaptureError> {
        let Some(dup) = self.dup.clone() else {
            return Err(CaptureError::Lost);
        };
        let mut info = DXGI_OUTDUPL_FRAME_INFO::default();
        let mut res = None;
        // SAFETY: out pointers valid; every acquired frame is released below.
        match unsafe { dup.AcquireNextFrame(0, &mut info, &mut res) } {
            Ok(()) => {}
            Err(e) if e.code() == DXGI_ERROR_WAIT_TIMEOUT => return Ok(false),
            Err(e) => return Err(other("capture", &e)),
        }
        let taken = (|| {
            let Some(res) = res else {
                return Ok(false);
            };
            if info.LastPresentTime == 0 && self.picture.is_some() {
                // Only the pointer moved.
                return Ok(false);
            }
            let tex: ID3D11Texture2D = res.cast().map_err(|e| other("capture", &e))?;
            self.take(&tex)?;
            Ok(true)
        })();
        // SAFETY: the frame acquired above; what is kept is the copy queued from it.
        let _ = unsafe { dup.ReleaseFrame() };
        taken
    }

    fn take(&mut self, tex: &ID3D11Texture2D) -> Result<(), CaptureError> {
        let mut d = D3D11_TEXTURE2D_DESC::default();
        // SAFETY: a live texture.
        unsafe { tex.GetDesc(&mut d) };
        let size = (d.Width, d.Height);
        if d.Format == hdr::FORMAT {
            if self
                .hdr
                .as_ref()
                .is_none_or(|h| (h.width, h.height) != size)
            {
                self.hdr = None;
                let white = crate::display::sdr_white_level(&self.monitor.name);
                let white = white.unwrap_or(hdr::WHITE);
                log::info!("clips: HDR, with SDR white at {} nits", hdr::nits(white));
                self.hdr = Some(Hdr::for_gpu(&self.device, d.Width, d.Height, white)?);
            }
            self.picture = self.hdr.as_ref().map(|h| h.on_gpu(&self.ctx, tex));
        } else if readable(d.Format) {
            let copy = match self.copy.take().filter(|_| self.size == size) {
                Some(c) => c,
                None => texture(
                    &self.device,
                    size,
                    d.Format,
                    (D3D11_BIND_RENDER_TARGET.0 | D3D11_BIND_SHADER_RESOURCE.0) as u32,
                )?,
            };
            // SAFETY: live textures of one size and format.
            unsafe { self.ctx.CopyResource(&copy, tex) };
            self.picture = Some(copy.clone());
            self.copy = Some(copy);
        } else {
            return Err(CaptureError::Other(format!(
                "the screen's pixel format ({}) cannot be read",
                d.Format.0
            )));
        }
        self.size = size;
        Ok(())
    }

    /// Whether Desktop Duplication gives nothing but black while the display shows something, as
    /// it does on some PCs; `None` while the display is black too.
    pub fn blind(&self) -> Option<bool> {
        let tex = self.picture.as_ref()?;
        let mut d = D3D11_TEXTURE2D_DESC::default();
        // SAFETY: a live texture.
        unsafe { tex.GetDesc(&mut d) };
        d.Usage = D3D11_USAGE_STAGING;
        d.BindFlags = 0;
        d.CPUAccessFlags = D3D11_CPU_ACCESS_READ.0 as u32;
        d.MiscFlags = 0;
        let mut s = None;
        // SAFETY: valid descriptor and out pointer.
        if unsafe { self.device.CreateTexture2D(&d, None, Some(&mut s)) }.is_err() {
            return Some(false);
        }
        let s = s?;
        // SAFETY: live textures of one size and format.
        unsafe { self.ctx.CopyResource(&s, tex) };
        if read(&self.ctx, &s, d.Width, d.Height).is_ok_and(|p| frames::blank(&p)) {
            gdi_sees(self.monitor.rect).then_some(true)
        } else {
            Some(false)
        }
    }
}

/// A device on `adapter` that can process video, safe for the encoder's threads.
fn device(adapter: &IDXGIAdapter) -> Result<(ID3D11Device, ID3D11DeviceContext), CaptureError> {
    let (mut device, mut ctx) = (None, None);
    // SAFETY: out pointers are valid; an explicit adapter needs the "unknown" driver type.
    unsafe {
        D3D11CreateDevice(
            adapter,
            D3D_DRIVER_TYPE_UNKNOWN,
            HMODULE::default(),
            D3D11_CREATE_DEVICE_BGRA_SUPPORT | D3D11_CREATE_DEVICE_VIDEO_SUPPORT,
            None,
            D3D11_SDK_VERSION,
            Some(&mut device),
            None,
            Some(&mut ctx),
        )
    }
    .map_err(|e| CaptureError::Other(format!("the graphics card cannot process video ({e})")))?;
    let (Some(device), Some(ctx)) = (device, ctx) else {
        return Err(CaptureError::Other("Direct3D: no device".into()));
    };
    let safe: ID3D11Multithread = ctx.cast().map_err(|e| other("Direct3D", &e))?;
    // SAFETY: plain calls on the live device. The game leaves the card little time: ours goes
    // first where Windows allows it.
    unsafe {
        let _ = safe.SetMultithreadProtected(true);
        if let Ok(d) = device.cast::<IDXGIDevice>() {
            let _ = d.SetGPUThreadPriority(7);
        }
    }
    Ok((device, ctx))
}

fn texture(
    device: &ID3D11Device,
    (width, height): (u32, u32),
    format: DXGI_FORMAT,
    bind: u32,
) -> Result<ID3D11Texture2D, CaptureError> {
    let d = D3D11_TEXTURE2D_DESC {
        Width: width,
        Height: height,
        MipLevels: 1,
        ArraySize: 1,
        Format: format,
        SampleDesc: DXGI_SAMPLE_DESC {
            Count: 1,
            Quality: 0,
        },
        Usage: D3D11_USAGE_DEFAULT,
        BindFlags: bind,
        CPUAccessFlags: 0,
        MiscFlags: 0,
    };
    let mut t = None;
    // SAFETY: valid descriptor and out pointer.
    unsafe { device.CreateTexture2D(&d, None, Some(&mut t)) }.map_err(|e| other("texture", &e))?;
    t.ok_or_else(|| CaptureError::Other("texture: none".into()))
}

/// The card's video processor: cuts, scales and turns a picture into NV12.
struct Mill {
    dev: ID3D11VideoDevice,
    ctx: ID3D11VideoContext,
    kinds: ID3D11VideoProcessorEnumerator,
    mill: ID3D11VideoProcessor,
    /// The picture it was made for, and that picture's view.
    input: Option<(ID3D11Texture2D, ID3D11VideoProcessorInputView)>,
    from: (u32, u32),
    cut: Option<Cut>,
}

impl Mill {
    fn new(
        device: &ID3D11Device,
        ctx: &ID3D11DeviceContext,
        from: (u32, u32),
        to: (u32, u32),
        fps: u32,
    ) -> Result<Self, String> {
        let e = |e: windows::core::Error| err("the card's video processor", &e);
        let dev: ID3D11VideoDevice = device.cast().map_err(e)?;
        let vctx: ID3D11VideoContext = ctx.cast().map_err(e)?;
        let rate = DXGI_RATIONAL {
            Numerator: fps,
            Denominator: 1,
        };
        let d = D3D11_VIDEO_PROCESSOR_CONTENT_DESC {
            InputFrameFormat: D3D11_VIDEO_FRAME_FORMAT_PROGRESSIVE,
            InputFrameRate: rate,
            InputWidth: from.0,
            InputHeight: from.1,
            OutputFrameRate: rate,
            OutputWidth: to.0,
            OutputHeight: to.1,
            Usage: D3D11_VIDEO_USAGE_OPTIMAL_SPEED,
        };
        // SAFETY: valid descriptors on live objects.
        unsafe {
            let kinds = dev.CreateVideoProcessorEnumerator(&d).map_err(e)?;
            let mill = dev.CreateVideoProcessor(&kinds, 0).map_err(e)?;
            vctx.VideoProcessorSetStreamFrameFormat(&mill, 0, D3D11_VIDEO_FRAME_FORMAT_PROGRESSIVE);
            // Not the driver's own ideas of a better picture.
            vctx.VideoProcessorSetStreamAutoProcessingMode(&mill, 0, false);
            if let Ok(c) = vctx.cast::<ID3D11VideoContext1>() {
                c.VideoProcessorSetStreamColorSpace1(
                    &mill,
                    0,
                    DXGI_COLOR_SPACE_RGB_FULL_G22_NONE_P709,
                );
                c.VideoProcessorSetOutputColorSpace1(
                    &mill,
                    DXGI_COLOR_SPACE_YCBCR_STUDIO_G22_LEFT_P709,
                );
            }
            let mut black = D3D11_VIDEO_COLOR::default();
            black.Anonymous.RGBA.A = 1.0;
            vctx.VideoProcessorSetOutputBackgroundColor(&mill, false, &black);
            vctx.VideoProcessorSetOutputTargetRect(&mill, true, Some(&rect((0, 0, to.0, to.1))));
            Ok(Self {
                dev,
                ctx: vctx,
                kinds,
                mill,
                input: None,
                from,
                cut: None,
            })
        }
    }

    /// `picture` cut as `cut` says, into the NV12 texture behind `to`.
    fn grind(
        &mut self,
        picture: &ID3D11Texture2D,
        cut: Cut,
        to: &ID3D11VideoProcessorOutputView,
    ) -> Result<(), String> {
        let e = |e: windows::core::Error| err("the card's video processor", &e);
        // SAFETY: live objects of one device; the stream's one reference to the view is taken
        // back out after the call.
        unsafe {
            if self.input.as_ref().is_none_or(|(t, _)| t != picture) {
                self.input = None;
                let mut v = None;
                let d = D3D11_VIDEO_PROCESSOR_INPUT_VIEW_DESC {
                    ViewDimension: D3D11_VPIV_DIMENSION_TEXTURE2D,
                    ..Default::default()
                };
                self.dev
                    .CreateVideoProcessorInputView(picture, &self.kinds, &d, Some(&mut v))
                    .map_err(e)?;
                let v = v.ok_or("the card's video processor: no view")?;
                self.input = Some((picture.clone(), v));
            }
            if self.cut != Some(cut) {
                self.ctx.VideoProcessorSetStreamSourceRect(
                    &self.mill,
                    0,
                    true,
                    Some(&rect(cut.from)),
                );
                self.ctx
                    .VideoProcessorSetStreamDestRect(&self.mill, 0, true, Some(&rect(cut.to)));
                self.cut = Some(cut);
            }
            let mut s = [D3D11_VIDEO_PROCESSOR_STREAM {
                Enable: true.into(),
                pInputSurface: ManuallyDrop::new(self.input.as_ref().map(|(_, v)| v.clone())),
                ..Default::default()
            }];
            let r = self.ctx.VideoProcessorBlt(&self.mill, to, 0, &s);
            drop(ManuallyDrop::take(&mut s[0].pInputSurface));
            r.map_err(e)
        }
    }

    fn target(&self, tex: &ID3D11Texture2D) -> Result<ID3D11VideoProcessorOutputView, String> {
        let d = D3D11_VIDEO_PROCESSOR_OUTPUT_VIEW_DESC {
            ViewDimension: D3D11_VPOV_DIMENSION_TEXTURE2D,
            ..Default::default()
        };
        let mut v = None;
        // SAFETY: a live NV12 texture made as a render target; out pointer valid.
        unsafe {
            self.dev
                .CreateVideoProcessorOutputView(tex, &self.kinds, &d, Some(&mut v))
        }
        .map_err(|e| err("the card's video processor", &e))?;
        v.ok_or_else(|| "the card's video processor: no view".into())
    }
}

/// The graphics card's H.264 encoder. It works on its own time: it says when it wants a picture
/// and when it has one ready.
pub struct Press {
    mft: IMFTransform,
    says: IMFMediaEventGenerator,
    codec: Option<ICodecAPI>,
    name: String,
    /// Pictures it has asked for and not been given.
    wants: u32,
    streams: (u32, u32),
    /// The output samples' size when it does not bring its own.
    own: Option<u32>,
    headers: Vec<u8>,
    frame: i64,
    /// Keeps the card's device for it.
    _manager: IMFDXGIDeviceManager,
}

impl Press {
    fn open(
        device: &ID3D11Device,
        vendor: u32,
        size: (u32, u32),
        fps: u32,
        bitrate: u32,
    ) -> Result<Self, String> {
        let mf = mf()?;
        let e = |what: &'static str| move |e: windows::core::Error| err(what, &e);
        let make = mf.device_manager.ok_or("this Windows has no way to it")?;
        // SAFETY: plain Media Foundation calls; every object is owned by its wrapper. MFShutdown
        // pairs the MFStartup here and in `drop`.
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            (mf.startup)(MF_VERSION, MFSTARTUP_LITE)
                .ok()
                .map_err(e("Media Foundation"))?;
            let found = (|| {
                let mut token = 0u32;
                let manager: IMFDXGIDeviceManager =
                    encode::Mf::make(|p| make(&mut token, p)).map_err(e("the card's device"))?;
                manager
                    .ResetDevice(
                        &device.cast::<IUnknown>().map_err(e("the card's device"))?,
                        token,
                    )
                    .map_err(e("the card's device"))?;
                let mut why = String::from("the display's graphics card brings no H.264 encoder");
                for (activate, name) in encoders(mf, vendor)? {
                    match Self::start(&activate, name.clone(), &manager, size, fps, bitrate) {
                        Ok(p) => return Ok(p),
                        Err(w) => {
                            let _ = activate.ShutdownObject();
                            why = format!("{name}: {w}");
                        }
                    }
                }
                Err(why)
            })();
            if found.is_err() {
                let _ = (mf.shutdown)();
            }
            found
        }
    }

    /// # Safety
    /// Media Foundation is started, and `manager` holds a live device.
    unsafe fn start(
        activate: &IMFActivate,
        name: String,
        manager: &IMFDXGIDeviceManager,
        (w, h): (u32, u32),
        fps: u32,
        bitrate: u32,
    ) -> Result<Self, String> {
        let mf = mf()?;
        let e = |what: &'static str| move |e: windows::core::Error| err(what, &e);
        // SAFETY: as the caller says.
        unsafe {
            let mft: IMFTransform = activate.ActivateObject().map_err(e("starting"))?;
            let attributes = mft.GetAttributes().map_err(e("its settings"))?;
            if attributes.GetUINT32(&MF_TRANSFORM_ASYNC).unwrap_or(0) == 0 {
                return Err("it is not a hardware encoder".into());
            }
            attributes
                .SetUINT32(&MF_TRANSFORM_ASYNC_UNLOCK, 1)
                .map_err(e("unlocking"))?;
            let says: IMFMediaEventGenerator = mft.cast().map_err(e("its events"))?;
            mft.ProcessMessage(MFT_MESSAGE_SET_D3D_MANAGER, manager.as_raw() as usize)
                .map_err(e("the card's device"))?;
            let codec: Option<ICodecAPI> = mft.cast().ok();
            let settle = || {
                if let Some(c) = &codec {
                    tune(c, fps * 2);
                    let _ =
                        c.SetValue(&CODECAPI_AVEncMPVDefaultBPictureCount, &VARIANT::from(0u32));
                }
            };
            settle();
            // Encoders without numbered streams have one of each, number 0.
            let (mut i, mut o) = ([0u32], [0u32]);
            if mft.GetStreamIDs(&mut i, &mut o).is_err() {
                (i, o) = ([0], [0]);
            }
            let video = |sub: &GUID| -> windows::core::Result<IMFMediaType> {
                let t = mf.media_type()?;
                t.SetGUID(&MF_MT_MAJOR_TYPE, &MFMediaType_Video)?;
                t.SetGUID(&MF_MT_SUBTYPE, sub)?;
                t.SetUINT64(&MF_MT_FRAME_SIZE, pack(w, h))?;
                t.SetUINT64(&MF_MT_FRAME_RATE, pack(fps, 1))?;
                t.SetUINT64(&MF_MT_PIXEL_ASPECT_RATIO, pack(1, 1))?;
                t.SetUINT32(&MF_MT_INTERLACE_MODE, MFVideoInterlace_Progressive.0 as u32)?;
                t.SetUINT32(&MF_MT_VIDEO_PRIMARIES, MFVideoPrimaries_BT709.0 as u32)?;
                t.SetUINT32(&MF_MT_TRANSFER_FUNCTION, MFVideoTransFunc_709.0 as u32)?;
                t.SetUINT32(&MF_MT_YUV_MATRIX, MFVideoTransferMatrix_BT709.0 as u32)?;
                t.SetUINT32(&MF_MT_VIDEO_NOMINAL_RANGE, MFNominalRange_16_235.0 as u32)?;
                Ok(t)
            };
            let mut set = Err(String::new());
            for profile in [eAVEncH264VProfile_High.0, eAVEncH264VProfile_Main.0] {
                let t = video(&MFVideoFormat_H264).map_err(e("output type"))?;
                t.SetUINT32(&MF_MT_AVG_BITRATE, bitrate)
                    .map_err(e("bit rate"))?;
                t.SetUINT32(&MF_MT_MPEG2_PROFILE, profile as u32)
                    .map_err(e("profile"))?;
                set = mft.SetOutputType(o[0], &t, 0).map_err(e("output type"));
                if set.is_ok() {
                    break;
                }
            }
            set?;
            let t = video(&MFVideoFormat_NV12).map_err(e("input type"))?;
            mft.SetInputType(i[0], &t, 0).map_err(e("input type"))?;
            settle();
            let info = mft.GetOutputStreamInfo(o[0]).map_err(e("output"))?;
            let brings = info.dwFlags
                & (MFT_OUTPUT_STREAM_PROVIDES_SAMPLES.0 as u32
                    | MFT_OUTPUT_STREAM_CAN_PROVIDE_SAMPLES.0 as u32)
                != 0;
            mft.ProcessMessage(MFT_MESSAGE_NOTIFY_BEGIN_STREAMING, 0)
                .map_err(e("starting"))?;
            mft.ProcessMessage(MFT_MESSAGE_NOTIFY_START_OF_STREAM, 0)
                .map_err(e("starting"))?;
            Ok(Self {
                mft,
                says,
                codec,
                name,
                wants: 0,
                streams: (i[0], o[0]),
                own: (!brings).then_some(info.cbSize.max(w * h * 3 / 2)),
                headers: Vec::new(),
                frame: 10_000_000 / i64::from(fps.max(1)),
                _manager: manager.clone(),
            })
        }
    }

    /// Hears what it has to say: pictures it wants, and pictures it has ready.
    fn hear(&mut self, out: &mut Vec<Encoded>) -> Result<(), String> {
        loop {
            // SAFETY: plain calls on the live encoder's event queue.
            let kind = unsafe {
                let event = match self.says.GetEvent(MF_EVENT_FLAG_NO_WAIT) {
                    Ok(e) => e,
                    Err(e) if e.code() == MF_E_NO_EVENTS_AVAILABLE => return Ok(()),
                    Err(e) => return Err(err("its events", &e)),
                };
                event
                    .GetStatus()
                    .map_err(|e| err("encoding", &e))?
                    .ok()
                    .map_err(|e| err("encoding", &e))?;
                MF_EVENT_TYPE(event.GetType().map_err(|e| err("its events", &e))? as i32)
            };
            if kind == METransformNeedInput {
                self.wants += 1;
            } else if kind == METransformHaveOutput {
                // SAFETY: the live encoder said this output is ready.
                if let Out::Data(data, at) = unsafe { output(&self.mft, self.streams.1, self.own) }?
                {
                    let time_100ns =
                        at.unwrap_or_else(|| out.last().map_or(0, |e: &Encoded| e.time_100ns));
                    out.push(Encoded {
                        data: self.complete(data),
                        time_100ns,
                    });
                }
            }
        }
    }

    /// A keyframe gets the parameter sets in front if it lacks them: from the first one that has
    /// them, or from what the encoder says of its output.
    fn complete(&mut self, data: Vec<u8>) -> Vec<u8> {
        if !frames::is_keyframe(&data) {
            return data;
        }
        if self.headers.is_empty() {
            self.headers = encode::parameter_sets(&data);
        }
        if self.headers.is_empty() {
            // SAFETY: plain reads of the live encoder's output type.
            let blob = unsafe {
                self.mft.GetOutputCurrentType(self.streams.1).and_then(|t| {
                    let mut b = vec![0u8; t.GetBlobSize(&MF_MT_MPEG_SEQUENCE_HEADER)? as usize];
                    t.GetBlob(&MF_MT_MPEG_SEQUENCE_HEADER, &mut b, None)?;
                    Ok(b)
                })
            };
            self.headers = blob.unwrap_or_default();
        }
        frames::with_headers(data, &self.headers)
    }

    /// Gives it a picture it asked for.
    fn give(&mut self, tex: &ID3D11Texture2D, at: i64, key: bool) -> Result<(), String> {
        let mf = mf()?;
        let e = |e: windows::core::Error| err("encoding", &e);
        let surface = mf.surface_buffer.ok_or("this Windows has no way to it")?;
        // SAFETY: a live texture on the encoder's device; it stays unwritten until its picture
        // came out.
        unsafe {
            if key {
                if let Some(c) = &self.codec {
                    let _ = c.SetValue(&CODECAPI_AVEncVideoForceKeyFrame, &VARIANT::from(1u32));
                }
            }
            let buf: IMFMediaBuffer =
                encode::Mf::make(|p| surface(&ID3D11Texture2D::IID, tex.as_raw(), 0, BOOL(0), p))
                    .map_err(e)?;
            let len = buf
                .cast::<IMF2DBuffer>()
                .and_then(|b| b.GetContiguousLength())
                .map_err(e)?;
            buf.SetCurrentLength(len).map_err(e)?;
            let s = mf.sample().map_err(e)?;
            s.AddBuffer(&buf).map_err(e)?;
            s.SetSampleTime(at).map_err(e)?;
            s.SetSampleDuration(self.frame).map_err(e)?;
            self.mft.ProcessInput(self.streams.0, &s, 0).map_err(e)?;
        }
        self.wants = self.wants.saturating_sub(1);
        Ok(())
    }
}

impl Drop for Press {
    fn drop(&mut self) {
        // SAFETY: plain calls on a live encoder; MFShutdown pairs the MFStartup in `open`.
        unsafe {
            let _ = self.mft.ProcessMessage(MFT_MESSAGE_COMMAND_FLUSH, 0);
            let _ = self.mft.ProcessMessage(MFT_MESSAGE_NOTIFY_END_STREAMING, 0);
            if let Ok(s) = self.mft.cast::<IMFShutdown>() {
                let _ = s.Shutdown();
            }
            if let Ok(mf) = mf() {
                let _ = (mf.shutdown)();
            }
        }
    }
}

/// The hardware H.264 encoders that take NV12, those of the card with this PCI `vendor`.
///
/// # Safety
/// Media Foundation is started.
unsafe fn encoders(mf: &encode::Mf, vendor: u32) -> Result<Vec<(IMFActivate, String)>, String> {
    let enumerate = mf.enumerate.ok_or("this Windows has no way to it")?;
    let kind = |sub| MFT_REGISTER_TYPE_INFO {
        guidMajorType: MFMediaType_Video,
        guidSubtype: sub,
    };
    let mut list: *mut Option<IMFActivate> = std::ptr::null_mut();
    let mut n = 0u32;
    let mut out = Vec::new();
    // SAFETY: the types live through the call; Windows gives an array of `n` owned references,
    // each taken out before the array is freed. Strings are freed once copied.
    unsafe {
        enumerate(
            MFT_CATEGORY_VIDEO_ENCODER,
            (MFT_ENUM_FLAG_HARDWARE | MFT_ENUM_FLAG_SORTANDFILTER).0 as u32,
            &kind(MFVideoFormat_NV12),
            &kind(MFVideoFormat_H264),
            &mut list,
            &mut n,
        )
        .ok()
        .map_err(|e| err("looking for encoders", &e))?;
        let text = |a: &IMFActivate, key: &GUID| {
            let mut p = PWSTR::null();
            let mut len = 0u32;
            a.GetAllocatedString(key, &mut p, &mut len).ok()?;
            let s = p.to_string().ok();
            CoTaskMemFree(Some(p.0.cast()));
            s
        };
        for i in 0..n as usize {
            let Some(a) = list.add(i).read() else {
                continue;
            };
            let name = text(&a, &MFT_FRIENDLY_NAME_Attribute).unwrap_or_default();
            let made_by = text(&a, &MFT_ENUM_HARDWARE_VENDOR_ID_Attribute).unwrap_or_default();
            let ours = made_by
                .to_ascii_uppercase()
                .contains(&format!("{vendor:04X}"));
            log::info!(
                "clips: {name} ({made_by}){}",
                if ours { "" } else { ", of another card" }
            );
            if ours {
                out.push((a, name));
            }
        }
        if !list.is_null() {
            CoTaskMemFree(Some(list.cast()));
        }
    }
    Ok(out)
}

/// A picture on its way through the encoder.
struct Slot {
    tex: ID3D11Texture2D,
    view: Option<ID3D11VideoProcessorOutputView>,
    /// Given to the encoder with this time, and not back yet.
    busy: Option<i64>,
}

/// Pictures at once on their way: an encoder that falls this far behind misses some.
const SLOTS: usize = 12;

/// The card's part where it brings no encoder: the picture cut and made small on the card, then
/// brought into memory for Windows' own encoder. Doing the first part on the processor takes most
/// of a picture's time at 30 a second (20 to 30 ms from a 1080p to a 4K display, measured).
pub struct Halves {
    encoder: Encoder,
    /// Two pictures on their way into memory: one is read while the card still fills the other,
    /// so that nothing waits for a card the game keeps busy.
    reads: [ID3D11Texture2D; 2],
    turn: usize,
    /// The one filled last time: its time, and whether it is to be a keyframe.
    ready: Option<(i64, bool)>,
}

/// What makes H.264 of the pictures.
pub enum Maker {
    Card(Press),
    Halves(Box<Halves>),
}

impl Maker {
    /// The graphics card's own encoder.
    pub fn card(eye: &Eye, size: (u32, u32), fps: u32, bitrate: u32) -> Result<Self, String> {
        Press::open(&eye.device, eye.vendor, size, fps, bitrate).map(Self::Card)
    }

    /// The processor, for pictures the card makes small.
    pub fn halves(eye: &Eye, size: (u32, u32), fps: u32, bitrate: u32) -> Result<Self, String> {
        let d = D3D11_TEXTURE2D_DESC {
            Width: size.0,
            Height: size.1,
            MipLevels: 1,
            ArraySize: 1,
            Format: DXGI_FORMAT_NV12,
            SampleDesc: DXGI_SAMPLE_DESC {
                Count: 1,
                Quality: 0,
            },
            Usage: D3D11_USAGE_STAGING,
            BindFlags: 0,
            CPUAccessFlags: D3D11_CPU_ACCESS_READ.0 as u32,
            MiscFlags: 0,
        };
        let read = || {
            let mut t = None;
            // SAFETY: valid descriptor and out pointer.
            unsafe { eye.device.CreateTexture2D(&d, None, Some(&mut t)) }
                .map_err(|e| err("reading from the card", &e))?;
            t.ok_or_else(|| String::from("reading from the card: no texture"))
        };
        Ok(Self::Halves(Box::new(Halves {
            encoder: Encoder::new(size.0, size.1, fps, bitrate)?,
            reads: [read()?, read()?],
            turn: 0,
            ready: None,
        })))
    }
}

/// The NV12 picture of `(w, h)` in a texture made for reading, its rows packed.
fn nv12(
    ctx: &ID3D11DeviceContext,
    tex: &ID3D11Texture2D,
    (w, h): (u32, u32),
) -> Result<Vec<u8>, String> {
    let (w, h) = (w as usize, h as usize);
    let mut m = D3D11_MAPPED_SUBRESOURCE::default();
    let mut out = Vec::with_capacity(w * h * 3 / 2);
    // SAFETY: a live staging texture of this size. Its brightness comes as `h` rows, its colour as
    // half as many right after them, each `RowPitch` apart; they are read while mapped.
    unsafe {
        ctx.Map(tex, 0, D3D11_MAP_READ, 0, Some(&mut m))
            .map_err(|e| err("reading from the card", &e))?;
        for y in 0..h * 3 / 2 {
            let row = m.pData.cast::<u8>().add(y * m.RowPitch as usize);
            out.extend_from_slice(std::slice::from_raw_parts(row, w));
        }
        ctx.Unmap(tex, 0);
    }
    Ok(out)
}

/// The way through the card, from the display to H.264.
pub struct Gpu {
    pub eye: Eye,
    mill: Option<Mill>,
    maker: Maker,
    slots: Vec<Slot>,
    size: (u32, u32),
    fps: u32,
}

impl Gpu {
    /// `maker` was opened for this display, size and rate.
    pub fn open(eye: Eye, maker: Maker, size: (u32, u32), fps: u32) -> Result<Self, String> {
        let bind = D3D11_BIND_RENDER_TARGET.0 as u32;
        let slot = || {
            texture(
                &eye.device,
                size,
                DXGI_FORMAT_NV12,
                bind | D3D11_BIND_VIDEO_ENCODER.0 as u32,
            )
            .or_else(|_| texture(&eye.device, size, DXGI_FORMAT_NV12, bind))
            .map(|tex| Slot {
                tex,
                view: None,
                busy: None,
            })
            .map_err(|e| e.to_string())
        };
        // Copied out at once, one is enough.
        let n = match maker {
            Maker::Card(_) => SLOTS,
            Maker::Halves(_) => 1,
        };
        let slots = (0..n).map(|_| slot()).collect::<Result<_, _>>()?;
        Ok(Self {
            eye,
            mill: None,
            maker,
            slots,
            size,
            fps,
        })
    }

    /// The card's encoder, by its name; `None` where the processor encodes.
    pub fn encoder(&self) -> Option<&str> {
        match &self.maker {
            Maker::Card(p) => Some(&p.name),
            Maker::Halves(_) => None,
        }
    }

    /// Hears the encoder and gives it the display's picture now, cut as `cut` says, as the one at
    /// `at`. What came out goes to `out`. False: it was not ready for one.
    pub fn film(
        &mut self,
        cut: Cut,
        at: i64,
        key: bool,
        out: &mut Vec<Encoded>,
    ) -> Result<bool, String> {
        match &mut self.maker {
            Maker::Card(p) => {
                let had = out.len();
                p.hear(out)?;
                // What came out is no longer read; neither is anything given before it.
                if let Some(done) = out[had..].iter().map(|e| e.time_100ns).max() {
                    for s in &mut self.slots {
                        s.busy = s.busy.filter(|t| *t > done);
                    }
                }
                if p.wants == 0 {
                    return Ok(false);
                }
            }
            Maker::Halves(h) => {
                if let Some((at, key)) = h.ready.take() {
                    let picture = nv12(&self.eye.ctx, &h.reads[1 - h.turn], self.size)?;
                    out.extend(h.encoder.encode(&picture, at, key)?);
                }
            }
        }
        let Some(picture) = self.eye.picture.clone() else {
            return Ok(false);
        };
        let Some(i) = self.slots.iter().position(|s| s.busy.is_none()) else {
            return Ok(false);
        };
        self.prepare(&picture, cut, i)?;
        let slot = &mut self.slots[i];
        match &mut self.maker {
            Maker::Card(p) => {
                p.give(&slot.tex, at, key)?;
                slot.busy = Some(at);
            }
            Maker::Halves(h) => {
                // SAFETY: live textures of one size and format.
                unsafe { self.eye.ctx.CopyResource(&h.reads[h.turn], &slot.tex) };
                h.turn = 1 - h.turn;
                h.ready = Some((at, key));
            }
        }
        Ok(true)
    }

    /// The picture, cut and made small, in slot `i`.
    fn prepare(&mut self, picture: &ID3D11Texture2D, cut: Cut, i: usize) -> Result<(), String> {
        if self.mill.as_ref().is_none_or(|m| m.from != self.eye.size) {
            for s in &mut self.slots {
                s.view = None;
            }
            self.mill = None;
            self.mill = Some(Mill::new(
                &self.eye.device,
                &self.eye.ctx,
                self.eye.size,
                self.size,
                self.fps,
            )?);
        }
        let mill = self
            .mill
            .as_mut()
            .ok_or("the card's video processor: none")?;
        let slot = &mut self.slots[i];
        let view = match slot.view.clone() {
            Some(v) => v,
            None => mill.target(&slot.tex)?,
        };
        mill.grind(picture, cut, &view)?;
        slot.view = Some(view);
        Ok(())
    }
}
