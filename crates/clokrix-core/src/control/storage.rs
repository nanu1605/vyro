//! Storage clean-up: temporary files a week old or more, and the biggest folders on a drive. Plain
//! file calls, so the same code is tested here and runs on Windows; the Recycle Bin is in `win`.
//! Files in use are skipped, never forced; links and junctions are never followed, so a scan or a
//! clean-up never leaves the folder it was given.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, SystemTime};

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// Temporary files this old or more are cleared.
pub const STALE: Duration = Duration::from_secs(7 * 86_400);

/// What a folder of temporary files holds that is old enough to clear, or what was cleared.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Tally {
    #[ts(type = "number")]
    pub bytes: u64,
    #[ts(type = "number")]
    pub files: u64,
    /// Files left: in use, or not ours to delete.
    #[ts(type = "number")]
    pub skipped: u64,
}

/// A folder and everything under it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct FolderSize {
    pub path: String,
    pub name: String,
    #[ts(type = "number")]
    pub bytes: u64,
    #[ts(type = "number")]
    pub files: u64,
}

/// A link, junction or other reparse point: never followed.
fn is_link(meta: &std::fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if meta.file_attributes() & 0x400 != 0 {
            return true;
        }
    }
    meta.file_type().is_symlink()
}

fn old(meta: &std::fs::Metadata, now: SystemTime) -> bool {
    meta.modified()
        .is_ok_and(|m| now.duration_since(m).is_ok_and(|age| age >= STALE))
}

/// Walks `dir`: every file a week old or more, through `each` (which deletes it or counts it);
/// with `remove_dirs`, folders left empty and a week old go too. Never past a link.
fn walk(
    dir: &Path,
    now: SystemTime,
    remove_dirs: bool,
    each: &mut dyn FnMut(&Path, u64) -> bool,
    t: &mut Tally,
) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for e in entries.flatten() {
        let path = e.path();
        let Ok(meta) = std::fs::symlink_metadata(&path) else {
            continue;
        };
        if is_link(&meta) {
            continue;
        }
        if meta.is_dir() {
            walk(&path, now, remove_dirs, each, t);
            if remove_dirs && old(&meta, now) {
                // Only an empty folder goes; one with files in use stays.
                let _ = std::fs::remove_dir(&path);
            }
        } else if old(&meta, now) {
            if each(&path, meta.len()) {
                t.bytes += meta.len();
                t.files += 1;
            } else {
                t.skipped += 1;
            }
        }
    }
}

/// What clearing `dir` would free.
pub fn stale(dir: &Path, now: SystemTime) -> Tally {
    let mut t = Tally::default();
    walk(dir, now, false, &mut |_, _| true, &mut t);
    t
}

/// Deletes the files in `dir` a week old or more, and the folders they leave empty.
pub fn clear(dir: &Path, now: SystemTime) -> Tally {
    let mut t = Tally::default();
    walk(
        dir,
        now,
        true,
        &mut |p, _| std::fs::remove_file(p).is_ok(),
        &mut t,
    );
    t
}

fn size_of_tree(dir: &Path, stop: &AtomicBool, files: &mut u64) -> u64 {
    if stop.load(Ordering::Relaxed) {
        return 0;
    }
    let Ok(entries) = std::fs::read_dir(dir) else {
        return 0;
    };
    let mut bytes = 0;
    for e in entries.flatten() {
        let Ok(meta) = std::fs::symlink_metadata(e.path()) else {
            continue;
        };
        if is_link(&meta) {
            continue;
        }
        if meta.is_dir() {
            bytes += size_of_tree(&e.path(), stop, files);
        } else {
            bytes += meta.len();
            *files += 1;
        }
    }
    bytes
}

/// The folders directly in `root` with all they hold, biggest first; `stop` set ends the scan
/// early (what was counted so far is returned).
pub fn biggest(root: &Path, stop: &AtomicBool) -> Vec<FolderSize> {
    let mut out = Vec::new();
    let Ok(entries) = std::fs::read_dir(root) else {
        return out;
    };
    for e in entries.flatten() {
        let path: PathBuf = e.path();
        let Ok(meta) = std::fs::symlink_metadata(&path) else {
            continue;
        };
        if !meta.is_dir() || is_link(&meta) {
            continue;
        }
        let mut files = 0;
        let bytes = size_of_tree(&path, stop, &mut files);
        out.push(FolderSize {
            name: e.file_name().to_string_lossy().into_owned(),
            path: path.to_string_lossy().into_owned(),
            bytes,
            files,
        });
        if stop.load(Ordering::Relaxed) {
            break;
        }
    }
    out.sort_by_key(|f| std::cmp::Reverse(f.bytes));
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs::{self, File};
    use std::io::Write;

    fn file(path: &Path, bytes: usize, age_days: u64) {
        let mut f = File::create(path).unwrap();
        f.write_all(&vec![0u8; bytes]).unwrap();
        let t = SystemTime::now() - Duration::from_secs(age_days * 86_400);
        f.set_modified(t).unwrap();
    }

    fn temp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("clokrix-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn only_week_old_files_go() {
        let d = temp("stale");
        file(&d.join("old.tmp"), 1000, 10);
        file(&d.join("new.tmp"), 500, 1);
        fs::create_dir(d.join("sub")).unwrap();
        file(&d.join("sub").join("old2.tmp"), 250, 8);
        let now = SystemTime::now();
        assert_eq!(
            stale(&d, now),
            Tally {
                bytes: 1250,
                files: 2,
                skipped: 0
            }
        );
        let done = clear(&d, now);
        assert_eq!(done.bytes, 1250);
        assert!(!d.join("old.tmp").exists());
        assert!(d.join("new.tmp").exists());
        // The folder was made just now, so it stays even though it is empty.
        assert!(d.join("sub").exists());
        assert_eq!(stale(&d, now), Tally::default());
        fs::remove_dir_all(&d).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn links_are_never_followed() {
        let d = temp("links");
        let outside = temp("outside");
        file(&outside.join("keep.dat"), 100, 30);
        std::os::unix::fs::symlink(&outside, d.join("link")).unwrap();
        let now = SystemTime::now();
        assert_eq!(clear(&d, now).files, 0);
        assert!(outside.join("keep.dat").exists());
        let stop = AtomicBool::new(false);
        assert!(biggest(&d, &stop).is_empty());
        fs::remove_dir_all(&d).unwrap();
        fs::remove_dir_all(&outside).unwrap();
    }

    #[test]
    fn biggest_folders_first() {
        let d = temp("biggest");
        for (name, n) in [("small", 1), ("large", 3), ("mid", 2)] {
            fs::create_dir(d.join(name)).unwrap();
            for i in 0..n {
                file(&d.join(name).join(format!("{i}.bin")), 1000, 0);
            }
        }
        fs::create_dir_all(d.join("large").join("deeper")).unwrap();
        file(&d.join("large").join("deeper").join("x.bin"), 500, 0);
        let stop = AtomicBool::new(false);
        let got: Vec<(String, u64, u64)> = biggest(&d, &stop)
            .into_iter()
            .map(|f| (f.name, f.bytes, f.files))
            .collect();
        assert_eq!(
            got,
            vec![
                ("large".into(), 3500, 4),
                ("mid".into(), 2000, 2),
                ("small".into(), 1000, 1)
            ]
        );
        // Stopped before it starts: whatever was counted, nothing more.
        let stop = AtomicBool::new(true);
        assert!(biggest(&d, &stop).iter().all(|f| f.bytes == 0));
        fs::remove_dir_all(&d).unwrap();
    }
}
