# Hardware control: safety matrix

Status: **P27 audit (2026-10-16)**. This lists every rule from V2_PLAN's "Hardware-control safety"
and how each one is met:
- the code that enforces it;
- the automated tests that check it;
- the result on the only writable board, the MSI B650M GAMING PLUS WIFI (MS-7E24, NCT6687D,
  decision 24).

A board is added to the allow-list only after it gets its own copy of the field column.

Paths are under `crates/clokrix-core/src/`. Unless another file is named, tests are in the file
named in the "Enforced in" column. "P12" field results are recorded in the ROADMAP's P12
section.

## Who may write at all

| Rule | Enforced in | Tests | MS-7E24 field result |
|---|---|---|---|
| **Read-only by default.** Control is off until the owner turns it on and confirms. | `fan::FanConfig::default` (`enabled: false`); the Cooling tab's confirmation | `nothing_is_driven_when_off_or_on_bios` (`fan/mod.rs`) | Not recorded as its own step; every P12 check started by turning control on |
| **Positive detection only.** A board must match the allow-list by maker, board, chip and revision; anything else is read-only with a reason. | `sio::control::capability`, `fan::win::open_device` | `only_the_reference_board_and_revision_are_writable` (`sio/control.rs`) | P12a: chip 0xD5 rev 0x92 at 0xA20 detected and allow-listed |
| **Before a board's field check, only the supervised tool writes** (2.3). On an ASUS board with a NCT679x, or from 2.4 a Gigabyte board's first ITE chip, `clokrix-fans --try` sets one PWM output for 10 s, at 20 % or more, after saving the BIOS state, then puts that state back. The service never drives such a board. | `sio::control::candidate`, `examples/fans.rs` | `asus_boards_get_supervised_tries_only`, `gigabyte_boards_get_supervised_tries_on_their_first_chip_only` (`sio/control.rs`) | **Pending** the 2.3 and 2.4 field checks |
| **A PWM setup that looks broken is not written** (ITE, 2.4): a fan control register (0x14) with every fan off and active-low polarity, which Linux `it87` takes for a firmware mistake. Nothing is captured or written. | `sio::control_ite::capture` | `a_broken_pwm_setup_is_refused` (`sio/control_ite.rs`) | — |
| **Only the service writes.** The app's own engine (no service) never drives fans. | `engine::LocalEngine::start_fans` (`fan_control: false` in the app) | `invalid_configs_are_refused_and_a_bad_file_means_off` (an unavailable controller refuses settings) | Covered by the tests |
| **Known registers only.** Writes go to the mode, request and duty registers of allow-listed headers through PawnIO's `LpcIO` module. There are no raw writes, and a busy EC is never forced. On a NCT679x (2.3) they go to each output's mode and duty registers, Linux `nct6775`'s, and taking an output keeps its tolerance bits. On an ITE chip (2.4) they go to each output's control and duty registers and, for outputs 1–3, its bit in the fan main control register (0x13), Linux `it87`'s, in bank 0 with the bank found put back; taking an output keeps the temperature it follows. | `sio::control::{write_ec, set_duty, release, restore}`, `sio::control679x`, `sio::control_ite` | `write_ec_is_one_released_transaction`, `a_busy_ec_is_never_forced`, `set_duty_takes_one_header_and_follows_the_handshake`, `pump_and_unlisted_headers_are_protected`; `set_duty_takes_one_output_keeping_its_tolerance`, `outputs_not_on_the_board_are_refused` (`sio/control679x.rs`); `set_duty_takes_one_output_keeping_its_temperature_mapping`, `an_output_in_on_off_mode_is_put_in_pwm_mode_first`, `writes_go_to_bank_zero_and_the_bank_found_is_put_back`, `outputs_not_on_the_board_are_refused` (`sio/control_ite.rs`) | P12a: `clokrix-fans --try 0 100` and `--try 0 30` changed header 0 only |
| **Every write is read back.** | `sio::control::write_checked`, `sio::control679x::write_checked`, `sio::control_ite::write_checked` | `a_register_that_does_not_keep_the_write_is_reported_and_the_request_closed`; `a_register_that_does_not_keep_the_write_is_reported` (`sio/control679x.rs`, `sio/control_ite.rs`) | P12a: readback 255 at 100 %, 77 at 30 % |
| **Pump headers need confirmation.** A pump is driven only after the owner confirms it, and it never goes below 60 %. | `fan::FanConfig::{may_drive, floor}`, `sio::control::duty` | `confirmed_pumps_are_driven_never_below_the_pump_floor`, `fixed_speeds_respect_the_floor_and_pumps_are_skipped`, `duty_is_bounded_by_the_header_floor` | P12c: Quiet 60 % → about 3,300 RPM and held; Full → about 4,400 RPM |
| **Settings are checked before use.** Bad limits, points, headers or names are refused. A saved file that fails the check means control off, and the file is kept as `fan-control.bad.json` (P27). | `fan::validate`, `fan::controller::load_config` | `validation_guards_every_field`, `invalid_configs_are_refused_and_a_bad_file_means_off`, `header_names_are_checked` | — |

## What forces safe cooling while driving

| Rule | Enforced in | Tests | MS-7E24 field result |
|---|---|---|---|
| **Floors.** Fans stay at or above 20 % and pumps at or above 60 %. A request Clokrix cannot place gets 100 %. | `sio::control::duty`, `fan::Runtime::decide` | `duty_is_bounded_by_the_header_floor`, `fixed_speeds_respect_the_floor_and_pumps_are_skipped` | Covered by the tests (30 % was the lowest tried on hardware) |
| **Emergency limit.** CPU or GPU at its limit → every driven header at 100 %. | `fan::Runtime::decide` | `emergency_limits_force_full_speed_everywhere` | P12b: limit lowered to 50 °C under load → every driven fan at 100 % |
| **A curve whose sensor stops reading** → that header at 100 %. | `fan::Runtime::decide` | `a_missing_source_runs_that_header_at_full_speed` | Covered by the tests (not forced on hardware) |
| **A pump that stops** (below 300 RPM on 3 ticks after spinning) → control ends, and the BIOS gets every header. | `fan::Runtime::decide`, `controller::Worker::fail` | `a_pump_that_stops_reporting_a_speed_ends_control`, `a_stopped_pump_hands_everything_back` | Covered by the tests (not stalled on hardware) |
| **An alert's fan boost** (P18) raises only headers Clokrix drives, only while control is on, and never past 100 %. | `fan::Runtime::decide`, `FanControl::set_boost` | `an_alert_boost_raises_driven_headers_only`, `an_alert_boost_is_written_recorded_and_ends` | **Pending** the P18 field check |

## What hands cooling back to the BIOS

| Rule | Enforced in | Tests | MS-7E24 field result |
|---|---|---|---|
| **The BIOS state is saved before the first write.** It is flushed to disk through a temporary file (P27). | `controller::Worker::apply`, `sio::control::save`, `files::write_atomic` | `saves_bios_state_first_writes_on_change_and_restores_when_turned_off`, `bios_state_file_round_trips` | P12b: the crash check below depends on it |
| **Off, Return to BIOS, or one header set to BIOS** puts the saved state back: all of it, or only that header. | `controller::Worker::{restore_all, apply}`, `sio::control::{restore, release}` | `switching_one_header_to_bios_releases_only_it`, `release_hands_back_one_header_only`, `capture_then_restore_returns_every_register` | P12b: Return to BIOS → mode 0x00 |
| **The mode register goes back even if a duty write fails.** | `sio::control::restore`, `sio::control679x::restore`, `sio::control_ite::restore` | `restore_still_hands_back_control_when_a_duty_write_fails`; `restore_writes_every_mode_even_when_a_duty_fails` (`sio/control679x.rs`); `restore_hands_every_output_back_even_when_a_duty_fails` (`sio/control_ite.rs`) | — |
| **Only what Clokrix took is written back** (NCT679x, 2.3; ITE, 2.4). An output left on the firmware's curve is not written (outputs 6 and 7 report the duty they drive in their duty register); one the firmware had in manual mode gets its mode, then its duty. On an ITE chip the duty goes back only while the output is manual (on the curve its duty register is read-only), then the control register, then its bit in the fan main control register. A saved state that is another chip's is refused on every chip, and `clokrix-fans --restore` checks the chip's ID before writing. | `sio::control679x::put_back`, `sio::control_ite::put_back`, `fan::win::SioDevice::ours`, `examples/fans.rs` | `outputs_left_on_their_curve_are_not_written`, `another_chips_state_is_refused`, `release_and_restore_hand_back_what_was_recorded` (`sio/control679x.rs`); `restore_writes_only_the_outputs_clokrix_took`, `a_nuvoton_state_is_refused`, `release_and_restore_hand_back_what_was_recorded` (`sio/control_ite.rs`); `the_nct6687_refuses_a_nct679x_state` (`sio/control.rs`) | — |
| **Faults end control.** A readback mismatch or 3 I/O errors in a row restore the BIOS state and turn control off. | `controller::Worker::{apply, fail}` | `a_readback_mismatch_restores_and_turns_control_off`, `repeated_io_errors_turn_control_off_after_three`, `port_failure_mid_sequence_is_an_error_not_a_panic` | Covered by the tests |
| **Watchdog.** No sensor tick for 10 s → BIOS until ticks resume. | `controller::Worker::wait` (`WATCHDOG`) | `missing_ticks_trip_the_watchdog_and_control_resumes_with_them` | Covered by the tests |
| **Another program fighting over the fans.** A lost setting is written again; 3 rewrites in 2 minutes end control. | `controller::Worker` (drift reads) | `a_setting_the_chip_lost_is_written_again`, `another_program_fighting_over_the_fans_ends_control` | Not run (MSI Center), covered by the tests |
| **Sleep → BIOS; after waking, the state is captured afresh.** | `controller::FanControl::set_suspended`, the service's power events | `sleep_hands_back_to_the_bios_and_waking_captures_afresh` | P12d: sleep and wake with control on |
| **Service stop, shutdown or uninstall → BIOS.** | `controller::Worker::run` (`Step::Stop`), the MSI's service stop | `shutdown_hands_back_to_the_bios` | P12d: reboot and uninstall with control on |
| **Crash.** At the next start the saved state is written back before anything else (the MSI restarts the service). | `controller::recover` | `a_state_left_by_a_crash_is_restored_before_anything_else` | P12b: killing `clokrix-service.exe` brought the BIOS curve back |
| **Crash, then the write-back fails (P27 fix).** The saved state is kept and used for every later attempt. It is never replaced by a capture of the chip as Clokrix left it. | `controller::recover` (`Recovery::Failed`), `FanControl::start_with` | `a_failed_restore_at_start_keeps_the_saved_state_for_later_attempts` | **Pending** the P27 field check |
| **Crash, then the saved state cannot be read (P27 fix).** The allow-listed headers under software control go to 100 %. The file is kept as `fan-restore.bad.json`, and the Cooling log says to restart the PC. | `controller::recover` (`Recovery::Unreadable`), `full_speed_where_driven` | `an_unreadable_saved_state_sets_driven_fans_to_full_speed_once` | **Pending** the P27 field check |
| **…and the chip does not answer at start (P27 fix).** Nothing captures the chip or drives a fan until it answers; then full speed comes first. The file stays until then, so a restart meanwhile tries again. | `controller::recover` (`Recovery::Unanswered`), `Worker::full_speed_after_crash` | `a_silent_chip_after_an_unreadable_saved_state_gets_full_speed_before_anything_else` | Covered by the tests (a silent chip cannot be forced on hardware) |

## What the owner sees

| Rule | Enforced in | Tests | MS-7E24 field result |
|---|---|---|---|
| **An always-visible indicator** while control is on: the header chip, the tray tooltip, and "Return fans to BIOS" in the tray menu. | `fan::FanBrief` in every snapshot; the app's header and tray | `the_tooltip_names_fan_control_and_alerts` (`src-tauri/src/tray.rs`) | P12e |
| **A control-event log** of every on and off, full speed, fault, watchdog, recovery, rewrite, sleep, wake, profile and boost. It is kept 7 days or 1,000 entries. | `controller::Inner::record`, the history store's `fan` events | `events_are_logged_and_handed_to_the_sink` | P12e: events kept after a restart |

## Boards

| Board | Chip | Status |
|---|---|---|
| MSI B650M GAMING PLUS WIFI (MS-7E24) | NCT6687D rev 0x92 | **Writable.** Field-checked in P12, plus the pending P18 and P27 checks above |
| Any other board, or another revision of the chip | — | **Read-only**, with the reason shown in the Cooling tab |
| ASUS and other boards with a Nuvoton NCT6791D–NCT6799D (2.1) | NCT679x | **Read-only in the app.** The one write the app makes to such a chip: when the firmware locked the monitor's I/O ports (Super-I/O register 0x28, bit 4) so that nothing reads, that bit is cleared, as Linux `nct6775` and LibreHardwareMonitor do (`sio::win::unlock_monitor`). From 2.3 control is built (`sio::control679x`), and on ASUS boards `clokrix-fans --try` tests one output at a time: the first step below. A board is writable in the app only once it is on the allow-list |
| Gigabyte boards with an ITE IT8620E–IT8698E (2.3) | ITE | **Read-only in the app.** The one write: a register bank another program left selected is switched to bank 0 for the read and put back (`sio::ite::read`), as Linux `it87` does. From 2.4 control is built for this chip (`sio::control_ite`), and on Gigabyte boards `clokrix-fans --try` tests one output at a time: the first step below. A board is writable in the app only once it is on the allow-list |
| The second ITE chip of Gigabyte boards: IT8790E, IT8792E or IT87952E at 0x4E (2.4) | ITE | **Read only, never written.** Its fans are driven by the board's embedded controller, which would have to be stopped first (LibreHardwareMonitor stops it through a memory window it opens on AMD's LPC bridge); no candidate or allow-list entry can name it. Reading it: its ID is read without the key, which is sent (ending 0xAA) only when nothing answers; configuration mode is never left, since the embedded controller uses the chip in it; the logical device selected before is selected again (`sio::win::detect_second`), as Linux `it87` and LibreHardwareMonitor read it |

To add a board:
1. Make a read-only dump with `clokrix-fans` and get a supervised `--try` on each header. On an
   ASUS board with a NCT679x (2.3) or a Gigabyte board with an ITE chip (2.4, its first chip)
   the tool allows this before the board is listed; elsewhere the entry of step 2 comes first,
   in a test build.
2. Add an allow-list entry with that board's headers, names, kinds and floors, from the dump and
   the tries: which PWM output moves which fan, and which drives a pump.
3. Run the whole field column of this matrix on that board.

## GPU tuning (1.6)

Decision 37. Paths as above; tests are in `gpu_tune/tests.rs` unless another file is named. The
column is field check 1.6's, on the owner's NVIDIA desktop card and a laptop, which the owner
reported passed (2026-11-13) without notes per step.

| Rule | Enforced in | Tests | Field result |
|---|---|---|---|
| **Off by default**, turned on only after a confirmation that names the risks. | `gpu_tune::TuneConfig::default` (`enabled: false`); the GPU tuning view's dialog | `validation` | **Reported passed** (field check 1.6) |
| **Only the service writes**, through NVML loaded from System32 or NVIDIA's folder (never the search path), and from 2.3 NVAPI from System32. The app's own engine never tunes. | `engine::LocalEngine::start_tune` (`gpu_tune: false` in the app), `gpu_tune::nvidia::load_nvml` | `cards_clokrix_does_not_tune` (an unavailable controller refuses settings) | **Reported passed** (field check 1.6) |
| **Positive detection.** Only RTX 20 to RTX 50 cards, and only settings the driver gives a range for; others stay stock. | `gpu_tune::nvidia::open_device`, `Limits::clamp`, `validate` | `family_and_laptop_from_the_driver`, `suggestions_are_scaled_to_the_driver`, `cards_clokrix_does_not_tune` | **Reported passed** (field check 1.6) |
| **Every write is read back.** A value the driver does not keep holds the card at stock. | `controller::Worker::write` | `a_failed_write_holds_at_stock` | **Reported passed** (field check 1.6) |
| **NVAPI's offsets only in NVML's place** (2.3): for a clock NVML gives no range, or one it refuses to set where NVAPI allows the same range, so presets keep their meaning. The P-state table is read with the structure NVIDIA's SDK publishes; the power limit stays NVML's. | `gpu_tune::nvidia::{Nvapi, NvidiaCard::set_offset}` | `nvapi_structures_are_laid_out_as_its_header`, `nvapi_offsets_from_the_p_state_table` (`gpu_tune/ffi.rs`) | **Pending**: the service's log names the interface used |
| **Heat.** 90 °C edge or 105 °C hotspot on two readings in a row → stock until a preset is applied again. | `TempGuard`, `TuneControl::on_tick` | `temperature_guard_needs_two_readings`, `heat_holds_the_card_at_stock` | **Reported passed** (field check 1.6, where it was optional) |
| **Another program.** Values that change are written again; three times in two minutes → stock. | `controller::Worker::check` | `another_program_changing_the_card_ends_tuning`, `drift_compares_only_what_the_driver_allows` | **Reported passed** (field check 1.6, MSI Afterburner) |
| **Crash or driver reset.** A marker is kept while tuned; a start that finds one writes stock first, and a Kernel-Power 41, Display 4101, nvlddmkm 153 or LiveKernelEvent 141/117 since turns "Apply at start" off. A reset while running does the same. | `crash_verdict`, `TuneControl::start`, `Worker::check`, `sysinfo::gpu_crashes` | `crash_verdicts`, `a_crash_while_tuned_turns_apply_at_start_off`, `gpu_crash_events` (`sysinfo/events.rs`) | **Reported passed** (field check 1.6: power pulled while tuned) |
| **Only tested settings at start.** | `TuneControl::start`, `TuneConfig::tested_at` | `apply_at_start_only_for_tested_settings`, `tested_settings` | **Reported passed** (field check 1.6) |
| **Another card.** Presets made on another card are not applied; applying binds them to this one and drops the old test results. | `Inner::ours`, `TuneControl::set_config` | `presets_from_another_card_are_not_applied` | **Reported passed** (field check 1.6) |
| **Stock on exit.** Before sleep (the preset again after waking), on service stop, shutdown and uninstall. | `TuneControl::{set_suspended, shutdown}`, `Worker::run` | `sleep_gives_stock_and_waking_applies_again`, `applies_reads_back_and_restores_at_shutdown` | **Reported passed** (field check 1.6) |
| **Trials end by themselves.** A stability test's settings are on trial for 30 s at a time; the app renews them while the test runs. | `TuneControl::trial`, `Inner::desired` (`TRIAL_LEASE`) | `a_trial_ends_by_itself_and_marks_tested_settings` | **Reported passed** (field check 1.6) |
| **The stability test fails on any mistake**: a wrong result, a different frame, a changed memory word, a driver reset. | `gpu_tune::stress::run`, `bench::win::gpu` | `stability_test_failures`; `every_workload_runs_on_warp` (`bench/win/gpu.rs`, Windows) | **Reported passed** (field check 1.6) |
| **From a phone** only Stock and tested presets. | `src-tauri/src/remote_api.rs` (`gpu_preset`), `relay::api` | `what_a_phone_changed_is_kept_in_words` (`remote/relay/tests.rs`) | **Reported passed** (field check 1.6) |
| **Always visible**: the top bar's chip with Stock, "Return GPU to stock" in the tray, the tray's tooltip, and the log. | `gpu_tune::TuneBrief` in every snapshot; the app's header and tray | `the_tooltip_names_fan_control_and_alerts` (`src-tauri/src/tray.rs`) | **Reported passed** (field check 1.6) |

## Lighting through OpenRGB (2.6)

Ambient lighting sends a colour to OpenRGB, which writes to the devices. The owner installs
OpenRGB, or from 2.6.1 has Clokrix set it up (Set up OpenRGB, below). Clokrix itself writes no
device, register or bus: what it may ask of OpenRGB is listed here. Paths are under
`crates/clokrix-core/src/lighting/` and `src-tauri/src/lighting.rs`. The field column is field
check 2.6's.

| Rule | Enforced in | Tests | Field result |
|---|---|---|---|
| **Off by default, and only devices the owner picks.** None is picked until the owner ticks it in the Lighting view. | `LightingSettings::default` (`on: false`, `devices: []`); `run` drives only picked devices | `settings_stay_within_bounds` | **Pending** |
| **Direct mode only.** A device without OpenRGB's per-LED "Direct" mode is never driven: it cannot be picked. | `Controller::direct_mode`, `info` | `reads_a_device_under_every_protocol_it_speaks` | **Not checked in the field**: the owner's PC lights through MSI Center, with no OpenRGB (2026-12-10: "go with MSI Center no openRGB needed") |
| **Nothing is saved to a device.** OpenRGB's save-mode packet (1102), which writes a device's memory, is never sent. | `openrgb::Client::send` (debug assertion), only `UPDATE_MODE` and `UPDATE_LEDS` are sent | `talks_to_openrgb_in_the_protocol_both_speak` | **Not checked in the field**: the owner's PC lights through MSI Center, with no OpenRGB (2026-12-10: "go with MSI Center no openRGB needed") |
| **Each device's mode is noted first and put back** when lighting stops, a device is unpicked, Pro ends, Clokrix closes, or at the next start after a crash (`lighting.json`). Never "back" into Direct. | `saved_mode`, `restore_mode`, `lighting::restore_all`, `lighting::start` | `puts_a_device_back_in_the_mode_it_was_in` | **Not checked in the field**: the owner's PC lights through MSI Center, with no OpenRGB (2026-12-10: "go with MSI Center no openRGB needed") |
| **Rate limits.** A colour at most 30 times a second, only when it changed; devices on the memory bus (OpenRGB's "I2C" locations: memory modules, many boards), which Clokrix's own SPD reads share, at most 5 times a second. | `interval`, `run` (`sent`) | `devices_on_the_memory_bus_take_colours_slowly` | **Pending** |
| **No flashing.** The brightness never swings 10% or more back and forth more than 3 times a second (WCAG 2.3.1), however the screen flashes. | `colour::Picker::limit` | `the_brightness_never_flashes_more_than_3_times_a_second` | **Pending** |
| **Where a device is is never kept.** It is named by a hash of its name, maker and location (a USB path can hold a serial number). | `device_id` | `names_a_device_lastingly_without_keeping_where_it_is` | — |
| **Set up OpenRGB only when the owner asks (2.6.1), and only the release Clokrix knows.** OpenRGB 1.1's own installer, downloaded from its Codeberg release only when the owner presses Set up OpenRGB, is installed only if its size and SHA-256 are the pinned ones, after Windows' administrator prompt. It is held open for reading only between its last check and the install, so nothing can change it in between. | `setup::verify`, `setup::Package::write`, `setup::install`, `set_up_openrgb` | `takes_only_the_pinned_installer`, `installs_both_features_without_a_restart`, `downloads_bytes_through_redirects`, `follows_redirects_only_where_they_are_safe` | **Not checked in the field**: the owner's PC lights through MSI Center, with no OpenRGB (2026-12-10: "go with MSI Center no openRGB needed") |
| **OpenRGB's server on this PC only.** Its service, as installed, serves 127.0.0.1:6742; when Clokrix starts an OpenRGB without the service, it passes `--server-host 127.0.0.1`, and never starts a second copy of one already open. | `setup::START_ARGS`, `setup::next` | `waits_for_starts_or_offers_openrgb_as_it_finds_it` | **Not checked in the field**: the owner's PC lights through MSI Center, with no OpenRGB (2026-12-10: "go with MSI Center no openRGB needed") |
| **Another lighting program is named, never touched (2.6.2).** While lighting is on, Clokrix reads only the names of the services and processes running, every 10 s, and names in the Lighting view a lighting program it recognises (MSI's) with how to stop it. It never stops, changes or opens another program or its service; the owner does. | `others::found`, `transport::running_services` (`SC_MANAGER_ENUMERATE_SERVICE` only), `live::names` | `names_msi_s_lighting_services_whatever_their_generation`, `leaves_msi_s_other_programs_and_look_alikes_alone` | **Not checked in the field**: the owner's PC lights through MSI Center, with no OpenRGB (2026-12-10: "go with MSI Center no openRGB needed") |
| **A header's LED count only on the owner's Set (2.6.3).** A zone whose size is the owner's to set (a board's header for fans or a strip) gets the count the owner types, only when they press Set, kept within the zone's minimum and maximum (OpenRGB's server checks none). It goes as OpenRGB's resize request (1000), the same one OpenRGB's own Edit Zone sends, and OpenRGB keeps it in its settings. On the owner's MSI board, OpenRGB 1.1 sends the count without saving it to the board (read from its code); on other boards, whatever OpenRGB's own Edit Zone does. A zone of fixed size is never resized. | `Controller::zone_size`, `Client::resize_zone`, `set_light_zone`, `run` | `sets_a_header_s_leds_only_within_its_bounds`, `sets_a_header_s_leds_then_reads_the_device_again` | **Not checked in the field**: the owner's PC lights through MSI Center, with no OpenRGB (2026-12-10: "go with MSI Center no openRGB needed") |

## Lighting through MSI's Mystic Light kit (2.6.4)

Where OpenRGB's colours don't reach MSI lights, Clokrix's service sets them through MSI Center's
Mystic Light, with MSI's own kit (`MysticLight_SDK_x64.dll`), which needs administrator rights.
Clokrix writes no device itself: MSI Center does. Paths are under
`crates/clokrix-core/src/lighting/mystic.rs` and `src-tauri/src/lighting.rs`. The field column
is field check 2.6's.

| Rule | Enforced in | Tests | Field result |
|---|---|---|---|
| **MSI's kit only when the owner asks, and only the one Clokrix knows.** It is downloaded from MSI only when the owner presses Set up MSI lighting. It is kept only if its size and SHA-256 are the pinned ones, and of it only the 64-bit DLL, whose own size and SHA-256 are pinned too, in the service's data folder, which only administrators can change. The DLL is checked against its pin again before each load, and loaded by its full path. Without both pins (MSI's kit 1.0.0.8, pinned in 2.6.4), Set up MSI lighting is refused before anything is downloaded. Nothing of MSI's ships with Clokrix. | `mystic::verify`, `verify_dll`, `unzip`, `dll_from_kit`, `native::Dll::load` | `takes_only_what_is_pinned`, `msi_s_kit_is_pinned_whole`, `an_unpinned_kit_is_never_downloaded`, `takes_only_the_dll_out_of_the_kit`, `sets_up_only_the_kit_pinned_and_keeps_only_its_dll` | **Reported passed**: set up on the owner's PC, MSI Center answering from the service (2026-11-29, its service.log) |
| **Only areas the owner ticks, in their single-colour style.** An area is driven only while ticked in the Lighting view, and only if MSI Center lists a single-colour style for it: "Steady", "NoAnimation" or "Static", the first in that order, ignoring case, spaces, `_` and `-` (2.6.4's first try: the owner's board lists none named "Steady"). It is set to that style, named as MSI listed it, then takes the colour. | `mystic::single`, `mystic_picked` (app), `Driver::colour` | `picks_msi_s_single_colour_style_by_any_of_its_names`, `drives_each_area_in_the_style_msi_lists_for_it_and_not_too_often` | **Reported passed**: the owner's four lights in their "NoAnimation", all following the screen alike (the owner, 2026-12-10: "all fans follow now, same colour") |
| **A light that refuses is put back and left alone; the others go on.** When MSI Center refuses a light's style or colour for good (not supported, an argument refused, the light gone, Mystic Light missing or too old), that light is put back at once and not tried again until lighting is released or MSI's kit restarts; its row says why. One that fails otherwise ("reported an error", or a code MSI doesn't document) is tried again with each colour, and put back only after failing for 5 s (2.6.5). A light that has taken a colour since the service started is tried again whatever the code, its style set again first, and after 5 s of refusals it is put back and tried again 30 s later: on the owner's PC MSI's kit refused one colour now and then ("refused what Clokrix asked" 37 times and -20 once in 10 days of service.log, each on a light that took the next), and each refusal had left that light in its own effect, or on its last colour, until lighting was turned off and on (2.6.5; the owner, 2026-12-09: "all the case lights are different in color"). | `Driver::colour`, `Driver::proven`, `mystic::lasting`, `mystic::PATIENCE`, `mystic::run` (`refused`, `forget_due`), `mystic::why_not` | `one_refusing_area_is_put_back_and_the_others_go_on`, `a_light_that_stalls_is_tried_again_and_put_back_only_after_a_while`, `a_refused_light_that_had_taken_colours_is_tried_again_later`, `drives_the_areas_through_the_worker_and_puts_them_back_after`, `says_why_a_light_cannot_follow_the_screen` | **Reported passed** on build 9edfa67 (the owner, 2026-12-10: "all fans follow now, same colour") |
| **A stall in MSI Center never leaves the lights on one colour (2.6.5).** "Did not answer" and "not started" say MSI's kit itself is down: the round ends there, and each colour the app sends tries again, a light whose style didn't take getting it again. Only after 5 s of it does Clokrix say MSI Center isn't answering, and then it first puts the lights back as far as MSI Center answers; the rest stay noted until it answers again. Before, one "did not answer" stopped everything for 30 s with the lights still on the last colour sent (the owner, 2026-12-09: "the CPU color sometime froze on any random color"). The 5 s is constructed. | `mystic::run` (`stalled`), `mystic::PATIENCE`, `Driver::put_back` | `a_stall_in_msi_center_is_tried_again_then_the_lights_go_back`, `a_light_that_stalls_is_tried_again_and_put_back_only_after_a_while` | No stall in the owner's service.log; the freeze was refusals, fixed in the row above. **Reported passed** with it (the owner, 2026-12-10: "all fans follow now, same colour") |
| **Each area's style and colour are noted first and put back.** Before an area's first change its style and colour are noted (`mystic-saved.json`). They are put back when it is unticked, when lighting stops or Clokrix closes, when the app has not asked for 5 s, when the service stops, and at the service's next start after a crash. A note a crash left is never replaced by Clokrix's own style. | `Driver::put_back`, `mystic::run`, `LocalEngine::shutdown` | `puts_back_what_a_crash_left_without_noting_clokrix_s_own_style`, `drives_the_areas_through_the_worker_and_puts_them_back_after` | **Reported passed** on 2.6.5 (the owner, 2026-12-10: "fans go back when lighting is off") |
| **Rate limit.** At most 30 colours a second, only when the colour changed, and the same colour again after a second, so that one MSI Center missed doesn't stay wrong (10 a second, and no repeat, until 2.6.5; the owner, 2026-11-29: "The light change on the keyboard and CPU is not at all smooth"). In the service an area takes one at most every 15 ms, under the app's gap, so the app's timing never drops one; the worker takes only the newest colour, so a slower MSI Center sets a slower pace itself, which is measured and shown in the view. The app repeats the colour once a second so the service knows it is still there. The limit is constructed: MSI's documentation gives none. | `mystic::GAP`, `mystic::FLOOR`, `mystic::REFRESH`, `Driver::colour`, `Driver::pace`; `MYSTIC_KEEP` (app) | `drives_each_area_in_the_style_msi_lists_for_it_and_not_too_often`, `tells_how_many_colours_a_second_msi_center_keeps_up_with` | MSI Center's pace on the owner's PC, from service.log (2026-11-29 to 2026-12-09): 2 or 3 colours a second 27 times of 29 (once 1, once 5), each call to MSI's kit taking about a tenth of a second for each of the 4 lights. **Reported passed** (2026-12-10, on the released 2.6.5: "fans fade smoothly") |
| **One driver for an MSI board.** While MSI Center answers, OpenRGB's MSI motherboard is neither listed nor driven, and one in Direct goes back to its own mode, so the two never fight for its controller. | `is_msi_board`, `run` (`boards`) | `knows_an_msi_board_from_openrgb_s_names` | **Not checked in the field**: the owner's PC lights through MSI Center, with no OpenRGB (2026-12-10: "go with MSI Center no openRGB needed") |

## A Royal Kludge keyboard, lit by Clokrix (2.6.5)

OpenRGB 1.1 knows no Royal Kludge keyboard, so the app writes to the owner's RK61 (wired) itself:
one HID feature report that sets the whole keyboard's lighting. Its layout was read for behaviour
from two hobby projects that watched RK's own software (rkcu, no licence stated; Rangoli,
GPL-3.0); no code was copied. Nobody had said whether the keyboard keeps each report in its
memory, so the first build sent one every 2 s at most. The owner's field check (2026-11-29)
settled it: with the keys in Clokrix's colour, Clokrix ended and the keyboard unplugged and
plugged back in, it came back in its own rainbow, so it keeps none. Paths are under
`crates/clokrix-core/src/lighting/royal.rs`, `crates/clokrix-core/src/devices/hid_win.rs` and
`src-tauri/src/lighting.rs`. The field column is field check 2.6's.

| Rule | Enforced in | Tests | Field result |
|---|---|---|---|
| **Only the models field-checked.** Sino Wealth's vendor id (258A) is carried by many makers' keyboards, which take other reports; the wrong one could harm them. Only the product ids in `MODELS` are driven: the RK61 RGB wired (258A:004A) first. Another is named among the devices nothing lights. | `royal::model`, `royal::native::find` | `drives_only_the_models_field_checked` | **Reported passed** (2026-11-29: the owner's RK61 is found and follows the screen) |
| **Only the collection that declares the report.** The report (id 0x0A, 65 bytes with the id) goes only to the keyboard's HID collection whose feature reports include id 0x0A and are long enough for it, padded to their length. A driven model without one is logged with its collections, and nothing is sent. | `royal::takes_lighting`, `hid_win::Feature` | `writes_only_to_the_collection_that_declares_the_lighting_report` | **Reported passed** (2026-11-29) |
| **One colour or the rainbow, nothing else.** A report sets every key to one colour in RK's "Ambilight" (effect 0x0F, which the keyboard fades from one colour to the next itself; its "Steady", 0x11, blinked the keys at each until 2.6.5's sixth try) or the flowing rainbow (0x01), at full brightness (Clokrix's own is in the colour), speed 3, sleep "never". No per-key, custom-mode or key-map report is sent: the fade test on the owner's RK61 (2.6.5's fourth try, on the owner's press only, at most 148 reports) found that it keeps per-key colours once unplugged ("the keys were blur after the check", read as blue), so sending them with the screen could wear its memory. | `royal::report`, `royal::AMBILIGHT`, `royal::Order` | `sets_every_key_to_one_colour_it_fades_to_or_back_to_its_rainbow`, `sends_the_rk61_its_colour_green_first` | **Reported passed**: in RK's own app, Ambilight with one colour "stays red and fades smoothly to blue"; from Clokrix (build 3b1b843), "it came back in rainbow, fades are smooth now" (both 2026-11-30), so it keeps none of Ambilight's colours once unplugged, as it kept none of Steady's. The colour order, green first for the RK61 (rkcu's; red first, Rangoli's, made its keys differ from the case, the owner, 2026-11-30), **reported passed** on build 6d9fff0 (the owner, 2026-12-09: "colors match now") |
| **Only when the owner ticks it, once per scene, at most one a second.** A keyboard is driven only while ticked. Each colour blinked its keys in Steady (the owner's video, 2026-11-30); it now fades to each in Ambilight, at the same pace. It takes the screen's colour, not eased, only once it has settled on one at least 6 in OKLab (times 100, constructed: a step anyone sees) from the last it took: within 4 of where it stopped for 400 ms (constructed). At most one a second; a screen whose colour never settles gives it one after 2 s away (constructed). A fade on the screen is then one change (the owner chose "One change per scene"). It is kept open meanwhile; one that refuses is asked again 5 s later, with the screen's colour then. Before: one every 2 s at most until the field check found it keeps no colour; then up to 20 a second, which flickered (the owner, 2026-11-29); then up to 3 a second on each visible change, which still blinked at each. | `royal::Pace`, `colour::apart`, `Target::colour`, `Royal::drive` (app: `ROYAL_RETRY`) | `takes_one_colour_each_time_the_screen_s_settles_on_a_new_one`, `a_jumping_light_gets_the_screen_s_colour_at_once_not_eased` | **Reported passed**: it keeps no colour (the unplug test, in Steady 2026-11-29 and in Ambilight 2026-11-30), and its fades are smooth (2026-11-30). Typing unchanged, **reported passed** on 2.6.5 (the owner, 2026-12-10: "typing works fine") |
| **Its rainbow back on.** Its own effect cannot be read back, so its rainbow goes back on (the owner's choice) when it is unticked, lighting stops, Pro ends or Clokrix closes; and at the next start after a crash (`lighting.json`'s `royal`), unless lighting is about to drive it again. | `Royal::back`, `Royal::release`, `royal_after_crash` | — (Windows only) | **Pending** |
| **No administrator, no service.** The app opens the collection as the signed-in user, for reading and writing, or without access where Windows holds it, as RK's own software does. | `hid_win::Feature::open` | — | **Reported passed** (2026-11-29) |

The keyboards and mice Windows lists that nothing lights are named in the Lighting view, with
their USB ids (from Device Manager's hardware ids); nothing is written to them.

## Windows settings from Clokrix (3.0)

The owner (2026-12-20): "clokrix should be able to do everything, so a user should not go into
the Settings app, Everything should be available in clokrix". Every change is a `Setting`
(`crates/clokrix-core/src/control/`):

- **Checked first** (`Setting::check`): out-of-range values, a path that is not a program's, an
  id that is not a startup entry, DNS servers that are not one or two IP addresses, are refused
  before anything is written.
- **Read back** (`control::win::apply`): after the write, Windows is asked again; a value it did
  not keep is reported as not kept, never as done.
- **Kept with its undo** (`control::log`, the app's `windows-changes.json`): the setting as it
  was before. Changes to one setting within a minute are one change (a slider dragged). Only the
  latest change to a setting can be undone, so nothing is skipped over. What cannot be undone
  (emptying the Recycle Bin, clearing temporary files, flushing DNS) is kept as a record.
- **Administrator rights only through the service**, and only for the kinds in
  `Setting::needs_admin`: GPU scheduling, DNS, startup entries for every user, the services
  Bloatware lists (3.3), and Windows' own temporary files. The service refuses every other kind
  (`LocalEngine::apply_setting`), and the
  app's own engine (no service) changes none of them.
- **A restore point** before the first such change each day (`control::win::restore`,
  `SRSetRestorePointW`), when System Protection is on. Windows makes at most one a day by
  default; without System Protection the change goes ahead.
- **Nothing on the phone**: none of this is offered to a phone.

| Setting | How | Administrator | Read back |
|---|---|---|---|
| Power mode (Windows 11) | `PowerSetActiveOverlayScheme`, the call Windows Settings uses; **not documented**, looked up at run time; without it the button opens Windows Settings | No | `PowerGetEffectiveOverlayScheme` |
| Power plan | `PowerSetActiveScheme` (only a plan `PowerEnumerate` lists) | No | `PowerGetActiveScheme` |
| Screen off and sleep times | `PowerWriteAC/DCValueIndex` on the active plan, then `PowerSetActiveScheme` | No | `PowerReadAC/DCValueIndex` |
| Lid and power button | as above, `GUID_LIDCLOSE_ACTION` / `GUID_POWERBUTTON_ACTION` (the lid only where `GetPwrCapabilities` finds one) | No | as above |
| Game Mode | `HKCU\Software\Microsoft\GameBar` `AutoGameModeEnabled`, as Windows Settings writes it | No | the same value |
| GPU scheduling | `HKLM\…\GraphicsDrivers` `HwSchMode` 2 or 1, as Windows Settings writes it; shown only where a card supports it (`D3DKMTQueryAdapterInfo`, WDDM 2.7 caps); used from the next restart | Yes | the same value; the caps say what runs now |
| A game's graphics card, windowed optimisations, variable refresh rate | `HKCU\Software\Microsoft\DirectX\UserGpuPreferences`, the program's full path, `GpuPreference=…;` as Windows Settings writes it; other keys kept (`control::gpu_pref`) | No | the same value |
| Display mode | `ChangeDisplaySettingsExW`, tested with `CDS_TEST` first; only a mode `EnumDisplaySettingsExW` lists; the page puts the old mode back after 15 s unless kept | No | `ENUM_CURRENT_SETTINGS` |
| HDR | `DisplayConfigSetDeviceInfo` (24H2's HDR state where it has it, else the advanced colour state) | No | the advanced colour info |
| Brightness | DDC/CI `SetMonitorBrightness`; a laptop's screen through WMI `WmiSetBrightness` | No | `GetMonitorBrightness` / `WmiMonitorBrightness` |
| Main display | `ChangeDisplaySettingsExW` with `CDS_SET_PRIMARY`, every display moved with it, stored then applied together | No | `MONITORINFOF_PRIMARY` |
| Startup apps | the `StartupApproved` value Task Manager writes (2 on, 3 off with the time); the program's own entry never touched; only an entry that is there | Yours: no. Every user's: yes | the same value |
| A Store app's startup entry (3.3) | its `State` under the package's own `SystemAppData` key, as Task Manager writes it (2 on, 1 off); only an entry that is there | No | the same value |
| A service Bloatware lists (3.3) | `ChangeServiceConfigW` (its start only), then `ControlService` or `StartServiceW`; `Setting::check` refuses every service `bloat::catalogue` does not name | Yes | `QueryServiceConfigW` and `QueryServiceStatusEx` |
| Volume and mute | `IAudioEndpointVolume` | No | the same interface |
| Wi-Fi and Bluetooth radios | `Windows.Devices.Radios` (after `RequestAccessAsync`) | No | `Radio.State` |
| Wi-Fi network | `WlanConnect` with a saved profile only; others are joined from Windows' list | No | the network list |
| DNS | `SetInterfaceDnsSettings` (Windows 10 2004 and later), an adapter that is up only | Yes | `GetInterfaceDnsSettings` |
| Flush DNS | Windows' own `ipconfig /flushdns` | No | its exit code |
| Recycle Bin | `SHQueryRecycleBinW`, `SHEmptyRecycleBinW` (the page asks first) | No | the query again |
| Temporary files | files a week old or more in `%TEMP%`, or `%SystemRoot%\Temp` by the service; files in use skipped; links and junctions never followed (`control::storage`) | Windows': yes | a count again |

What Windows lets no other program change has one button each, to that exact Windows Settings
page (`SETTINGS_PAGES` in `src-tauri/src/controls.rs`, the only pages it opens): display scale,
Night light, the default sound device, Do not disturb and Airplane mode.

**Tests**: `control::tests` (refused values, admin kinds, Task Manager's value), `control::log`
(merging, undo order, records kept), `control::gpu_pref` (Windows' strings, unknown keys kept),
`control::storage` (only week-old files, links not followed, sizes), `control::restarts`,
`control::battery`, `control::words`; on Windows in CI, `control::win::tests` read every
setting and change none.

## Bloatware (3.3)

- **A fixed list** (`bloat::catalogue`), never a guess. The page names an entry by its id; the
  packages, services, programs and processes that means are found again on the PC before anything
  is done (`bloat::find`). A test holds what Windows needs off the list.
- **Stopping** is the two settings above, then its processes ended (`actions::process::end`, which
  never ends Windows' own or Clokrix's).
- **Removing** a Store app is `PackageManager.RemovePackageAsync`, for this user, as Windows
  Settings does it. A desktop program's own uninstaller is opened, by the command its entry in
  Installed apps gives or `msiexec /X` with its product code; Clokrix answers nothing in it.
- **Asked first**, with the names of what goes. Neither removal can be undone, and both are kept on
  record in Changes Clokrix made.

**Tests**: `bloat::tests`; on Windows in CI, `bloat::win::tests` read what is there and change none.

## A game's own settings file (3.3)

- **Which games:** Unreal Engine's `GameUserSettings.ini`, Counter-Strike 2's `cs2_video.txt`,
  GTA V's `settings.xml` and Red Dead Redemption 2's `system.xml` (`gaming::tune::files`).
- **What is written:** only settings the file already has, only from one value the game's menu
  writes to another it writes, and only downwards. The rest of the file stays byte for byte.
- **When:** only while the game is closed. The new file is written beside the old one and put in its
  place, so a power cut leaves one of them whole. A file set to read-only is left alone.
- **Undo** puts each setting back where it was, except one the player has changed since.
- **Anti-cheat:** a game with one beside it has this part off until the owner ticks it. Valorant,
  Apex Legends, Marvel Rivals and PUBG are never touched ([`anti-cheat.md`](anti-cheat.md)).

**Tests**: `gaming::tune::tests` (constructed files in each game's layout), and
`gaming::tune::win::tests`.

## Starting a game (3.4)

Gaming's list comes from the stores' own records, which are only read: Steam's
`libraryfolders.vdf` and `appmanifest_*.acf`, the Epic Games Launcher's `*.item` manifests, and
GOG's and Ubisoft Connect's registry keys (`gaming::library`).

- **The page names a game by its id only**, and it is found again in those records before it is
  started. An id, a folder or a program that does not fit is no game: a Steam id is digits, an Epic
  name is letters, digits, `-`, `_` and `.`, and a program is inside its game's folder.
- **Started by its store's own address** (`steam://rungameid/<id>`, `com.epicgames.launcher://…`,
  `uplay://launch/<id>/0`), or a GOG game by the program its key names. Windows asks first where
  that program needs an administrator.
- **Tune and play** does what the Tune button does, with the same Undo, except that a game not yet
  seen to run under its goal keeps its own settings (`tune::at_play`).
- **Covers** are the pictures Steam keeps of the player's library. None is fetched.

## Recording a game (3.6)

| Rule | Enforced in | Tests |
|---|---|---|
| **Off until the owner turns it on.** | `clips::Settings::default` (`on: false`) | `settings_are_held_to_what_is_on_offer` (`clips/tests.rs`) |
| **Only a game Clokrix follows, only while it is in front, and only its window.** Another program in front stops the recording at once, and the picture is cut to the inside of the game's window. | `clips::record::front`, `clips::crop`, `clips::ring::Clock` | `only_the_games_window_is_kept`, `a_window_of_another_program_is_not_the_game`, `the_clock_stands_still_while_the_game_is_away` |
| **Nothing is written before the owner asks,** and nothing is sent anywhere. A clip is written beside its final name first, so half of one is never found. | `clips::record::{writer, Take::write}` | `the_last_seconds_become_a_video_windows_reads` (Windows' own reader opens the file) |
| **Never the microphone.** Only the loopback of what the PC plays is opened. | `clips::sound::Ears` | None: no code opens a recording device |
| **It ends with the game and with Clokrix.** Its input closes with the app, also when the app is ended from outside. | `clips::record::main`, `src-tauri/src/clips.rs` | The field check |
| **A clip deleted goes to the Recycle Bin,** and the page can name only a file in the clips' folder. | `clips::find`, `clips::win::recycle` | `clips_are_named_for_the_game_and_found_again`, `a_file_goes_to_the_recycle_bin` |

## A Mac's settings from Clokrix (3.2)

The owner (2026-12-21): "add macOS settings to Clokrix". Asked how to make what only an
administrator changes, and whether to use System Events and Finder, the owner chose "macOS password
prompt (Recommended)" and "Include them (Recommended)".

As on Windows, every change is checked before anything runs (`Setting::check`), read as it was,
written, read back, and kept in "Changes Clokrix made" with what undoes it. Nothing here changes
from the phone. The Mac has no service. What macOS takes only from an administrator comes after
macOS's own password window: `osascript` runs a fixed script (`clokrix_mac::admin::ADMIN_SCRIPT`)
that hands one shell line to `do shell script … with administrator privileges`.
- The line holds only fixed tools by their full paths (`/usr/bin/pmset`, `/usr/sbin/networksetup`,
  `/usr/bin/dscacheutil`, `/usr/bin/killall`).
- Their arguments are checked first and each is single-quoted for the shell.
- The line reaches the script as an argument (`argv`), never spliced into its text.
- Cancelling the window is "Not changed".

| Setting | How it is changed | Asks first | Read back from |
|---|---|---|---|
| Low Power Mode, energy mode, display off, sleep, Wake for network access | `pmset -b` or `-c` with the setting's own name; only one `pmset -g custom` lists for that source; minutes up to 3 hours | the password window | `pmset -g custom` |
| DNS | `networksetup -setdnsservers`, a service from `-listnetworkserviceorder` only, one or two IP addresses or `Empty` | the password window | `networksetup -getdnsservers` |
| Flush DNS | `dscacheutil -flushcache`, then `killall -HUP mDNSResponder`, as Apple's support article says | the password window | the exit code |
| Display mode | CoreGraphics `CGConfigureDisplayWithDisplayMode`, a mode the display lists (Retina first), kept permanently | No | `CGDisplayCopyDisplayMode` |
| Main display | `CGConfigureDisplayOrigin`: every display moved by the same amount, the new one at (0, 0) | No | `CGDisplayIsMain` |
| Volume, mute, default device | CoreAudio's `kAudioDevicePropertyVolumeScalar` (the main element, else channels 1 and 2), `kAudioDevicePropertyMute`, the system's default output or input | No | the same properties |
| Wi-Fi on or off | CoreWLAN `setPower:error:` | Only if an administrator set Wi-Fi to need one | `powerOn` |
| Launch agents | `launchctl enable` or `disable gui/<you>/<label>`, a label found in `~/Library/LaunchAgents` or `/Library/LaunchAgents` only; from your next login | No | `launchctl print-disabled` |
| Login items | System Events: `delete` the item for that app, or `make login item` with its path (the Undo) | macOS asks to let Clokrix control System Events (below); Clokrix asks only when you show them | System Events' list |
| Light or Dark | System Events' `appearance preferences` | as above | `defaults read -g AppleInterfaceStyle` |
| The Trash | Finder's `empty trash` (the page asks first); its count from Finder | macOS asks to let Clokrix control Finder (below); Clokrix asks only when you count it | Finder's count |
| Temporary files | files a week old or more in your `$TMPDIR` (`control::storage`, as on Windows) | No | a count again |

**Controlling System Events and Finder** takes two things from the app itself:
- its signature carries `com.apple.security.automation.apple-events`
  (`src-tauri/Entitlements.plist`), what Apple asks of an app with the hardened runtime, which
  Tauri signs with;
- its `Info.plist` has the words macOS shows (`NSAppleEventsUsageDescription`).

macOS asks the first time and keeps the answer for that signature. Signed ad hoc, each version has
its own, so macOS asks again after an update (`docs/signing.md`). So the page keeps "it answered"
for one version (`src/mac-permission.ts`), and after an update waits for a click again.

Read only, with nothing changed:
- restarts from `last reboot` and `last shutdown` (`control::restarts::from_boots`);
- updates from `softwareupdate --list`;
- Bluetooth's state from `system_profiler`.

What macOS lets no other app change opens its System Settings page (`MAC_SETTINGS_PAGES` in
`src-tauri/src/controls.rs`, the only pages it opens): brightness, Night Shift, True Tone, HDR,
Bluetooth on or off, and choosing a Wi-Fi network, whose names need Location access.

**Tests**:
- Linux runs the parsers on answers in each command's own layout, the quoting, the scripts taking
  values only as `argv`, the checks and the words: `clokrix_mac::prefs`, `admin`, `sound`,
  `displays`, and `control::tests`, `control::words`, `control::restarts`.
- On GitHub's Mac (CI), `control::mac::this_mac` reads every card, and the live test prints them.
  It also sets a volume to what it is and the display to its own mode. Nothing there asks System
  Events, Finder or the password window: no one is at GitHub's Mac to answer.
- `controls::tests::the_mac_app_may_ask_to_control_another` keeps the entitlement and the words in
  the app; `src/mac-permission.test.ts` the asking again after an update.
- The rest is the owner's field check on a MacBook (`docs/field-check-3.2.md`).
