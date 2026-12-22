//! Game clips (3.6, `clokrix_core::clips`): starts the recorder for the game being played, passes
//! on what it says, and does what the Gaming tab asks with the clips saved. What the owner chose
//! is kept in `clips.json`. The recorder is this program started a second time, so it ends with
//! the app: its input closes.

use std::path::PathBuf;
#[cfg(windows)]
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;

use clokrix_core::clips::{self, Clip, Settings};
use clokrix_core::control::ControlError;
use clokrix_core::{files, lock};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

/// Carries the [`View`] when it changes.
const CHANGED_EVENT: &str = "clips-changed";
/// Carries a [`Said`] when a clip was saved, or was not.
const SAVED_EVENT: &str = "clip-saved";

/// How the recorder is doing.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", tag = "state")]
pub enum Now {
    /// No game is played, or clips are off.
    #[default]
    Idle,
    Starting {
        game: String,
    },
    Recording {
        game: String,
        width: u32,
        height: u32,
        fps: u32,
        /// The graphics card's encoder, by its name; none: the processor.
        encoder: Option<String>,
    },
    /// The game is not in front: nothing is recorded, and what there is can still be saved.
    Away {
        game: String,
    },
    Failed {
        game: String,
        why: String,
    },
}

/// What the page is told.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct View {
    pub settings: Settings,
    pub now: Now,
    /// Another program has the key.
    pub key_taken: bool,
    /// What the last seconds take in memory while a game is played, in MB.
    pub memory: u32,
}

/// How saving one went.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Said {
    file: Option<String>,
    why: Option<String>,
}

#[derive(Default)]
struct State {
    now: Now,
    key_taken: bool,
}

pub struct Clips {
    path: Option<PathBuf>,
    settings: Mutex<Settings>,
    state: Mutex<State>,
    #[cfg(windows)]
    recorder: Mutex<win::Recorder>,
    /// Counts the recorders, so that what an old one still says is not taken for the new one's.
    #[cfg(windows)]
    turn: AtomicU64,
    /// Clokrix is closing: none is started any more.
    #[cfg(windows)]
    closing: AtomicBool,
}

impl Clips {
    pub fn load(app: &AppHandle) -> Self {
        let path = app
            .path()
            .app_config_dir()
            .ok()
            .map(|d| d.join("clips.json"));
        let settings = path
            .as_deref()
            .and_then(|p| match files::read_json::<Settings>(p, |_| Ok(())) {
                Ok(s) => s,
                Err(e) => {
                    log::warn!("clips: {}: {e}", p.display());
                    None
                }
            })
            .unwrap_or_default()
            .tidy();
        Self {
            path,
            settings: Mutex::new(settings),
            state: Mutex::default(),
            #[cfg(windows)]
            recorder: Mutex::default(),
            #[cfg(windows)]
            turn: AtomicU64::new(0),
            #[cfg(windows)]
            closing: AtomicBool::new(false),
        }
    }

    fn view(&self) -> View {
        let settings = lock(&self.settings).clone();
        let state = lock(&self.state);
        View {
            memory: settings.memory(),
            now: state.now.clone(),
            key_taken: state.key_taken,
            settings,
        }
    }
}

/// The owner wants clips, so games are followed for them.
pub fn wanted(app: &AppHandle) -> bool {
    app.try_state::<Clips>()
        .is_some_and(|c| lock(&c.settings).on)
}

#[cfg(windows)]
fn tell(app: &AppHandle) {
    if let Some(c) = app.try_state::<Clips>() {
        if let Err(e) = app.emit(CHANGED_EVENT, c.view()) {
            log::debug!("emit {CHANGED_EVENT}: {e}");
        }
    }
}

#[tauri::command]
pub fn get_clips(clips: tauri::State<'_, Clips>) -> View {
    clips.view()
}

/// Keeps what the owner chose. The recorder starts again with it within a second, by the watch
/// that follows games.
#[tauri::command]
pub fn set_clips(clips: tauri::State<'_, Clips>, settings: Settings) -> Result<View, String> {
    let settings = settings.tidy();
    if let Some(path) = &clips.path {
        files::write_json(path, &settings).map_err(|e| format!("{}: {e}", path.display()))?;
    }
    *lock(&clips.settings) = settings;
    Ok(clips.view())
}

/// Saves the last seconds of the game being played, as the key does.
#[tauri::command]
pub fn save_clip(app: AppHandle) -> Result<(), ControlError> {
    win::save(&app)
}

/// The clips saved so far, newest first.
#[tauri::command]
pub async fn saved_clips() -> Result<Vec<Clip>, ControlError> {
    win::saved().await
}

/// A picture from one, as a `data:` address.
#[tauri::command]
pub async fn clip_picture(file: String) -> Result<Option<String>, ControlError> {
    win::picture(file).await
}

/// What can be done with a clip.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Deed {
    Play,
    /// In its folder, in Explorer.
    Show,
    /// On the clipboard, for a chat.
    Copy,
    /// To the Recycle Bin.
    Delete,
}

#[tauri::command]
pub async fn clip_action(file: String, action: Deed) -> Result<(), ControlError> {
    win::act(file, action).await
}

/// Opens the clips' folder.
#[tauri::command]
pub async fn open_clips_folder() -> Result<(), ControlError> {
    win::open_folder().await
}

/// Ends the recorder, letting it finish a clip it is writing.
pub fn wind_down(app: &AppHandle) {
    #[cfg(windows)]
    if let Some(c) = app.try_state::<Clips>() {
        c.closing.store(true, Ordering::SeqCst);
        win::follow(app, None);
    }
    #[cfg(not(windows))]
    let _ = app;
}

#[cfg(windows)]
pub use win::follow;

#[cfg(windows)]
mod win {
    use std::io::{BufRead, BufReader, Write};
    use std::os::windows::process::CommandExt;
    use std::path::Path;
    use std::process::{Child, ChildStdin, Command, Stdio};
    use std::time::{Duration, Instant};

    use clokrix_core::clips::win as folder;
    use clokrix_core::clips::{Event, Job, Order};
    use clokrix_core::gaming::CaptureTarget;

    use super::*;
    use crate::controls::blocking;
    use crate::tray::SettingsStore;

    /// `CREATE_NO_WINDOW`.
    const NO_WINDOW: u32 = 0x0800_0000;
    /// How long a recorder told to stop may take over a clip it is writing.
    const FINISH: Duration = Duration::from_secs(4);

    /// The recorder there is, and what it was started for.
    #[derive(Default)]
    pub struct Recorder {
        running: Option<Running>,
        /// The game it was started for and with what, also once it has ended by itself: the same
        /// is not tried over and over.
        last: Option<(u32, Settings)>,
    }

    struct Running {
        child: Child,
        input: Option<ChildStdin>,
    }

    impl Running {
        fn order(&mut self, o: Order) -> std::io::Result<()> {
            let line = serde_json::to_string(&o)?;
            match &mut self.input {
                Some(i) => writeln!(i, "{line}").and_then(|()| i.flush()),
                None => Err(std::io::ErrorKind::BrokenPipe.into()),
            }
        }

        /// Tells it to stop and gives it time to finish a clip; then it is ended.
        fn stop(mut self) {
            let _ = self.order(Order::Stop);
            self.input = None;
            let until = Instant::now() + FINISH;
            while Instant::now() < until {
                if !matches!(self.child.try_wait(), Ok(None)) {
                    return;
                }
                std::thread::sleep(Duration::from_millis(50));
            }
            log::warn!("clips: the recorder did not end by itself");
            let _ = self.child.kill();
            let _ = self.child.wait();
        }
    }

    /// Keeps the recorder in step with the game being played: once a second, from the watch that
    /// follows games.
    pub fn follow(app: &AppHandle, game: Option<&CaptureTarget>) {
        let Some(clips) = app.try_state::<Clips>() else {
            return;
        };
        let settings = lock(&clips.settings).clone();
        let want = game
            .filter(|_| settings.on && !clips.closing.load(Ordering::SeqCst))
            .map(|g| (g.pid, settings.clone()));
        let mut r = lock(&clips.recorder);
        if r.last == want {
            return;
        }
        r.last.clone_from(&want);
        let turn = clips.turn.fetch_add(1, Ordering::SeqCst) + 1;
        if let Some(old) = r.running.take() {
            log::info!("clips: the recorder ends");
            old.stop();
        }
        *lock(&clips.state) = State::default();
        if let (Some(game), Some(_)) = (game, want) {
            let name = name_of(app, &game.name);
            lock(&clips.state).now = Now::Starting { game: name.clone() };
            match start(app, game.pid, &name, settings, turn) {
                Ok(run) => r.running = Some(run),
                Err(why) => {
                    log::warn!("clips: {why}");
                    lock(&clips.state).now = Now::Failed { game: name, why };
                }
            }
        }
        drop(r);
        tell(app);
    }

    /// What a game is called: the owner's name for it, its store's, or its program's.
    fn name_of(app: &AppHandle, exe: &str) -> String {
        let bare = |n: &str| n.to_ascii_lowercase().ends_with(".exe");
        let named = app
            .try_state::<SettingsStore>()
            .and_then(|s| s.get().games.rule(exe).map(|r| r.name.clone()))
            .filter(|n| !n.trim().is_empty() && !bare(n));
        named
            .or_else(|| {
                clokrix_core::gaming::library::win::installed()
                    .into_iter()
                    .find(|g| {
                        g.exe
                            .as_deref()
                            .is_some_and(|e| e.eq_ignore_ascii_case(exe))
                    })
                    .map(|g| g.name)
            })
            .unwrap_or_else(|| {
                let n = exe.len() - if bare(exe) { 4 } else { 0 };
                exe.get(..n).unwrap_or(exe).to_owned()
            })
    }

    fn start(
        app: &AppHandle,
        pid: u32,
        game: &str,
        settings: Settings,
        turn: u64,
    ) -> Result<Running, String> {
        let job = Job {
            pid,
            game: game.to_owned(),
            folder: folder::folder().ok_or("Windows does not say where Videos is")?,
            settings,
        };
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let mut child = Command::new(exe)
            .arg(clips::ARG)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .creation_flags(NO_WINDOW)
            .spawn()
            .map_err(|e| format!("the recorder did not start: {e}"))?;
        let mut input = child.stdin.take();
        let line = serde_json::to_string(&job).map_err(|e| e.to_string())?;
        if let Some(i) = &mut input {
            writeln!(i, "{line}")
                .and_then(|()| i.flush())
                .map_err(|e| format!("the recorder did not start: {e}"))?;
        }
        if let Some(out) = child.stdout.take() {
            let (app, game) = (app.clone(), game.to_owned());
            std::thread::Builder::new()
                .name("clokrix-clips".into())
                .spawn(move || {
                    for l in BufReader::new(out).lines().map_while(Result::ok) {
                        if let Ok(e) = serde_json::from_str::<Event>(&l) {
                            hear(&app, &game, turn, e);
                        }
                    }
                    ended(&app, &game, turn);
                })
                .map_err(|e| e.to_string())?;
        }
        log::info!("clips: recording {game} ({pid})");
        Ok(Running { child, input })
    }

    /// Whether this recorder is the one there is now.
    fn current(clips: &Clips, turn: u64) -> bool {
        clips.turn.load(Ordering::SeqCst) == turn
    }

    fn hear(app: &AppHandle, game: &str, turn: u64, e: Event) {
        let Some(clips) = app.try_state::<Clips>() else {
            return;
        };
        let game = game.to_owned();
        let now = match e {
            Event::Log { warn, text } => {
                if warn {
                    log::warn!("{text}");
                } else {
                    log::info!("{text}");
                }
                return;
            }
            Event::Saved { file, secs } => {
                log::info!("clips: saved {secs:.0} s of {game}");
                saved_or_not(app, Some(file), None);
                return;
            }
            Event::NotSaved { why } => {
                log::warn!("clips: not saved: {why}");
                saved_or_not(app, None, Some(why));
                return;
            }
            Event::KeyTaken => {
                if current(&clips, turn) {
                    lock(&clips.state).key_taken = true;
                    tell(app);
                }
                return;
            }
            Event::Recording {
                width,
                height,
                fps,
                encoder,
            } => Now::Recording {
                game,
                width,
                height,
                fps,
                encoder,
            },
            Event::Away => Now::Away { game },
            Event::Failed { why } => {
                log::warn!("clips: {why}");
                Now::Failed { game, why }
            }
        };
        if current(&clips, turn) {
            lock(&clips.state).now = now;
            tell(app);
        }
    }

    fn saved_or_not(app: &AppHandle, file: Option<String>, why: Option<String>) {
        if let Err(e) = app.emit(SAVED_EVENT, Said { file, why }) {
            log::debug!("emit {SAVED_EVENT}: {e}");
        }
    }

    /// The recorder's output closed: it has ended, by itself unless it was told to.
    fn ended(app: &AppHandle, game: &str, turn: u64) {
        let Some(clips) = app.try_state::<Clips>() else {
            return;
        };
        if !current(&clips, turn) {
            return;
        }
        {
            let mut s = lock(&clips.state);
            if !matches!(s.now, Now::Failed { .. }) {
                s.now = Now::Failed {
                    game: game.to_owned(),
                    why: "the recorder stopped".into(),
                };
            }
        }
        tell(app);
    }

    pub fn save(app: &AppHandle) -> Result<(), ControlError> {
        let clips = app.state::<Clips>();
        let mut r = lock(&clips.recorder);
        r.running
            .as_mut()
            .ok_or_else(|| ControlError::NotHere("game being recorded".into()))?
            .order(Order::Save)
            .map_err(|e| ControlError::Failed(e.to_string()))
    }

    fn place() -> Result<PathBuf, ControlError> {
        folder::folder().ok_or_else(|| ControlError::NotHere("Videos folder".into()))
    }

    fn find(file: &str) -> Result<PathBuf, ControlError> {
        clips::find(&place()?, file).ok_or_else(|| ControlError::NotHere("such clip".into()))
    }

    pub async fn saved() -> Result<Vec<Clip>, ControlError> {
        blocking(|| Ok(clips::list(&place()?))).await
    }

    pub async fn picture(file: String) -> Result<Option<String>, ControlError> {
        blocking(move || Ok(folder::thumb(&find(&file)?))).await
    }

    pub async fn act(file: String, deed: Deed) -> Result<(), ControlError> {
        blocking(move || {
            let path = find(&file)?;
            let go: fn(&Path) -> Result<(), String> = match deed {
                Deed::Play => folder::open,
                Deed::Show => folder::show,
                Deed::Copy => folder::copy,
                Deed::Delete => folder::recycle,
            };
            go(&path).map_err(ControlError::Failed)
        })
        .await
    }

    pub async fn open_folder() -> Result<(), ControlError> {
        blocking(|| {
            let dir = place()?;
            std::fs::create_dir_all(&dir).map_err(|e| ControlError::Failed(e.to_string()))?;
            folder::open(&dir).map_err(ControlError::Failed)
        })
        .await
    }
}

/// A Mac has none of it: the Gaming tab is Windows' only.
#[cfg(not(windows))]
mod win {
    use super::*;

    fn not_here<T>() -> Result<T, ControlError> {
        Err(ControlError::NotHere("Windows".into()))
    }

    pub fn save(_: &AppHandle) -> Result<(), ControlError> {
        not_here()
    }

    pub async fn saved() -> Result<Vec<Clip>, ControlError> {
        Ok(Vec::new())
    }

    pub async fn picture(_: String) -> Result<Option<String>, ControlError> {
        not_here()
    }

    pub async fn act(_: String, _: Deed) -> Result<(), ControlError> {
        not_here()
    }

    pub async fn open_folder() -> Result<(), ControlError> {
        not_here()
    }
}
