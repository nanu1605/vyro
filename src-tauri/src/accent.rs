//! The accent's live colours (3.0). Windows' own accent colour, read again whenever the window
//! gets focus (the owner changes it in Windows Settings, then comes back). And, while the accent
//! follows the window behind Clokrix's (Settings → Appearance), the colour glowing most in it,
//! from a small picture taken twice a second while Clokrix's window shows (`clokrix_core::accent`
//! and, on Windows, `screen::behind`; on a Mac, ScreenCaptureKit through `clokrix_core::mac`,
//! with Screen Recording on). Both are told to the page when they change.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager};

use crate::look::AccentFrom;
use crate::tray::SettingsStore;

/// Emitted with Windows' accent colour (`#rrggbb`, or `null`) when it changes.
pub const WINDOWS_ACCENT_EVENT: &str = "windows-accent";
/// Emitted with the window behind's colour (`#rrggbb`), or `null` to go back to the accent picked.
pub const BEHIND_EVENT: &str = "accent-behind";

/// How often the window behind is looked at.
const EVERY: Duration = Duration::from_millis(500);
/// How often, while Clokrix's window is hidden or minimised, it is checked again.
const AWAY: Duration = Duration::from_secs(1);

/// The colour last read.
static WINDOWS: Mutex<Option<Option<String>>> = Mutex::new(None);
/// The worker following the window behind is running.
static FOLLOWING: AtomicBool = AtomicBool::new(false);

/// Windows' accent colour now, for the page's first paint.
#[tauri::command]
pub fn windows_accent() -> Option<String> {
    let c = clokrix_core::sysinfo::accent_colour();
    *clokrix_core::lock(&WINDOWS) = Some(c.clone());
    c
}

/// Reads Windows' accent colour again and tells the page if it changed.
pub fn recheck(app: &AppHandle) {
    let c = clokrix_core::sysinfo::accent_colour();
    let before = clokrix_core::lock(&WINDOWS).replace(c.clone());
    if before.is_some_and(|b| b != c) {
        if let Err(e) = app.emit(WINDOWS_ACCENT_EVENT, c) {
            log::debug!("emit {WINDOWS_ACCENT_EVENT}: {e}");
        }
    }
}

fn following(app: &AppHandle) -> bool {
    app.try_state::<SettingsStore>()
        .is_some_and(|s| s.get().accent_from == AccentFrom::Behind)
}

/// Starts following the window behind when the settings ask for it (at start and after each
/// change); the worker ends by itself when they no longer do.
pub fn follow(app: &AppHandle) {
    if !following(app) || FOLLOWING.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    let spawned = std::thread::Builder::new()
        .name("accent-behind".into())
        .spawn(move || {
            run(&app);
            FOLLOWING.store(false, Ordering::SeqCst);
            // Back to the accent picked.
            let _ = app.emit(BEHIND_EVENT, None::<String>);
        });
    if let Err(e) = spawned {
        log::warn!("accent: cannot start following the window behind: {e}");
        FOLLOWING.store(false, Ordering::SeqCst);
    }
}

#[cfg(windows)]
fn run(app: &AppHandle) {
    use clokrix_core::accent::Follower;
    use clokrix_core::screen::behind::Behind;
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

    let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
    let mut behind = match Behind::new() {
        Ok(b) => b,
        Err(e) => {
            log::info!("accent: cannot follow the window behind: {e}");
            return;
        }
    };
    log::info!("accent: following the window behind");
    let mut follower = Follower::new();
    while following(app) {
        let Some(w) = app.get_webview_window("main") else {
            return;
        };
        let shown = w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(false);
        if !shown {
            std::thread::sleep(AWAY);
            continue;
        }
        let picture = w.hwnd().ok().and_then(|h| behind.picture(h.0 as isize));
        if let Some(told) = follower.see(picture, std::time::Instant::now()) {
            if let Err(e) = app.emit(BEHIND_EVENT, told) {
                log::debug!("emit {BEHIND_EVENT}: {e}");
            }
        }
        std::thread::sleep(EVERY);
    }
    log::info!("accent: stopped following the window behind");
}

/// On a Mac (3.1): what shows under Clokrix's window, Clokrix's own windows left out. It needs
/// Screen Recording, which macOS asks for the first time; without it there is no picture, and
/// Settings says how to turn it on.
#[cfg(target_os = "macos")]
fn run(app: &AppHandle) {
    use clokrix_core::accent::Follower;

    if !clokrix_core::mac::can_see_behind() && !clokrix_core::mac::ask_to_see_behind() {
        log::info!("accent: Screen Recording is off, so the window behind can't be seen");
    }
    log::info!("accent: following the window behind");
    let mut follower = Follower::new();
    let mut number = None;
    while following(app) {
        let Some(w) = app.get_webview_window("main") else {
            return;
        };
        let shown = w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(false);
        if !shown {
            std::thread::sleep(AWAY);
            continue;
        }
        if number.is_none() {
            // SAFETY: Tauri's NSWindow for the main window, which lives as long as the app.
            number = w
                .ns_window()
                .ok()
                .and_then(|p| unsafe { clokrix_core::mac::window_number(p) });
        }
        let picture = number.and_then(clokrix_core::mac::behind);
        if let Some(told) = follower.see(picture.as_ref(), std::time::Instant::now()) {
            if let Err(e) = app.emit(BEHIND_EVENT, told) {
                log::debug!("emit {BEHIND_EVENT}: {e}");
            }
        }
        std::thread::sleep(EVERY);
    }
    log::info!("accent: stopped following the window behind");
}

/// Whether Screen Recording is on for Clokrix, which the accent following the window behind
/// needs on a Mac (3.1); `None` elsewhere, where nothing asks for it.
#[tauri::command]
pub fn screen_recording() -> Option<bool> {
    #[cfg(target_os = "macos")]
    return Some(clokrix_core::mac::can_see_behind());
    #[cfg(not(target_os = "macos"))]
    None
}

/// Opens System Settings at Privacy & Security → Screen & System Audio Recording (a Mac, 3.1).
#[tauri::command]
pub fn open_screen_recording() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    return std::process::Command::new("open")
        .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture")
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("cannot open System Settings: {e}"));
    #[cfg(not(target_os = "macos"))]
    Err("Screen Recording is a Mac's setting".into())
}

/// Elsewhere (the Linux build for tests) there is no window behind to look at.
#[cfg(not(any(windows, target_os = "macos")))]
fn run(app: &AppHandle) {
    while following(app) {
        std::thread::sleep(AWAY);
    }
}
