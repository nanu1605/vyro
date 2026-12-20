//! The Recycle Bin, through the shell's documented `SHQueryRecycleBinW` and `SHEmptyRecycleBinW`
//! (no confirmation, progress or sound: the page asks first); and where the temporary files are.

use std::path::PathBuf;

use windows::core::PCWSTR;
use windows::Win32::UI::Shell::{
    SHEmptyRecycleBinW, SHQueryRecycleBinW, SHERB_NOCONFIRMATION, SHERB_NOPROGRESSUI,
    SHERB_NOSOUND, SHQUERYRBINFO,
};

use super::super::storage::Tally;
use super::ControlError;

/// Every drive's Recycle Bin: its size and items.
pub fn recycle() -> Result<Tally, ControlError> {
    let mut q = SHQUERYRBINFO {
        cbSize: std::mem::size_of::<SHQUERYRBINFO>() as u32,
        ..Default::default()
    };
    // SAFETY: no root (every drive) and a sized structure.
    unsafe { SHQueryRecycleBinW(PCWSTR::null(), &mut q) }
        .map_err(|e| ControlError::Failed(format!("the Recycle Bin: {}", e.message())))?;
    Ok(Tally {
        bytes: q.i64Size.max(0) as u64,
        files: q.i64NumItems.max(0) as u64,
        skipped: 0,
    })
}

/// Empties every drive's Recycle Bin; what it held.
pub fn empty_recycle() -> Result<Tally, ControlError> {
    let had = recycle()?;
    if had.files == 0 {
        return Ok(had);
    }
    // SAFETY: no window, no root (every drive).
    unsafe {
        SHEmptyRecycleBinW(
            None,
            PCWSTR::null(),
            SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND,
        )
    }
    .map_err(|e| ControlError::Failed(format!("emptying the Recycle Bin: {}", e.message())))?;
    Ok(had)
}

/// Your temporary files' folder.
pub fn user_temp() -> PathBuf {
    std::env::temp_dir()
}

/// Windows' own (`%SystemRoot%\Temp`): cleared only by the service.
pub fn windows_temp() -> Option<PathBuf> {
    let root = std::env::var_os("SystemRoot")?;
    let p = PathBuf::from(root).join("Temp");
    p.is_dir().then_some(p)
}
