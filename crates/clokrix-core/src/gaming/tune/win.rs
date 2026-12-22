//! Finding a game's settings file on Windows, and writing it: only while the game is closed,
//! only one the player can write, and whole or not at all.

use std::path::{Path, PathBuf};
use std::time::SystemTime;

use windows::Win32::UI::Shell::{
    FOLDERID_Documents, FOLDERID_LocalAppData, SHGetKnownFolderPath, KF_FLAG_DEFAULT,
};

use super::files::{self, change, decode, encode, FileChange, Format, ANTI_CHEAT};
use crate::actions::process::file_name;
use crate::control::ControlError;
use crate::winutil::{Key, HKEY_CURRENT_USER};

/// A settings file longer than this is not one.
const MOST: u64 = 4 * 1024 * 1024;

fn known_folder(id: &windows::core::GUID) -> Option<PathBuf> {
    // SAFETY: the call allocates the string, which is copied and then freed.
    unsafe {
        let p = SHGetKnownFolderPath(id, KF_FLAG_DEFAULT, None).ok()?;
        let s = p.to_string().ok();
        windows::Win32::System::Com::CoTaskMemFree(Some(p.as_ptr().cast_const().cast()));
        s.map(PathBuf::from)
    }
}

/// The file of `paths` changed last: the one the game uses.
fn newest(paths: impl Iterator<Item = PathBuf>) -> Option<PathBuf> {
    paths
        .filter_map(|p| {
            let m = std::fs::metadata(&p).ok()?;
            (m.is_file() && m.len() <= MOST)
                .then(|| (m.modified().unwrap_or(SystemTime::UNIX_EPOCH), p))
        })
        .max_by_key(|(t, _)| *t)
        .map(|(_, p)| p)
}

/// The settings file of the game at `exe` (its full path), if Clokrix knows how it is laid out.
pub fn file_of(exe: &str) -> Option<(PathBuf, Format)> {
    let name = file_name(exe).to_lowercase();
    if files::hands_off(&name) {
        return None;
    }
    match name.as_str() {
        "cs2.exe" => {
            let steam =
                Key::open(HKEY_CURRENT_USER, r"Software\Valve\Steam")?.string("SteamPath")?;
            let users = std::fs::read_dir(Path::new(&steam).join("userdata")).ok()?;
            newest(
                users
                    .flatten()
                    .map(|u| u.path().join(r"730\local\cfg\cs2_video.txt")),
            )
            .map(|p| (p, Format::Cs2))
        }
        "gta5.exe" => {
            let docs = known_folder(&FOLDERID_Documents)?;
            newest(std::iter::once(
                docs.join(r"Rockstar Games\GTA V\settings.xml"),
            ))
            .map(|p| (p, Format::GtaV))
        }
        "rdr2.exe" => {
            let docs = known_folder(&FOLDERID_Documents)?;
            newest(std::iter::once(docs.join(
                r"Rockstar Games\Red Dead Redemption 2\Settings\system.xml",
            )))
            .map(|p| (p, Format::Rdr2))
        }
        _ => {
            let project = files::unreal_project(exe)?;
            let config = known_folder(&FOLDERID_LocalAppData)?
                .join(project)
                .join(r"Saved\Config");
            newest(
                std::fs::read_dir(config)
                    .ok()?
                    .flatten()
                    .map(|d| d.path().join("GameUserSettings.ini")),
            )
            .map(|p| (p, Format::Unreal))
        }
    }
}

/// An anti-cheat came with the game: its folder is beside the program, or in the game's folder
/// a few above it.
pub fn anti_cheat(exe: &str) -> bool {
    Path::new(exe)
        .ancestors()
        .skip(1)
        .take(4)
        // Not as far up as where all games are.
        .take_while(|d| {
            d.file_name().is_some_and(|n| {
                let n = n.to_string_lossy().to_lowercase();
                !matches!(
                    n.as_str(),
                    "common" | "epic games" | "games" | "program files"
                )
            })
        })
        .any(|d| ANTI_CHEAT.iter().any(|a| d.join(a).is_dir()))
}

pub fn read(path: &Path) -> Option<(String, bool)> {
    let m = std::fs::metadata(path).ok()?;
    if m.len() > MOST {
        return None;
    }
    decode(&std::fs::read(path).ok()?)
}

/// Makes `changes` in the game's file; gives how many were made.
pub fn write(exe: &str, changes: &[FileChange]) -> Result<usize, ControlError> {
    if crate::live::running(file_name(exe)) {
        return Err(ControlError::Refused("the game is running".into()));
    }
    let (path, format) =
        file_of(exe).ok_or_else(|| ControlError::NotHere("settings file for this game".into()))?;
    let failed = |e: std::io::Error| ControlError::Failed(format!("the game's settings file: {e}"));
    if std::fs::metadata(&path)
        .map_err(failed)?
        .permissions()
        .readonly()
    {
        return Err(ControlError::Refused(
            "the game's settings file is set to read-only".into(),
        ));
    }
    let (text, wide) = read(&path).ok_or_else(|| {
        ControlError::Refused("the game's settings file is not one Clokrix can read".into())
    })?;
    let (out, made) = change(format, &text, changes);
    if made == 0 {
        return Ok(0);
    }
    // Written beside it and put in its place, so a power cut leaves one or the other whole.
    let beside = path.with_extension("clokrix-new");
    std::fs::write(&beside, encode(&out, wide)).map_err(failed)?;
    if let Err(e) = std::fs::rename(&beside, &path) {
        let _ = std::fs::remove_file(&beside);
        return Err(failed(e));
    }
    log::info!("tune: {made} settings changed in {}", path.display());
    Ok(made)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_an_anti_cheat_beside_the_game() {
        let dir = tempfile::tempdir().unwrap();
        let game = dir.path().join("Thing");
        let bin = game.join(r"Proj\Binaries\Win64");
        std::fs::create_dir_all(&bin).unwrap();
        let exe = bin.join("Proj-Win64-Shipping.exe").display().to_string();
        assert!(!anti_cheat(&exe));
        std::fs::create_dir_all(game.join("EasyAntiCheat")).unwrap();
        assert!(anti_cheat(&exe));
    }

    #[test]
    fn a_game_with_no_file_is_left_alone() {
        assert!(file_of(r"D:\Games\NoSuchProjectOfClokrix\Binaries\Win64\x.exe").is_none());
        assert!(file_of(
            r"D:\Games\VALORANT\live\ShooterGame\Binaries\Win64\VALORANT-Win64-Shipping.exe"
        )
        .is_none());
        assert!(write(r"D:\Games\Nope\bin\x64\nope.exe", &[]).is_err());
    }
}
