//! Clokrix's readings on a Mac (3.1): Apple silicon on macOS 14 or later.
//!
//! The decoders (`smc`, `perf`, `memory`, `battery`, `gpu`, `behind`) work on plain values, so
//! they build and are tested on any platform. [`sys`] makes the calls into macOS (IOKit, the
//! SMC's user client, IOReport, mach, libproc and ScreenCaptureKit) and builds only on a Mac; it
//! reads and never writes. Nothing here needs administrator rights.

pub mod admin;
pub mod battery;
pub mod behind;
pub mod disks;
pub mod displays;
pub mod gpu;
pub mod gpubench;
pub mod memory;
pub mod netinfo;
pub mod os;
pub mod perf;
pub mod prefs;
pub mod smc;
pub mod sound;
#[cfg(target_os = "macos")]
pub mod sys;
pub mod value;
