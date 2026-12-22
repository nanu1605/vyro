// Release builds are GUI-only on Windows (no console window).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
// On a Mac (3.1) much of the app is Windows' only (the lighting, the wheel, GPU tuning, Windows
// settings, the sensor service): what only those parts use is left unused there, not removed.
// Windows builds keep every unused-code lint.
#![cfg_attr(
    not(windows),
    allow(dead_code, unused_mut, unused_variables, unused_imports)
)]

mod accent;
mod bench;
mod bloat;
mod changes;
mod clips;
mod commands;
mod controls;
mod dashboard;
mod device_watch;
mod diag;
mod edition;
mod engine;
mod gaming;
mod gpu_tune;
mod library;
mod lighting;
mod look;
mod migrate;
mod overlay;
mod pin;
mod remote;
mod remote_api;
mod report;
mod screen;
mod sensor_screen;
mod share;
mod smoke;
mod snap;
mod tray;
mod tune;
mod updates;
mod voice;
mod whats_new;
mod wheel;
mod widgets;

use tauri::Manager;
use tauri_plugin_log::{RotationStrategy, Target, TargetKind};

use engine::Engine;

fn main() {
    // This program started a second time to record a game (3.6): nothing of the app opens.
    #[cfg(windows)]
    if std::env::args().nth(1).as_deref() == Some(clokrix_core::clips::ARG) {
        clokrix_core::clips::record::main();
        return;
    }
    clokrix_core::process_start();
    let log = tauri_plugin_log::Builder::new()
        .targets([
            Target::new(TargetKind::Stdout),
            Target::new(TargetKind::LogDir { file_name: None }),
        ])
        .level(log::LevelFilter::Info)
        .max_file_size(2_000_000)
        .rotation_strategy(RotationStrategy::KeepSome(3))
        .build();

    let context = tauri::generate_context!();
    // Before Tauri opens anything: what Vyro kept, once it is gone (2.2). Logged in setup.
    let carried = migrate::before_start(&context.config().identifier);
    // Release builds only: the release workflow adds the updater's public key.
    let can_update = updates::configured(context.config());
    let current = context.package_info().version.to_string();
    let version = current.clone();

    let mut builder = tauri::Builder::default()
        // First: a second launch (Start menu while Clokrix sits in the tray) shows the running
        // copy instead of starting another engine.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            tray::show_main(app);
        }))
        .plugin(log)
        .plugin(tauri_plugin_notification::init());
    if can_update {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    }
    let app = builder
        .setup(move |app| {
            #[cfg(target_os = "macos")]
            let _ = commands::MAIN.set(app.handle().clone());
            // The window starts hidden (tauri.conf.json); autostart passes --minimized to stay
            // in the tray.
            let minimized = std::env::args().any(|a| a == clokrix_core::autostart::MINIMIZED_ARG);
            // The main window, built here so it can be see-through where Windows has its own
            // Acrylic (2.5); still hidden until the page shows it.
            look::main_window(app.handle())?;
            for note in carried.iter().chain(&migrate::after_start(app.handle())) {
                log::info!("from Vyro: {note}");
            }
            // First: it looks for an earlier install's files (Vyro's, moved above, count) before
            // this start writes any.
            app.manage(whats_new::WhatsNew::load(app.handle(), &version));
            // Before anything Pro opens asks whether it may (2.5).
            app.manage(edition::EditionState::load(app.handle()));
            let engine = Engine::start(app.handle(), !minimized)?;
            app.manage(overlay::Overlay::default());
            app.manage(gaming::GameState::default());
            app.manage(bench::BenchState::default());
            app.manage(gpu_tune::TuneTest::default());
            app.manage(updates::Updates::new(can_update, current));
            app.manage(engine);
            app.manage(tray::SettingsStore::load(app.handle()));
            app.manage(dashboard::DashboardStore::load(app.handle()));
            app.manage(controls::Controls::load(app.handle()));
            app.manage(tune::Tunes::load(app.handle()));
            app.manage(clips::Clips::load(app.handle()));
            report::start(app.handle());
            app.manage(remote::Remote::load(app.handle()));
            app.manage(widgets::WidgetStore::load(app.handle()));
            app.manage(sensor_screen::ScreenStore::load(app.handle()));
            app.manage(device_watch::DeviceWatch::default());
            app.manage(remote_api::PhoneState::load(app.handle()));
            app.manage(screen::ScreenState::load(app.handle()));
            app.manage(lighting::LightingState::load(app.handle()));
            app.manage(wheel::WheelState::load(app.handle()));
            // A controller kept plugged in is there before any game starts.
            wheel::keep(app.handle());
            tray::build(app.handle())?;
            let settings = app.state::<tray::SettingsStore>().get();
            if let Err(e) = tray::apply(app.handle(), settings) {
                log::warn!("settings: {e}");
            }
            gaming::watch(app.handle());
            app.state::<remote::Remote>().resume(app.handle());
            changes::check(app.handle(), changes::Reason::Start);
            // Desktop widgets come back with Clokrix, also when it starts in the tray.
            widgets::sync(app.handle());
            sensor_screen::sync(app.handle());
            updates::watch(app.handle());
            device_watch::start(app.handle());
            // CI's smoke test of the installed app (only with CLOKRIX_SMOKE set).
            smoke::start();
            whats_new::announce(app.handle(), minimized);
            edition::start(app.handle());
            lighting::start(app.handle());
            if minimized {
                tray::park_after_start(app.handle());
            } else {
                tray::show_main(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            tray::on_window_event(window, event);
            widgets::on_window_event(window, event);
            sensor_screen::on_window_event(window, event);
        })
        .on_page_load(smoke::on_page_load)
        .invoke_handler(tauri::generate_handler![
            commands::get_latest,
            tune::game_tuning,
            tune::tune_game,
            tune::untune_game,
            tune::set_game_goal,
            tune::low_games,
            library::installed_games,
            library::game_cover,
            library::play_game,
            clips::get_clips,
            clips::set_clips,
            clips::save_clip,
            clips::saved_clips,
            clips::clip_picture,
            clips::clip_action,
            clips::open_clips_folder,
            bloat::bloatware,
            bloat::stop_bloatware,
            bloat::remove_bloatware,
            controls::read_setting,
            controls::apply_setting,
            controls::undo_change,
            controls::changes_made,
            controls::open_windows_settings,
            controls::power_state,
            controls::windows_gaming,
            controls::display_controls,
            controls::sound_devices,
            controls::radio_states,
            controls::wifi_networks,
            controls::dns_adapters,
            controls::battery_info,
            controls::battery_history,
            controls::restarts,
            controls::update_restart,
            controls::cleanup_state,
            controls::empty_recycle_bin,
            controls::clear_temp_files,
            controls::biggest_folders,
            controls::stop_folder_scan,
            controls::flush_dns,
            controls::connect_wifi,
            controls::game_graphics,
            controls::mac_energy,
            controls::mac_startup,
            controls::mac_appearance,
            controls::mac_cleanup,
            controls::mac_empty_trash,
            controls::mac_updates,
            report::weekly_reports,
            commands::set_ui_visible,
            commands::get_backend_status,
            commands::query_history,
            commands::get_sensor_tree,
            commands::reset_sensor_stats,
            commands::get_app_metrics,
            commands::get_system_info,
            commands::get_hardware_id,
            commands::get_displays,
            commands::get_devices,
            commands::set_device_connected,
            device_watch::get_low_batteries,
            commands::end_process,
            remote_api::get_power_state,
            remote_api::cancel_power_action,
            remote_api::get_phone_actions,
            dashboard::get_dashboard,
            dashboard::set_dashboard,
            widgets::get_widgets,
            widgets::set_widgets,
            widgets::widget_action,
            sensor_screen::get_sensor_screen,
            sensor_screen::set_sensor_screen,
            sensor_screen::close_sensor_screen,
            smoke::smoke_report,
            commands::get_drives,
            commands::get_network,
            commands::get_pawnio_status,
            commands::set_ping_host,
            commands::get_health,
            commands::get_health_events,
            commands::get_insights,
            commands::get_performance_score,
            commands::get_alert_rules,
            commands::set_alert_rules,
            commands::get_alert_log,
            commands::get_alert_usual,
            commands::test_alert,
            commands::get_settings,
            commands::set_settings,
            commands::get_profiles,
            commands::get_autostart,
            commands::set_autostart,
            gaming::get_game_sessions,
            gaming::get_game_timeline,
            changes::get_hardware_changes,
            gaming::get_history_window,
            gaming::get_game_state,
            gaming::pick_profile,
            gaming::keep_profile,
            commands::get_fan_status,
            commands::set_fan_config,
            commands::restore_fans,
            commands::get_fan_events,
            gpu_tune::get_gpu_tune,
            gpu_tune::set_gpu_tune,
            gpu_tune::restore_gpu,
            gpu_tune::get_gpu_tune_events,
            gpu_tune::start_gpu_test,
            gpu_tune::stop_gpu_test,
            gpu_tune::get_gpu_test_progress,
            bench::benchmark_preflight,
            bench::start_benchmark,
            bench::stop_benchmark,
            bench::get_benchmark_progress,
            bench::get_benchmark_runs,
            bench::get_benchmark_run,
            bench::delete_benchmark,
            diag::run_diagnostics,
            diag::get_diagnostic_runs,
            diag::get_diagnostic_run,
            diag::delete_diagnostic,
            diag::export_diagnostics,
            diag::reveal_report,
            remote::get_remote_status,
            remote::get_remote_brief,
            remote::set_remote_enabled,
            remote::set_remote_options,
            remote::start_remote_pairing,
            remote::cancel_remote_pairing,
            remote::sign_out_remote,
            remote::set_relay_enabled,
            remote::set_relay_url,
            remote::start_relay_pairing,
            remote::cancel_relay_pairing,
            remote::reset_relay,
            remote::set_phone_control,
            remote::set_phone_screen,
            screen::get_screen_status,
            screen::stop_screen_share,
            screen::set_screen_lock,
            screen::set_screen_mic,
            screen::find_phone_cable,
            remote::set_wake_from_phone,
            remote::get_wake_readiness,
            share::save_share_card,
            share::reveal_card,
            updates::get_update_status,
            updates::check_for_updates,
            updates::install_update,
            whats_new::get_whats_new,
            whats_new::whats_new_seen,
            edition::get_edition,
            look::window_look,
            accent::windows_accent,
            accent::screen_recording,
            accent::open_screen_recording,
            edition::buy_pro,
            edition::cancel_plan,
            edition::enter_key,
            edition::release_pro,
            edition::edition_seen,
            lighting::get_lighting,
            lighting::set_lighting,
            lighting::watch_lighting,
            lighting::set_up_openrgb,
            lighting::set_light_zone,
            lighting::set_up_mystic,
            lighting::open_msi_center_page,
            wheel::get_wheel_status,
            wheel::stop_wheel,
            wheel::set_wheel_options,
            wheel::install_wheel_driver,
            remote::set_phone_wheel,
        ])
        .build(context)
        .expect("failed to build the Tauri application");

    app.run(|handle, event| {
        if let tauri::RunEvent::Exit = event {
            wind_down(handle, "Clokrix closed");
            if let Some(remote) = handle.try_state::<remote::Remote>() {
                remote.stop();
                remote.stop_relay();
            }
            if let Some(engine) = handle.try_state::<Engine>() {
                engine.shutdown();
            }
        }
    });
}

/// Ends what would go on, or stay, after Clokrix: as it quits, and before an update's installer,
/// which ends the process at once (Windows) without the app's own exit. A screen session ends
/// saying `why`.
pub(crate) fn wind_down(handle: &tauri::AppHandle, why: &str) {
    // Ends a benchmark's load and keeps the stopped run before the engine goes.
    bench::stop_and_wait(handle, "Clokrix quit.", std::time::Duration::from_secs(3));
    // Ends a GPU stability test, so its trial ends now rather than in half a minute.
    gpu_tune::stop_and_wait(handle, std::time::Duration::from_secs(3));
    // Lets go of keys a phone holds, and puts the default microphone back.
    screen::end_all(handle, why);
    // A phone steering lets go of the controller, which is unplugged, kept or not.
    wheel::end_all(handle, why);
    wheel::release(handle);
    // A microphone left playing without a session too.
    voice::mic_off(handle, why);
    // A clip being written is finished.
    clips::wind_down(handle);
    // The lights back as they were.
    lighting::wind_down(handle);
}
