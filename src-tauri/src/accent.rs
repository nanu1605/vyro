//! The accent's live colours (3.0). Windows' own accent colour, read again whenever the window
//! gets focus (the owner changes it in Windows Settings, then comes back). And, while the accent
//! follows the window behind Clokrix's (Settings → Appearance), the colour glowing most in it,
//! from a small picture taken twice a second while Clokrix's window shows (`clokrix_core::accent`
//! and, on Windows, `screen::behind`). Both are told to the page when they change.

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

/// Off Windows (the Linux build for tests) there is no window behind to look at.
#[cfg(not(windows))]
fn run(app: &AppHandle) {
    while following(app) {
        std::thread::sleep(AWAY);
    }
}
