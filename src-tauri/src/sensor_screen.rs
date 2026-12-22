//! The sensor screen (3.5, `clokrix_core::sensor_screen`): one frameless window that fills the
//! display the owner chose, loading the app's page with `#sensor-screen`. It gets the readings as
//! the desktop widgets do (`widget-sensors`), also while the main window sits in the tray, and is
//! kept in `sensor-screen.json`. Unplugging its display closes it, and plugging the display in
//! again brings it back.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use clokrix_core::sensor_screen::{find, Connected, Display, SensorScreen};
use clokrix_core::{files, lock};
use serde::Serialize;
use tauri::{
    AppHandle, Emitter, Manager, Monitor, PhysicalPosition, PhysicalSize, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder, Window, WindowEvent,
};

use crate::engine::Engine;

const LABEL: &str = "sensor-screen";
const TITLE: &str = "Clokrix sensor screen";
/// Carries the [`View`] after any change.
const CHANGED_EVENT: &str = "sensor-screen-changed";
/// How often its display is looked for, while it is on.
const LOOK_EVERY: Duration = Duration::from_secs(5);

pub struct ScreenStore {
    path: Option<PathBuf>,
    current: Mutex<SensorScreen>,
    /// The thread that looks for its display runs.
    watched: AtomicBool,
}

/// What the page is told.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct View {
    pub screen: SensorScreen,
    pub displays: Vec<Connected>,
    /// Its display is connected: with `on`, it shows.
    pub connected: bool,
}

impl ScreenStore {
    pub fn load(app: &AppHandle) -> Self {
        let path = app
            .path()
            .app_config_dir()
            .ok()
            .map(|d| d.join("sensor-screen.json"));
        let current = path
            .as_deref()
            .and_then(|p| match files::read_json::<SensorScreen>(p, |_| Ok(())) {
                Ok(s) => s,
                Err(e) => {
                    log::warn!("sensor screen: {}: {e}", p.display());
                    None
                }
            })
            .unwrap_or_default()
            .tidy();
        Self {
            path,
            current: Mutex::new(current),
            watched: AtomicBool::new(false),
        }
    }

    fn get(&self) -> SensorScreen {
        lock(&self.current).clone()
    }

    fn set(&self, s: SensorScreen) -> Result<(), String> {
        if let Some(path) = &self.path {
            files::write_json(path, &s).map_err(|e| format!("{}: {e}", path.display()))?;
        }
        *lock(&self.current) = s;
        Ok(())
    }
}

/// It is on, and Pro is: the readings are sent to it.
pub fn active(app: &AppHandle) -> bool {
    app.try_state::<ScreenStore>()
        .is_some_and(|s| lock(&s.current).on)
        && crate::edition::full(app)
}

/// The displays connected now, each with its monitor.
fn displays(app: &AppHandle) -> Vec<(Connected, Monitor)> {
    let main = app.primary_monitor().ok().flatten();
    app.available_monitors()
        .unwrap_or_default()
        .into_iter()
        .map(|m| {
            let c = Connected {
                display: Display {
                    name: m.name().cloned().unwrap_or_default(),
                    width: m.size().width,
                    height: m.size().height,
                },
                main: main.as_ref().is_some_and(|p| p.position() == m.position()),
            };
            (c, m)
        })
        .collect()
}

fn view(app: &AppHandle) -> Result<View, String> {
    let screen = app
        .try_state::<ScreenStore>()
        .ok_or("the sensor screen is not loaded")?
        .get();
    let displays: Vec<Connected> = displays(app).into_iter().map(|(c, _)| c).collect();
    let connected = screen
        .display
        .as_ref()
        .is_some_and(|d| find(d, &displays).is_some());
    Ok(View {
        screen,
        displays,
        connected,
    })
}

/// Opens, moves or closes its window to match what is kept. Queued to the event loop from a thread
/// of its own, for the reason `widgets::sync` gives.
pub fn sync(app: &AppHandle) {
    if let Some(engine) = app.try_state::<Engine>() {
        engine.set_widgets(crate::widgets::fed(app));
    }
    let handle = app.clone();
    let queued = std::thread::Builder::new()
        .name("clokrix-sensor-screen".into())
        .spawn(move || {
            let app = handle.clone();
            if let Err(e) = handle.run_on_main_thread(move || apply(&app)) {
                log::warn!("sensor screen: {e}");
            }
            watch(&handle);
        });
    if let Err(e) = queued {
        log::warn!("sensor screen: {e}");
    }
}

/// Looks for its display while it is on, so it goes and comes back with it. One at a time: the
/// thread that asked last goes on, or leaves it to the one already there.
fn watch(app: &AppHandle) {
    let Some(store) = app.try_state::<ScreenStore>() else {
        return;
    };
    // Asked again after leaving: it may have been turned on just then.
    while active(app) && !store.watched.swap(true, Ordering::SeqCst) {
        while active(app) {
            std::thread::sleep(LOOK_EVERY);
            let handle = app.clone();
            if app.run_on_main_thread(move || apply(&handle)).is_err() {
                return;
            }
        }
        store.watched.store(false, Ordering::SeqCst);
    }
}

/// Runs on the main thread, from the event loop.
fn apply(app: &AppHandle) {
    let Some(store) = app.try_state::<ScreenStore>() else {
        return;
    };
    let cfg = store.get();
    let at = cfg.display.as_ref().filter(|_| active(app)).and_then(|d| {
        let all = displays(app);
        let now: Vec<Connected> = all.iter().map(|(c, _)| c.clone()).collect();
        find(d, &now).map(|i| all[i].1.clone())
    });
    let there = app.get_webview_window(LABEL);
    match (at, there) {
        (None, Some(w)) => {
            log::info!("sensor screen: closed");
            let _ = w.destroy();
            tell(app);
        }
        (None, None) => {}
        (Some(m), Some(w)) => put(&w, &m, cfg.on_top),
        (Some(m), None) => match open(app, &m, cfg.on_top) {
            Ok(w) => {
                put(&w, &m, cfg.on_top);
                // Built unfocused, so it takes no focus (`widgets::open_or_update`).
                let _ = w.show();
                log::info!("sensor screen: {} × {}", m.size().width, m.size().height);
                tell(app);
            }
            Err(e) => log::warn!("sensor screen: {e}"),
        },
    }
}

fn open(app: &AppHandle, m: &Monitor, on_top: bool) -> tauri::Result<WebviewWindow> {
    let k = m.scale_factor();
    WebviewWindowBuilder::new(
        app,
        LABEL,
        WebviewUrl::App("index.html#sensor-screen".into()),
    )
    .title(TITLE)
    .additional_browser_args(crate::overlay::WEBVIEW_ARGS)
    .decorations(false)
    .shadow(false)
    .resizable(false)
    .maximizable(false)
    .minimizable(false)
    .skip_taskbar(true)
    .always_on_top(on_top)
    .focused(false)
    .background_color(tauri::window::Color(0, 0, 0, 255))
    .position(f64::from(m.position().x) / k, f64::from(m.position().y) / k)
    .inner_size(
        f64::from(m.size().width) / k,
        f64::from(m.size().height) / k,
    )
    .visible(false)
    .build()
}

/// Over the whole of its display, in that display's own pixels: moved first, as its size there
/// follows that display's scale.
fn put(w: &WebviewWindow, m: &Monitor, on_top: bool) {
    let (at, size) = (*m.position(), *m.size());
    if w.outer_position().ok() != Some(at) {
        let _ = w.set_position(PhysicalPosition::new(at.x, at.y));
    }
    if w.outer_size().ok() != Some(size) {
        let _ = w.set_size(PhysicalSize::new(size.width, size.height));
    }
    // tao changes nothing when the flag is as it was.
    let _ = w.set_always_on_top(on_top);
}

fn tell(app: &AppHandle) {
    if let Ok(v) = view(app) {
        if let Err(e) = app.emit(CHANGED_EVENT, v) {
            log::debug!("emit {CHANGED_EVENT}: {e}");
        }
    }
}

fn store_and_sync(app: &AppHandle, next: SensorScreen) -> Result<View, String> {
    app.try_state::<ScreenStore>()
        .ok_or("the sensor screen is not loaded")?
        .set(next.tidy())?;
    sync(app);
    let v = view(app)?;
    if let Err(e) = app.emit(CHANGED_EVENT, &v) {
        log::debug!("emit {CHANGED_EVENT}: {e}");
    }
    Ok(v)
}

/// Alt+F4 on it turns it off, rather than leave it on with no window.
pub fn on_window_event(window: &Window, event: &WindowEvent) {
    if window.label() != LABEL {
        return;
    }
    if let WindowEvent::CloseRequested { api, .. } = event {
        api.prevent_close();
        let app = window.app_handle().clone();
        std::thread::spawn(move || off(&app));
    }
}

fn off(app: &AppHandle) {
    let Some(store) = app.try_state::<ScreenStore>() else {
        return;
    };
    let mut s = store.get();
    s.on = false;
    if let Err(e) = store_and_sync(app, s) {
        log::warn!("sensor screen: {e}");
    }
}

#[tauri::command]
pub async fn get_sensor_screen(app: AppHandle) -> Result<View, String> {
    view(&app)
}

/// Saves it (from the Widgets page) and gives it back as stored. Async, so it runs off the main
/// thread (see [`sync`]).
#[tauri::command]
pub async fn set_sensor_screen(app: AppHandle, screen: SensorScreen) -> Result<View, String> {
    store_and_sync(&app, screen)
}

/// Esc or a double click on it.
#[tauri::command]
pub async fn close_sensor_screen(app: AppHandle) {
    off(&app);
}
