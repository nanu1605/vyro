//! The clips' folder and what can be done with one (3.6): its picture, playing it, showing it in
//! Explorer, putting it on the clipboard for a chat, and the Recycle Bin.

use std::os::windows::ffi::OsStrExt;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};

use base64::Engine;
use windows::core::{w, HSTRING, PCWSTR};
use windows::Win32::Foundation::SIZE;
use windows::Win32::Graphics::Gdi::{
    DeleteObject, GetDC, GetDIBits, GetObjectW, ReleaseDC, BITMAP, BITMAPINFO, BITMAPINFOHEADER,
    BI_RGB, DIB_RGB_COLORS,
};
use windows::Win32::System::Com::{
    CoInitializeEx, CoTaskMemFree, IBindCtx, COINIT_APARTMENTTHREADED,
};
use windows::Win32::UI::Shell::{
    FOLDERID_Videos, IShellItemImageFactory, SHCreateItemFromParsingName, SHFileOperationW,
    SHGetKnownFolderPath, ShellExecuteW, FOF_ALLOWUNDO, FOF_NOCONFIRMATION, FOF_NOERRORUI,
    FOF_SILENT, FO_DELETE, KF_FLAG_DEFAULT, SHFILEOPSTRUCTW, SIIGBF_BIGGERSIZEOK,
    SIIGBF_THUMBNAILONLY,
};
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

use super::FOLDER;
use crate::screen::{frames, jpeg};

/// Where clips are saved: a folder of Clokrix's in the owner's Videos, wherever Windows has it.
pub fn folder() -> Option<PathBuf> {
    // SAFETY: Windows gives a string to be freed once copied.
    unsafe {
        let p = SHGetKnownFolderPath(&FOLDERID_Videos, KF_FLAG_DEFAULT, None).ok()?;
        let s = p.to_string().ok();
        CoTaskMemFree(Some(p.0.cast()));
        s.map(|s| Path::new(&s).join(FOLDER))
    }
}

/// How wide a clip's picture is.
const WIDE: i32 = 480;

/// Runs `f` on a thread of its own, as the shell's parts want one (a single-threaded apartment).
fn shell<T: Send>(f: impl FnOnce() -> T + Send) -> Option<T> {
    std::thread::scope(|s| {
        s.spawn(|| {
            // SAFETY: a plain call for this new thread, which ends right after.
            let _ = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
            f()
        })
        .join()
        .ok()
    })
}

/// A picture from the clip, as Explorer shows it, as a `data:` address.
pub fn thumb(path: &Path) -> Option<String> {
    shell(|| picture(path)).flatten()
}

fn picture(path: &Path) -> Option<String> {
    let name = HSTRING::from(path.as_os_str());
    // SAFETY: plain shell and GDI calls; the bitmap and the screen's DC are given back, and the
    // pixels are read into a buffer of the size the bitmap says.
    let (bgra, width, height) = unsafe {
        let item: IShellItemImageFactory =
            SHCreateItemFromParsingName(PCWSTR(name.as_ptr()), None::<&IBindCtx>).ok()?;
        let size = SIZE {
            cx: WIDE,
            cy: WIDE * 9 / 16,
        };
        let bitmap = item
            .GetImage(size, SIIGBF_THUMBNAILONLY | SIIGBF_BIGGERSIZEOK)
            .ok()?;
        let mut b = BITMAP::default();
        let len = std::mem::size_of::<BITMAP>() as i32;
        let read = GetObjectW(bitmap.into(), len, Some((&raw mut b).cast()));
        let (width, height) = (b.bmWidth, b.bmHeight.abs());
        let mut out = None;
        if read > 0 && (1..=8192).contains(&width) && (1..=8192).contains(&height) {
            let mut info = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: width,
                    // Negative: rows top to bottom.
                    biHeight: -height,
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: BI_RGB.0,
                    ..Default::default()
                },
                ..Default::default()
            };
            let mut px = vec![0u8; width as usize * height as usize * 4];
            let screen = GetDC(None);
            let rows = GetDIBits(
                screen,
                bitmap,
                0,
                height as u32,
                Some(px.as_mut_ptr().cast()),
                &mut info,
                DIB_RGB_COLORS,
            );
            ReleaseDC(None, screen);
            out = (rows == height).then_some((px, width as u32, height as u32));
        }
        let _ = DeleteObject(bitmap.into());
        out?
    };
    let to = frames::fit(width, height, WIDE as u32, WIDE as u32);
    let bgr = frames::bgra_to_bgr(&bgra, width, height, width as usize * 4, to.0, to.1);
    let jpeg = jpeg::encode(&bgr, to.0, to.1, 0.8).ok()?;
    let data = base64::engine::general_purpose::STANDARD.encode(jpeg);
    Some(format!("data:image/jpeg;base64,{data}"))
}

/// Opens a clip, or the folder of them, with what the owner opens such things with.
pub fn open(path: &Path) -> Result<(), String> {
    let what = HSTRING::from(path.as_os_str());
    // SAFETY: a plain call with strings that outlive it.
    let h = unsafe { ShellExecuteW(None, w!("open"), &what, None, None, SW_SHOWNORMAL) };
    // Over 32 is started, as the call documents it.
    if h.0 as usize > 32 {
        Ok(())
    } else {
        Err(format!("Windows could not open it ({})", h.0 as usize))
    }
}

/// Shows a clip in its folder in Explorer.
pub fn show(path: &Path) -> Result<(), String> {
    // Explorer reads its own line: the name in quotes, which no file's name can hold.
    std::process::Command::new("explorer.exe")
        .raw_arg(format!("/select,\"{}\"", path.display()))
        .spawn()
        .map(drop)
        .map_err(|e| e.to_string())
}

/// Puts a clip on the clipboard as a file, for Paste in a chat.
pub fn copy(path: &Path) -> Result<(), String> {
    crate::screen::voice::win::files_to_clipboard(&[path.to_owned()])
}

/// Moves a clip to the Recycle Bin.
pub fn recycle(path: &Path) -> Result<(), String> {
    shell(|| bin(path)).unwrap_or_else(|| Err("Windows' shell failed".into()))
}

fn bin(path: &Path) -> Result<(), String> {
    // A list of one, ended by two zeros.
    let from: Vec<u16> = path.as_os_str().encode_wide().chain([0, 0]).collect();
    let mut op = SHFILEOPSTRUCTW {
        wFunc: FO_DELETE,
        pFrom: PCWSTR(from.as_ptr()),
        fFlags: (FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_NOERRORUI | FOF_SILENT).0 as u16,
        ..Default::default()
    };
    // SAFETY: the list outlives the call.
    let r = unsafe { SHFileOperationW(&mut op) };
    if r == 0 && !op.fAnyOperationsAborted.as_bool() {
        Ok(())
    } else if path.exists() {
        Err(format!(
            "Windows could not move it to the Recycle Bin ({r})"
        ))
    } else {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_goes_to_the_recycle_bin() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("a clip, constructed.mp4");
        std::fs::write(&file, b"nothing").unwrap();
        assert_eq!(recycle(&file), Ok(()));
        assert!(!file.exists());
        assert!(thumb(&file).is_none(), "no picture of a file that is gone");
        eprintln!(
            "clips: they go to {:?}",
            folder().map(|f| f.ends_with(FOLDER))
        );
    }
}
