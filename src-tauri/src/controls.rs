//! Windows settings from Clokrix (3.0; the owner, 2026-12-20: "clokrix should be able to do
//! everything, so a user should not go into the Settings app"), and a Mac's (3.2; the owner,
//! 2026-12-21: "add macOS settings to Clokrix"). Each change goes through
//! `clokrix_core::control`: read as it was, written, read back. On Windows the ones that need
//! administrator rights go to the service, which takes no others; on a Mac they are made after
//! macOS's password window. Every change is kept in "Changes Clokrix made"
//! (`windows-changes.json`, in the app's data folder, on a Mac too) with what undoes it.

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
    Cleanup, ControlError, DisplayControls, DnsAdapter, GpuChoice, MacAppearance, MacCleanup,
    MacEnergySource, MacStartup, MacUpdate, RadioState, Setting, SoundDevice, WifiNetwork,
    WindowsGaming,
};
use clokrix_core::engine::EngineApi;
use clokrix_core::{files, lock, unix_now};
use serde::Serialize;
use tauri::{AppHandle, Manager, State};

use crate::engine::Engine;

/// Windows Settings pages Clokrix may open, for what only Windows Settings changes.
const SETTINGS_PAGES: [&str; 15] = [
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
    "ms-settings:appsfeatures",
    "ms-settings:storagesense",
    "ms-settings:windowsupdate",
];

/// System Settings' pages Clokrix may open on a Mac, for what only System Settings changes.
const MAC_SETTINGS_PAGES: [&str; 13] = [
    "x-apple.systempreferences:com.apple.preference.battery",
    "x-apple.systempreferences:com.apple.Lock-Screen-Settings.extension",
    "x-apple.systempreferences:com.apple.preference.displays",
    "x-apple.systempreferences:com.apple.preference.sound",
    "x-apple.systempreferences:com.apple.preferences.Bluetooth",
    "x-apple.systempreferences:com.apple.wifi-settings-extension",
    "x-apple.systempreferences:com.apple.preference.network",
    "x-apple.systempreferences:com.apple.LoginItems-Settings.extension",
    "x-apple.systempreferences:com.apple.Appearance-Settings.extension",
    "x-apple.systempreferences:com.apple.preferences.softwareupdate",
    "x-apple.systempreferences:com.apple.preference.security?Privacy_Automation",
    "x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles",
    "x-apple.systempreferences:com.apple.settings.Storage",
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
        let mut log = path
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
        let joined = log.join_old();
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
        let c = Self {
            path,
            log: Mutex::new(log),
            stop: Arc::new(AtomicBool::new(false)),
            paths_file,
            paths: Mutex::new(paths),
        };
        if joined {
            c.save(&lock(&c.log));
        }
        c
    }

    /// A game's full path: remembered, or found now (and then remembered).
    pub fn game_path(&self, exe: &str) -> Option<String> {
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

    /// Remembers where games are, by their programs' file names, as the stores say (3.4). One seen
    /// running keeps the path it ran from.
    pub fn know_paths(&self, found: impl Iterator<Item = String>) {
        let mut paths = lock(&self.paths);
        let had = paths.len();
        for p in found {
            let name = p.rsplit(['\\', '/']).next().unwrap_or(&p).to_lowercase();
            paths.entry(name).or_insert(p);
        }
        if let Some(f) = self.paths_file.as_ref().filter(|_| paths.len() != had) {
            if let Err(e) = files::write_json(f, &*paths) {
                log::warn!("controls: {}: {e}", f.display());
            }
        }
    }

    fn save(&self, log: &Log) {
        if let Some(p) = &self.path {
            if let Err(e) = files::write_json(p, log) {
                log::warn!("controls: {}: {e}", p.display());
            }
        }
    }

    pub fn record(
        &self,
        what: String,
        key: Option<String>,
        undo: Option<Setting>,
        admin: bool,
    ) -> u64 {
        let mut log = lock(&self.log);
        let id = log.record(unix_now(), what, key, undo, admin);
        self.save(&log);
        id
    }

    /// Makes one change of those one click made that read the same ([`Log::join`]).
    #[cfg(windows)]
    pub fn join(&self, ids: &[u64]) {
        if ids.len() < 2 {
            return;
        }
        let mut log = lock(&self.log);
        log.join(ids);
        self.save(&log);
    }
}

fn failed(e: impl std::fmt::Display) -> ControlError {
    ControlError::Failed(e.to_string())
}

/// Runs a blocking read or write off the main thread.
pub async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, ControlError> + Send + 'static,
) -> Result<T, ControlError> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(failed)?
}

#[cfg(windows)]
use clokrix_core::control::win;

#[cfg(windows)]
pub fn read(s: &Setting) -> Result<Setting, ControlError> {
    win::read(s)
}

#[cfg(target_os = "macos")]
use clokrix_core::control::mac;

#[cfg(target_os = "macos")]
pub fn read(s: &Setting) -> Result<Setting, ControlError> {
    mac::read(s)
}

#[cfg(not(any(windows, target_os = "macos")))]
pub fn read(_: &Setting) -> Result<Setting, ControlError> {
    Err(ControlError::NotHere("Windows".into()))
}

/// Writes through the service where Windows asks for an administrator, else here. A Mac has no
/// service: what needs an administrator there asks macOS's password window itself.
fn write(engine: &dyn EngineApi, s: &Setting) -> Result<Setting, ControlError> {
    if cfg!(windows) && s.needs_admin() {
        return engine.apply_setting(s.clone()).map_err(failed)?;
    }
    #[cfg(windows)]
    {
        win::apply(s)
    }
    #[cfg(target_os = "macos")]
    {
        mac::apply(s)
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    Err(ControlError::NotHere("Windows".into()))
}

/// Whether a change was made as an administrator: through the service, or macOS's password.
fn as_admin(s: &Setting) -> bool {
    if cfg!(windows) {
        s.needs_admin()
    } else {
        s.asks_password()
    }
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
    change_setting(Arc::clone(&engine.api), &controls, setting, name.as_deref()).await
}

/// Changes `setting`, reads it back and keeps the change: what every view's change goes through.
pub async fn change_setting(
    api: Arc<dyn EngineApi>,
    controls: &Controls,
    setting: Setting,
    name: Option<&str>,
) -> Result<Applied, ControlError> {
    setting.check()?;
    let s = setting.clone();
    let (before, now) = blocking(move || {
        let before = read(&s).ok();
        let now = write(api.as_ref(), &s)?;
        Ok((before, now))
    })
    .await?;
    let undo = before.filter(|b| *b != now);
    let change = controls.record(
        describe(&now, name),
        Some(setting.key()),
        undo,
        as_admin(&setting),
    );
    Ok(Applied { now, change })
}

/// Writes back what a change replaced, all of it; the Undo stays while any of it fails.
#[tauri::command]
pub async fn undo_change(
    engine: State<'_, Engine>,
    controls: State<'_, Controls>,
    id: u64,
) -> Result<Setting, ControlError> {
    let undo = lock(&controls.log).undo_of(id);
    let api = Arc::clone(&engine.api);
    let now = blocking(move || {
        let mut now = Err(ControlError::Refused(
            "this change cannot be undone now".into(),
        ));
        // One that fails does not keep the others from being written back.
        let mut wrong = None;
        for s in &undo {
            now = write(api.as_ref(), s);
            if let Err(e) = &now {
                wrong.get_or_insert_with(|| e.clone());
            }
        }
        wrong.map_or(now, Err)
    })
    .await?;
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

/// Opens one of the Windows Settings pages for what only Windows Settings changes, or on a Mac
/// one of System Settings' (3.2).
#[tauri::command]
pub fn open_windows_settings(page: String) -> Result<(), String> {
    let pages: &[&str] = if cfg!(target_os = "macos") {
        &MAC_SETTINGS_PAGES
    } else {
        &SETTINGS_PAGES
    };
    if !pages.contains(&page.as_str()) {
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

/// A Mac's (3.2): what macOS lets an app read and change; Windows' own kinds (its power
/// plans, gaming, the Recycle Bin, Wi-Fi network list) are not here.
#[cfg(target_os = "macos")]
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
        Ok(mac::displays())
    }
    pub fn sound() -> Result<Vec<SoundDevice>, ControlError> {
        Ok(mac::sound())
    }
    pub fn radios() -> Result<Vec<RadioState>, ControlError> {
        Ok(mac::radios())
    }
    pub fn wifi() -> Result<Vec<WifiNetwork>, ControlError> {
        // Network names need Location access: the card opens Wi-Fi's page instead.
        Ok(Vec::new())
    }
    pub fn dns() -> Result<Vec<DnsAdapter>, ControlError> {
        Ok(mac::dns())
    }
    pub fn batteries() -> Result<Vec<BatteryHealth>, ControlError> {
        Ok(clokrix_core::control::battery::batteries())
    }
    pub fn restarts() -> Result<Vec<Restart>, ControlError> {
        Ok(mac::restarts(20))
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
        mac::flush_dns()
    }
    pub fn connect(_: &str) -> Result<(), ControlError> {
        none()
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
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
    let p = expand_home(&path);
    if !p.is_absolute() || !p.is_dir() {
        return Err(ControlError::Refused("not a folder".into()));
    }
    controls.stop.store(false, Ordering::Relaxed);
    let stop = Arc::clone(&controls.stop);
    blocking(move || Ok(clokrix_core::control::storage::biggest(&p, &stop))).await
}

/// `~` and what is under it, in your home folder (a Mac's Clean up starts there, 3.2).
fn expand_home(path: &str) -> PathBuf {
    let rest = path
        .strip_prefix('~')
        .filter(|r| r.is_empty() || r.starts_with('/'));
    match (rest, std::env::var_os("HOME")) {
        (Some(rest), Some(home)) => PathBuf::from(home).join(rest.trim_start_matches('/')),
        _ => PathBuf::from(path),
    }
}

#[tauri::command]
pub fn stop_folder_scan(controls: State<'_, Controls>) {
    controls.stop.store(true, Ordering::Relaxed);
}

#[tauri::command]
pub async fn flush_dns(controls: State<'_, Controls>) -> Result<(), ControlError> {
    blocking(state::flush_dns).await?;
    // On a Mac it was cleared as root, after macOS's password window.
    let admin = cfg!(target_os = "macos");
    controls.record("Flushed the DNS cache".into(), None, None, admin);
    Ok(())
}

// --- A Mac's own (3.2). ------------------------------------------------------------------------

#[cfg(target_os = "macos")]
fn on_mac<T>(f: impl FnOnce() -> T) -> Result<T, ControlError> {
    Ok(f())
}

#[cfg(not(target_os = "macos"))]
fn on_mac<T>(_: impl FnOnce() -> T) -> Result<T, ControlError> {
    Err(ControlError::NotHere("a Mac".into()))
}

/// Energy (System Settings → Battery, or Energy on a desktop Mac), for each power source.
#[tauri::command]
pub async fn mac_energy() -> Result<Vec<MacEnergySource>, ControlError> {
    #[cfg(target_os = "macos")]
    let read = mac::energy;
    #[cfg(not(target_os = "macos"))]
    let read = Vec::new;
    blocking(move || on_mac(read)).await
}

/// What opens at login: your launch agents, and with `items` the login items (System Events,
/// which macOS asks about once, so only when you do).
#[tauri::command]
pub async fn mac_startup(items: bool) -> Result<MacStartup, ControlError> {
    #[cfg(target_os = "macos")]
    let read = move || mac::startup(items);
    #[cfg(not(target_os = "macos"))]
    let read = move || MacStartup {
        items_error: (!items).then(|| ControlError::NotHere("a Mac".into())),
        ..Default::default()
    };
    blocking(move || on_mac(read)).await
}

#[tauri::command]
pub async fn mac_appearance() -> Result<MacAppearance, ControlError> {
    #[cfg(target_os = "macos")]
    let read = || Ok(mac::appearance());
    #[cfg(not(target_os = "macos"))]
    let read = || Err(ControlError::NotHere("a Mac".into()));
    blocking(read).await
}

/// Your temporary files a week old, and with `trash` the Trash as Finder counts it (macOS asks
/// once before Clokrix controls Finder, so only when you do).
#[tauri::command]
pub async fn mac_cleanup(trash: bool) -> Result<MacCleanup, ControlError> {
    blocking(move || {
        #[cfg(target_os = "macos")]
        let (trash_items, trash_error) = if trash { mac::trash() } else { (None, None) };
        #[cfg(not(target_os = "macos"))]
        let (trash_items, trash_error) =
            (None, trash.then(|| ControlError::NotHere("a Mac".into())));
        Ok(MacCleanup {
            trash_items,
            trash_error,
            temp: clokrix_core::control::storage::stale(
                &state::temp(),
                std::time::SystemTime::now(),
            ),
        })
    })
    .await
}

#[tauri::command]
pub async fn mac_empty_trash(controls: State<'_, Controls>) -> Result<(), ControlError> {
    #[cfg(target_os = "macos")]
    let empty = mac::empty_trash;
    #[cfg(not(target_os = "macos"))]
    let empty = || Err(ControlError::NotHere("a Mac".into()));
    blocking(empty).await?;
    controls.record("Emptied the Trash".into(), None, None, false);
    Ok(())
}

/// The updates Software Update offers (it asks Apple, so it takes a while).
#[tauri::command]
pub async fn mac_updates() -> Result<Vec<MacUpdate>, ControlError> {
    #[cfg(target_os = "macos")]
    let read = mac::updates;
    #[cfg(not(target_os = "macos"))]
    let read = || Err(ControlError::NotHere("a Mac".into()));
    blocking(read).await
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
    fn home_is_expanded_only_at_the_start() {
        std::env::set_var("HOME", "/Users/me");
        assert_eq!(expand_home("~"), PathBuf::from("/Users/me"));
        assert_eq!(expand_home("~/Movies"), PathBuf::from("/Users/me/Movies"));
        assert_eq!(expand_home("~bob"), PathBuf::from("~bob"));
        assert_eq!(expand_home("/Applications"), PathBuf::from("/Applications"));
    }

    #[test]
    fn only_listed_settings_pages_open() {
        assert!(open_windows_settings("file:///C:/Windows/System32/cmd.exe".into()).is_err());
        assert!(open_windows_settings("ms-settings:privacy-webcam".into()).is_err());
        assert!(
            open_windows_settings("file:///Applications/Utilities/Terminal.app".into()).is_err()
        );
        // Every page listed is one of System Settings'.
        assert!(MAC_SETTINGS_PAGES
            .iter()
            .all(|p| p.starts_with("x-apple.systempreferences:com.apple.")));
    }

    /// What macOS wants before the app may control System Events and Finder: the entitlement in
    /// its signature (the hardened runtime, Tauri's default, is on), and the words it shows.
    #[test]
    fn the_mac_app_may_ask_to_control_another() {
        let conf: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.macos.conf.json")).unwrap();
        let mac = &conf["bundle"]["macOS"];
        assert_eq!(mac["entitlements"], "Entitlements.plist");
        assert_ne!(mac["hardenedRuntime"], false);
        let entitlements = include_str!("../Entitlements.plist");
        let (_, after) = entitlements
            .split_once("<key>com.apple.security.automation.apple-events</key>")
            .expect("the Apple events entitlement");
        assert!(after.trim_start().starts_with("<true/>"));
        assert!(include_str!("../Info.plist").contains("<key>NSAppleEventsUsageDescription</key>"));
    }
}
