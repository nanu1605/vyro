//! The games installed on this PC (3.4; the owner, 2026-12-22, chose "Game library with Tune and
//! play"), from each store's own records on it: Steam's libraries, the Epic Games Launcher's
//! manifests, GOG's and Ubisoft Connect's registry keys. Nothing is asked of a store or sent to one.
//!
//! The page names a game by its [`Game::id`] only; it is found again here before it is started, and
//! then by its store's own address for it (`steam://rungameid/…`), or a GOG game's own program.

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[cfg(windows)]
pub mod win;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "GameStore")]
pub enum Store {
    Steam,
    Epic,
    Gog,
    Ubisoft,
}

/// A game installed here.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "InstalledGame")]
pub struct Game {
    /// `steam:730`, `epic:…`: what the page asks for it by.
    pub id: String,
    pub store: Store,
    /// As its store has it.
    pub name: String,
    /// Its main program's file name in lower case, by which its sessions, settings and tuning go;
    /// none where it could not be told.
    pub exe: Option<String>,
    /// What it takes on the drive, in bytes, as its store says.
    #[ts(type = "number | null")]
    pub size: Option<u64>,
    /// When it was last played, as its store says (Unix seconds).
    #[ts(type = "number | null")]
    pub played: Option<i64>,
    /// Its main program's full path.
    #[serde(skip)]
    #[ts(skip)]
    pub path: Option<String>,
    #[serde(skip)]
    #[ts(skip)]
    pub start: Start,
}

/// How a game is started.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Start {
    /// Its store's own address for it.
    Address(String),
    /// Its own program, in the folder it starts in.
    Program { exe: PathBuf, folder: PathBuf },
}

/// What a store's record says, before its folder is looked in.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Record {
    pub id: String,
    pub store: Store,
    pub name: String,
    pub folder: PathBuf,
    /// The program its store starts, inside the folder.
    pub launch: Option<String>,
    pub size: Option<u64>,
    pub played: Option<i64>,
    pub start: Start,
}

// --- Steam's text files. ---------------------------------------------------------------------------

/// A value in Valve's text format: a string, or a list of named values.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Vdf {
    Text(String),
    List(Vec<(String, Vdf)>),
}

impl Vdf {
    /// The value named `key`, in any case, as Steam reads them.
    pub fn get(&self, key: &str) -> Option<&Vdf> {
        let Self::List(l) = self else { return None };
        l.iter()
            .find(|(k, _)| k.eq_ignore_ascii_case(key))
            .map(|(_, v)| v)
    }

    pub fn text(&self, key: &str) -> Option<&str> {
        match self.get(key)? {
            Self::Text(t) => Some(t),
            Self::List(_) => None,
        }
    }
}

/// Lists inside lists, at most this deep: Steam's are 3.
const DEEPEST: usize = 16;

/// Valve's text format, as in `libraryfolders.vdf` and `appmanifest_*.acf`: quoted names and
/// values, `{` and `}`, and `//` to the end of a line. None if it is not that.
pub fn vdf(text: &str) -> Option<Vdf> {
    let mut chars = text.chars().peekable();
    let mut open: Vec<(String, Vec<(String, Vdf)>)> = vec![(String::new(), Vec::new())];
    let mut name: Option<String> = None;
    while let Some(c) = chars.next() {
        match c {
            '"' => {
                let mut s = String::new();
                loop {
                    match chars.next()? {
                        '"' => break,
                        '\\' => match chars.next()? {
                            'n' => s.push('\n'),
                            't' => s.push('\t'),
                            other => s.push(other),
                        },
                        other => s.push(other),
                    }
                }
                match name.take() {
                    None => name = Some(s),
                    Some(k) => open.last_mut()?.1.push((k, Vdf::Text(s))),
                }
            }
            '{' => {
                if open.len() > DEEPEST {
                    return None;
                }
                open.push((name.take()?, Vec::new()));
            }
            '}' => {
                if name.is_some() || open.len() < 2 {
                    return None;
                }
                let (k, l) = open.pop()?;
                open.last_mut()?.1.push((k, Vdf::List(l)));
            }
            '/' if chars.peek() == Some(&'/') => {
                for c in chars.by_ref() {
                    if c == '\n' {
                        break;
                    }
                }
            }
            c if c.is_whitespace() => {}
            _ => return None,
        }
    }
    (open.len() == 1 && name.is_none()).then(|| Vdf::List(open.remove(0).1))
}

/// The folders of `libraryfolders.vdf` that hold games, Steam's own too.
pub fn steam_folders(text: &str) -> Vec<PathBuf> {
    let Some(Vdf::List(top)) = vdf(text) else {
        return Vec::new();
    };
    let Some((_, Vdf::List(l))) = top
        .into_iter()
        .find(|(k, _)| k.eq_ignore_ascii_case("libraryfolders"))
    else {
        return Vec::new();
    };
    l.into_iter()
        .filter(|(k, _)| k.parse::<u32>().is_ok())
        .filter_map(|(_, v)| match v {
            // Before 2021, the path alone.
            Vdf::Text(t) => Some(t),
            v => v.text("path").map(str::to_owned),
        })
        .map(PathBuf::from)
        .collect()
}

/// `StateFlags`: the game is installed whole.
const INSTALLED: u32 = 4;

/// What Steam installs that is no game: its own parts, and Wallpaper Engine.
const NOT_GAMES: &[&str] = &[
    "steamworks common redistributables",
    "steamvr",
    "steam linux runtime",
    "proton",
    "wallpaper engine",
    "soundtrack",
    "dedicated server",
];

/// A game's `appmanifest_*.acf`, in the library at `folder`.
pub fn steam_game(text: &str, folder: &Path) -> Option<Record> {
    let v = vdf(text)?;
    let a = v.get("AppState")?;
    let id = a.text("appid")?;
    if id.is_empty() || !id.bytes().all(|b| b.is_ascii_digit()) || id.len() > 10 {
        return None;
    }
    let state: u32 = a.text("StateFlags").and_then(|s| s.parse().ok())?;
    let name = tidy(a.text("name")?)?;
    let low = name.to_lowercase();
    if state & INSTALLED == 0 || NOT_GAMES.iter().any(|n| low.contains(n)) {
        return None;
    }
    let dir = inside(a.text("installdir")?)?;
    let number = |k: &str| a.text(k).and_then(|s| s.parse::<u64>().ok());
    Some(Record {
        id: format!("steam:{id}"),
        store: Store::Steam,
        name,
        folder: folder.join("steamapps").join("common").join(dir),
        launch: steam_program(id).map(str::to_owned),
        size: number("SizeOnDisk").filter(|n| *n > 0),
        played: number("LastPlayed")
            .filter(|n| *n > 86_400)
            .and_then(|n| i64::try_from(n).ok()),
        start: Start::Address(format!("steam://rungameid/{id}")),
    })
}

/// The programs of games whose settings files Clokrix knows, where the size alone would not say.
fn steam_program(id: &str) -> Option<&'static str> {
    Some(match id {
        "730" => r"game\bin\win64\cs2.exe",
        "271590" => "GTA5.exe",
        "1174180" => "RDR2.exe",
        _ => return None,
    })
}

// --- Epic, GOG and Ubisoft. ------------------------------------------------------------------------

/// A game's `*.item` manifest from the Epic Games Launcher.
pub fn epic_game(text: &str) -> Option<Record> {
    #[derive(Deserialize)]
    #[serde(rename_all = "PascalCase")]
    struct Item {
        display_name: String,
        install_location: String,
        app_name: String,
        #[serde(default)]
        main_game_app_name: String,
        #[serde(default)]
        launch_executable: String,
        #[serde(default)]
        catalog_namespace: String,
        #[serde(default)]
        catalog_item_id: String,
        #[serde(default)]
        install_size: u64,
        #[serde(default)]
        app_categories: Vec<String>,
        #[serde(default, rename = "bIsIncompleteInstall")]
        incomplete: bool,
    }
    let i: Item = serde_json::from_str(text.trim_start_matches('\u{feff}')).ok()?;
    // An add-on is of its game; Unreal's editor and its plugins are not games.
    let add_on = !i.main_game_app_name.is_empty() && i.main_game_app_name != i.app_name;
    let game = i.app_categories.is_empty() || i.app_categories.iter().any(|c| c == "games");
    let plain = |s: &str| {
        s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.'))
    };
    let named = !i.app_name.is_empty() && plain(&i.app_name);
    if add_on || !game || i.incomplete || !named || i.install_location.trim().is_empty() {
        return None;
    }
    let whole = !i.catalog_namespace.is_empty()
        && !i.catalog_item_id.is_empty()
        && plain(&i.catalog_namespace)
        && plain(&i.catalog_item_id);
    let app = if whole {
        format!(
            "{}%3A{}%3A{}",
            i.catalog_namespace, i.catalog_item_id, i.app_name
        )
    } else {
        i.app_name.clone()
    };
    Some(Record {
        id: format!("epic:{}", i.app_name),
        store: Store::Epic,
        name: tidy(&i.display_name)?,
        folder: folder_of(&i.install_location),
        launch: inside(&i.launch_executable),
        size: Some(i.install_size).filter(|n| *n > 0),
        played: None,
        start: Start::Address(format!(
            "com.epicgames.launcher://apps/{app}?action=launch&silent=true"
        )),
    })
}

/// A game's values under GOG's `Games\<id>` key; an add-on (`depends_on`) is none.
pub fn gog_game(
    id: &str,
    name: &str,
    folder: &str,
    exe: &str,
    depends_on: Option<&str>,
) -> Option<Record> {
    if depends_on.is_some_and(|d| !d.trim().is_empty()) || !id.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let folder = folder_of(folder);
    // Its program is kept as a full path, or inside the folder.
    let launch = match exe.trim().get(..folder.to_string_lossy().len()) {
        Some(p) if p.eq_ignore_ascii_case(&folder.to_string_lossy()) => {
            inside(exe.trim()[p.len()..].trim_start_matches(['\\', '/']))?
        }
        _ => inside(exe)?,
    };
    Some(Record {
        id: format!("gog:{id}"),
        store: Store::Gog,
        name: tidy(name)?,
        start: Start::Program {
            exe: folder.join(&launch),
            folder: folder.clone(),
        },
        folder,
        launch: Some(launch),
        size: None,
        played: None,
    })
}

/// A game's values under Ubisoft Connect's `Installs\<id>` key: named by its folder, as nothing
/// there names it.
pub fn ubisoft_game(id: &str, folder: &str) -> Option<Record> {
    if id.is_empty() || !id.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let folder = folder_of(folder);
    let whole = folder.to_string_lossy();
    let name = whole.rsplit('\\').next()?;
    Some(Record {
        id: format!("ubisoft:{id}"),
        store: Store::Ubisoft,
        name: tidy(name)?,
        folder: folder.clone(),
        launch: None,
        size: None,
        played: None,
        start: Start::Address(format!("uplay://launch/{id}/0")),
    })
}

/// A name on one line, without the marks some carry.
fn tidy(name: &str) -> Option<String> {
    let s: String = name
        .chars()
        .filter(|c| !matches!(c, '™' | '®' | '©'))
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect();
    let s = s.split_whitespace().collect::<Vec<_>>().join(" ");
    (!s.is_empty()).then(|| s.chars().take(120).collect())
}

/// A folder with Windows' own slashes, as its settings for a program need the program's path;
/// Ubisoft writes the others.
fn folder_of(path: &str) -> PathBuf {
    let p = path.trim().replace('/', r"\");
    PathBuf::from(p.trim_end_matches('\\'))
}

/// A path that stays inside the folder it is joined to, with this PC's slashes.
fn inside(path: &str) -> Option<String> {
    let p = path.trim().replace('/', r"\");
    let ok = !p.is_empty()
        && !p.starts_with('\\')
        && !p.contains(':')
        && p.split('\\').all(|part| part != "..");
    ok.then_some(p)
}

// --- The game's main program. ------------------------------------------------------------------------

/// Programs that come with a game and are not it.
const HELPERS: &[&str] = &[
    "unitycrashhandler",
    "crashreport",
    "crashpad",
    "crashhandler",
    "bugreport",
    "vc_redist",
    "vcredist",
    "dxsetup",
    "dxwebsetup",
    "dotnet",
    "ndp4",
    "unins",
    "setup",
    "install",
    "redist",
    "prereq",
    "launcher",
    "easyanticheat",
    "start_protected_game",
    "battleye",
    "beservice",
    "cefprocess",
    "cefsharp",
    "subprocess",
    "browserhost",
    "webhelper",
    "steamerrorreporter",
    "updater",
    "patcher",
    "config",
    "settings",
    "benchmark",
    "dedicatedserver",
    "-server",
    "_server",
    "editor",
    "touchup",
    "cleanup",
    "activationui",
    "ffmpeg",
];

/// The game's main program among `files` (each inside the game's folder, with its size), as the
/// one the game runs as: an Unreal game's `…-Shipping.exe` (the program at the top only starts it),
/// else the one its store starts unless that is a launcher, else the largest that is no helper.
pub fn main_program(files: &[(String, u64)], launch: Option<&str>) -> Option<String> {
    let name = |p: &str| p.rsplit('\\').next().unwrap_or(p).to_lowercase();
    let helper = |p: &str| {
        let n = name(p);
        HELPERS.iter().any(|h| n.contains(h))
    };
    let largest = |keep: &dyn Fn(&str) -> bool| {
        files
            .iter()
            .filter(|(p, _)| keep(p))
            .max_by_key(|(p, size)| (*size, std::cmp::Reverse(p.len())))
            .map(|(p, _)| p.clone())
    };
    let shipping = largest(&|p| {
        let n = name(p);
        (n.ends_with("-win64-shipping.exe") || n.ends_with("-wingdk-shipping.exe")) && !helper(p)
    });
    if shipping.is_some() {
        return shipping;
    }
    let started = launch.and_then(|l| {
        files
            .iter()
            .find(|(p, _)| p.eq_ignore_ascii_case(l))
            .map(|(p, _)| p.clone())
    });
    match started {
        Some(p) if !helper(&p) => Some(p),
        started => largest(&|p| !helper(p)).or(started),
    }
}

/// The records as games, each with its main program looked for by `files` (the programs in a
/// folder), in the order of their names; one installed twice once, and one whose folder is gone
/// not at all.
pub fn games(
    records: Vec<Record>,
    files: impl Fn(&Path) -> Option<Vec<(String, u64)>>,
) -> Vec<Game> {
    let mut out: Vec<Game> = Vec::new();
    for r in records {
        if out.iter().any(|g| g.id == r.id) {
            continue;
        }
        let Some(found) = files(&r.folder) else {
            continue;
        };
        let program = main_program(&found, r.launch.as_deref());
        let path = program.map(|p| r.folder.join(p).to_string_lossy().into_owned());
        out.push(Game {
            exe: path
                .as_deref()
                .and_then(|p| p.rsplit(['\\', '/']).next())
                .map(str::to_lowercase),
            id: r.id,
            store: r.store,
            name: r.name,
            size: r.size,
            played: r.played,
            path,
            start: r.start,
        });
    }
    out.sort_by_cached_key(|g| (g.name.to_lowercase(), g.store));
    out
}

#[cfg(test)]
mod tests;
