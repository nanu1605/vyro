//! On-demand commands (spec §4.1). Anything that may wait on the sensor service, SQLite or
//! the inventory is `async` and runs on a blocking thread, never on the main thread.

use std::sync::Arc;

use clokrix_core::alerts::{AlertFired, AlertRule};
use clokrix_core::devices::{Control, Devices, LinkState};
use clokrix_core::engine::{BackendStatus, EngineApi};
use clokrix_core::health::HealthEvent;
use clokrix_core::info::{
    DisplayInfo, DriveInfo, HardwareId, HealthReport, NetAdapterInfo, PawnIoStatus, SystemInfo,
};
use clokrix_core::snapshot::AppSnapshot;
use clokrix_core::{unix_now, HistoryRange, HistorySeries, SensorSnapshot, SensorTree};
use tauri::State;

use crate::engine::Engine;

/// Runs `f` against the engine on a blocking thread.
async fn with_engine<T: Send + 'static>(
    engine: &Engine,
    f: impl FnOnce(&dyn EngineApi) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let api = Arc::clone(&engine.api);
    tauri::async_runtime::spawn_blocking(move || f(api.as_ref()))
        .await
        .map_err(|e| e.to_string())?
}

/// Latest snapshot, so a freshly loaded UI need not wait for the next tick.
#[tauri::command]
pub fn get_latest(engine: State<'_, Engine>) -> Option<SensorSnapshot> {
    engine.api.latest()
}

/// The UI reports visibility so the engine can poll slower while hidden.
#[tauri::command]
pub fn set_ui_visible(engine: State<'_, Engine>, visible: bool) {
    engine.set_visible(visible);
}

/// Where sensor data comes from (the service, or this app without it).
#[tauri::command]
pub fn get_backend_status(engine: State<'_, Engine>) -> BackendStatus {
    engine.status()
}

#[tauri::command]
pub async fn query_history(
    engine: State<'_, Engine>,
    metric: String,
    range: HistoryRange,
) -> Result<HistorySeries, String> {
    with_engine(&engine, move |e| e.query_history(&metric, range)).await
}

#[tauri::command]
pub async fn get_sensor_tree(engine: State<'_, Engine>) -> Result<SensorTree, String> {
    with_engine(&engine, |e| e.sensor_tree()).await
}

/// Restarts min / max / avg for every sensor (Sensor Explorer "Reset").
#[tauri::command]
pub async fn reset_sensor_stats(engine: State<'_, Engine>) -> Result<(), String> {
    with_engine(&engine, |e| e.reset_stats()).await
}

#[tauri::command]
pub fn get_app_metrics(engine: State<'_, Engine>) -> AppSnapshot {
    engine.api.latest().map(|s| s.app).unwrap_or_default()
}

/// Static inventory; waits for the startup collection if it is still running. BitLocker
/// needs administrator rights, so the engine (the service) supplies it.
#[tauri::command]
pub async fn get_system_info(engine: State<'_, Engine>) -> Result<SystemInfo, String> {
    let inventory = Arc::clone(&engine.inventory);
    let api = Arc::clone(&engine.api);
    tauri::async_runtime::spawn_blocking(move || {
        let mut info = inventory.system();
        if info.security.bitlocker_system_drive.is_none() {
            info.security.bitlocker_system_drive = api.bitlocker_system_drive().ok().flatten();
        }
        info
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_hardware_id(engine: State<'_, Engine>) -> Result<HardwareId, String> {
    let inventory = Arc::clone(&engine.inventory);
    tauri::async_runtime::spawn_blocking(move || inventory.hardware().clone())
        .await
        .map_err(|e| e.to_string())
}

/// Collected fresh on every call (cheap apart from DDC/CI), so the panel is current when
/// opened and after each `displays-changed` event.
#[tauri::command]
pub async fn get_displays() -> Result<Vec<DisplayInfo>, String> {
    tauri::async_runtime::spawn_blocking(collect_displays)
        .await
        .map_err(|e| e.to_string())
}

#[cfg(windows)]
pub(crate) fn collect_displays() -> Vec<DisplayInfo> {
    if std::env::var_os("CLOKRIX_SIM").is_some_and(|v| v == "1") {
        return clokrix_core::display::sample();
    }
    clokrix_core::display::collect()
}

/// A Mac's own displays (3.1.2; until then the preview's made-up ones showed here).
#[cfg(target_os = "macos")]
pub(crate) fn collect_displays() -> Vec<DisplayInfo> {
    clokrix_core::mac::lists::displays(&display_names())
}

/// The app, for what AppKit answers only on the main thread.
#[cfg(target_os = "macos")]
pub(crate) static MAIN: std::sync::OnceLock<tauri::AppHandle> = std::sync::OnceLock::new();

/// The displays' names from AppKit: here when on the main thread, else asked of it (briefly:
/// a busy main thread leaves the names out rather than holding the list up).
#[cfg(target_os = "macos")]
fn display_names() -> Vec<(u32, String)> {
    use clokrix_core::mac::lists::display_names_here;
    if let Some(names) = display_names_here() {
        return names;
    }
    let Some(app) = MAIN.get() else {
        return Vec::new();
    };
    let (tx, rx) = std::sync::mpsc::channel();
    if app
        .run_on_main_thread(move || {
            let _ = tx.send(display_names_here());
        })
        .is_err()
    {
        return Vec::new();
    }
    rx.recv_timeout(std::time::Duration::from_secs(2))
        .ok()
        .flatten()
        .unwrap_or_default()
}

#[cfg(not(any(windows, target_os = "macos")))]
pub(crate) fn collect_displays() -> Vec<DisplayInfo> {
    clokrix_core::display::sample()
}

/// Peripherals, wireless battery and sound devices (P22), read fresh on every call: when the
/// Devices tab opens, once a minute while it shows and after Connect or Disconnect (after a
/// hot-plug change the background reader's list comes instead). Its low batteries also feed the
/// Dashboard's notice (1.4.1).
#[tauri::command]
pub async fn get_devices(app: tauri::AppHandle) -> Result<Devices, String> {
    let devices = tauri::async_runtime::spawn_blocking(collect_devices)
        .await
        .map_err(|e| e.to_string())?;
    crate::device_watch::store(&app, &devices);
    Ok(devices)
}

#[cfg(windows)]
pub(crate) fn collect_devices() -> Devices {
    if std::env::var_os("CLOKRIX_SIM").is_some_and(|v| v == "1") {
        return clokrix_core::devices::sample();
    }
    clokrix_core::devices::collect()
}

/// A Mac lists no peripherals yet (3.1.2: none made up either); Devices says what shows there.
#[cfg(target_os = "macos")]
pub(crate) fn collect_devices() -> Devices {
    Devices::default()
}

#[cfg(not(any(windows, target_os = "macos")))]
pub(crate) fn collect_devices() -> Devices {
    clokrix_core::devices::sample()
}

/// Connects or disconnects a paired Bluetooth device (1.3), by the id and control the device
/// list gave it. An audio device goes through its audio connection here, as Windows Settings
/// does; Connect for any other device asks Windows to reach it; Disconnect for any other device
/// goes to the engine (the service), which drops its link at the radio. Once asked, it waits
/// for Windows to show the change (1.4.1) and answers with the connection it saw.
#[tauri::command]
pub async fn set_device_connected(
    engine: State<'_, Engine>,
    id: String,
    control: Control,
    connect: bool,
) -> Result<LinkState, String> {
    with_engine(&engine, move |e| device_action(e, &id, control, connect)).await
}

/// Connect or Disconnect, then the connection Windows shows (the window's and a phone's).
pub(crate) fn device_action(
    engine: &dyn EngineApi,
    id: &str,
    control: Control,
    connect: bool,
) -> Result<LinkState, String> {
    if control == Control::Link && !connect {
        engine.bluetooth_disconnect(id)?;
    } else {
        device_control(id, control, connect)?;
    }
    Ok(device_settle(id, connect))
}

#[cfg(windows)]
fn simulated() -> bool {
    std::env::var_os("CLOKRIX_SIM").is_some_and(|v| v == "1")
}

#[cfg(windows)]
fn device_control(id: &str, control: Control, connect: bool) -> Result<(), String> {
    if simulated() {
        return Ok(());
    }
    match control {
        Control::Audio => clokrix_core::devices::audio_connection(id, connect),
        Control::Link => clokrix_core::devices::reach(id),
    }
}

#[cfg(not(windows))]
fn device_control(_id: &str, _control: Control, _connect: bool) -> Result<(), String> {
    Ok(())
}

/// The connection Windows shows once the change has had time to happen; the sample changes
/// as asked.
fn device_settle(id: &str, connect: bool) -> LinkState {
    #[cfg(windows)]
    if !simulated() {
        return clokrix_core::devices::settle(id, connect);
    }
    let _ = id;
    if connect {
        LinkState::Connected
    } else {
        LinkState::NotConnected
    }
}

/// Ends a process from the Processes view (1.5), if it is still the one named; Windows' own
/// and Clokrix's are never ended.
#[tauri::command]
pub async fn end_process(pid: u32, name: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || clokrix_core::actions::process::end(pid, &name))
        .await
        .map_err(|e| e.to_string())?
}

/// Drives with full health data, read fresh by the engine (SMART needs the service or
/// administrator rights). Live rates and temperature arrive in the `sensors` event.
#[tauri::command]
pub async fn get_drives(engine: State<'_, Engine>) -> Result<Vec<DriveInfo>, String> {
    with_engine(&engine, |e| e.drives()).await
}

/// Adapters with addresses and Wi-Fi details, read fresh. Rates and ping arrive in `sensors`.
#[tauri::command]
pub async fn get_network() -> Result<Vec<NetAdapterInfo>, String> {
    tauri::async_runtime::spawn_blocking(collect_network)
        .await
        .map_err(|e| e.to_string())
}

#[cfg(windows)]
pub(crate) fn collect_network() -> Vec<NetAdapterInfo> {
    if std::env::var_os("CLOKRIX_SIM").is_some_and(|v| v == "1") {
        return clokrix_core::network::sample();
    }
    clokrix_core::network::collect()
}

/// A Mac's own adapters (3.1.2).
#[cfg(target_os = "macos")]
pub(crate) fn collect_network() -> Vec<NetAdapterInfo> {
    clokrix_core::mac::lists::network()
}

#[cfg(not(any(windows, target_os = "macos")))]
pub(crate) fn collect_network() -> Vec<NetAdapterInfo> {
    clokrix_core::network::sample()
}

/// Changes the ping target (IPv4 address or host name).
#[tauri::command]
pub async fn set_ping_host(engine: State<'_, Engine>, host: String) -> Result<(), String> {
    with_engine(&engine, move |e| e.set_ping_host(&host)).await
}

/// System Health as of the latest tick.
#[tauri::command]
pub fn get_health(engine: State<'_, Engine>) -> HealthReport {
    engine.api.latest().map(|s| s.health).unwrap_or_default()
}

#[tauri::command]
pub async fn get_alert_rules(engine: State<'_, Engine>) -> Result<Vec<AlertRule>, String> {
    with_engine(&engine, |e| e.alert_rules()).await
}

/// Replaces the alert rules (validated, then saved to `alerts.json`).
#[tauri::command]
pub async fn set_alert_rules(
    engine: State<'_, Engine>,
    rules: Vec<AlertRule>,
) -> Result<(), String> {
    with_engine(&engine, move |e| e.set_alert_rules(rules)).await
}

/// Fired alerts, oldest first.
#[tauri::command]
pub async fn get_alert_log(engine: State<'_, Engine>) -> Result<Vec<AlertFired>, String> {
    with_engine(&engine, |e| e.alert_log()).await
}

/// A sensor's usual reading now, for "above usual" alert conditions (`None` until there is
/// about a day of history).
#[tauri::command]
pub async fn get_alert_usual(
    engine: State<'_, Engine>,
    sensor: String,
) -> Result<Option<f64>, String> {
    with_engine(&engine, move |e| e.alert_usual(&sensor)).await
}

/// Sends a sample notification so the user can check Windows lets Clokrix notify.
#[tauri::command]
pub fn test_alert(app: tauri::AppHandle, sound: bool) {
    crate::engine::show_notification(
        &app,
        &AlertFired::new(
            unix_now(),
            "test",
            "Clokrix test alert".into(),
            "Alerts will look like this.".into(),
            sound,
        ),
        true,
    );
}

/// Recent health changes (thermal limits, throttling, stopped fans…), oldest first.
#[tauri::command]
pub async fn get_health_events(engine: State<'_, Engine>) -> Result<Vec<HealthEvent>, String> {
    with_engine(&engine, |e| e.health_events()).await
}

/// The intelligence engine's findings and vital signs (P16).
#[tauri::command]
pub async fn get_insights(
    engine: State<'_, Engine>,
) -> Result<clokrix_core::intel::Insights, String> {
    with_engine(&engine, |e| e.insights()).await
}

/// The Performance Score now with its inputs, and the daily scores of the past year (P17).
#[tauri::command]
pub async fn get_performance_score(
    engine: State<'_, Engine>,
) -> Result<clokrix_core::score::ScoreReport, String> {
    with_engine(&engine, |e| e.performance_score()).await
}

/// Whether the engine can use PawnIO (low-level sensors: CPU temperature and power, board
/// fans).
#[tauri::command]
pub async fn get_pawnio_status(engine: State<'_, Engine>) -> Result<PawnIoStatus, String> {
    with_engine(&engine, |e| e.pawnio_status()).await
}

#[tauri::command]
pub fn get_settings(store: State<'_, crate::tray::SettingsStore>) -> crate::tray::Settings {
    store.get()
}

#[tauri::command]
pub fn set_settings(app: tauri::AppHandle, settings: crate::tray::Settings) -> Result<(), String> {
    crate::tray::apply(&app, settings)
}

/// The profile presets (the chosen one is in the settings).
#[tauri::command]
pub fn get_profiles() -> Vec<clokrix_core::profiles::ProfileSpec> {
    clokrix_core::profiles::Profile::ALL
        .iter()
        .map(|p| p.spec())
        .collect()
}

/// Whether Clokrix starts (in the tray) at sign-in.
#[tauri::command]
pub async fn get_autostart() -> bool {
    #[cfg(any(windows, target_os = "macos"))]
    return tauri::async_runtime::spawn_blocking(clokrix_core::autostart::is_enabled)
        .await
        .unwrap_or(false);
    #[cfg(not(any(windows, target_os = "macos")))]
    false
}

#[tauri::command]
pub async fn set_autostart(enabled: bool) -> Result<(), String> {
    // Windows' Run entry, or a Mac's login agent (3.1).
    #[cfg(any(windows, target_os = "macos"))]
    return tauri::async_runtime::spawn_blocking(move || {
        if enabled {
            clokrix_core::autostart::enable()
        } else {
            clokrix_core::autostart::disable()
        }
    })
    .await
    .map_err(|e| e.to_string())?;
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let _ = enabled;
        Err("Start with Windows is only available on Windows".into())
    }
}

/// Fan control (P12): capability, configuration and each header's state.
#[tauri::command]
pub async fn get_fan_status(
    engine: State<'_, Engine>,
) -> Result<clokrix_core::fan::FanStatus, String> {
    with_engine(&engine, |e| e.fan_status()).await
}

#[tauri::command]
pub async fn set_fan_config(
    engine: State<'_, Engine>,
    config: clokrix_core::fan::FanConfig,
) -> Result<(), String> {
    with_engine(&engine, move |e| e.set_fan_config(config)).await
}

/// Turns fan control off and hands every header back to the BIOS.
#[tauri::command]
pub async fn restore_fans(engine: State<'_, Engine>) -> Result<(), String> {
    with_engine(&engine, |e| e.restore_fans()).await
}

/// The fan control log, newest last.
#[tauri::command]
pub async fn get_fan_events(
    engine: State<'_, Engine>,
) -> Result<Vec<clokrix_core::fan::FanEvent>, String> {
    with_engine(&engine, |e| e.fan_events()).await
}
