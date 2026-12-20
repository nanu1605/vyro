//! A restore point before the first change each day that needs administrator rights, through
//! the documented `SRSetRestorePointW`, when System Protection is on (Windows itself makes at
//! most one a day by default, and none with System Protection off: the change goes ahead
//! either way). Run by the service.

use std::sync::atomic::{AtomicI64, Ordering};

use windows::Win32::System::Restore::{
    SRSetRestorePointW, BEGIN_SYSTEM_CHANGE, END_SYSTEM_CHANGE, MODIFY_SETTINGS, RESTOREPOINTINFOW,
    STATEMGRSTATUS,
};

/// The day (Unix days) a restore point was last asked for.
static ASKED: AtomicI64 = AtomicI64::new(i64::MIN);

/// Asks Windows for a restore point if none was asked for today; whether Windows made one.
pub fn once_a_day(now: i64) -> bool {
    let day = now.div_euclid(86_400);
    if ASKED.swap(day, Ordering::Relaxed) == day {
        return false;
    }
    // The structures are packed: built whole, and their fields read by value.
    let mut description = [0u16; 256];
    for (d, c) in description
        .iter_mut()
        .zip("Before Clokrix changes Windows settings".encode_utf16())
    {
        *d = c;
    }
    let mut info = RESTOREPOINTINFOW {
        dwEventType: BEGIN_SYSTEM_CHANGE,
        dwRestorePtType: MODIFY_SETTINGS,
        llSequenceNumber: 0,
        szDescription: description,
    };
    let mut status = STATEMGRSTATUS::default();
    // SAFETY: a filled-in request and a status to fill.
    if !unsafe { SRSetRestorePointW(&info, &mut status) }.as_bool() {
        let code = { status.nStatus };
        log::info!("restore point: not made ({})", code.0);
        return false;
    }
    info.dwEventType = END_SYSTEM_CHANGE;
    info.llSequenceNumber = status.llSequenceNumber;
    // SAFETY: closes the change begun above.
    let _ = unsafe { SRSetRestorePointW(&info, &mut status) };
    true
}
