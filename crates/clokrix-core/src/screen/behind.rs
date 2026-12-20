//! A small picture of the window behind Clokrix's (3.0), for the accent that follows it
//! (`crate::accent`). Windows Graphics Capture takes that one window's own picture, whatever
//! covers it: Desktop Duplication would take the screen with Clokrix on it, and the accent would
//! then chase its own colour. Only the part Clokrix covers is read back, made small (64x36 cells)
//! on the CPU from every few pixels; nothing is kept but the last small picture, and nothing is
//! sent anywhere.
//!
//! The capture stays open while the window behind stays the same, so a picture costs a copy of
//! that part and a read; it is closed when the window behind changes, when the accent stops
//! following it, or when the window behind is gone. Windows 11 lets the capture go without the
//! yellow border it draws round a captured window; Windows 10 draws it, but there the window is
//! not see-through and the accent following what is behind it is of little use.

use windows::core::Interface;
use windows::Foundation::TimeSpan;
use windows::Graphics::Capture::{
    Direct3D11CaptureFramePool, GraphicsCaptureAccess, GraphicsCaptureAccessKind,
    GraphicsCaptureItem, GraphicsCaptureSession,
};
use windows::Graphics::DirectX::Direct3D11::IDirect3DDevice;
use windows::Graphics::DirectX::DirectXPixelFormat;
use windows::Graphics::SizeInt32;
use windows::Win32::Foundation::{HMODULE, HWND, RECT};
use windows::Win32::Graphics::Direct3D::D3D_DRIVER_TYPE_HARDWARE;
use windows::Win32::Graphics::Direct3D11::{
    D3D11CreateDevice, ID3D11Device, ID3D11DeviceContext, ID3D11Texture2D, D3D11_BOX,
    D3D11_CPU_ACCESS_READ, D3D11_CREATE_DEVICE_BGRA_SUPPORT, D3D11_MAPPED_SUBRESOURCE,
    D3D11_MAP_READ, D3D11_SDK_VERSION, D3D11_TEXTURE2D_DESC, D3D11_USAGE_STAGING,
};
use windows::Win32::Graphics::Dwm::{
    DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS,
};
use windows::Win32::Graphics::Dxgi::Common::{DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_SAMPLE_DESC};
use windows::Win32::Graphics::Dxgi::IDXGIDevice;
use windows::Win32::System::WinRT::Direct3D11::{
    CreateDirect3D11DeviceFromDXGIDevice, IDirect3DDxgiInterfaceAccess,
};
use windows::Win32::System::WinRT::Graphics::Capture::IGraphicsCaptureItemInterop;
use windows::Win32::UI::WindowsAndMessaging::{
    GetWindow, GetWindowLongPtrW, GetWindowRect, GetWindowThreadProcessId, IsIconic,
    IsWindowVisible, GWL_EXSTYLE, GW_HWNDNEXT, WS_EX_TOOLWINDOW,
};

use super::input::Rect;
use crate::lighting::colour::Thumb;

/// About this many pixels are looked at for a picture, however large the part covered.
const SAMPLES: usize = 20_000;
/// Windows further down than this are not looked at.
const MOST_WINDOWS: usize = 256;

fn rect(r: RECT) -> Rect {
    Rect {
        left: r.left,
        top: r.top,
        width: r.right - r.left,
        height: r.bottom - r.top,
    }
}

/// Where a window is on the screen, as it is drawn (without the invisible resize border).
fn bounds(hwnd: HWND) -> Option<Rect> {
    let mut r = RECT::default();
    let dwm = unsafe {
        DwmGetWindowAttribute(
            hwnd,
            DWMWA_EXTENDED_FRAME_BOUNDS,
            (&raw mut r).cast(),
            std::mem::size_of::<RECT>() as u32,
        )
    };
    if dwm.is_err() && unsafe { GetWindowRect(hwnd, &mut r) }.is_err() {
        return None;
    }
    let out = rect(r);
    (out.width > 0 && out.height > 0).then_some(out)
}

/// A window the owner can see: shown, not minimised, not hidden by Windows (another desktop, a
/// suspended app), not a tool window, and not one of Clokrix's own (`pid`).
fn seen(hwnd: HWND, pid: u32) -> bool {
    if !unsafe { IsWindowVisible(hwnd) }.as_bool() || unsafe { IsIconic(hwnd) }.as_bool() {
        return false;
    }
    let mut cloaked = 0u32;
    let hidden = unsafe {
        DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED,
            (&raw mut cloaked).cast(),
            std::mem::size_of::<u32>() as u32,
        )
    }
    .is_ok()
        && cloaked != 0;
    if hidden {
        return false;
    }
    let ex = unsafe { GetWindowLongPtrW(hwnd, GWL_EXSTYLE) } as u32;
    if ex & WS_EX_TOOLWINDOW.0 != 0 {
        return false;
    }
    let mut owner = 0u32;
    unsafe { GetWindowThreadProcessId(hwnd, Some(&mut owner)) };
    owner != pid
}

/// The window behind `own`, and the part of `own` it covers, in screen pixels.
fn window_behind(own: HWND) -> Option<(isize, Rect)> {
    let mine = bounds(own)?;
    let mut pid = 0u32;
    unsafe { GetWindowThreadProcessId(own, Some(&mut pid)) };
    let mut below = Vec::new();
    let mut at = unsafe { GetWindow(own, GW_HWNDNEXT) }.ok();
    while let Some(h) = at {
        if below.len() >= MOST_WINDOWS || h.is_invalid() {
            break;
        }
        if seen(h, pid) {
            if let Some(r) = bounds(h) {
                below.push((h.0 as isize, r));
            }
        }
        at = unsafe { GetWindow(h, GW_HWNDNEXT) }.ok();
    }
    crate::accent::behind(mine, below)
}

/// An open capture of one window.
struct Capture {
    hwnd: isize,
    /// Kept for as long as its session runs.
    _item: GraphicsCaptureItem,
    pool: Direct3D11CaptureFramePool,
    session: GraphicsCaptureSession,
    size: SizeInt32,
}

impl Drop for Capture {
    fn drop(&mut self) {
        let _ = self.session.Close();
        let _ = self.pool.Close();
    }
}

/// Pictures of the window behind Clokrix's, one when asked.
pub struct Behind {
    device: ID3D11Device,
    ctx: ID3D11DeviceContext,
    winrt: IDirect3DDevice,
    capture: Option<Capture>,
    staging: Option<(ID3D11Texture2D, u32, u32)>,
    /// The last small picture, given again while the window behind does not change.
    last: Option<Thumb>,
}

impl Behind {
    /// A Direct3D device for the captures. Windows Graphics Capture needs Windows 10 1903; an
    /// error where it is missing.
    pub fn new() -> Result<Self, String> {
        if !GraphicsCaptureSession::IsSupported().unwrap_or(false) {
            return Err("Windows cannot capture a window here".into());
        }
        let mut device = None;
        let mut ctx = None;
        unsafe {
            D3D11CreateDevice(
                None,
                D3D_DRIVER_TYPE_HARDWARE,
                HMODULE::default(),
                D3D11_CREATE_DEVICE_BGRA_SUPPORT,
                None,
                D3D11_SDK_VERSION,
                Some(&mut device),
                None,
                Some(&mut ctx),
            )
        }
        .map_err(|e| format!("Direct3D: {e}"))?;
        let (device, ctx) = device.zip(ctx).ok_or("Direct3D: no device")?;
        let dxgi: IDXGIDevice = device.cast().map_err(|e| format!("Direct3D: {e}"))?;
        let winrt: IDirect3DDevice = unsafe { CreateDirect3D11DeviceFromDXGIDevice(&dxgi) }
            .and_then(|d| d.cast())
            .map_err(|e| format!("Direct3D: {e}"))?;
        // Ask once to capture without the yellow border (Windows 11); refused or not asked, the
        // border shows, and the capture works the same.
        if let Ok(op) =
            GraphicsCaptureAccess::RequestAccessAsync(GraphicsCaptureAccessKind::Borderless)
        {
            let _ = op.join();
        }
        Ok(Self {
            device,
            ctx,
            winrt,
            capture: None,
            staging: None,
            last: None,
        })
    }

    /// A small picture of the part of the window behind `own` (Clokrix's window) that `own`
    /// covers: the newest, or the last again when it has not changed. `None` when nothing is
    /// behind it or it cannot be taken.
    pub fn picture(&mut self, own: isize) -> Option<&Thumb> {
        let Some((hwnd, covered)) = window_behind(HWND(own as *mut _)) else {
            self.capture = None;
            self.last = None;
            return None;
        };
        if self.capture.as_ref().is_none_or(|c| c.hwnd != hwnd) {
            self.last = None;
            self.capture = None;
            match self.open(hwnd) {
                Ok(c) => self.capture = Some(c),
                Err(e) => {
                    log::debug!("accent: cannot capture the window behind: {e}");
                    return None;
                }
            }
        }
        match self.newest(hwnd, covered) {
            Ok(Some(t)) => self.last = Some(t),
            Ok(None) => {}
            Err(e) => {
                log::debug!("accent: the window behind: {e}");
                self.capture = None;
                self.last = None;
            }
        }
        self.last.as_ref()
    }

    fn open(&self, hwnd: isize) -> windows::core::Result<Capture> {
        let interop = windows::core::factory::<GraphicsCaptureItem, IGraphicsCaptureItemInterop>()?;
        let item: GraphicsCaptureItem = unsafe { interop.CreateForWindow(HWND(hwnd as *mut _))? };
        let size = item.Size()?;
        let pool = Direct3D11CaptureFramePool::CreateFreeThreaded(
            &self.winrt,
            DirectXPixelFormat::B8G8R8A8UIntNormalized,
            1,
            size,
        )?;
        let session = pool.CreateCaptureSession(&item)?;
        // Each where Windows has it: no pointer, no border, at most two pictures a second.
        let _ = session.SetIsCursorCaptureEnabled(false);
        let _ = session.SetIsBorderRequired(false);
        let _ = session.SetMinUpdateInterval(TimeSpan {
            Duration: 5_000_000,
        });
        session.StartCapture()?;
        Ok(Capture {
            hwnd,
            _item: item,
            pool,
            session,
            size,
        })
    }

    /// The newest frame's covered part, made small; `None` when no new frame came.
    fn newest(&mut self, hwnd: isize, covered: Rect) -> Result<Option<Thumb>, String> {
        let Some(cap) = self.capture.as_mut() else {
            return Ok(None);
        };
        let mut frame = None;
        while let Ok(f) = cap.pool.TryGetNextFrame() {
            frame = Some(f);
        }
        let Some(frame) = frame else {
            return Ok(None);
        };
        let err = |e: windows::core::Error| e.to_string();
        let content = frame.ContentSize().map_err(err)?;
        // The window was resized: the next frames come at its new size.
        if content.Width != cap.size.Width || content.Height != cap.size.Height {
            cap.size = content;
            cap.pool
                .Recreate(
                    &self.winrt,
                    DirectXPixelFormat::B8G8R8A8UIntNormalized,
                    1,
                    content,
                )
                .map_err(err)?;
        }
        let access: IDirect3DDxgiInterfaceAccess =
            frame.Surface().and_then(|s| s.cast()).map_err(err)?;
        let tex: ID3D11Texture2D = unsafe { access.GetInterface() }.map_err(err)?;
        // The frame is the window as drawn: where Clokrix covers it, in the frame's pixels.
        let Some(win) = bounds(HWND(hwnd as *mut _)) else {
            return Ok(None);
        };
        let mut desc = D3D11_TEXTURE2D_DESC::default();
        unsafe { tex.GetDesc(&mut desc) };
        let fw = (content.Width.max(0) as u32).min(desc.Width);
        let fh = (content.Height.max(0) as u32).min(desc.Height);
        let left = (covered.left - win.left).clamp(0, fw as i32) as u32;
        let top = (covered.top - win.top).clamp(0, fh as i32) as u32;
        let right = (covered.left + covered.width - win.left).clamp(0, fw as i32) as u32;
        let bottom = (covered.top + covered.height - win.top).clamp(0, fh as i32) as u32;
        if right <= left || bottom <= top {
            return Ok(None);
        }
        let (w, h) = (right - left, bottom - top);
        let staging = self.staging(w, h)?;
        let part = D3D11_BOX {
            left,
            top,
            front: 0,
            right,
            bottom,
            back: 1,
        };
        unsafe {
            self.ctx
                .CopySubresourceRegion(&staging, 0, 0, 0, 0, &tex, 0, Some(&part));
        }
        let mut mapped = D3D11_MAPPED_SUBRESOURCE::default();
        unsafe {
            self.ctx
                .Map(&staging, 0, D3D11_MAP_READ, 0, Some(&mut mapped))
        }
        .map_err(err)?;
        let pitch = mapped.RowPitch as usize;
        let len = pitch * (h as usize - 1) + w as usize * 4;
        // SAFETY: the map stays valid until Unmap below, and holds `h` rows of `pitch` bytes.
        let bytes = unsafe { std::slice::from_raw_parts(mapped.pData as *const u8, len) };
        let step = (((w as usize * h as usize) / SAMPLES) as f64)
            .sqrt()
            .ceil()
            .max(1.0) as usize;
        let thumb = Thumb::from_bgra_rows(bytes, w, h, pitch, step);
        unsafe { self.ctx.Unmap(&staging, 0) };
        Ok(Some(thumb))
    }

    /// A texture the CPU can read, `w` × `h`, made again only when the size changes.
    fn staging(&mut self, w: u32, h: u32) -> Result<ID3D11Texture2D, String> {
        if let Some((t, sw, sh)) = &self.staging {
            if *sw == w && *sh == h {
                return Ok(t.clone());
            }
        }
        let desc = D3D11_TEXTURE2D_DESC {
            Width: w,
            Height: h,
            MipLevels: 1,
            ArraySize: 1,
            Format: DXGI_FORMAT_B8G8R8A8_UNORM,
            SampleDesc: DXGI_SAMPLE_DESC {
                Count: 1,
                Quality: 0,
            },
            Usage: D3D11_USAGE_STAGING,
            BindFlags: 0,
            CPUAccessFlags: D3D11_CPU_ACCESS_READ.0 as u32,
            MiscFlags: 0,
        };
        let mut t = None;
        unsafe { self.device.CreateTexture2D(&desc, None, Some(&mut t)) }
            .map_err(|e| e.to_string())?;
        let t = t.ok_or("no texture")?;
        self.staging = Some((t.clone(), w, h));
        Ok(t)
    }
}
