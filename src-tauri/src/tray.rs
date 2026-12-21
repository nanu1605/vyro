//! Tray icon, settings and "keep running in the tray": closing the window hides it, so
//! monitoring and alerts continue until Quit. Settings are saved in `settings.json` (app config
//! folder); the tray menu also switches profiles.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use clokrix_core::alerts::AlertFired;
use clokrix_core::fan::FanBrief;
use clokrix_core::gaming::auto::GameAutomation;
use clokrix_core::gpu_tune::TuneBrief;
use clokrix_core::profiles::Profile;
use clokrix_core::units::TempUnit;
use clokrix_core::{files, lock, unix_now};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::menu::{CheckMenuItem, IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Window, WindowEvent, Wry};

use crate::engine::{notify, Engine};
use crate::look::{Accent, AccentFrom, GlassKind, MyPc, OpenOn, Theme};
use crate::overlay::OverlaySettings;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// Closing the window keeps Clokrix running in the tray (alerts keep working).
    pub close_to_tray: bool,
    /// How temperatures are shown (the engine always works in °C).
    pub temperature_unit: TempUnit,
    /// Sensor ids left out of the Sensors and History views.
    pub hidden_sensors: Vec<String>,
    /// Poll rate, notifications, animation and dashboard density.
    pub profile: Profile,
    /// Measure frame rates of fullscreen games (PresentMon).
    pub game_capture: bool,
    /// The companion overlay over the captured game.
    pub overlay: OverlaySettings,
    /// Look for a new release daily (release builds only).
    pub check_updates: bool,
    /// The weekly report (3.0): a notification and a phone push on Monday mornings.
    pub weekly_report: bool,
    /// Automatic game profiles and each saved game's own settings.
    pub games: GameAutomation,
    /// Colours (P25; Dark, Light or Auto from 3.0). `accent` is the colour picked, and the
    /// fallback when `accent_from` is Windows' accent or the window behind (3.0).
    pub theme: Theme,
    pub accent: Accent,
    pub accent_from: AccentFrom,
    /// Which tab the window opens on.
    pub open_on: OpenOn,
    /// The glass (3.0, always on; 2.5's switch is gone, and a file's `glass` is ignored): frosted
    /// or clear behind a see-through window, and how see-through its background is, in %.
    pub glass_kind: GlassKind,
    #[serde(deserialize_with = "crate::look::transparency")]
    pub background_transparency: u8,
    /// My PC (P23).
    #[serde(deserialize_with = "crate::look::lenient")]
    pub my_pc: MyPc,
}

/// Emitted with the new [`Settings`] after any change (window or tray menu).
pub const SETTINGS_EVENT: &str = "settings-changed";

impl Default for Settings {
    fn default() -> Self {
        Self {
            close_to_tray: true,
            temperature_unit: TempUnit::C,
            hidden_sensors: Vec::new(),
            profile: Profile::Desktop,
            game_capture: true,
            overlay: OverlaySettings::default(),
            check_updates: true,
            weekly_report: true,
            games: GameAutomation::default(),
            theme: Theme::default(),
            accent: Accent::default(),
            accent_from: AccentFrom::default(),
            open_on: OpenOn::default(),
            glass_kind: GlassKind::default(),
            background_transparency: crate::look::TRANSPARENCY_DEFAULT,
            my_pc: MyPc::default(),
        }
    }
}

pub struct SettingsStore {
    path: Option<PathBuf>,
    current: Mutex<Settings>,
    /// The "still running in the tray" hint is shown once per session.
    hinted: AtomicBool,
}

/// Reads `settings.json` one setting at a time: a value this version cannot read (damaged, or
/// written by a newer Clokrix) falls back to its default and the others are kept. Returns the
/// settings and the names of those reset; an error when the text is not a settings object.
fn parse(text: &str) -> Result<(Settings, Vec<String>), String> {
    let file = match serde_json::from_str::<Value>(text) {
        Ok(Value::Object(m)) => m,
        Ok(_) => return Err("not a settings object".into()),
        Err(e) => return Err(e.to_string()),
    };
    let Value::Object(mut merged) =
        serde_json::to_value(Settings::default()).map_err(|e| e.to_string())?
    else {
        return Err("defaults are not an object".into());
    };
    let mut reset = Vec::new();
    for (key, value) in file {
        let before = merged.insert(key.clone(), value);
        if serde_json::from_value::<Settings>(Value::Object(merged.clone())).is_err() {
            match before {
                Some(v) => merged.insert(key.clone(), v),
                None => merged.remove(&key),
            };
            reset.push(key);
        }
    }
    let settings = serde_json::from_value(Value::Object(merged)).map_err(|e| e.to_string())?;
    Ok((settings, reset))
}

/// The saved settings; defaults on first run. A file that is not settings at all is set aside
/// as `settings.bad.json` (see `clokrix_core::files`), never overwritten by the next save.
fn read_settings(path: &Path) -> Settings {
    let text = match std::fs::read(path) {
        Ok(b) => String::from_utf8(b).map_err(|e| e.to_string()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Settings::default(),
        Err(e) => {
            log::warn!(
                "settings: cannot read {}: {e}; using the defaults",
                path.display()
            );
            return Settings::default();
        }
    };
    match text.and_then(|t| parse(&t)) {
        Ok((settings, reset)) => {
            if !reset.is_empty() {
                log::warn!(
                    "settings: {} could not be read and went back to the default",
                    reset.join(", ")
                );
            }
            settings
        }
        Err(e) => {
            let aside = files::set_aside(path);
            log::warn!(
                "settings: {} does not load ({e}); using the defaults{}",
                path.display(),
                aside.map_or(String::new(), |p| format!(
                    ", the file is kept as {}",
                    p.display()
                ))
            );
            Settings::default()
        }
    }
}

impl SettingsStore {
    pub fn load(app: &AppHandle) -> Self {
        let path = app
            .path()
            .app_config_dir()
            .ok()
            .map(|d| d.join("settings.json"));
        let current = path.as_deref().map(read_settings).unwrap_or_default();
        Self {
            path,
            current: Mutex::new(current),
            hinted: AtomicBool::new(false),
        }
    }

    pub fn get(&self) -> Settings {
        lock(&self.current).clone()
    }

    /// The temperature unit alone, without copying the rest (read every second).
    pub fn unit(&self) -> TempUnit {
        lock(&self.current).temperature_unit
    }

    pub fn set(&self, s: Settings) -> Result<(), String> {
        *lock(&self.current) = s.clone();
        let path = self.path.as_ref().ok_or("no config folder")?;
        files::write_json(path, &s).map_err(|e| format!("{}: {e}", path.display()))
    }
}

pub fn show_main(app: &AppHandle) {
    if let Some(engine) = app.try_state::<Engine>() {
        engine.set_visible(true);
    }
    if let Some(w) = app.get_webview_window("main") {
        // Opened from the tray: the page may go back to the Dashboard ("Open on").
        if !w.is_visible().unwrap_or(true) {
            if let Err(e) = app.emit(crate::look::OPENED_EVENT, ()) {
                log::debug!("emit {}: {e}", crate::look::OPENED_EVENT);
            }
        }
        set_webview_active(&w, true);
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Hides the window to the tray. Monitoring and alerts go on in the engine; the page gets no
/// more snapshots, and WebView2 is told to trim its memory and suspend until shown again.
pub fn hide_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.hide();
        set_webview_active(&w, false);
    }
    if let Some(engine) = app.try_state::<Engine>() {
        engine.set_visible(false);
    }
}

/// `--minimized` start: the window never showed, so park its WebView2 once the page has had
/// time to load (suspending a page mid-load fails).
pub fn park_after_start(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(5));
        let still_hidden = app.try_state::<Engine>().is_some_and(|e| !e.visible());
        if still_hidden {
            if let Some(w) = app.get_webview_window("main") {
                set_webview_active(&w, false);
            }
        }
    });
}

/// WebView2 while the window is hidden: invisible to the compositor, low memory target, and
/// suspended (no timers or rendering). Undone before the window shows. Best effort: older
/// WebView2 runtimes lack some of these calls.
#[cfg(windows)]
fn set_webview_active(window: &tauri::WebviewWindow, active: bool) {
    let result = window.with_webview(move |webview| {
        use webview2_com::Microsoft::Web::WebView2::Win32::{
            ICoreWebView2_19, ICoreWebView2_3, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
        };
        use windows_core::Interface;

        let controller = webview.controller();
        // SAFETY: COM calls on the thread that owns the WebView2 controller (with_webview runs
        // the closure there); every interface stays alive for the duration of its call.
        unsafe {
            let Ok(core) = controller.CoreWebView2() else {
                return;
            };
            let level = if active {
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
            } else {
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
            };
            if active {
                if let Ok(w3) = core.cast::<ICoreWebView2_3>() {
                    let _ = w3.Resume();
                }
                let _ = controller.SetIsVisible(true);
            } else {
                // Suspending requires an invisible WebView.
                let _ = controller.SetIsVisible(false);
            }
            if let Ok(w19) = core.cast::<ICoreWebView2_19>() {
                let _ = w19.SetMemoryUsageTargetLevel(level);
            }
            if !active {
                if let Ok(w3) = core.cast::<ICoreWebView2_3>() {
                    let done =
                        webview2_com::TrySuspendCompletedHandler::create(Box::new(|_, _| Ok(())));
                    if let Err(e) = w3.TrySuspend(&done) {
                        log::debug!("webview: suspend: {e}");
                    }
                }
            }
        }
    });
    if let Err(e) = result {
        log::debug!("webview: {e}");
    }
}

#[cfg(not(windows))]
fn set_webview_active(_window: &tauri::WebviewWindow, _active: bool) {}

/// The tray's profile items, kept to move the check mark.
pub struct ProfileItems(Vec<(Profile, CheckMenuItem<Wry>)>);
/// The tray's "Game overlay" item.
pub struct OverlayItem(CheckMenuItem<Wry>);
pub struct WidgetsItem(CheckMenuItem<Wry>);

/// Profile, Game overlay and Desktop widgets: greyed out while the PC is Free (2.5).
pub fn set_pro(app: &AppHandle, on: bool) {
    if let Some(items) = app.try_state::<ProfileItems>() {
        for (_, item) in &items.0 {
            let _ = item.set_enabled(on);
        }
    }
    if let Some(item) = app.try_state::<OverlayItem>() {
        let _ = item.0.set_enabled(on);
    }
    if let Some(item) = app.try_state::<WidgetsItem>() {
        let _ = item.0.set_enabled(on);
    }
}

/// Moves the tray's check mark for desktop widgets.
pub fn set_widgets_checked(app: &AppHandle, on: bool) {
    if let Some(item) = app.try_state::<WidgetsItem>() {
        let _ = item.0.set_checked(on);
    }
}

/// "Return fans to BIOS", enabled while Clokrix drives fans.
pub struct FanItem(MenuItem<Wry>);
/// "Return GPU to stock", enabled while the GPU runs tuned (1.6).
pub struct GpuItem(MenuItem<Wry>);
/// "Stop sharing the screen", enabled while a phone sees it (1.7).
pub struct ScreenItem(MenuItem<Wry>);

/// Shows who sees the screen in the tray menu; `None`: nobody.
pub fn set_screen_item(app: &AppHandle, phone: Option<&str>) {
    if let Some(item) = app.try_state::<ScreenItem>() {
        let _ = item.0.set_enabled(phone.is_some());
        let _ = item.0.set_text(match phone {
            Some(p) => format!("Stop sharing the screen with {p}"),
            None => "Stop sharing the screen".into(),
        });
    }
}

/// What the tray shows: fan control, GPU tuning, the remote companion (P26) and the alerts that
/// ask to be named (P18).
#[derive(Debug, Clone, PartialEq)]
pub struct TrayState {
    pub fans: FanBrief,
    pub gpu: TuneBrief,
    pub remote: bool,
    pub alerts: Vec<String>,
}

/// Shows [`TrayState`] in the tray: the tooltip says it and the menu offers the way back to
/// the BIOS and to stock. False until the tray exists (the caller tries again with the next
/// snapshot).
pub fn set_tray_state(app: &AppHandle, state: &TrayState) -> bool {
    let Some(tray) = app.tray_by_id("main") else {
        return false;
    };
    let _ = tray.set_tooltip(Some(tooltip(state)));
    if let Some(item) = app.try_state::<FanItem>() {
        let _ = item.0.set_enabled(state.fans.active);
    }
    if let Some(item) = app.try_state::<GpuItem>() {
        let _ = item.0.set_enabled(state.gpu.tuned);
    }
    true
}

/// "Clokrix · fan control on · GPU tuned · remote on · alert: Hot under load" (Windows keeps 127
/// characters).
fn tooltip(state: &TrayState) -> String {
    let TrayState {
        fans,
        gpu,
        remote,
        alerts,
    } = state;
    let mut tip = String::from(match (fans.active, fans.full_speed) {
        (true, true) => "Clokrix · fans at full speed",
        (true, false) => "Clokrix · fan control on",
        (false, _) => "Clokrix",
    });
    if gpu.tuned {
        tip.push_str(" · GPU tuned");
    } else if gpu.held {
        tip.push_str(" · GPU held at stock");
    }
    if *remote {
        tip.push_str(" · remote on");
    }
    if !alerts.is_empty() {
        tip.push_str(if alerts.len() == 1 {
            " · alert: "
        } else {
            " · alerts: "
        });
        tip.push_str(&alerts.join(", "));
    }
    if tip.chars().count() > 127 {
        tip = tip.chars().take(126).collect::<String>() + "…";
    }
    tip
}

/// Saves `settings` and applies them: the profile in force (the owner's, or a game's), the
/// tray, and the window's view (via [`SETTINGS_EVENT`]). A new profile here is the owner's
/// pick and wins over a running game's.
pub fn apply(app: &AppHandle, mut settings: Settings) -> Result<(), String> {
    for rule in &mut settings.games.rules {
        rule.exe = rule.exe.trim().to_ascii_lowercase();
    }
    settings.games.validate()?;
    let saved = match app.try_state::<SettingsStore>() {
        Some(store) => {
            if store.get().profile != settings.profile {
                crate::gaming::manual_pick(app);
            }
            store.set(settings.clone())
        }
        None => Ok(()),
    };
    crate::gaming::apply_effective(app);
    crate::look::paint(app, settings.theme, settings.glass_kind);
    crate::accent::follow(app);
    if let Some(item) = app.try_state::<OverlayItem>() {
        let _ = item.0.set_checked(settings.overlay.enabled);
    }
    if let Err(e) = app.emit(SETTINGS_EVENT, &settings) {
        log::debug!("emit {SETTINGS_EVENT}: {e}");
    }
    saved
}

/// A profile picked in the tray or the window: saved as the owner's profile and put in force,
/// also when it already was the owner's while a game's was in force.
pub fn pick_profile(app: &AppHandle, profile: Profile) -> Result<(), String> {
    let Some(store) = app.try_state::<SettingsStore>() else {
        return Ok(());
    };
    crate::gaming::manual_pick(app);
    apply(
        app,
        Settings {
            profile,
            ..store.get()
        },
    )
}

/// Moves the tray's check mark to the profile in force.
pub fn check_profile(app: &AppHandle, profile: Profile) {
    if let Some(items) = app.try_state::<ProfileItems>() {
        for (p, item) in &items.0 {
            let _ = item.set_checked(*p == profile);
        }
    }
}

pub fn build(app: &AppHandle) -> tauri::Result<()> {
    let settings = app
        .try_state::<SettingsStore>()
        .map(|s| s.get())
        .unwrap_or_default();
    let current = settings.profile;
    let mut items = Vec::new();
    for p in Profile::ALL {
        let spec = p.spec();
        let id = format!(
            "profile:{}",
            serde_json::to_string(&p)
                .unwrap_or_default()
                .trim_matches('"')
        );
        items.push((
            p,
            CheckMenuItem::with_id(app, id, spec.name, true, p == current, None::<&str>)?,
        ));
    }
    let refs: Vec<&dyn IsMenuItem<Wry>> = items
        .iter()
        .map(|(_, i)| i as &dyn IsMenuItem<Wry>)
        .collect();
    let profiles = Submenu::with_items(app, "Profile", true, &refs)?;
    app.manage(ProfileItems(items));

    let overlay = CheckMenuItem::with_id(
        app,
        "overlay",
        "Game overlay",
        true,
        settings.overlay.enabled,
        None::<&str>,
    )?;
    app.manage(OverlayItem(overlay.clone()));

    let widgets_on = app
        .try_state::<crate::widgets::WidgetStore>()
        .is_some_and(|s| s.get().shown);
    let widgets = CheckMenuItem::with_id(
        app,
        "widgets",
        "Desktop widgets",
        true,
        widgets_on,
        None::<&str>,
    )?;
    app.manage(WidgetsItem(widgets.clone()));

    let fans = MenuItem::with_id(app, "fans-bios", "Return fans to BIOS", false, None::<&str>)?;
    app.manage(FanItem(fans.clone()));
    let gpu = MenuItem::with_id(app, "gpu-stock", "Return GPU to stock", false, None::<&str>)?;
    app.manage(GpuItem(gpu.clone()));
    let screen = MenuItem::with_id(
        app,
        "screen-stop",
        "Stop sharing the screen",
        false,
        None::<&str>,
    )?;
    app.manage(ScreenItem(screen.clone()));

    let show = MenuItem::with_id(app, "show", "Show Clokrix", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Clokrix", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    // A Mac has no profiles (its Settings has none), game overlay, fan control, GPU tuning or
    // screen to share (3.1).
    let items: Vec<&dyn IsMenuItem<Wry>> = if cfg!(target_os = "macos") {
        vec![&show, &widgets, &sep, &quit]
    } else {
        vec![
            &show, &profiles, &overlay, &widgets, &fans, &gpu, &screen, &sep, &quit,
        ]
    };
    let menu = Menu::with_items(app, &items)?;
    let mut tray = TrayIconBuilder::with_id("main")
        .tooltip("Clokrix")
        .menu(&menu)
        // A click opens the window, and the other button the menu; on a Mac, as its menu bar
        // works, a click opens the menu, whose first item is the window (3.1).
        .show_menu_on_left_click(cfg!(target_os = "macos"))
        .on_menu_event(|app, e| match e.id.as_ref() {
            "show" => show_main(app),
            "quit" => app.exit(0),
            "fans-bios" => {
                if let Some(engine) = app.try_state::<Engine>() {
                    if let Err(e) = engine.api.restore_fans() {
                        log::warn!("fans: return to BIOS: {e}");
                    }
                }
            }
            "gpu-stock" => {
                crate::gpu_tune::stop(app);
                if let Some(engine) = app.try_state::<Engine>() {
                    if let Err(e) = engine.api.restore_gpu() {
                        log::warn!("gpu tuning: return to stock: {e}");
                    }
                }
            }
            "screen-stop" => crate::screen::end_all(app, "stopped on the PC"),
            "widgets" => crate::widgets::toggle_shown(app),
            "overlay" => {
                if let Some(store) = app.try_state::<SettingsStore>() {
                    let mut settings = store.get();
                    settings.overlay.enabled = !settings.overlay.enabled;
                    if let Err(e) = apply(app, settings) {
                        log::warn!("settings: {e}");
                    }
                }
            }
            id => {
                let Some(name) = id.strip_prefix("profile:") else {
                    return;
                };
                let Ok(profile) = serde_json::from_value::<Profile>(name.into()) else {
                    return;
                };
                if let Err(e) = pick_profile(app, profile) {
                    log::warn!("settings: {e}");
                }
            }
        })
        .on_tray_icon_event(|tray, e| {
            if cfg!(target_os = "macos") {
                return;
            }
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = e
            {
                show_main(tray.app_handle());
            }
        });
    // The Mac's menu bar takes a template picture, which macOS tints to suit it (3.1).
    #[cfg(target_os = "macos")]
    {
        tray = tray
            .icon(tauri::include_image!("icons/menu-bar.png"))
            .icon_as_template(true);
    }
    #[cfg(not(target_os = "macos"))]
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

/// Close button: hide to the tray instead of exiting, when the setting is on.
pub fn on_window_event(window: &Window, event: &WindowEvent) {
    // Windows' Transparency effects may have changed while the window was away (2.5), and its
    // app mode, which Auto follows (3.0).
    if matches!(
        event,
        WindowEvent::Focused(true) | WindowEvent::ThemeChanged(_)
    ) {
        if window.label() == "main" {
            crate::look::refresh(window.app_handle());
        }
        return;
    }
    let WindowEvent::CloseRequested { api, .. } = event else {
        return;
    };
    // The main window only: the overlay and the desktop widgets have their own rules.
    if window.label() != "main" {
        return;
    }
    let app = window.app_handle();
    // A benchmark never runs on unseen (P20).
    crate::bench::stop(app, "The Clokrix window was closed.");
    let Some(store) = app.try_state::<SettingsStore>() else {
        return;
    };
    if !store.get().close_to_tray {
        return;
    }
    api.prevent_close();
    hide_main(app);
    if !store.hinted.swap(true, Ordering::Relaxed) {
        notify(
            app,
            &AlertFired::new(
                unix_now(),
                "tray",
                "Clokrix is still running".into(),
                "Monitoring and alerts continue in the tray. Right-click the icon to quit.".into(),
                false,
            ),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_tooltip_names_fan_control_and_alerts() {
        let on = FanBrief {
            active: true,
            full_speed: false,
        };
        let state = |fans, gpu, remote, alerts: &[String]| TrayState {
            fans,
            gpu,
            remote,
            alerts: alerts.to_vec(),
        };
        let off = TuneBrief::default();
        assert_eq!(
            tooltip(&state(FanBrief::default(), off, false, &[])),
            "Clokrix"
        );
        assert_eq!(
            tooltip(&state(on, off, false, &["Hot under load".into()])),
            "Clokrix · fan control on · alert: Hot under load"
        );
        assert_eq!(
            tooltip(&state(FanBrief::default(), off, true, &[])),
            "Clokrix · remote on"
        );
        let tuned = TuneBrief {
            tuned: true,
            held: false,
        };
        assert_eq!(
            tooltip(&state(on, tuned, false, &[])),
            "Clokrix · fan control on · GPU tuned"
        );
        let held = TuneBrief {
            tuned: false,
            held: true,
        };
        assert_eq!(
            tooltip(&state(FanBrief::default(), held, false, &[])),
            "Clokrix · GPU held at stock"
        );
        let many: Vec<String> = (0..20).map(|i| format!("Alert number {i}")).collect();
        let tip = tooltip(&state(FanBrief::default(), off, false, &many));
        assert!(tip.starts_with("Clokrix · alerts: Alert number 0, "));
        assert_eq!(tip.chars().count(), 127);
    }

    #[test]
    fn settings_from_0_2_get_automatic_game_profiles() {
        let s: Settings =
            serde_json::from_str(r#"{"profile":"work","gameCapture":true,"checkUpdates":false}"#)
                .unwrap();
        assert_eq!(s.profile, Profile::Work);
        assert!(!s.check_updates);
        assert!(s.games.enabled);
        assert_eq!(s.games.default_profile, Some(Profile::Gaming));
        assert!(s.games.rules.is_empty());
    }

    /// 3.0: the glass is always on. A file that turned 2.5's Glass effects off reads like any
    /// other, with Frosted glass at the default transparency, and its theme as the nearest.
    #[test]
    fn settings_before_3_0_get_the_glass() {
        let (s, reset) = parse(r#"{"profile":"gaming","theme":"daylight","glass":false}"#).unwrap();
        assert!(reset.is_empty(), "{reset:?}");
        assert_eq!(s.theme, Theme::Light);
        assert_eq!(s.glass_kind, GlassKind::Frosted);
        assert_eq!(s.background_transparency, 50);
        assert_eq!(s.accent_from, AccentFrom::Pick);
        let json = serde_json::to_string(&Settings::default()).unwrap();
        assert!(!json.contains(r#""glass":"#), "{json}");
        assert!(json.contains(r#""glassKind":"frosted""#), "{json}");
        assert!(json.contains(r#""backgroundTransparency":50"#), "{json}");
        let (s, reset) =
            parse(r#"{"glassKind":"clear","backgroundTransparency":95,"accentFrom":"behind"}"#)
                .unwrap();
        assert!(reset.is_empty(), "{reset:?}");
        assert_eq!(s.glass_kind, GlassKind::Clear);
        assert_eq!(s.background_transparency, 80);
        assert_eq!(s.accent_from, AccentFrom::Behind);
    }

    #[test]
    fn settings_from_0_3_open_on_the_dashboard_in_dark() {
        let s: Settings =
            serde_json::from_str(r#"{"profile":"gaming","temperatureUnit":"f"}"#).unwrap();
        assert_eq!(s.profile, Profile::Gaming);
        assert_eq!(s.theme, Theme::Dark);
        assert_eq!(s.accent, Accent::Theme);
        assert_eq!(s.open_on, OpenOn::Dashboard);
        // A theme from a newer version keeps the rest of the file.
        let s: Settings = serde_json::from_str(
            r#"{"profile":"work","theme":"aurora","accent":"blue","openOn":"last"}"#,
        )
        .unwrap();
        assert_eq!(s.profile, Profile::Work);
        assert_eq!(s.theme, Theme::Dark);
        assert_eq!(s.accent, Accent::Blue);
        assert_eq!(s.open_on, OpenOn::Last);
        // 1.3: a custom accent is kept, and written back as it was read.
        let s: Settings = serde_json::from_str(r##"{"accent":"#1A237E"}"##).unwrap();
        assert_eq!(s.accent, Accent::Custom("#1a237e".into()));
        let back = serde_json::to_value(&s).unwrap();
        assert_eq!(back["accent"], "#1a237e");
    }

    fn release(version: &str) -> Settings {
        let text = match version {
            "0.1.4" => {
                include_str!("../../crates/clokrix-core/tests/fixtures/v0.1.4/config/settings.json")
            }
            "0.2.0" => {
                include_str!("../../crates/clokrix-core/tests/fixtures/v0.2.0/config/settings.json")
            }
            _ => {
                include_str!("../../crates/clokrix-core/tests/fixtures/v0.3.0/config/settings.json")
            }
        };
        let (s, reset) = parse(text).unwrap();
        assert!(reset.is_empty(), "{version}: {reset:?}");
        s
    }

    #[test]
    fn every_release_s_settings_carry_over() {
        // Written by 0.1.4 and 0.2.0 themselves (crates/clokrix-core/tests/fixtures/gen).
        for version in ["0.1.4", "0.2.0"] {
            let s = release(version);
            assert!(!s.close_to_tray);
            assert_eq!(s.temperature_unit, TempUnit::F);
            assert_eq!(s.hidden_sensors, ["fan.4", "cpu.voltage.soc"]);
            assert_eq!(s.profile, Profile::Gaming);
            assert!(!s.game_capture);
            assert!(!s.check_updates);
            assert!(s.overlay.enabled);
            assert_eq!(s.overlay.corner, crate::overlay::Corner::BottomRight);
            // "Not detailed" became the Minimal mode in 0.3.
            assert_eq!(
                s.overlay.mode,
                clokrix_core::gaming::overlay::OverlayMode::Minimal
            );
            assert_eq!(s.games, GameAutomation::default());
            assert_eq!(s.theme, Theme::Dark);
            assert_eq!(s.open_on, OpenOn::Dashboard);
        }
        let s = release("0.3.0");
        assert_eq!(s.profile, Profile::Gaming);
        assert_eq!(s.temperature_unit, TempUnit::F);
        assert_eq!(
            s.overlay.mode,
            clokrix_core::gaming::overlay::OverlayMode::Full
        );
        assert_eq!(s.overlay.corner, crate::overlay::Corner::TopRight);
        assert_eq!((s.overlay.offset_x, s.overlay.offset_y), (24, 40));
        assert_eq!((s.overlay.scale, s.overlay.opacity), (125, 60));
        assert_eq!(s.overlay.metrics.len(), 3);
        assert!(!s.overlay.graph && s.overlay.compact);
        assert_eq!(s.overlay.update_ms, 500);
        assert_eq!(s.overlay.accent, crate::overlay::Accent::Cyan);
        assert_eq!(s.games.default_profile, Some(Profile::Benchmark));
        assert!(s.games.enabled && s.games.load_trigger);
        assert_eq!(s.games.rules.len(), 2);
        let cp = &s.games.rules[0];
        assert_eq!(cp.exe, "cyberpunk2077.exe");
        assert_eq!(cp.profile, Some(Profile::Gaming));
        assert_eq!(cp.fans, Some(Profile::Silent));
        assert_eq!(cp.poll_ms, Some(500));
        assert!(s.games.rules[1].ignore);
    }

    #[test]
    fn one_bad_setting_resets_only_itself() {
        let (s, reset) = parse(
            r#"{"profile":"work","temperatureUnit":"kelvin","closeToTray":false,"future":1}"#,
        )
        .unwrap();
        assert_eq!(s.profile, Profile::Work);
        assert!(!s.close_to_tray);
        assert_eq!(s.temperature_unit, TempUnit::C);
        assert_eq!(reset, ["temperatureUnit"]);
        assert!(parse("{\"profile\":").is_err());
        assert!(parse("[]").is_err());
        assert_eq!(parse("{}").unwrap(), (Settings::default(), Vec::new()));
    }

    #[test]
    fn a_damaged_settings_file_is_set_aside_and_saves_are_whole() {
        let dir = std::env::temp_dir().join(format!("clokrix-settings-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("settings.json");
        assert_eq!(read_settings(&path), Settings::default());
        std::fs::write(&path, b"{\"profile\":\"work\",\"clo").unwrap();
        assert_eq!(read_settings(&path), Settings::default());
        assert!(!path.exists());
        assert!(dir.join("settings.bad.json").exists());

        let store = SettingsStore {
            path: Some(path.clone()),
            current: Mutex::new(Settings::default()),
            hinted: AtomicBool::new(false),
        };
        let s = Settings {
            profile: Profile::Silent,
            ..Settings::default()
        };
        store.set(s.clone()).unwrap();
        assert_eq!(read_settings(&path), s);
        assert!(!dir.join("settings.json.tmp").exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_damaged_my_pc_section_keeps_the_rest() {
        let s: Settings = serde_json::from_str(r#"{"profile":"work"}"#).unwrap();
        assert!(s.my_pc.three_d);
        let s: Settings =
            serde_json::from_str(r#"{"profile":"work","myPc":{"threeD":"yes","gpuShapes":7}}"#)
                .unwrap();
        assert_eq!(s.profile, Profile::Work);
        assert_eq!(s.my_pc, MyPc::default());
        let s: Settings = serde_json::from_str(
            r#"{"myPc":{"threeD":false,"gpuShapes":{"10de:2786:51411458":{"fans":3,"glow":true}}}}"#,
        )
        .unwrap();
        assert!(!s.my_pc.three_d);
        assert_eq!(s.my_pc.gpu_shapes["10de:2786:51411458"]["glow"], true);
        // 1.1: the model; 1.0 files have none, unknown names mean "as the firmware says".
        assert_eq!(s.my_pc.form, crate::look::Form::Auto);
        let s: Settings = serde_json::from_str(r#"{"myPc":{"form":"laptop"}}"#).unwrap();
        assert_eq!(s.my_pc.form, crate::look::Form::Laptop);
        let s: Settings = serde_json::from_str(r#"{"myPc":{"form":"tablet"}}"#).unwrap();
        assert_eq!(s.my_pc.form, crate::look::Form::Auto);
    }
}
