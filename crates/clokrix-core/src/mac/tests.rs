use super::*;
use clokrix_mac::perf::State;

fn st(name: &str, residency: i64) -> State {
    State {
        name: name.into(),
        residency,
    }
}

fn ch(
    group: &str,
    subgroup: &str,
    name: &str,
    unit: &str,
    value: i64,
    states: Vec<State>,
) -> Channel {
    Channel {
        group: group.into(),
        subgroup: subgroup.into(),
        name: name.into(),
        unit: unit.into(),
        value,
        states,
    }
}

/// An M2's shape: 4 efficiency and 4 performance cores, constructed clock tables.
fn m2() -> Shape {
    Shape {
        e_cores: 4,
        p_cores: 4,
        e_table: vec![600.0, 1000.0, 2000.0],
        p_table: vec![660.0, 1500.0, 3500.0],
        gpu_table: vec![400.0, 900.0, 1400.0],
        gpu: Some(GpuInfo {
            name: "Apple M2".into(),
            cores: Some(10),
        }),
    }
}

fn tick(ticks: Vec<[u32; 4]>) -> Tick {
    Tick {
        ticks,
        secs: 1.0,
        channels: vec![
            ch("Energy Model", "", "CPU Energy", "mJ", 4_500, vec![]),
            ch("Energy Model", "", "GPU Energy", "mJ", 1_250, vec![]),
            ch(
                "CPU Stats",
                "CPU Complex Performance States",
                "ECPU",
                "",
                0,
                vec![st("IDLE", 50), st("V0", 0), st("V1", 50), st("V2", 0)],
            ),
            ch(
                "CPU Stats",
                "CPU Complex Performance States",
                "PCPU",
                "",
                0,
                vec![st("IDLE", 10), st("V0", 0), st("V1", 0), st("V2", 90)],
            ),
            ch(
                "GPU Stats",
                "GPU Performance States",
                "GPUPH",
                "",
                0,
                vec![st("OFF", 75), st("P1", 25)],
            ),
        ],
        temps: vec![
            ("Tp01".into(), 61.5),
            ("Tp05".into(), 64.0),
            ("Te05".into(), 48.0),
            ("Tg0f".into(), 52.0),
            ("Tp09".into(), 0.0),
            ("TB0T".into(), 31.0),
        ],
        fans: vec![Fan {
            rpm: Some(2_400.0),
            min: Some(1_200.0),
            max: Some(6_000.0),
        }],
        gpu: Some(GpuStats {
            busy_pct: Some(37.0),
            memory_used: Some(512 << 20),
        }),
        system_w: Some(18.5),
    }
}

#[test]
fn cpu_gpu_fans_and_power_in_the_snapshot_and_registry() {
    let mut reg = Registry::new();
    let mut s = Sensors::new(m2(), &mut reg);
    let mut snap = SensorSnapshot::default();
    // The first tick has nothing to compare the ticks with.
    s.apply(&tick(vec![[0, 0, 100, 0]; 8]), &mut reg, &mut snap);
    assert_eq!(snap.cpu.usage_total, None);
    let mut next = vec![[0, 0, 200, 0]; 8];
    next[0] = [50, 50, 100, 0]; // core 0 fully busy
    s.apply(&tick(next), &mut reg, &mut snap);
    assert_eq!(snap.cpu.usage_per_core[0], 100.0);
    assert_eq!(snap.cpu.usage_total, Some(12.5));
    // Efficiency cores at 1000 MHz, performance cores at 3500.
    assert_eq!(
        snap.cpu.mhz_per_core,
        vec![1000.0, 1000.0, 1000.0, 1000.0, 3500.0, 3500.0, 3500.0, 3500.0]
    );
    assert_eq!(snap.cpu.mhz_current, Some(3500.0));
    assert_eq!(snap.cpu.power_pkg_w, Some(4.5));
    // The hottest plausible CPU sensor; the battery's and an absent one left out.
    assert_eq!(snap.cpu.temp_package, Some(64.0));
    let g = &snap.gpu[0];
    assert_eq!((g.name.as_str(), g.integrated), ("Apple M2", Some(true)));
    assert_eq!(
        (g.usage, g.mhz_core, g.temp_edge, g.power_w),
        (Some(37.0), Some(400.0), Some(52.0), Some(1.25))
    );
    assert_eq!(g.vram_used_mb, Some(512.0));
    assert_eq!(
        (snap.power.cpu_w, snap.power.gpu_w, snap.power.est_total_w),
        (Some(4.5), Some(1.25), Some(18.5))
    );
    assert_eq!(snap.fans.len(), 1);
    assert_eq!(
        (snap.fans[0].rpm, snap.fans[0].pct),
        (Some(2_400.0), Some(25.0))
    );
    for id in [
        "cpu.usage.total",
        "cpu.core7.clock",
        "cpu.temp.package",
        "gpu.0.power",
        "fan.1",
        "power.system",
    ] {
        assert!(reg.get(id).and_then(|s| s.value).is_some(), "{id} not set");
    }
}

#[test]
fn a_mac_without_smc_or_ioreport_still_shows_load() {
    // GitHub's virtual Macs: no SMC, no IOReport, no GPU statistics.
    let mut reg = Registry::new();
    let shape = Shape {
        e_cores: 0,
        p_cores: 3,
        ..Default::default()
    };
    let mut s = Sensors::new(shape, &mut reg);
    let mut snap = SensorSnapshot::default();
    let bare = |t| Tick {
        ticks: vec![t; 3],
        secs: 1.0,
        ..Default::default()
    };
    s.apply(&bare([0, 0, 0, 0]), &mut reg, &mut snap);
    s.apply(&bare([30, 0, 70, 0]), &mut reg, &mut snap);
    assert_eq!(snap.cpu.usage_total, Some(30.0));
    assert!(snap.cpu.mhz_per_core.is_empty());
    assert_eq!(
        (
            snap.cpu.mhz_current,
            snap.cpu.temp_package,
            snap.cpu.power_pkg_w
        ),
        (None, None, None)
    );
    assert!(snap.gpu.is_empty() && snap.fans.is_empty());
    assert_eq!(snap.power.est_total_w, None);
}

#[test]
fn memory_like_activity_monitor() {
    let mut reg = Registry::new();
    let m = Memory::new(&mut reg);
    let mut snap = SensorSnapshot::default();
    let s = Summary {
        total: 8 << 30,
        used: 5 << 30,
        app: 3 << 30,
        wired: 1 << 30,
        compressed: 1 << 30,
        cached: 2 << 30,
        available: 3 << 30,
        free: 1 << 29,
    };
    m.apply(&s, Some((1 << 30, 2 << 30)), &mut reg, &mut snap);
    let mm = &snap.memory;
    assert_eq!(
        (mm.total_mb, mm.used_mb, mm.available_mb),
        (Some(8192.0), Some(5120.0), Some(3072.0))
    );
    assert_eq!(
        (mm.compressed_mb, mm.cached_mb, mm.free_mb),
        (Some(1024.0), Some(2048.0), Some(512.0))
    );
    assert_eq!(
        (mm.page_file_used_mb, mm.page_file_total_mb),
        (Some(1024.0), Some(2048.0))
    );
    assert_eq!(reg.get("memory.used").and_then(|s| s.value), Some(5120.0));
}

fn proc(pid: i32, name: &str, cpu_ns: Option<u64>, resident: Option<u64>) -> Proc {
    Proc {
        pid,
        name: name.into(),
        cpu_ns,
        resident,
    }
}

#[test]
fn processes_busiest_first_and_clokrix_own() {
    let mut p = Processes::default();
    let mut snap = SensorSnapshot::default();
    let first = [
        proc(10, "Safari", Some(0), Some(300 << 20)),
        proc(20, "Clokrix", Some(0), Some(90 << 20)),
        proc(1, "launchd", None, None),
    ];
    p.apply(&first, 1.0, 8, &[20], &mut snap);
    assert!(snap.processes.iter().all(|p| p.cpu_pct.is_none()));
    // Over 1 s on 8 cores: Safari used 2 core-seconds (25 %), Clokrix 0.08 (1 %).
    let next = [
        proc(10, "Safari", Some(2_000_000_000), Some(310 << 20)),
        proc(20, "Clokrix", Some(80_000_000), Some(91 << 20)),
        proc(1, "launchd", None, None),
    ];
    p.apply(&next, 1.0, 8, &[20], &mut snap);
    assert_eq!(snap.processes[0].name, "Safari");
    assert_eq!(snap.processes[0].cpu_pct, Some(25.0));
    assert_eq!(snap.processes[0].ram_mb, Some(310.0));
    assert_eq!(snap.processes[1].cpu_pct, Some(1.0));
    // One macOS keeps from us is listed last, without figures.
    assert_eq!(snap.processes[2].name, "launchd");
    assert_eq!((snap.app.cpu_pct, snap.app.ram_mb), (Some(1.0), Some(91.0)));
}

#[test]
fn network_rates_from_wrapping_counters() {
    let mut n = Network::default();
    let mut snap = SensorSnapshot::default();
    let iface = |name: &str, rx, tx| Iface {
        name: name.into(),
        up: true,
        rx,
        tx,
    };
    n.apply(
        &[
            iface("en0", u32::MAX - 999_999, 0),
            iface("lo0", 5, 5),
            iface("utun3", 1, 1),
        ],
        1.0,
        &mut snap,
    );
    assert_eq!(snap.network.len(), 1);
    assert_eq!(snap.network[0].down_mbps, None);
    // 2,000,000 bytes received across the wrap in 2 s: 8 Mbps.
    n.apply(&[iface("en0", 1_000_000, 250_000)], 2.0, &mut snap);
    let en0 = &snap.network[0];
    assert_eq!(
        (en0.kind, en0.primary, en0.connected),
        (NetKind::Wifi, true, true)
    );
    assert!((en0.down_mbps.unwrap_or_default() - 8.0).abs() < 1e-9);
    assert!((en0.up_mbps.unwrap_or_default() - 1.0).abs() < 1e-9);
}

#[test]
fn volumes_as_drives() {
    let mut snap = SensorSnapshot::default();
    let v = |mount: &str, total: u64, free: u64| Volume {
        mount: mount.into(),
        fs: "apfs".into(),
        total,
        free,
        read_only: false,
    };
    apply_volumes(
        &[
            v("/", 500 << 30, 120 << 30),
            v("/Volumes/Backup", 1 << 40, 1 << 39),
        ],
        &mut snap,
    );
    assert_eq!(snap.storage[0].model, "Startup disk");
    assert_eq!(snap.storage[0].used_mb, Some((380u64 << 10) as f64));
    assert_eq!(
        (snap.storage[1].id.as_str(), snap.storage[1].model.as_str()),
        ("disk1", "Backup")
    );
}

#[test]
fn a_macbook_battery_for_the_card() {
    let b = clokrix_mac::battery::Battery {
        charge_pct: 76.0,
        cycles: Some(212),
        design_mah: Some(5600),
        full_mah: Some(5120),
        now_mah: Some(3890),
        voltage_mv: Some(12_400),
        current_ma: Some(-1_250),
        temp_c: Some(30.1),
        charging: false,
        plugged_in: false,
        fully_charged: false,
        minutes_left: Some(214),
    };
    let h = battery_health(&b);
    assert!(h.mah && !h.relative);
    assert_eq!(
        (h.designed, h.full, h.now, h.cycles),
        (Some(5600), Some(5120), Some(3890), Some(212))
    );
    assert_eq!(h.rate, Some(-15_500));
    assert_eq!(h.minutes, Some(214));
    assert!((h.health.unwrap_or_default() - 91.43).abs() < 0.01);
}

#[test]
fn the_picture_behind_reaches_the_colour_picker() {
    // Constructed: a 128 x 72 red picture as macOS gives it, BGRA with 16 bytes after each row.
    let pitch = 128 * 4 + 16;
    let mut bgra = vec![0u8; pitch * 72];
    for row in bgra.chunks_mut(pitch) {
        for px in row[..128 * 4].chunks_mut(4) {
            px.copy_from_slice(&[0, 0, 255, 255]);
        }
    }
    let t = thumb(&clokrix_mac::behind::Picture {
        width: 128,
        height: 72,
        pitch,
        bgra,
    });
    assert!(!t.px.is_empty());
    for [r, g, b] in &t.px {
        assert!(
            (r - 1.0).abs() < 1e-3 && *g < 1e-3 && *b < 1e-3,
            "{r} {g} {b}"
        );
    }
}
