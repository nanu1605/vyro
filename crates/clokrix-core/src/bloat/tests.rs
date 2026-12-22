//! The list itself, and matching it against a PC. Every PC here is constructed.

use std::collections::HashSet;

use super::*;
use crate::info::StartupSource;

fn package(name: &str) -> Package {
    Package {
        name: name.into(),
        full: format!("{name}_1.0.0.0_x64__8wekyb3d8bbwe"),
        path: format!(r"C:\Program Files\WindowsApps\{name}_1.0.0.0_x64__8wekyb3d8bbwe"),
    }
}

fn process(pid: u32, path: &str, ram_mb: f64) -> Process {
    Process {
        pid,
        name: file_name(path).into(),
        path: path.into(),
        ram_mb,
    }
}

fn service(name: &str, start: ServiceStart, running: bool, pid: u32) -> Service {
    Service {
        name: name.into(),
        start,
        running,
        pid,
    }
}

fn startup(id: &str, command: &str, enabled: bool) -> StartupApp {
    StartupApp {
        name: id.split_once(':').map_or(id, |(_, n)| n).into(),
        command: command.into(),
        source: StartupSource::RegistryUser,
        enabled,
        id: Some(id.into()),
    }
}

/// News running, telemetry on, McAfee installed, OneDrive at sign-in, and things that are none
/// of the list's.
fn pc() -> OnPc {
    let news = package("Microsoft.BingNews");
    OnPc {
        processes: vec![
            process(10, &format!(r"{}\News.exe", news.path), 120.0),
            process(11, &format!(r"{}\Helper.exe", news.path), 30.0),
            process(12, r"C:\Windows\System32\svchost.exe", 9.0),
            process(13, r"C:\Program Files\McAfee\Agent\updater.exe", 80.0),
            process(14, r"C:\Program Files\Mozilla Firefox\firefox.exe", 900.0),
            process(
                15,
                r"C:\Users\me\AppData\Local\Microsoft\OneDrive\OneDrive.exe",
                60.0,
            ),
        ],
        packages: vec![
            news,
            package("Microsoft.WindowsStore"),
            package("Microsoft.Getstarted"),
        ],
        services: vec![
            service("DiagTrack", ServiceStart::Automatic, true, 12),
            service("RetailDemo", ServiceStart::Disabled, false, 0),
            service("WinDefend", ServiceStart::Automatic, true, 99),
        ],
        programs: vec![
            Program {
                name: "McAfee LiveSafe".into(),
                uninstall: r#""C:\Program Files\McAfee\remove.exe" /ui"#.into(),
                msi: None,
                location: r"C:\Program Files\McAfee".into(),
            },
            Program {
                name: "Microsoft OneDrive".into(),
                uninstall:
                    r"C:\Users\me\AppData\Local\Microsoft\OneDrive\OneDriveSetup.exe /uninstall"
                        .into(),
                ..Program::default()
            },
        ],
        startup: vec![
            startup(
                "hkcu-run:OneDrive",
                r#""C:\Users\me\AppData\Local\Microsoft\OneDrive\OneDrive.exe" /background"#,
                true,
            ),
            startup("hkcu-run:Steam", r#""C:\Steam\steam.exe" -silent"#, true),
        ],
    }
}

fn get<'a>(b: &'a Bloat, id: &str) -> &'a BloatItem {
    b.items
        .iter()
        .find(|i| i.id == id)
        .unwrap_or_else(|| panic!("no {id}"))
}

#[test]
fn counts_what_runs_and_lists_only_the_known() {
    let b = list(&pc());
    let ids: Vec<&str> = b.items.iter().map(|i| i.id.as_str()).collect();
    // Running first, the most memory first; Tips is there but does not run.
    assert_eq!(ids, ["news", "mcafee", "onedrive", "telemetry", "tips"]);
    assert_eq!(b.running, 4);
    assert!((b.ram_mb - 290.0).abs() < 1e-9);
    let news = get(&b, "news");
    assert_eq!((news.processes, news.ram_mb), (2, 150.0));
    assert!(news.store && !news.uninstaller && news.can_stop);
    let tips = get(&b, "tips");
    assert!(!tips.running && !tips.can_stop && tips.store);
}

#[test]
fn a_shared_service_host_is_not_counted_as_its_memory() {
    let b = list(&pc());
    let t = get(&b, "telemetry");
    assert!(t.running && t.can_stop);
    assert_eq!((t.processes, t.ram_mb), (0, 0.0));
    assert_eq!(t.services.len(), 1);
    assert!(!t.store && !t.uninstaller);
}

#[test]
fn a_service_already_off_is_not_listed() {
    let b = list(&pc());
    assert!(b.items.iter().all(|i| i.id != "retail-demo"));
    // It can still be found by its id, for its Undo.
    assert!(find("retail-demo", &pc()).is_some());
}

#[test]
fn programs_are_found_by_name_and_their_processes_by_folder() {
    let (_, p) = find("mcafee", &pc()).unwrap();
    assert_eq!(p.processes.iter().map(|x| x.pid).collect::<Vec<_>>(), [13]);
    let (_, p) = find("onedrive", &pc()).unwrap();
    assert_eq!(p.processes.iter().map(|x| x.pid).collect::<Vec<_>>(), [15]);
    assert_eq!(p.startup.len(), 1);
    assert_eq!(get(&list(&pc()), "onedrive").at_sign_in, 1);
}

#[test]
fn what_is_not_on_the_pc_or_not_on_the_list_is_nothing() {
    assert!(find("candy-crush", &pc()).is_none());
    assert!(find("windows-security", &pc()).is_none());
    assert_eq!(list(&OnPc::default()), Bloat::default());
    // A process of the same name, with nothing installed, is somebody else's.
    let only = OnPc {
        processes: vec![process(5, r"D:\tools\onedrive.exe", 1.0)],
        ..OnPc::default()
    };
    assert!(list(&only).items.is_empty());
}

#[test]
fn a_name_goes_on_only_at_a_word() {
    assert!(begins("McAfee LiveSafe", "McAfee"));
    assert!(begins("MSI Center", "MSI Center"));
    assert!(!begins("MSI CenterPoint", "MSI Center"));
    assert!(!begins("My McAfee", "McAfee"));
}

#[test]
fn a_folder_holds_only_what_is_in_it() {
    assert!(inside(
        r"C:\Program Files\McAfee\a.exe",
        r"c:\program files\mcafee\"
    ));
    assert!(!inside(
        r"C:\Program Files\McAfee2\a.exe",
        r"C:\Program Files\McAfee"
    ));
    // A folder this wide would take in every program.
    assert!(!inside(r"C:\Program Files\x\a.exe", r"C:\Program Files"));
    assert!(!inside(r"C:\x\a.exe", ""));
}

#[test]
fn commands_split_into_the_program_and_the_rest() {
    let s = |c: &str| split_command(c).unwrap();
    assert_eq!(
        s(r#""C:\a b\u.exe" /ui /x"#),
        (r"C:\a b\u.exe".into(), "/ui /x".into())
    );
    assert_eq!(
        s(r"C:\Program Files\A b\u.exe /remove"),
        (r"C:\Program Files\A b\u.exe".into(), "/remove".into())
    );
    assert_eq!(s(r"C:\x.exefolder\u.EXE").0, r"C:\x.exefolder\u.EXE");
    assert_eq!(split_command("MsiExec /X{1}"), None);
    assert_eq!(split_command(""), None);
}

#[test]
fn the_list_is_whole() {
    let mut ids = HashSet::new();
    let mut packages = HashSet::new();
    let mut services = HashSet::new();
    for k in KNOWN {
        assert!(ids.insert(k.id), "{} twice", k.id);
        assert!(
            k.packages.len() + k.services.len() + k.programs.len() > 0,
            "{}: nothing finds it",
            k.id
        );
        for t in [k.name, k.what, k.without] {
            assert!(!t.is_empty() && t == t.trim(), "{}", k.id);
        }
        assert!(
            k.what.ends_with('.') && k.without.ends_with('.'),
            "{}",
            k.id
        );
        for p in k.packages {
            assert!(packages.insert(p.to_lowercase()), "{p} twice");
            assert!(!p.contains(['_', '*', ' ']), "{p}: a package's name only");
        }
        for s in k.services {
            assert!(services.insert(s.to_lowercase()), "{s} twice");
        }
        for e in k.exes {
            assert_eq!(*e, e.to_lowercase(), "{}", k.id);
        }
    }
}

/// What must never be offered: Windows' security, updates, store, web view and basics.
#[test]
fn what_windows_needs_is_never_on_the_list() {
    for s in [
        "WinDefend",
        "SecurityHealthService",
        "wscsvc",
        "mpssvc",
        "wuauserv",
        "BITS",
        "TrustedInstaller",
        "Spooler",
        "WSearch",
        "Audiosrv",
        "Dhcp",
        "Dnscache",
        "RpcSs",
        "Schedule",
        "EventLog",
        "XboxGipSvc",
        "ClokrixService",
        "edgeupdate",
        "InstallService",
    ] {
        assert!(!known_service(s), "{s}");
    }
    assert!(known_service("diagtrack"));
    for p in [
        "Microsoft.WindowsStore",
        "Microsoft.StorePurchaseApp",
        "Microsoft.SecHealthUI",
        "Microsoft.DesktopAppInstaller",
        "Microsoft.WebpImageExtension",
        "Microsoft.VCLibs.140.00",
        "Microsoft.WindowsCalculator",
        "Microsoft.Windows.Photos",
        "Microsoft.Paint",
        "Microsoft.WindowsNotepad",
        "Microsoft.WindowsTerminal",
        "Microsoft.Win32WebViewHost",
        "Microsoft.MicrosoftEdge.Stable",
        "Microsoft.Xbox.TCUI",
        "Microsoft.XboxIdentityProvider",
    ] {
        assert!(
            !KNOWN
                .iter()
                .flat_map(|k| k.packages)
                .any(|k| k.eq_ignore_ascii_case(p)),
            "{p}"
        );
    }
}
