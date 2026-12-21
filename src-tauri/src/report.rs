//! The weekly report (3.0): every Monday at 10:00 local time, or at the first open after, the
//! engine makes it from the history (`clokrix_core::report`) and it goes out as one Windows
//! notification and one phone push. On by default (Settings → Startup and units); a Pro
//! feature, like the notifications for alerts.

use std::time::Duration;

use clokrix_core::remote::relay::push::{Kind, Note};
use clokrix_core::report::{due, words, LocalClock, WeeklyReport};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_notification::NotificationExt;

use crate::engine::Engine;

/// How often the worker looks whether a report is due.
const EVERY: Duration = Duration::from_secs(15 * 60);

#[cfg(windows)]
fn clock() -> LocalClock {
    // SAFETY: fills a SYSTEMTIME with the local time.
    let t = unsafe { windows::Win32::System::SystemInformation::GetLocalTime() };
    LocalClock {
        weekday: (u32::from(t.wDayOfWeek) + 6) % 7,
        hour: u32::from(t.wHour),
        minute: u32::from(t.wMinute),
        second: u32::from(t.wSecond),
    }
}

/// A Mac's local time (3.1), or the UTC clock below if it can't be read.
#[cfg(target_os = "macos")]
fn clock() -> LocalClock {
    match clokrix_core::mac::local_time() {
        Some((weekday, hour, minute, second)) => LocalClock {
            weekday,
            hour,
            minute,
            second,
        },
        None => utc_clock(),
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
fn clock() -> LocalClock {
    utc_clock()
}

#[cfg(not(windows))]
fn utc_clock() -> LocalClock {
    let now = clokrix_core::unix_now();
    let day = now.div_euclid(86_400);
    let secs = now.rem_euclid(86_400);
    // 1970-01-01 was a Thursday.
    LocalClock {
        weekday: ((day + 3).rem_euclid(7)) as u32,
        hour: (secs / 3_600) as u32,
        minute: (secs % 3_600 / 60) as u32,
        second: (secs % 60) as u32,
    }
}

/// Starts the worker; it waits a minute after start, then looks every 15 minutes.
pub fn start(app: &AppHandle) {
    let app = app.clone();
    std::thread::Builder::new()
        .name("weekly-report".into())
        .spawn(move || {
            std::thread::sleep(Duration::from_secs(60));
            loop {
                if let Err(e) = tick(&app) {
                    log::info!("weekly report: {e}");
                }
                std::thread::sleep(EVERY);
            }
        })
        .ok();
}

fn tick(app: &AppHandle) -> Result<(), String> {
    let on = app
        .try_state::<crate::tray::SettingsStore>()
        .is_some_and(|s| s.get().weekly_report);
    if !on || !crate::edition::full(app) {
        return Ok(());
    }
    let engine = app.try_state::<Engine>().ok_or("no engine yet")?;
    let last = engine.api.weekly_reports()?.first().map(|r| r.ts);
    if !due(last, clokrix_core::unix_now(), clock()) {
        return Ok(());
    }
    let report = engine.api.make_weekly_report()?;
    send(app, &report);
    Ok(())
}

fn send(app: &AppHandle, r: &WeeklyReport) {
    let unit = app
        .try_state::<crate::tray::SettingsStore>()
        .map(|s| s.get().temperature_unit)
        .unwrap_or_default();
    let (title, body) = words(r);
    let body = clokrix_core::units::temps_in(&body, unit);
    if let Err(e) = app
        .notification()
        .builder()
        .title(&title)
        .body(&body)
        .show()
    {
        log::warn!("weekly report notification: {e}");
    }
    crate::remote::notify(
        app,
        Note::new(Kind::Report, &title, &body, "weekly-report", r.ts),
    );
}

/// The reports kept, newest first.
#[tauri::command]
pub async fn weekly_reports(engine: State<'_, Engine>) -> Result<Vec<WeeklyReport>, String> {
    let api = std::sync::Arc::clone(&engine.api);
    tauri::async_runtime::spawn_blocking(move || api.weekly_reports())
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_clock_reads_a_day_and_a_time() {
        let c = clock();
        assert!(c.weekday < 7 && c.hour < 24 && c.minute < 60 && c.second < 61);
    }
}
