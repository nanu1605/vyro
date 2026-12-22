//! The stores' records on Windows, a bounded look for each game's programs, a Steam game's cover
//! from Steam's own cache, and starting a game. Only read, never written.

use std::collections::VecDeque;
use std::path::{Path, PathBuf};

use super::{
    epic_game, games, gog_game, steam_folders, steam_game, ubisoft_game, Game, Record, Start, Store,
};
use crate::winutil::{Key, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};

/// A store's record longer than this is not one.
const MOST: u64 = 1024 * 1024;
/// The most folders looked in for one game's programs, and how deep.
const FOLDERS: usize = 400;
const DEEP: usize = 5;
/// The most entries of one folder.
const ENTRIES: usize = 2000;
/// A cover longer than this is not one.
const COVER: u64 = 3 * 1024 * 1024;

/// Folders that hold a game's data, never its program.
const DATA: &[&str] = &[
    "content",
    "paks",
    "streamingassets",
    "resources",
    "movies",
    "videos",
    "audio",
    "sound",
    "sounds",
    "music",
    "textures",
    "shaders",
    "localization",
    "locales",
    "mods",
    "docs",
    "redist",
    "_commonredist",
    "_redist",
    "directx",
    "easyanticheat",
    "battleye",
];

fn text(path: &Path) -> Option<String> {
    let m = std::fs::metadata(path).ok()?;
    if !m.is_file() || m.len() > MOST {
        return None;
    }
    Some(String::from_utf8_lossy(&std::fs::read(path).ok()?).into_owned())
}

/// The files in `folder` with this start and end to their names.
fn named(folder: &Path, start: &str, end: &str) -> Vec<PathBuf> {
    let Ok(dir) = std::fs::read_dir(folder) else {
        return Vec::new();
    };
    dir.flatten()
        .take(ENTRIES)
        .filter(|e| {
            let n = e.file_name().to_string_lossy().to_lowercase();
            n.starts_with(start) && n.ends_with(end)
        })
        .map(|e| e.path())
        .collect()
}

fn steam_root() -> Option<PathBuf> {
    Key::open(HKEY_CURRENT_USER, r"Software\Valve\Steam")
        .and_then(|k| k.string("SteamPath"))
        .or_else(|| {
            Key::open(HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Valve\Steam")?
                .string("InstallPath")
        })
        .filter(|p| !p.trim().is_empty())
        .map(|p| PathBuf::from(p.replace('/', r"\")))
}

fn steam() -> Vec<Record> {
    let Some(root) = steam_root() else {
        return Vec::new();
    };
    let mut folders = text(&root.join(r"steamapps\libraryfolders.vdf"))
        .map(|t| steam_folders(&t))
        .unwrap_or_default();
    folders.push(root);
    // The same game named by two spellings of one folder is taken once, by its id.
    folders
        .iter()
        .flat_map(|f| {
            named(&f.join("steamapps"), "appmanifest_", ".acf")
                .into_iter()
                .filter_map(|m| steam_game(&text(&m)?, f))
        })
        .collect()
}

fn epic() -> Vec<Record> {
    let Some(data) = std::env::var_os("ProgramData") else {
        return Vec::new();
    };
    let folder = Path::new(&data).join(r"Epic\EpicGamesLauncher\Data\Manifests");
    named(&folder, "", ".item")
        .into_iter()
        .filter_map(|m| epic_game(&text(&m)?))
        .collect()
}

fn gog() -> Vec<Record> {
    let Some(k) = Key::open(HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\GOG.com\Games") else {
        return Vec::new();
    };
    k.subkeys()
        .into_iter()
        .filter_map(|id| {
            let g = k.subkey(&id)?;
            gog_game(
                &id,
                &g.string("gameName")?,
                &g.string("path")?,
                &g.string("exe")?,
                g.string("dependsOn").as_deref(),
            )
        })
        .collect()
}

fn ubisoft() -> Vec<Record> {
    let path = r"SOFTWARE\WOW6432Node\Ubisoft\Launcher\Installs";
    let Some(k) = Key::open(HKEY_LOCAL_MACHINE, path) else {
        return Vec::new();
    };
    k.subkeys()
        .into_iter()
        .filter_map(|id| ubisoft_game(&id, &k.subkey(&id)?.string("InstallDir")?))
        .collect()
}

/// The programs in a game's folder, each inside it, with its size: the nearest folders first, not
/// through a link, and only so many. None if the folder is gone.
fn programs(folder: &Path) -> Option<Vec<(String, u64)>> {
    if !folder.is_dir() {
        return None;
    }
    let mut out = Vec::new();
    let mut next = VecDeque::from([(folder.to_path_buf(), 0)]);
    let mut seen = 0;
    while let Some((dir, deep)) = next.pop_front() {
        seen += 1;
        if seen > FOLDERS {
            break;
        }
        let Ok(list) = std::fs::read_dir(&dir) else {
            continue;
        };
        for e in list.flatten().take(ENTRIES) {
            // The entry's own kind: a link is neither a folder nor a file here.
            let Ok(kind) = e.file_type() else { continue };
            let name = e.file_name().to_string_lossy().to_lowercase();
            if kind.is_dir() {
                if deep < DEEP && !DATA.contains(&name.as_str()) {
                    next.push_back((e.path(), deep + 1));
                }
            } else if kind.is_file() && name.ends_with(".exe") {
                if let (Ok(p), Ok(m)) = (e.path().strip_prefix(folder), e.metadata()) {
                    out.push((p.to_string_lossy().into_owned(), m.len()));
                }
            }
        }
    }
    Some(out)
}

/// Every game installed here that one of the stores knows.
pub fn installed() -> Vec<Game> {
    let records = [steam(), epic(), gog(), ubisoft()].concat();
    games(records, programs)
}

/// The game `id`, found again.
pub fn find(id: &str) -> Option<Game> {
    let records = match id.split_once(':')?.0 {
        "steam" => steam(),
        "epic" => epic(),
        "gog" => gog(),
        "ubisoft" => ubisoft(),
        _ => return None,
    };
    let one = records.into_iter().filter(|r| r.id == id).collect();
    games(one, programs).pop()
}

/// A Steam game's cover (600 × 900, JPEG) as a `data:` address, from the pictures Steam keeps of
/// the player's own library. None is fetched, and the other stores keep none.
pub fn cover(id: &str) -> Option<String> {
    use base64::engine::general_purpose::STANDARD;
    use base64::Engine as _;
    let picture = cover_bytes(id)?;
    Some(format!(
        "data:image/jpeg;base64,{}",
        STANDARD.encode(picture)
    ))
}

fn cover_bytes(id: &str) -> Option<Vec<u8>> {
    let (store, app) = id.split_once(':')?;
    if store != "steam" || app.is_empty() || !app.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let cache = steam_root()?.join(r"appcache\librarycache");
    let mine = cache.join(app);
    // One file for each game before 2024; then a folder, with the picture in it or one below.
    let mut at = vec![
        cache.join(format!("{app}_library_600x900.jpg")),
        mine.join("library_600x900.jpg"),
    ];
    if let Ok(l) = std::fs::read_dir(&mine) {
        at.extend(
            l.flatten()
                .take(50)
                .map(|e| e.path().join("library_600x900.jpg")),
        );
    }
    at.into_iter().find_map(|p| {
        let m = std::fs::metadata(&p).ok()?;
        if !m.is_file() || m.len() > COVER {
            return None;
        }
        std::fs::read(&p)
            .ok()
            .filter(|b| b.starts_with(&[0xff, 0xd8, 0xff]))
    })
}

/// Starts a game as its store does, or its own program; Windows asks first where that program
/// needs an administrator.
pub fn start(game: &Game) -> Result<(), String> {
    use windows::core::{w, HSTRING, PCWSTR};
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    let (what, folder) = match &game.start {
        Start::Address(a) => (HSTRING::from(a.as_str()), None),
        Start::Program { exe, folder } => (
            HSTRING::from(exe.as_os_str()),
            Some(HSTRING::from(folder.as_os_str())),
        ),
    };
    let folder = folder
        .as_ref()
        .map_or(PCWSTR::null(), |f| PCWSTR(f.as_ptr()));
    // SAFETY: plain strings, alive through the call.
    let h = unsafe { ShellExecuteW(None, w!("open"), &what, None, folder, SW_SHOWNORMAL) };
    // Above 32 is success (the documented convention).
    if h.0 as isize > 32 {
        return Ok(());
    }
    Err(match game.store {
        Store::Steam => "Steam did not open. Is it installed?",
        Store::Epic => "The Epic Games Launcher did not open. Is it installed?",
        Store::Ubisoft => "Ubisoft Connect did not open. Is it installed?",
        Store::Gog => "The game's program did not start.",
    }
    .into())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Reads this PC's own (GitHub's has no store): it finds what there is without a fault.
    #[test]
    fn reads_this_pcs_games() {
        let t = std::time::Instant::now();
        let all = installed();
        println!("{} games in {:?}", all.len(), t.elapsed());
        for g in &all {
            println!("{} · {:?} · {:?}", g.name, g.store, g.exe);
            assert_eq!(find(&g.id).as_ref(), Some(g));
        }
        assert_eq!(find("steam:0"), None);
        assert_eq!(find("nothing"), None);
        assert_eq!(cover(r"steam:..\x"), None);
    }

    #[test]
    fn looks_for_programs_near_the_top() {
        let d = std::env::temp_dir().join(format!("clokrix-library-{}", std::process::id()));
        let bin = d.join(r"Game\Binaries\Win64");
        std::fs::create_dir_all(&bin).unwrap();
        std::fs::create_dir_all(d.join("_CommonRedist")).unwrap();
        std::fs::write(d.join("Game.exe"), [0; 10]).unwrap();
        std::fs::write(d.join("readme.txt"), [0; 10]).unwrap();
        std::fs::write(bin.join("Game-Win64-Shipping.exe"), [0; 20]).unwrap();
        std::fs::write(d.join(r"_CommonRedist\vc_redist.exe"), [0; 30]).unwrap();
        let found = programs(&d);
        let gone = programs(&d.join("no such folder"));
        std::fs::remove_dir_all(&d).unwrap();
        assert_eq!(
            found.unwrap(),
            [
                ("Game.exe".to_owned(), 10),
                (
                    r"Game\Binaries\Win64\Game-Win64-Shipping.exe".to_owned(),
                    20
                )
            ]
        );
        assert_eq!(gone, None);
    }
}
