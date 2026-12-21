//! Windows settings from Clokrix (3.0; the owner, 2026-12-20: "clokrix should be able to do
//! everything, so a user should not go into the Settings app"). Each change goes through
//! `clokrix_core::control`: read as it was, written, read back; the ones that need administrator
//! rights go to the service, which takes no others. Every change is kept in "Changes Clokrix
//! made" (`windows-changes.json`, in the app's data folder) with what undoes it.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use clokrix_core::control::battery::{BatteryHealth, CapacityPoint};
use clokrix_core::control::log::{Change, Log};
use clokrix_core::control::power::PowerSettings;
use clokrix_core::control::restarts::Restart;
use clokrix_core::control::storage::{FolderSize, Tally};
use clokrix_core::control::words::describe;
use clokrix_core::control::{
    Cleanup, ControlError, DisplayControls, DnsAdapter, GpuChoice, RadioState, Setting,
    SoundDevice, WifiNetwork, WindowsGaming,
};
use clokrix_core::engine::EngineApi;
use clokrix_core::{files, lock, unix_now};
use serde::Serialize;
use tauri::{AppHandle, Manager, State};

use crate::engine::Engine;

/// Windows Settings pages Clokrix may open, for what only Windows Settings changes.
const SETTINGS_PAGES: [&str; 14] = [
    "ms-settings:powersleep",
    "ms-settings:batterysaver",
    "ms-settings:display",
    "ms-settings:nightlight",
    "ms-settings:display-advancedgraphics",
    "ms-settings:sound",
    "ms-settings:notifications",
    "ms-settings:quiethours",
    "ms-settings:network-airplanemode",
    "ms-availablenetworks:",
    "ms-settings:gaming-gamemode",
    "ms-settings:startupapps",
    "ms-settings:storagesense",
    "ms-settings:windowsupdate",
];

pub struct Controls {
    path: Option<PathBuf>,
    log: Mutex<Log>,
    /// Set to stop a folder scan.
    stop: Arc<AtomicBool>,
    /// Games' full paths by file name (lower case), as found: Windows keeps graphics settings
    /// by path, and a game's is found only while it runs or once Windows has it listed.
    paths_file: Option<PathBuf>,
    paths: Mutex<HashMap<String, String>>,
}

impl Controls {
    pub fn load(app: &AppHandle) -> Self {
        let path = app
            .path()
            .app_data_dir()
            .ok()
            .map(|d| d.join("windows-changes.json"));
        let log = path
            .as_deref()
            .and_then(|p| match files::read_json::<Log>(p, |_| Ok(())) {
                Ok(l) => l,
                Err(e) => {
                    log::warn!(
                        "controls: {} does not load ({e}); starting a new list",
                        p.display()
                    );
                    None
                }
            })
            .unwrap_or_default();
        let paths_file = app
            .path()
            .app_data_dir()
            .ok()
            .map(|d| d.join("game-paths.json"));
        let paths = paths_file
            .as_deref()
            .and_then(|p| {
                files::read_json::<HashMap<String, String>>(p, |_| Ok(()))
                    .ok()
                    .flatten()
            })
            .unwrap_or_default();
        Self {
            path,
            log: Mutex::new(log),
            stop: Arc::new(AtomicBool::new(false)),
            paths_file,
            paths: Mutex::new(paths),
        }
    }

    /// A game's full path: remembered, or found now (and then remembered).
    fn game_path(&self, exe: &str) -> Option<String> {
        let key = exe.trim().to_lowercase();
        if let Some(p) = lock(&self.paths).get(&key) {
            return Some(p.clone());
        }
        #[cfg(windows)]
        {
            let found = win::gaming::find_exe(exe)?;
            let mut paths = lock(&self.paths);
            paths.insert(key, found.clone());
            if let Some(f) = &self.paths_file {
                if let Err(e) = files::write_json(f, &*paths) {
                    log::warn!("controls: {}: {e}", f.display());
                }
            }
            Some(found)
        }
        #[cfg(not(windows))]
        None
    }

    fn save(&self, log: &Log) {
        if let Some(p) = &self.path {
            if let Err(e) = files::write_json(p, log) {
                log::warn!("controls: {}: {e}", p.display());
            }
        }
    }

    fn record(&self, what: String, key: Option<String>, undo: Option<Setting>, admin: bool) -> u64 {
        let mut log = lock(&self.log);
        let id = log.record(unix_now(), what, key, undo, admin);
        self.save(&log);
        id
    }
}

fn failed(e: impl std::fmt::Display) -> ControlError {
    ControlError::Failed(e.to_string())
}

/// Runs a blocking read or write off the main thread.
async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, ControlError> + Send + 'static,
) -> Result<T, ControlError> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(failed)?
}

#[cfg(windows)]
use clokrix_core::control::win;

#[cfg(windows)]
fn read(s: &Setting) -> Result<Setting, ControlError> {
    win::read(s)
}

#[cfg(not(windows))]
fn read(_: &Setting) -> Result<Setting, ControlError> {
    Err(ControlError::NotHere("Windows".into()))
}

/// Writes through the service where Windows asks for an administrator, else here.
fn write(engine: &dyn EngineApi, s: &Setting) -> Result<Setting, ControlError> {
    if s.needs_admin() {
        return engine.apply_setting(s.clone()).map_err(failed)?;
    }
    #[cfg(windows)]
    {
        win::apply(s)
    }
    #[cfg(not(windows))]
    Err(ControlError::NotHere("Windows".into()))
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Applied {
    /// What Windows holds now.
    pub now: Setting,
    pub change: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChangeList {
    pub changes: Vec<Change>,
    /// The ones that can be undone now.
    pub undoable: Vec<u64>,
}

/// What Windows holds now for the setting `setting` names.
#[tauri::command]
pub async fn read_setting(setting: Setting) -> Result<Setting, ControlError> {
    blocking(move || read(&setting)).await
}

/// Changes a Windows setting and keeps the change, with what undoes it. `name` is what the page
/// calls the thing changed.
#[tauri::command]
pub async fn apply_setting(
    engine: State<'_, Engine>,
    controls: State<'_, Controls>,
    setting: Setting,
    name: Option<String>,
) -> Result<Applied, ControlError> {
    setting.check()?;
    let api = Arc::clone(&engine.api);
    let s = setting.clone();
    let (before, now) = blocking(move || {
        let before = read(&s).ok();
        let now = write(api.as_ref(), &s)?;
        Ok((before, now))
    })
    .await?;
    let undo = before.filter(|b| *b != now);
    let change = controls.record(
        describe(&now, name.as_deref()),
        Some(setting.key()),
        undo,
        setting.needs_admin(),
    );
    Ok(Applied { now, change })
}

/// Writes back what a change replaced.
#[tauri::command]
pub async fn undo_change(
    engine: State<'_, Engine>,
    controls: State<'_, Controls>,
    id: u64,
) -> Result<Setting, ControlError> {
    let undo = lock(&controls.log)
        .undo_of(id)
        .ok_or_else(|| ControlError::Refused("this change cannot be undone now".into()))?;
    let api = Arc::clone(&engine.api);
    let now = blocking(move || write(api.as_ref(), &undo)).await?;
    let mut log = lock(&controls.log);
    log.mark_undone(id, unix_now());
    controls.save(&log);
    Ok(now)
}

#[tauri::command]
pub fn changes_made(controls: State<'_, Controls>) -> ChangeList {
    let log = lock(&controls.log);
    let changes = log.list();
    let undoable = changes
        .iter()
        .map(|c| c.id)
        .filter(|id| log.can_undo(*id))
        .collect();
    ChangeList { changes, undoable }
}

/// Opens one of the Windows Settings pages for what only Windows Settings changes.
#[tauri::command]
pub fn open_windows_settings(page: String) -> Result<(), String> {
    if !SETTINGS_PAGES.contains(&page.as_str()) {
        return Err("not a page Clokrix opens".into());
    }
    crate::edition::open_in_browser(&page)
}

// --- What each view shows. ------------------------------------------------------------------

#[cfg(windows)]
mod state {
    use super::*;

    pub fn power() -> Result<PowerSettings, ControlError> {
        Ok(win::power::state())
    }
    pub fn gaming() -> Result<WindowsGaming, ControlError> {
        Ok(win::gaming::state())
    }
    pub fn displays() -> Result<Vec<DisplayControls>, ControlError> {
        Ok(win::display::controls())
    }
    pub fn sound() -> Result<Vec<SoundDevice>, ControlError> {
        Ok(win::sound::devices())
    }
    pub fn radios() -> Result<Vec<RadioState>, ControlError> {
        Ok(win::radio::states())
    }
    pub fn wifi() -> Result<Vec<WifiNetwork>, ControlError> {
        Ok(win::net::networks())
    }
    pub fn dns() -> Result<Vec<DnsAdapter>, ControlError> {
        Ok(win::net::dns_adapters())
    }
    pub fn batteries() -> Result<Vec<BatteryHealth>, ControlError> {
        Ok(win::battery::batteries())
    }
    pub fn restarts() -> Result<Vec<Restart>, ControlError> {
        Ok(win::health::restarts(20))
    }
    pub fn update_restart() -> Result<bool, ControlError> {
        Ok(win::health::update_restart())
    }
    pub fn recycle() -> Option<Tally> {
        win::storage::recycle().ok()
    }
    pub fn temp() -> PathBuf {
        win::storage::user_temp()
    }
    pub fn empty_recycle() -> Result<Tally, ControlError> {
        win::storage::empty_recycle()
    }
    pub fn flush_dns() -> Result<(), ControlError> {
        win::net::flush_dns()
    }
    pub fn connect(profile: &str) -> Result<(), ControlError> {
        win::net::connect(profile)
    }
}

#[cfg(not(windows))]
mod state {
    use super::*;

    fn none<T>() -> Result<T, ControlError> {
        Err(ControlError::NotHere("Windows".into()))
    }
    pub fn power() -> Result<PowerSettings, ControlError> {
        none()
    }
    pub fn gaming() -> Result<WindowsGaming, ControlError> {
        none()
    }
    pub fn displays() -> Result<Vec<DisplayControls>, ControlError> {
        Ok(Vec::new())
    }
    pub fn sound() -> Result<Vec<SoundDevice>, ControlError> {
        Ok(Vec::new())
    }
    pub fn radios() -> Result<Vec<RadioState>, ControlError> {
        Ok(Vec::new())
    }
    pub fn wifi() -> Result<Vec<WifiNetwork>, ControlError> {
        Ok(Vec::new())
    }
    pub fn dns() -> Result<Vec<DnsAdapter>, ControlError> {
        Ok(Vec::new())
    }
    pub fn batteries() -> Result<Vec<BatteryHealth>, ControlError> {
        // A Mac's battery (3.1); none elsewhere.
        Ok(clokrix_core::control::battery::batteries())
    }
    pub fn restarts() -> Result<Vec<Restart>, ControlError> {
        Ok(Vec::new())
    }
    pub fn update_restart() -> Result<bool, ControlError> {
        Ok(false)
    }
    pub fn recycle() -> Option<Tally> {
        None
    }
    pub fn temp() -> PathBuf {
        std::env::temp_dir()
    }
    pub fn empty_recycle() -> Result<Tally, ControlError> {
        none()
    }
    pub fn flush_dns() -> Result<(), ControlError> {
        none()
    }
    pub fn connect(_: &str) -> Result<(), ControlError> {
        none()
    }
}

#[tauri::command]
pub async fn power_state() -> Result<PowerSettings, ControlError> {
    blocking(state::power).await
}

#[tauri::command]
pub async fn windows_gaming() -> Result<WindowsGaming, ControlError> {
    blocking(state::gaming).await
}

#[tauri::command]
pub async fn display_controls() -> Result<Vec<DisplayControls>, ControlError> {
    blocking(state::displays).await
}

#[tauri::command]
pub async fn sound_devices() -> Result<Vec<SoundDevice>, ControlError> {
    blocking(state::sound).await
}

#[tauri::command]
pub async fn radio_states() -> Result<Vec<RadioState>, ControlError> {
    blocking(state::radios).await
}

#[tauri::command]
pub async fn wifi_networks() -> Result<Vec<WifiNetwork>, ControlError> {
    blocking(state::wifi).await
}

#[tauri::command]
pub async fn dns_adapters() -> Result<Vec<DnsAdapter>, ControlError> {
    blocking(state::dns).await
}

#[tauri::command]
pub async fn battery_info() -> Result<Vec<BatteryHealth>, ControlError> {
    blocking(state::batteries).await
}

#[tauri::command]
pub async fn battery_history(
    engine: State<'_, Engine>,
) -> Result<Vec<CapacityPoint>, ControlError> {
    let api = Arc::clone(&engine.api);
    blocking(move || api.battery_history().map_err(failed)).await
}

#[tauri::command]
pub async fn restarts() -> Result<Vec<Restart>, ControlError> {
    blocking(state::restarts).await
}

#[tauri::command]
pub async fn update_restart() -> Result<bool, ControlError> {
    blocking(state::update_restart).await
}

/// What can be cleared: the Recycle Bin, your temporary files and, through the service,
/// Windows' own.
#[tauri::command]
pub async fn cleanup_state(engine: State<'_, Engine>) -> Result<Cleanup, ControlError> {
    let api = Arc::clone(&engine.api);
    blocking(move || {
        Ok(Cleanup {
            recycle: state::recycle(),
            temp: clokrix_core::control::storage::stale(
                &state::temp(),
                std::time::SystemTime::now(),
            ),
            windows_temp: api.windows_temp(false).ok(),
        })
    })
    .await
}

#[tauri::command]
pub async fn empty_recycle_bin(controls: State<'_, Controls>) -> Result<Tally, ControlError> {
    let t = blocking(state::empty_recycle).await?;
    controls.record(
        format!("Emptied the Recycle Bin: {}", bytes(t.bytes)),
        None,
        None,
        false,
    );
    Ok(t)
}

/// Clears temporary files a week old or more: yours, or with `windows`, Windows' own.
#[tauri::command]
pub async fn clear_temp_files(
    engine: State<'_, Engine>,
    controls: State<'_, Controls>,
    windows: bool,
) -> Result<Tally, ControlError> {
    let api = Arc::clone(&engine.api);
    let t = blocking(move || {
        if windows {
            api.windows_temp(true).map_err(failed)
        } else {
            Ok(clokrix_core::control::storage::clear(
                &state::temp(),
                std::time::SystemTime::now(),
            ))
        }
    })
    .await?;
    let whose = if windows {
        "Windows' temporary files"
    } else {
        "your temporary files"
    };
    controls.record(
        format!("Cleared {whose}: {}", bytes(t.bytes)),
        None,
        None,
        windows,
    );
    Ok(t)
}

/// The biggest folders directly in `path` (a drive or a folder of one), until stopped.
#[tauri::command]
pub async fn biggest_folders(
    controls: State<'_, Controls>,
    path: String,
) -> Result<Vec<FolderSize>, ControlError> {
    let p = PathBuf::from(&path);
    if !p.is_absolute() || !p.is_dir() {
        return Err(ControlError::Refused("not a folder".into()));
    }
    controls.stop.store(false, Ordering::Relaxed);
    let stop = Arc::clone(&controls.stop);
    blocking(move || Ok(clokrix_core::control::storage::biggest(&p, &stop))).await
}

#[tauri::command]
pub fn stop_folder_scan(controls: State<'_, Controls>) {
    controls.stop.store(true, Ordering::Relaxed);
}

#[tauri::command]
pub async fn flush_dns(controls: State<'_, Controls>) -> Result<(), ControlError> {
    blocking(state::flush_dns).await?;
    controls.record("Flushed the DNS cache".into(), None, None, false);
    Ok(())
}

#[tauri::command]
pub async fn connect_wifi(profile: String) -> Result<(), ControlError> {
    blocking(move || state::connect(&profile)).await
}

/// A game's graphics settings as Windows keeps them, by its full path once found.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameGraphics {
    /// `None` until the game has been found: it is found while it runs.
    pub path: Option<String>,
    pub gpu: GpuChoice,
    pub windowed: Option<bool>,
    pub vrr: Option<bool>,
}

#[tauri::command]
pub async fn game_graphics(
    controls: State<'_, Controls>,
    exe: String,
) -> Result<GameGraphics, ControlError> {
    let path = controls.game_path(&exe);
    blocking(move || {
        let Some(path) = path else {
            return Ok(GameGraphics {
                path: None,
                gpu: GpuChoice::Auto,
                windowed: None,
                vrr: None,
            });
        };
        let like = Setting::GameGraphics {
            exe: path.clone(),
            gpu: GpuChoice::Auto,
            windowed: None,
            vrr: None,
        };
        match read(&like)? {
            Setting::GameGraphics {
                gpu, windowed, vrr, ..
            } => Ok(GameGraphics {
                path: Some(path),
                gpu,
                windowed,
                vrr,
            }),
            _ => Err(ControlError::Failed("graphics settings".into())),
        }
    })
    .await
}

/// Bytes in words for the list: "1.2 GB".
fn bytes(b: u64) -> String {
    const UNITS: [&str; 5] = ["B", "KB", "MB", "GB", "TB"];
    let mut v = b as f64;
    let mut u = 0;
    while v >= 1000.0 && u < UNITS.len() - 1 {
        v /= 1000.0;
        u += 1;
    }
    if u == 0 {
        format!("{b} B")
    } else {
        format!("{v:.1} {}", UNITS[u])
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sizes_in_words() {
        assert_eq!(bytes(0), "0 B");
        assert_eq!(bytes(999), "999 B");
        assert_eq!(bytes(1_234_567), "1.2 MB");
        assert_eq!(bytes(5_000_000_000), "5.0 GB");
    }

    #[test]
    fn only_listed_settings_pages_open() {
        assert!(open_windows_settings("file:///C:/Windows/System32/cmd.exe".into()).is_err());
        assert!(open_windows_settings("ms-settings:privacy-webcam".into()).is_err());
    }
}
