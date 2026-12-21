//! The calls into macOS (3.1). Each reads and turns what macOS gives into the crate's plain
//! types; none writes, and none needs administrator rights.

pub mod appearance;
pub mod audio;
pub mod behind;
mod cf;
pub mod disks;
pub mod displays;
pub mod host;
pub mod iokit;
pub mod ioreport;
pub mod metal;
pub mod net;
pub mod netinfo;
pub mod procs;
pub mod settings;
pub mod smc;
pub mod volumes;

/// Reads this Mac, for CI's Mac job to show (`--include-ignored --nocapture`). GitHub's Macs are
/// virtual: they may have no SMC, battery or IOReport counters, so only what every Mac has is
/// required; the rest is printed as found.
#[cfg(test)]
mod live {
    use super::*;

    #[test]
    #[ignore = "reads the Mac it runs on"]
    fn reads_this_mac() {
        let brand = host::sysctl_text("machdep.cpu.brand_string");
        println!("CPU: {brand:?}, model {:?}", host::sysctl_text("hw.model"));
        assert!(brand.is_some());
        let h = host::Host::new();
        let ticks = h.cpu_ticks();
        println!("cores: {}", ticks.len());
        assert!(!ticks.is_empty());
        let pages = h.pages().expect("page counts");
        let page = host::sysctl_u64("hw.pagesize").unwrap_or(16_384);
        let total = host::sysctl_u64("hw.memsize").expect("memory size");
        println!("memory: {:?}", crate::memory::summary(&pages, page, total));
        println!("swap: {:?}, booted {:?}", host::swap(), host::boot_time());
        println!("timebase: {:?}", host::timebase());
        let local = host::local_time();
        println!("local time (weekday from Monday 0, h, m, s): {local:?}");
        assert!(local.is_some_and(|(d, h, m, s)| d < 7 && h < 24 && m < 60 && s < 61));
        println!("accent: {:?}", appearance::accent_colour());
        println!("reduce transparency: {}", appearance::reduce_transparency());
        println!("region: {:?}", appearance::region());
        // The benchmark's GPU work through Metal, briefly, where there is a Metal GPU.
        let gpu = metal::device_name();
        println!("Metal GPU: {gpu:?}");
        if gpu.is_some() {
            let stop = std::sync::atomic::AtomicBool::new(false);
            let mut m = metal::Metal::open().expect("the Mac's Metal GPU");
            let gflops = m.compute(0.2, &stop).expect("FP32 work");
            let gbs = m.bandwidth(0.2, &stop).expect("copy work");
            println!("FP32 {gflops:.0} GFLOPS, copy {gbs:.0} GB/s");
            assert!(gflops > 0.0 && gbs > 0.0);
            assert_eq!(
                m.check().expect("hash work").len(),
                crate::gpubench::CHECK_N as usize
            );
        }
        // No window has this number: no picture, and an answer within the wait.
        let started = std::time::Instant::now();
        println!("screen recording allowed: {}", behind::allowed());
        assert!(behind::under(u32::MAX).is_none());
        println!("no picture for no window, in {:?}", started.elapsed());
        // Where Screen Recording is allowed (GitHub's Macs), a picture under another app's window.
        if behind::allowed() {
            let at = |r: objc2_core_foundation::CGRect| crate::behind::Frame {
                x: r.origin.x,
                y: r.origin.y,
                w: r.size.width,
                h: r.size.height,
            };
            // SAFETY: ScreenCaptureKit's getters, on live objects. A window on a display.
            let window = behind::on_screen().and_then(|c| {
                let displays: Vec<_> = unsafe { c.displays() }
                    .iter()
                    .map(|d| at(unsafe { d.frame() }))
                    .collect();
                unsafe { c.windows() }
                    .iter()
                    .find(|w| {
                        let f = at(unsafe { w.frame() });
                        f.w >= 64.0
                            && f.h >= 64.0
                            && displays
                                .iter()
                                .any(|d| crate::behind::source_rect(f, *d).is_some())
                    })
                    .map(|w| unsafe { w.windowID() })
            });
            println!("a window to look under: {window:?}");
            if let Some(id) = window {
                let started = std::time::Instant::now();
                let p = behind::under(id);
                println!(
                    "the picture under it: {:?}, in {:?}",
                    p.as_ref()
                        .map(|p| (p.width, p.height, p.pitch, p.bgra.len())),
                    started.elapsed()
                );
                let p = p.expect("a picture under a window, with Screen Recording allowed");
                assert!(p.width.max(p.height) == 128 && p.pitch >= p.width as usize * 4);
                assert!(p.bgra.len() >= p.pitch * (p.height as usize - 1) + p.width as usize * 4);
            }
        }
        let procs = procs::list(host::timebase());
        println!(
            "processes: {} ({} readable)",
            procs.len(),
            procs.iter().filter(|p| p.cpu_ns.is_some()).count()
        );
        assert!(procs
            .iter()
            .any(|p| p.pid == std::process::id() as i32 && p.cpu_ns.is_some()));
        println!("interfaces: {:?}", net::interfaces());
        println!("volumes: {:?}", volumes::list());
        // 3.1.2: the lists Displays, Storage and Network show (before, made-up ones).
        let shown = displays::list();
        for d in &shown {
            println!(
                "display {}: built in {}, main {}, at {:?}, mode {:?}, {} modes, native {:?}, \
                 {:?} mm, vendor {:?}",
                d.id,
                d.builtin,
                d.main,
                d.bounds,
                d.mode,
                d.modes.len(),
                d.native(),
                d.size_mm,
                crate::displays::pnp_id(d.vendor)
            );
        }
        assert!(
            shown.iter().filter(|d| d.main).count() <= 1,
            "at most one main display"
        );
        let (startup, disk) = disks::volume_and_disk("/").expect("diskutil on the startup volume");
        println!("startup volume: {startup:?}");
        println!("its disk: {disk:?}");
        for s in &startup.stores {
            if let Some(w) = crate::disks::whole_of(s) {
                println!("{w}: {:?}", disks::info(&w));
            }
        }
        assert_eq!(startup.mount.as_deref(), Some("/"));
        println!("hardware ports: {:?}", netinfo::ports());
        println!("addresses: {:?}", netinfo::addresses());
        println!("default route: {:?}", netinfo::default_route());
        println!("DNS: {:?}", netinfo::dns());
        println!("Wi-Fi: {:?}", netinfo::wifi());
        // 3.2: what the settings cards read. Nothing that asks System Events, Finder or the
        // password window runs here: no one is at GitHub's Mac to answer.
        let pm = settings::pmset();
        println!("energy: {pm:?}");
        assert!(
            pm.has(crate::prefs::Source::Ac) || pm.has(crate::prefs::Source::Battery),
            "pmset gives a power source's settings"
        );
        let services = settings::services();
        println!("network services: {services:?}");
        for s in services.iter().filter(|s| s.enabled) {
            println!("  {}: DNS {:?}", s.name, settings::dns_servers(&s.name));
        }
        println!("launch agents: {:?}", settings::agents());
        println!("appearance: {:?}", settings::look());
        println!("Wi-Fi power: {:?}", settings::wifi_power());
        println!("Bluetooth: {:?}", settings::bluetooth_on());
        println!("boots and shutdowns: {:?}", settings::boots_and_shutdowns());
        let ports = audio::ports();
        println!("sound: {ports:?}");
        // Harmless writes: a volume to what it is, a display to the mode it has.
        if let Some(p) = ports.iter().find(|p| p.volume.is_some()) {
            println!(
                "{} to {:?}%: {:?}",
                p.id,
                p.volume,
                audio::set_volume(&p.id, p.volume.unwrap_or(0))
            );
        }
        if let Some(d) = shown.iter().find(|d| d.main) {
            if let Some(m) = d.mode {
                println!(
                    "display {} to its own mode {} × {} at {} Hz: {:?}",
                    d.id,
                    m.width,
                    m.height,
                    m.hz.round(),
                    displays::set_mode(d.id, m.width, m.height, m.hz.round() as u32)
                );
            }
        }
        println!(
            "platform uuid present: {}",
            iokit::platform()
                .and_then(|p| p.get("IOPlatformUUID").cloned())
                .is_some()
        );
        for g in iokit::services("IOAccelerator") {
            if let Some(p) = g.props() {
                println!(
                    "GPU: {:?} {:?}",
                    crate::gpu::info(&p),
                    crate::gpu::stats(&p)
                );
            }
        }
        for b in iokit::services("AppleSmartBattery") {
            println!(
                "battery: {:?}",
                b.props().as_ref().and_then(crate::battery::from_props)
            );
        }
        match smc::Smc::open() {
            Some(mut s) => {
                let keys = s.keys();
                let temps: Vec<_> = keys
                    .iter()
                    .filter(|k| crate::smc::temp_kind(k).is_some())
                    .filter_map(|k| Some((k.clone(), s.read(k)?)))
                    .collect();
                println!(
                    "SMC: {} keys, temperatures {temps:?}, fans {:?}",
                    keys.len(),
                    s.read("FNum")
                );
            }
            None => println!("SMC: none here"),
        }
        let pmgr = iokit::services("AppleARMIODevice")
            .into_iter()
            .find(|e| e.name().as_deref() == Some("pmgr"));
        if let Some(p) = pmgr.and_then(|e| e.props()) {
            for k in [
                "voltage-states1-sram",
                "voltage-states5-sram",
                "voltage-states9",
            ] {
                println!(
                    "{k}: {:?}",
                    p.get(k)
                        .and_then(|v| v.as_data())
                        .map(crate::perf::table_mhz)
                );
            }
        }
        let groups = [
            ("Energy Model", None),
            ("CPU Stats", Some("CPU Complex Performance States")),
            ("GPU Stats", Some("GPU Performance States")),
        ];
        match ioreport::Reporter::new(&groups) {
            Some(mut r) => {
                r.delta();
                std::thread::sleep(std::time::Duration::from_millis(500));
                for c in r.delta() {
                    println!(
                        "IOReport {} / {} / {} [{}]: {} {:?}",
                        c.group, c.subgroup, c.name, c.unit, c.value, c.states
                    );
                }
            }
            None => println!("IOReport: no such groups here"),
        }
    }
}
