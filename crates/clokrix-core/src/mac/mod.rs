//! The Mac's live readings (3.1), in the registry's and the snapshot's names, as the Windows
//! providers give them. What each tick read (`clokrix_mac`) goes in through the functions here,
//! which build and are tested anywhere; [`providers`] reads a real Mac and builds only there.
//!
//! - CPU: each core's load from its ticks; each cluster's clock from IOReport's time at each
//!   step of its clock table (efficiency cores are numbered first); power from IOReport's
//!   energy; its temperature the hottest of the SMC's CPU sensors.
//! - GPU: how busy it is (`PerformanceStatistics`), its clock and power (IOReport), its
//!   temperature (SMC) and the memory it has in use (it shares the system's).
//! - Fans: their speed and range (SMC), read only.
//! - Memory as Activity Monitor counts it; processes, network and volumes.

use std::collections::HashMap;

use clokrix_mac::gpu::{GpuInfo, GpuStats};
use clokrix_mac::memory::Summary;
use clokrix_mac::os::{Iface, Proc, Volume};
use clokrix_mac::perf::{load_and_clock, watts, Channel};
use clokrix_mac::smc::{plausible_temp, temp_kind, TempKind};

use crate::control::battery::BatteryHealth;
use crate::registry::{Group, Registry, SensorDesc, SensorKey, Source, Unit};
use crate::snapshot::{
    FanSnapshot, GpuSnapshot, NetKind, NetworkSnapshot, ProcessSnapshot, SensorSnapshot, Status,
    StorageKind, StorageSnapshot,
};

pub mod lists;
#[cfg(target_os = "macos")]
mod live;
/// Screen Recording, for the accent that follows the window behind Clokrix's.
#[cfg(target_os = "macos")]
pub use clokrix_mac::sys::behind::{
    allowed as can_see_behind, ask as ask_to_see_behind, window_number,
};
/// The local time (the weekly report's clock).
#[cfg(target_os = "macos")]
pub use clokrix_mac::sys::host::local_time;

/// A small picture of what shows under Clokrix's window numbered `window`, for the accent that
/// follows it (`crate::accent`). `None` without Screen Recording or a window on screen.
#[cfg(target_os = "macos")]
pub fn behind(window: u32) -> Option<crate::lighting::colour::Thumb> {
    let p = clokrix_mac::sys::behind::under(window)?;
    Some(thumb(&p))
}

/// The picture made small for the colour picker: every pixel read, as macOS made it small.
pub fn thumb(p: &clokrix_mac::behind::Picture) -> crate::lighting::colour::Thumb {
    crate::lighting::colour::Thumb::from_bgra_rows(&p.bgra, p.width, p.height, p.pitch, 1)
}
#[cfg(target_os = "macos")]
pub use live::{batteries, hardware, providers, system};

const MB: f64 = 1024.0 * 1024.0;

/// What a Mac is, read once at start.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Shape {
    /// Efficiency cores; the kernel numbers them before the performance cores.
    pub e_cores: usize,
    pub p_cores: usize,
    /// Clock tables in MHz, lowest step first.
    pub e_table: Vec<f64>,
    pub p_table: Vec<f64>,
    pub gpu_table: Vec<f64>,
    pub gpu: Option<GpuInfo>,
}

/// A fan's speed and range, in rpm.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Fan {
    pub rpm: Option<f64>,
    pub min: Option<f64>,
    pub max: Option<f64>,
}

/// What one tick read from the kernel, IOReport, the SMC and the GPU's entry.
#[derive(Debug, Clone, Default)]
pub struct Tick {
    /// Each core's ticks (user, system, idle, nice).
    pub ticks: Vec<[u32; 4]>,
    /// IOReport's change since the last tick.
    pub channels: Vec<Channel>,
    /// Seconds since the last tick.
    pub secs: f64,
    /// The SMC's temperature keys and their readings.
    pub temps: Vec<(String, f64)>,
    pub fans: Vec<Fan>,
    pub gpu: Option<GpuStats>,
    /// The whole Mac's power from the SMC (`PSTR`).
    pub system_w: Option<f64>,
}

fn sensor(
    reg: &mut Registry,
    id: &str,
    group: Group,
    name: &str,
    unit: Unit,
    source: Source,
) -> SensorKey {
    reg.register(SensorDesc::new(id, group, name, unit, source).with_history())
}

/// The CPU's, GPU's and fans' sensors.
pub struct Sensors {
    shape: Shape,
    cpu_usage: SensorKey,
    cpu_clock: SensorKey,
    cpu_temp: SensorKey,
    cpu_power: SensorKey,
    core_usage: Vec<SensorKey>,
    core_clock: Vec<SensorKey>,
    gpu_usage: SensorKey,
    gpu_clock: SensorKey,
    gpu_temp: SensorKey,
    gpu_power: SensorKey,
    gpu_memory: SensorKey,
    system_power: SensorKey,
    fans: Vec<SensorKey>,
    last_ticks: Option<Vec<[u32; 4]>>,
}

impl Sensors {
    pub fn new(shape: Shape, reg: &mut Registry) -> Self {
        use Group::*;
        use Unit::*;
        let cores = shape.e_cores + shape.p_cores;
        let per_core = |reg: &mut Registry, what: &str, label: &str, unit, source| {
            (0..cores)
                .map(|n| {
                    reg.register(SensorDesc::new(
                        format!("cpu.core{n}.{what}"),
                        Cpu,
                        format!("Core #{n} {label}"),
                        unit,
                        source,
                    ))
                })
                .collect()
        };
        Sensors {
            cpu_usage: sensor(
                reg,
                "cpu.usage.total",
                Cpu,
                "CPU Total",
                Percent,
                Source::Os,
            ),
            cpu_clock: sensor(
                reg,
                "cpu.clock.current",
                Cpu,
                "CPU Clock",
                Mhz,
                Source::IoReport,
            ),
            cpu_temp: sensor(
                reg,
                "cpu.temp.package",
                Cpu,
                "CPU (hottest sensor)",
                Celsius,
                Source::Smc,
            ),
            cpu_power: sensor(
                reg,
                "cpu.power.package",
                Cpu,
                "CPU Power",
                Watt,
                Source::IoReport,
            ),
            core_usage: per_core(reg, "usage", "Usage", Percent, Source::Os),
            core_clock: per_core(reg, "clock", "Clock", Mhz, Source::IoReport),
            gpu_usage: sensor(reg, "gpu.0.usage", Gpu, "GPU Usage", Percent, Source::Os),
            gpu_clock: sensor(
                reg,
                "gpu.0.clock.core",
                Gpu,
                "GPU Clock",
                Mhz,
                Source::IoReport,
            ),
            gpu_temp: sensor(
                reg,
                "gpu.0.temp.edge",
                Gpu,
                "GPU (hottest sensor)",
                Celsius,
                Source::Smc,
            ),
            gpu_power: sensor(reg, "gpu.0.power", Gpu, "GPU Power", Watt, Source::IoReport),
            gpu_memory: sensor(
                reg,
                "gpu.0.vram.used",
                Gpu,
                "GPU Memory in Use",
                Megabyte,
                Source::Os,
            ),
            system_power: sensor(reg, "power.system", Power, "Mac Power", Watt, Source::Smc),
            fans: Vec::new(),
            last_ticks: None,
            shape,
        }
    }

    /// Each cluster kind's clock (efficiency, performance) from IOReport's channels.
    fn cluster_clocks(&self, channels: &[Channel]) -> (Option<f64>, Option<f64>) {
        let mut e = Vec::new();
        let mut p = Vec::new();
        for c in channels
            .iter()
            .filter(|c| c.group == "CPU Stats" && c.subgroup.contains("Complex"))
        {
            let (table, into) = match c.name.as_bytes().first() {
                Some(b'E') => (&self.shape.e_table, &mut e),
                Some(b'P') => (&self.shape.p_table, &mut p),
                _ => continue,
            };
            if let Some((_, mhz)) = load_and_clock(&c.states, table) {
                into.push(mhz);
            }
        }
        let mean = |v: &[f64]| (!v.is_empty()).then(|| v.iter().sum::<f64>() / v.len() as f64);
        (mean(&e), mean(&p))
    }

    pub fn apply(&mut self, t: &Tick, reg: &mut Registry, snap: &mut SensorSnapshot) {
        // CPU.
        let loads = self
            .last_ticks
            .replace(t.ticks.clone())
            .map(|before| clokrix_mac::perf::core_loads(&before, &t.ticks))
            .unwrap_or_default();
        let total = (!loads.is_empty()).then(|| loads.iter().sum::<f64>() / loads.len() as f64);
        snap.cpu.usage_total = reg.set(self.cpu_usage, total);
        for (k, v) in self.core_usage.iter().zip(&loads) {
            reg.set(*k, Some(*v));
        }
        snap.cpu.usage_per_core = loads;
        let (e_mhz, p_mhz) = self.cluster_clocks(&t.channels);
        // A core takes its cluster's clock; with one kind missing, the other's.
        let per_core: Vec<f64> = (0..self.shape.e_cores + self.shape.p_cores)
            .filter_map(|n| {
                if n < self.shape.e_cores {
                    e_mhz.or(p_mhz)
                } else {
                    p_mhz.or(e_mhz)
                }
            })
            .collect();
        for (k, v) in self.core_clock.iter().zip(&per_core) {
            reg.set(*k, Some(*v));
        }
        snap.cpu.mhz_per_core = per_core;
        let clock = match (e_mhz, p_mhz) {
            (Some(e), Some(p)) => Some(e.max(p)),
            (e, p) => e.or(p),
        };
        snap.cpu.mhz_current = reg.set(self.cpu_clock, clock);
        let energy = |name: &str| {
            t.channels
                .iter()
                .filter(|c| c.group == "Energy Model" && c.name == name)
                .filter_map(|c| watts(c.value, &c.unit, t.secs))
                .reduce(|a, b| a + b)
        };
        snap.cpu.power_pkg_w = reg.set(self.cpu_power, energy("CPU Energy"));
        let hottest = |kind: TempKind| {
            t.temps
                .iter()
                .filter(|(k, c)| temp_kind(k) == Some(kind) && plausible_temp(*c))
                .map(|(_, c)| *c)
                .reduce(f64::max)
        };
        snap.cpu.temp_package = reg.set(self.cpu_temp, hottest(TempKind::Cpu));

        // GPU: Apple silicon's is one, built in.
        if let Some(info) = &self.shape.gpu {
            let stats = t.gpu.unwrap_or_default();
            let clock = t
                .channels
                .iter()
                .find(|c| c.group == "GPU Stats" && c.name == "GPUPH")
                .and_then(|c| load_and_clock(&c.states, &self.shape.gpu_table))
                .map(|(_, mhz)| mhz);
            let g = GpuSnapshot {
                name: info.name.clone(),
                vendor: Some("Apple".into()),
                integrated: Some(true),
                usage: reg.set(self.gpu_usage, stats.busy_pct),
                mhz_core: reg.set(self.gpu_clock, clock),
                temp_edge: reg.set(self.gpu_temp, hottest(TempKind::Gpu)),
                power_w: reg.set(self.gpu_power, energy("GPU Energy")),
                vram_used_mb: reg.set(self.gpu_memory, stats.memory_used.map(|b| b as f64 / MB)),
                ..Default::default()
            };
            snap.gpu = vec![g];
        }

        // Power: the SMC's figure for the whole Mac where it has one.
        snap.power.cpu_w = snap.cpu.power_pkg_w;
        snap.power.gpu_w = snap.gpu.first().and_then(|g| g.power_w);
        snap.power.est_total_w = reg.set(self.system_power, t.system_w.filter(|w| *w > 0.0));

        // Fans, read only.
        while self.fans.len() < t.fans.len() {
            let n = self.fans.len() + 1;
            self.fans.push(sensor(
                reg,
                &format!("fan.{n}"),
                Group::Fans,
                &format!("Fan {n}"),
                Unit::Rpm,
                Source::Smc,
            ));
        }
        snap.fans = t
            .fans
            .iter()
            .zip(&self.fans)
            .enumerate()
            .map(|(i, (f, k))| FanSnapshot {
                name: format!("Fan {}", i + 1),
                rpm: reg.set(*k, f.rpm),
                pct: match (f.rpm, f.min, f.max) {
                    (Some(r), Some(lo), Some(hi)) if hi > lo => {
                        Some(((r - lo) / (hi - lo) * 100.0).clamp(0.0, 100.0))
                    }
                    _ => None,
                },
                min_rpm: f.min,
                max_rpm: f.max,
                status: if f.rpm.is_some() {
                    Status::Ok
                } else {
                    Status::Unknown
                },
                ..Default::default()
            })
            .collect();
    }
}

/// Memory's sensors.
pub struct Memory {
    used: SensorKey,
    available: SensorKey,
}

impl Memory {
    pub fn new(reg: &mut Registry) -> Self {
        Memory {
            used: sensor(
                reg,
                "memory.used",
                Group::Memory,
                "Memory Used",
                Unit::Megabyte,
                Source::Os,
            ),
            available: sensor(
                reg,
                "memory.available",
                Group::Memory,
                "Memory Available",
                Unit::Megabyte,
                Source::Os,
            ),
        }
    }

    /// From Activity Monitor's figures and the swap in use and in total (bytes).
    pub fn apply(
        &self,
        s: &Summary,
        swap: Option<(u64, u64)>,
        reg: &mut Registry,
        snap: &mut SensorSnapshot,
    ) {
        let mb = |b: u64| b as f64 / MB;
        let m = &mut snap.memory;
        m.total_mb = Some(mb(s.total));
        m.used_mb = reg.set(self.used, Some(mb(s.used)));
        m.available_mb = reg.set(self.available, Some(mb(s.available)));
        m.cached_mb = Some(mb(s.cached));
        m.compressed_mb = Some(mb(s.compressed));
        m.free_mb = Some(mb(s.free));
        if let Some((used, total)) = swap {
            m.page_file_used_mb = Some(mb(used));
            m.page_file_total_mb = Some(mb(total));
        }
    }
}

/// The busiest processes, as Task Manager's list shows them: CPU in percent of the whole Mac.
#[derive(Default)]
pub struct Processes {
    last: HashMap<i32, u64>,
}

const TOP_N: usize = 25;

impl Processes {
    /// `secs` since the last call, over `cores` cores; `own` is Clokrix's own process ids.
    pub fn apply(
        &mut self,
        procs: &[Proc],
        secs: f64,
        cores: usize,
        own: &[u32],
        snap: &mut SensorSnapshot,
    ) {
        let span = secs * 1e9 * cores.max(1) as f64;
        let mut next = HashMap::with_capacity(procs.len());
        let mut list: Vec<ProcessSnapshot> = procs
            .iter()
            .map(|p| {
                let cpu = p.cpu_ns.and_then(|ns| {
                    next.insert(p.pid, ns);
                    let before = self.last.get(&p.pid)?;
                    (span > 0.0).then(|| {
                        (ns.saturating_sub(*before) as f64 / span * 100.0).clamp(0.0, 100.0)
                    })
                });
                ProcessSnapshot {
                    pid: p.pid.max(0) as u32,
                    name: p.name.clone(),
                    cpu_pct: cpu,
                    ram_mb: p.resident.map(|b| b as f64 / MB),
                    gpu_pct: None,
                }
            })
            .collect();
        self.last = next;
        let mine: Vec<&ProcessSnapshot> = list.iter().filter(|p| own.contains(&p.pid)).collect();
        if !mine.is_empty() {
            snap.app.cpu_pct = Some(mine.iter().filter_map(|p| p.cpu_pct).sum());
            snap.app.ram_mb = Some(mine.iter().filter_map(|p| p.ram_mb).sum());
        }
        list.sort_by(|a, b| {
            let key = |p: &ProcessSnapshot| (p.cpu_pct.unwrap_or(-1.0), p.ram_mb.unwrap_or(0.0));
            key(b)
                .partial_cmp(&key(a))
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        list.truncate(TOP_N);
        snap.processes = list;
    }
}

/// Interfaces' rates from their counters.
#[derive(Default)]
pub struct Network {
    last: HashMap<String, (u32, u32)>,
}

fn net_kind(name: &str) -> NetKind {
    // On a Mac en0 is the built-in Wi-Fi (MacBooks) or Ethernet (desktops); which one is not in
    // the name, so only an interface that is clearly Ethernet (a USB or Thunderbolt adapter, en1+
    // on a laptop) is not called Wi-Fi.
    if name == "en0" {
        NetKind::Wifi
    } else if name.starts_with("en") {
        NetKind::Ethernet
    } else {
        NetKind::Other
    }
}

impl Network {
    pub fn apply(&mut self, ifaces: &[Iface], secs: f64, snap: &mut SensorSnapshot) {
        let mut next = HashMap::new();
        snap.network = ifaces
            .iter()
            .filter(|i| i.name.starts_with("en") && (i.up || i.rx > 0))
            .map(|i| {
                let rate = |now: u32, before: Option<u32>| {
                    let b = before?;
                    (secs > 0.0).then(|| f64::from(now.wrapping_sub(b)) * 8.0 / 1e6 / secs)
                };
                let before = self.last.get(&i.name).copied();
                next.insert(i.name.clone(), (i.rx, i.tx));
                NetworkSnapshot {
                    id: i.name.clone(),
                    adapter: i.name.clone(),
                    kind: net_kind(&i.name),
                    connected: i.up && (i.rx > 0 || i.tx > 0),
                    primary: i.name == "en0",
                    down_mbps: rate(i.rx, before.map(|b| b.0)),
                    up_mbps: rate(i.tx, before.map(|b| b.1)),
                    received_mb: Some(f64::from(i.rx) / 1e6),
                    sent_mb: Some(f64::from(i.tx) / 1e6),
                    ..Default::default()
                }
            })
            .collect();
        self.last = next;
    }
}

/// The volumes a person sees in Finder, as drives.
pub fn apply_volumes(volumes: &[Volume], snap: &mut SensorSnapshot) {
    snap.storage = volumes
        .iter()
        .enumerate()
        .map(|(n, v)| {
            // The startup disk's own name is not in what `getfsstat` gives; Apple's word for it is.
            let name = if v.mount == "/" {
                "Startup disk".to_string()
            } else {
                v.mount.rsplit('/').next().unwrap_or(&v.mount).to_string()
            };
            StorageSnapshot {
                id: format!("disk{n}"),
                model: name,
                volumes: v.mount.clone(),
                kind: StorageKind::default(),
                capacity_mb: Some(v.total as f64 / MB),
                used_mb: Some(v.total.saturating_sub(v.free) as f64 / MB),
                free_mb: Some(v.free as f64 / MB),
                ..Default::default()
            }
        })
        .collect();
}

/// A MacBook's battery as the Battery card shows it: capacities in mAh.
pub fn battery_health(b: &clokrix_mac::battery::Battery) -> BatteryHealth {
    BatteryHealth {
        name: Some("Built-in battery".into()),
        maker: None,
        chemistry: None,
        designed: b.design_mah,
        full: b.full_mah,
        now: b.now_mah,
        relative: false,
        mah: true,
        health: b.health_pct(),
        cycles: b.cycles,
        rate: b.watts().map(|w| (w * 1000.0).round() as i32),
        plugged: b.plugged_in,
        charging: b.charging,
        minutes: b.minutes_left,
    }
}

#[cfg(test)]
mod tests;
