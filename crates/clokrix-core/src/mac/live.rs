//! Reads a real Mac each tick (3.1), through `clokrix_mac::sys`.

use std::time::Instant;

use clokrix_mac::sys::host::{self, Host};
use clokrix_mac::sys::iokit::{self, Entry};
use clokrix_mac::sys::ioreport::Reporter;
use clokrix_mac::sys::smc::Smc;
use clokrix_mac::sys::{net, procs, volumes};
use clokrix_mac::{gpu, memory, perf, smc};

use super::*;
use crate::engine::ClientPids;
use crate::provider::{BoxError, Provider};

/// The Mac's providers, in poll order: the sensors, then memory, processes, network and volumes
/// (read last, just before the snapshot goes out, as on Windows).
pub fn providers(clients: ClientPids) -> Vec<Box<dyn Provider>> {
    vec![
        Box::new(SensorsProvider::default()),
        Box::new(SystemProvider::new(clients)),
    ]
}

/// IOReport's groups read: energy, and the time at each clock of the CPU's clusters and the GPU.
const GROUPS: [(&str, Option<&str>); 3] = [
    ("Energy Model", None),
    ("CPU Stats", Some("CPU Complex Performance States")),
    ("GPU Stats", Some("GPU Performance States")),
];

fn shape(cores: usize) -> Shape {
    let e = host::sysctl_u64("hw.perflevel1.logicalcpu").unwrap_or(0) as usize;
    let p = host::sysctl_u64("hw.perflevel0.logicalcpu").unwrap_or(0) as usize;
    // A virtual Mac may have no performance levels: then every core is counted as one kind.
    let (e, p) = if e + p == cores { (e, p) } else { (0, cores) };
    let pmgr = iokit::services("AppleARMIODevice")
        .into_iter()
        .find(|e| e.name().as_deref() == Some("pmgr"))
        .and_then(|e| e.props());
    let table = |key: &str| {
        pmgr.as_ref()
            .and_then(|p| p.get(key))
            .and_then(|v| v.as_data())
            .map(perf::table_mhz)
            .unwrap_or_default()
    };
    Shape {
        e_cores: e,
        p_cores: p,
        e_table: table("voltage-states1-sram"),
        p_table: table("voltage-states5-sram"),
        gpu_table: table("voltage-states9"),
        gpu: iokit::services("IOAccelerator")
            .first()
            .and_then(|g| g.props())
            .and_then(|p| gpu::info(&p)),
    }
}

#[derive(Default)]
struct SensorsProvider {
    host: Option<Host>,
    smc: Option<Smc>,
    temp_keys: Vec<String>,
    fans: u8,
    reporter: Option<Reporter>,
    gpu: Option<Entry>,
    sensors: Option<Sensors>,
    last: Option<Instant>,
}

impl Provider for SensorsProvider {
    fn name(&self) -> &'static str {
        "mac"
    }

    fn init(&mut self, reg: &mut Registry) -> Result<(), BoxError> {
        let h = Host::new();
        let cores = h.cpu_ticks().len();
        if cores == 0 {
            return Err("no CPU ticks from the kernel".into());
        }
        let shape = shape(cores);
        let mut smc = Smc::open();
        if let Some(s) = smc.as_mut() {
            self.temp_keys = s
                .keys()
                .into_iter()
                .filter(|k| {
                    matches!(
                        smc::temp_kind(k),
                        Some(smc::TempKind::Cpu | smc::TempKind::Gpu)
                    )
                })
                .collect();
            self.fans = s.read("FNum").unwrap_or(0.0).clamp(0.0, 8.0) as u8;
        }
        self.reporter = Reporter::new(&GROUPS);
        log::info!(
            "mac: {} efficiency and {} performance cores, clock tables {}/{}/{} steps, GPU {:?}, \
             SMC {} ({} temperatures, {} fans), IOReport {}",
            shape.e_cores,
            shape.p_cores,
            shape.e_table.len(),
            shape.p_table.len(),
            shape.gpu_table.len(),
            shape.gpu.as_ref().map(|g| g.name.as_str()),
            if smc.is_some() { "open" } else { "absent" },
            self.temp_keys.len(),
            self.fans,
            if self.reporter.is_some() {
                "subscribed"
            } else {
                "absent"
            },
        );
        self.smc = smc;
        self.gpu = iokit::services("IOAccelerator").into_iter().next();
        self.sensors = Some(Sensors::new(shape, reg));
        self.host = Some(h);
        Ok(())
    }

    fn poll(&mut self, reg: &mut Registry, snap: &mut SensorSnapshot) -> Result<(), BoxError> {
        let (Some(h), Some(sensors)) = (&self.host, &mut self.sensors) else {
            return Ok(());
        };
        let now = Instant::now();
        let secs = self
            .last
            .replace(now)
            .map_or(0.0, |t| now.duration_since(t).as_secs_f64());
        let mut t = Tick {
            ticks: h.cpu_ticks(),
            channels: self
                .reporter
                .as_mut()
                .map(Reporter::delta)
                .unwrap_or_default(),
            secs,
            gpu: self.gpu.as_ref().map(|g| {
                let mut d = clokrix_mac::value::Dict::new();
                if let Some(v) = g.prop("PerformanceStatistics") {
                    d.insert("PerformanceStatistics".into(), v);
                }
                gpu::stats(&d)
            }),
            ..Default::default()
        };
        if let Some(s) = self.smc.as_mut() {
            t.temps = self
                .temp_keys
                .iter()
                .filter_map(|k| Some((k.clone(), s.read(k)?)))
                .collect();
            t.fans = (0..self.fans)
                .map(|i| {
                    let [speed, lo, hi] = smc::fan_keys(i);
                    Fan {
                        rpm: s.read(&speed),
                        min: s.read(&lo),
                        max: s.read(&hi),
                    }
                })
                .collect();
            t.system_w = s.read("PSTR");
        }
        sensors.apply(&t, reg, snap);
        Ok(())
    }
}

struct SystemProvider {
    host: Host,
    clients: ClientPids,
    memory: Option<Memory>,
    processes: Processes,
    network: Network,
    page: u64,
    total: u64,
    cores: usize,
    timebase: (u32, u32),
    last: Option<Instant>,
    volumes_read: Option<Instant>,
}

impl SystemProvider {
    fn new(clients: ClientPids) -> Self {
        SystemProvider {
            host: Host::new(),
            clients,
            memory: None,
            processes: Processes::default(),
            network: Network::default(),
            page: 16_384,
            total: 0,
            cores: 1,
            timebase: (1, 1),
            last: None,
            volumes_read: None,
        }
    }
}

impl Provider for SystemProvider {
    fn name(&self) -> &'static str {
        "mac-system"
    }

    fn init(&mut self, reg: &mut Registry) -> Result<(), BoxError> {
        self.page = host::sysctl_u64("hw.pagesize").unwrap_or(16_384);
        self.total = host::sysctl_u64("hw.memsize").ok_or("no memory size")?;
        self.cores = self.host.cpu_ticks().len().max(1);
        self.timebase = host::timebase();
        self.memory = Some(Memory::new(reg));
        Ok(())
    }

    fn poll(&mut self, reg: &mut Registry, snap: &mut SensorSnapshot) -> Result<(), BoxError> {
        let now = Instant::now();
        let secs = self
            .last
            .replace(now)
            .map_or(0.0, |t| now.duration_since(t).as_secs_f64());
        if let (Some(m), Some(pages)) = (&self.memory, self.host.pages()) {
            m.apply(
                &memory::summary(&pages, self.page, self.total),
                host::swap(),
                reg,
                snap,
            );
        }
        let mut own = crate::lock(&self.clients).clone();
        own.push(std::process::id());
        self.processes
            .apply(&procs::list(self.timebase), secs, self.cores, &own, snap);
        self.network.apply(&net::interfaces(), secs, snap);
        // Space changes slowly: volumes every 10 s, kept in between.
        if self
            .volumes_read
            .is_none_or(|t| now.duration_since(t).as_secs() >= 10)
        {
            self.volumes_read = Some(now);
            apply_volumes(&volumes::list(), snap);
        }
        Ok(())
    }
}

/// What My PC and the inventory show of this Mac: its chip, cores, memory, model and GPU.
pub fn hardware(hw: &mut crate::info::HardwareId) {
    let n = |k: &str| host::sysctl_u64(k).and_then(|v| u32::try_from(v).ok());
    hw.cpu.vendor = Some("Apple".into());
    hw.cpu.brand = host::sysctl_text("machdep.cpu.brand_string");
    hw.cpu.cores = n("hw.physicalcpu");
    hw.cpu.threads = n("hw.logicalcpu").or(hw.cpu.threads);
    hw.cpu.performance_cores = n("hw.perflevel0.physicalcpu");
    hw.cpu.efficiency_cores = n("hw.perflevel1.physicalcpu");
    hw.cpu.hybrid = hw.cpu.efficiency_cores.is_some_and(|e| e > 0);
    hw.cpu.packages = Some(1);
    let shape = shape(hw.cpu.threads.unwrap_or(0) as usize);
    hw.cpu.max_mhz = shape
        .p_table
        .last()
        .copied()
        .or(shape.e_table.last().copied());
    hw.memory.total_mb = host::sysctl_u64("hw.memsize").map(|b| b as f64 / MB);
    hw.board.system_manufacturer = Some("Apple".into());
    hw.board.system_product = host::sysctl_text("hw.model");
    hw.board.manufacturer = Some("Apple".into());
    hw.gpus = shape
        .gpu
        .map(|g| crate::info::GpuId {
            name: match g.cores {
                Some(c) => format!("{} ({c}-core GPU)", g.name),
                None => g.name,
            },
            vendor: Some("Apple".into()),
            shared_mb: hw.memory.total_mb,
            ..Default::default()
        })
        .into_iter()
        .collect();
}

/// What the System view shows of macOS: its name, version and build, and when the Mac started.
pub fn system(info: &mut crate::info::SystemInfo) {
    info.os.name = Some("macOS".into());
    info.os.display_version = host::sysctl_text("kern.osproductversion");
    info.os.build = host::sysctl_text("kern.osversion");
    info.boot_time = host::boot_time();
}

/// The MacBook's battery for the Battery card; none on a Mac without one.
pub fn batteries() -> Vec<BatteryHealth> {
    iokit::services("AppleSmartBattery")
        .iter()
        .filter_map(|e| e.props())
        .filter_map(|p| clokrix_mac::battery::from_props(&p))
        .map(|b| battery_health(&b))
        .collect()
}
