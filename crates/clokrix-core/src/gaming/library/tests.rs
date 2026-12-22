//! The stores' records, in constructed files laid out as each store writes its own.

use super::*;

const FOLDERS: &str = r#"
"libraryfolders"
{
	"0"
	{
		"path"		"C:\\Program Files (x86)\\Steam"
		"label"		""
		"apps"
		{
			"730"		"35000000000"
		}
	}
	"1"
	{
		"path"		"D:\\SteamLibrary"
	}
}
"#;

fn manifest(id: &str, name: &str, flags: u32) -> String {
    format!(
        "\"AppState\"\n{{\n\t\"appid\"\t\t\"{id}\"\n\t\"name\"\t\t\"{name}\"\n\t\"StateFlags\"\t\t\"{flags}\"\n\t\"installdir\"\t\t\"Some Game\"\n\t\"LastPlayed\"\t\t\"1766000000\"\n\t\"SizeOnDisk\"\t\t\"1234567890\"\n\t\"UserConfig\"\n\t{{\n\t\t\"language\"\t\t\"english\"\n\t}}\n}}\n"
    )
}

#[test]
fn reads_valves_text_format() {
    let v = vdf("// a line\n\"a\" { \"B\" \"x\\\\y \\\"z\\\"\" \"c\" { } }").unwrap();
    assert_eq!(v.get("A").unwrap().text("b"), Some(r#"x\y "z""#));
    assert_eq!(v.get("a").unwrap().get("c"), Some(&Vdf::List(vec![])));
    for bad in [
        "\"a\"",
        "\"a\" {",
        "}",
        "{ }",
        "\"a\" \"b",
        "plain words",
        "\"a\" { \"b\" }",
    ] {
        assert_eq!(vdf(bad), None, "{bad}");
    }
    // Nested past any real file: refused, rather than followed.
    assert_eq!(vdf(&"\"a\" { ".repeat(4000)), None);
}

#[test]
fn finds_steams_libraries() {
    let paths = |t: &str| -> Vec<String> {
        steam_folders(t)
            .iter()
            .map(|p| p.to_string_lossy().into_owned())
            .collect()
    };
    assert_eq!(
        paths(FOLDERS),
        [r"C:\Program Files (x86)\Steam", r"D:\SteamLibrary"]
    );
    // As it was before 2021.
    let old = "\"LibraryFolders\" { \"TimeNextStatsReport\" \"1\" \"1\" \"E:\\\\Games\" }";
    assert_eq!(paths(old), [r"E:\Games"]);
    assert!(paths("not one").is_empty());
}

#[test]
fn reads_a_steam_game() {
    let lib = Path::new("lib");
    let g = steam_game(&manifest("620", "Portal™ 2", 4), lib).unwrap();
    assert_eq!((g.id.as_str(), g.name.as_str()), ("steam:620", "Portal 2"));
    assert!(g.folder.ends_with("steamapps/common/Some Game"));
    assert_eq!(
        (g.size, g.played),
        (Some(1_234_567_890), Some(1_766_000_000))
    );
    assert_eq!(g.start, Start::Address("steam://rungameid/620".into()));
    // Still installing; one of Steam's own parts; an id that is none.
    assert_eq!(steam_game(&manifest("620", "Portal 2", 1026), lib), None);
    let own = "Steamworks Common Redistributables";
    assert_eq!(steam_game(&manifest("228980", own, 4), lib), None);
    assert_eq!(steam_game(&manifest("62x", "Portal 2", 4), lib), None);
    // A folder that leads out of the library is not one of its games.
    let out = manifest("620", "Portal 2", 4).replace("Some Game", "..\\\\..\\\\Windows");
    assert_eq!(steam_game(&out, lib), None);
}

#[test]
fn reads_an_epic_game() {
    let item = |more: &str| {
        format!(
            r#"{{"FormatVersion":0,"bIsIncompleteInstall":false,"LaunchExecutable":"Game/Binaries/Win64/Game-Win64-Shipping.exe","DisplayName":"A Game","InstallLocation":"D:\\Epic\\AGame","InstallSize":5000,"AppName":"abc123","CatalogNamespace":"ns1","CatalogItemId":"item2","MainGameAppName":"abc123","AppCategories":["public","games","applications"]{more}}}"#
        )
    };
    let g = epic_game(&item("")).unwrap();
    assert_eq!((g.id.as_str(), g.size), ("epic:abc123", Some(5000)));
    assert_eq!(
        g.start,
        Start::Address(
            "com.epicgames.launcher://apps/ns1%3Aitem2%3Aabc123?action=launch&silent=true".into()
        )
    );
    assert_eq!(
        g.launch.as_deref(),
        Some(r"Game\Binaries\Win64\Game-Win64-Shipping.exe")
    );
    // An add-on, a part installed, the engine's editor, and a name that is no plain word: none.
    let swap = |a: &str, b: &str| {
        let s = item("");
        assert!(s.contains(a));
        epic_game(&s.replacen(a, b, 1))
    };
    assert_eq!(
        swap(
            r#""MainGameAppName":"abc123""#,
            r#""MainGameAppName":"base""#
        ),
        None
    );
    assert_eq!(swap(r#"Install":false"#, r#"Install":true"#), None);
    assert_eq!(swap(r#""games""#, r#""engines""#), None);
    let odd = item("").replace("abc123", "a b&c");
    assert_eq!(epic_game(&odd), None);
    assert_eq!(epic_game("{}"), None);
}

#[test]
fn reads_gogs_and_ubisofts_keys() {
    let g = gog_game(
        "1207664643",
        "The Witcher 3",
        r"C:\GOG Games\Witcher",
        r"c:\gog games\witcher\bin\x64\witcher3.exe",
        None,
    )
    .unwrap();
    assert_eq!(g.launch.as_deref(), Some(r"bin\x64\witcher3.exe"));
    assert!(matches!(&g.start, Start::Program { folder, .. } if *folder == g.folder));
    // An add-on; a program outside the game's folder.
    assert_eq!(gog_game("2", "X", r"C:\G", r"C:\G\x.exe", Some("1")), None);
    assert_eq!(gog_game("2", "X", r"C:\G", r"C:\Windows\x.exe", None), None);
    assert_eq!(gog_game("2", "X", r"C:\G", r"..\x.exe", None), None);

    let u = ubisoft_game("5595", "D:/Ubisoft/Trackmania/").unwrap();
    assert_eq!(
        (u.id.as_str(), u.name.as_str()),
        ("ubisoft:5595", "Trackmania")
    );
    // With Windows' slashes, as its settings for a program want them.
    assert_eq!(u.folder, Path::new(r"D:\Ubisoft\Trackmania"));
    assert_eq!(u.start, Start::Address("uplay://launch/5595/0".into()));
    assert_eq!(ubisoft_game("5595/x", "D:/Ubisoft/Trackmania"), None);
}

#[test]
fn tells_the_game_from_what_came_with_it() {
    let f = |l: &[(&str, u64)]| -> Vec<(String, u64)> {
        l.iter().map(|(p, s)| ((*p).to_owned(), *s)).collect()
    };
    // Unreal: the program at the top only starts the other.
    let unreal = f(&[
        ("Game.exe", 400_000),
        (
            r"Engine\Extras\Redist\en-us\UEPrereqSetup_x64.exe",
            90_000_000,
        ),
        (r"Game\Binaries\Win64\Game-Win64-Shipping.exe", 80_000_000),
        (r"Engine\Binaries\Win64\CrashReportClient.exe", 20_000_000),
    ]);
    assert_eq!(
        main_program(&unreal, Some("Game.exe")).as_deref(),
        Some(r"Game\Binaries\Win64\Game-Win64-Shipping.exe")
    );
    // Unity: the largest that is no helper.
    let unity = f(&[
        ("Hollow Knight.exe", 650_000),
        ("UnityCrashHandler64.exe", 1_100_000),
    ]);
    assert_eq!(
        main_program(&unity, None).as_deref(),
        Some("Hollow Knight.exe")
    );
    // The store's word, but not for a launcher.
    let gta = f(&[
        ("GTA5.exe", 60),
        ("PlayGTAV.exe", 900),
        ("GTAVLauncher.exe", 5000),
    ]);
    assert_eq!(
        main_program(&gta, Some("gta5.exe")).as_deref(),
        Some("GTA5.exe")
    );
    let game = f(&[("Launcher.exe", 9000), (r"bin\x64\Game.exe", 500)]);
    assert_eq!(
        main_program(&game, Some("Launcher.exe")).as_deref(),
        Some(r"bin\x64\Game.exe")
    );
    // Only a launcher is known, or nothing at all.
    let only = f(&[("Launcher.exe", 9000)]);
    assert_eq!(
        main_program(&only, Some("Launcher.exe")).as_deref(),
        Some("Launcher.exe")
    );
    assert_eq!(main_program(&only, None), None);
    // "Observer" is a game, not a server.
    let observer = f(&[("Observer.exe", 500), ("Game-Server.exe", 900)]);
    assert_eq!(
        main_program(&observer, None).as_deref(),
        Some("Observer.exe")
    );
}

#[test]
fn lists_each_game_once_by_name() {
    let rec = |id: &str, name: &str| Record {
        id: format!("steam:{id}"),
        store: Store::Steam,
        name: name.into(),
        folder: PathBuf::from(format!("f{id}")),
        launch: None,
        size: None,
        played: None,
        start: Start::Address(format!("steam://rungameid/{id}")),
    };
    let found = games(
        vec![
            rec("2", "zelda"),
            rec("1", "Abzu"),
            rec("2", "zelda"),
            rec("3", "Gone"),
        ],
        |f| (f != Path::new("f3")).then(|| vec![("Big Game.exe".to_owned(), 5)]),
    );
    let names: Vec<_> = found.iter().map(|g| g.name.as_str()).collect();
    assert_eq!(names, ["Abzu", "zelda"]);
    assert_eq!(found[0].exe.as_deref(), Some("big game.exe"));
    // The page is told nothing of where it is.
    let json = serde_json::to_string(&found[0]).unwrap();
    assert!(
        !json.contains("f1") && !json.contains("rungameid"),
        "{json}"
    );
}
