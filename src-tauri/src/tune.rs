//! Tuning a game (3.3, `clokrix_core::gaming::tune`): how each game runs against its goal, what
//! the Tune button would do on this PC, doing it, and putting it back. Windows' settings go
//! through the same path as every change Clokrix makes, so each is also in "Changes Clokrix
//! made". A game's own file is written only while the game is closed: with it running, that part
//! waits until it closes. What holds only while a game runs (Best performance) goes on when the
//! game starts and back when it ends.

use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use clokrix_core::control::{ControlError, PowerMode};
use clokrix_core::engine::EngineApi;
use clokrix_core::gaming::tune::{
    self, Book, Does, Fps, Look, Now, Put, Step, StepId, Tip, Tuned, Verdict,
};
use clokrix_core::gaming::GameSession;
use clokrix_core::{files, lock, unix_now};
use serde::Serialize;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_notification::NotificationExt;

use crate::controls::{blocking, change_setting, Controls};
use crate::engine::Engine;

pub struct Tunes {
    path: Option<PathBuf>,
    book: Mutex<Book>,
}

impl Tunes {
    pub fn load(app: &AppHandle) -> Self {
        let path = app
            .path()
            .app_data_dir()
            .ok()
            .map(|d| d.join("game-tunes.json"));
        let book = path
            .as_deref()
            .and_then(|p| match files::read_json::<Book>(p, |_| Ok(())) {
                Ok(b) => b,
                Err(e) => {
                    log::warn!("tune: {} does not load ({e})", p.display());
                    None
                }
            })
            .unwrap_or_default();
        let this = Self {
            path,
            book: Mutex::new(book),
        };
        // Clokrix closed while a game ran: the power mode goes back now.
        this.unboost();
        this
    }

    fn change<T>(&self, f: impl FnOnce(&mut Book) -> T) -> T {
        let mut book = lock(&self.book);
        let out = f(&mut book);
        if let Some(p) = &self.path {
            if let Err(e) = files::write_json(p, &*book) {
                log::warn!("tune: {}: {e}", p.display());
            }
        }
        out
    }

    /// Best performance, for a game that was tuned to have it, unless it is on already.
    fn boost(&self) {
        let Some(was) = power::mode().filter(|m| *m != PowerMode::Performance) else {
            return;
        };
        if power::set(PowerMode::Performance) {
            self.change(|b| b.power_before = Some(was));
        }
    }

    /// The power mode as it was before a boost, unless it was changed since.
    fn unboost(&self) {
        let Some(was) = lock(&self.book).power_before else {
            return;
        };
        if power::mode() == Some(PowerMode::Performance) {
            power::set(was);
        }
        self.change(|b| b.power_before = None);
    }
}

#[cfg(windows)]
mod power {
    use clokrix_core::control::{win::power, PowerMode};

    pub fn mode() -> Option<PowerMode> {
        power::mode().ok().flatten()
    }

    pub fn set(m: PowerMode) -> bool {
        match power::set_mode(m) {
            Ok(()) => {
                log::info!("tune: power mode {m:?}");
                true
            }
            Err(e) => {
                log::warn!("tune: power mode: {e}");
                false
            }
        }
    }
}

#[cfg(not(windows))]
mod power {
    use clokrix_core::control::PowerMode;

    pub fn mode() -> Option<PowerMode> {
        None
    }

    pub fn set(_: PowerMode) -> bool {
        false
    }
}

/// How a tuned game was before and has run since.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TunedView {
    pub at: i64,
    pub before: Option<Fps>,
    pub after: Option<Fps>,
    pub did: Vec<String>,
    /// The game's own settings change once it closes.
    pub waiting: bool,
}

/// One game's tuning, as its window shows it.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TuneView {
    pub look: Look,
    pub tips: Vec<Tip>,
    pub steps: Vec<Step>,
    pub tuned: Option<TunedView>,
    /// The game has been found on this PC (while it ran): its own settings can be looked at.
    pub found: bool,
    /// Why part of what was asked for was not done.
    pub errors: Vec<ControlError>,
}

fn check_exe(exe: &str) -> Result<(), ControlError> {
    let ok = !exe.is_empty()
        && exe.len() <= 260
        && !exe.contains(['\\', '/', ':', '\0'])
        && exe.to_lowercase().ends_with(".exe");
    if ok {
        Ok(())
    } else {
        Err(ControlError::Refused("not a game's file name".into()))
    }
}

/// What the PC and the game are like now.
#[cfg(windows)]
fn now(path: Option<String>, look: &Look, cards: usize) -> Now {
    use clokrix_core::control::{win, GpuChoice, Setting};
    use clokrix_core::gaming::tune::{files as game, win as pc};

    let gaming = win::gaming::state();
    let mut n = Now {
        game_mode: Some(gaming.game_mode),
        windowed_default: gaming.windowed,
        cards,
        power_mode: power::mode(),
        path: path.clone(),
        ..Now::default()
    };
    if let Some(path) = path {
        let like = Setting::GameGraphics {
            exe: path.clone(),
            gpu: GpuChoice::Auto,
            windowed: None,
            vrr: None,
        };
        if let Ok(Setting::GameGraphics {
            gpu, windowed, vrr, ..
        }) = win::read(&like)
        {
            (n.gpu, n.windowed, n.vrr) = (gpu, windowed, vrr);
        }
        n.anti_cheat = pc::anti_cheat(&path);
        n.file = pc::file_of(&path).and_then(|(p, format)| {
            let (text, _) = pc::read(&p)?;
            Some(game::plan(format, &text, look.limit, tune::level(look)))
        });
    }
    n
}

#[cfg(not(windows))]
fn now(_: Option<String>, _: &Look, _: usize) -> Now {
    Now::default()
}

/// How the game runs, and what the button would do.
async fn see(
    app: &AppHandle,
    exe: &str,
    errors: Vec<ControlError>,
) -> Result<TuneView, ControlError> {
    let engine = app.state::<Engine>();
    let (api, inventory) = (Arc::clone(&engine.api), Arc::clone(&engine.inventory));
    let (goal, tuned) = {
        let book = lock(&app.state::<Tunes>().book).clone();
        (book.goal(exe), book.tuned(exe).cloned())
    };
    let path = app.state::<Controls>().game_path(exe);
    let exe = exe.to_owned();
    blocking(move || {
        let sessions = api.game_sessions().map_err(ControlError::Failed)?;
        let look = tune::look(&sessions, &exe, goal, tuned.as_ref().map(|t| t.at));
        let hw = inventory.hardware();
        let tips = tune::tips(&look, clokrix_core::edition::main_gpu(&hw.gpus));
        let found = path.is_some();
        let steps = tune::steps(&now(path, &look, hw.gpus.len()));
        // Already in force for this game, or waiting for it to close.
        let steps = steps
            .into_iter()
            .filter(|s| match (&tuned, s.id) {
                (Some(t), StepId::Boost) => !t.boost,
                (Some(t), StepId::File) => !t.waiting,
                _ => true,
            })
            .collect();
        Ok(TuneView {
            look,
            tips,
            steps,
            tuned: tuned.map(|t| TunedView {
                at: t.at,
                before: t.before,
                after: tune::since(&sessions, &exe, t.at),
                did: t.did,
                waiting: t.waiting,
            }),
            found,
            errors,
        })
    })
    .await
}

#[tauri::command]
pub async fn game_tuning(app: AppHandle, exe: String) -> Result<TuneView, ControlError> {
    check_exe(&exe)?;
    see(&app, &exe, Vec::new()).await
}

#[tauri::command]
pub async fn set_game_goal(
    app: AppHandle,
    tunes: State<'_, Tunes>,
    exe: String,
    goal: u32,
) -> Result<TuneView, ControlError> {
    check_exe(&exe)?;
    if !tune::GOALS.contains(&goal) {
        return Err(ControlError::Refused("not a goal Clokrix offers".into()));
    }
    tunes.change(|b| b.goals.insert(exe.to_lowercase(), goal));
    see(&app, &exe, Vec::new()).await
}

/// Writes a game's own file, or says it has to wait for the game to close.
#[cfg(windows)]
fn write_file(
    path: &str,
    changes: &[clokrix_core::gaming::tune::files::FileChange],
) -> Result<bool, ControlError> {
    use clokrix_core::gaming::tune::win as pc;
    if clokrix_core::live::running(clokrix_core::actions::process::file_name(path)) {
        return Ok(false);
    }
    pc::write(path, changes).map(|_| true)
}

#[cfg(not(windows))]
fn write_file(
    _: &str,
    _: &[clokrix_core::gaming::tune::files::FileChange],
) -> Result<bool, ControlError> {
    Err(ControlError::NotHere("Windows".into()))
}

/// The button: does each of `steps` this PC still needs, and keeps what it changed.
#[tauri::command]
pub async fn tune_game(
    app: AppHandle,
    exe: String,
    steps: Vec<StepId>,
) -> Result<TuneView, ControlError> {
    check_exe(&exe)?;
    let view = see(&app, &exe, Vec::new()).await?;
    apply(&app, &exe, view, &steps).await
}

/// Tunes a game about to be started (3.4), as [`tune::at_play`] picks: what was done, in words, and
/// why any of it was not.
pub async fn for_play(
    app: &AppHandle,
    exe: &str,
) -> Result<(Vec<String>, Vec<ControlError>), ControlError> {
    check_exe(exe)?;
    let view = see(app, exe, Vec::new()).await?;
    let before = view.tuned.as_ref().map_or(0, |t| t.did.len());
    let steps = tune::at_play(&view.steps, view.look.verdict);
    if steps.is_empty() {
        return Ok((Vec::new(), Vec::new()));
    }
    let after = apply(app, exe, view, &steps).await?;
    let did = after.tuned.map(|t| t.did).unwrap_or_default();
    Ok((did.into_iter().skip(before).collect(), after.errors))
}

/// This game has a tuning in force.
pub fn is_tuned(app: &AppHandle, exe: &str) -> bool {
    lock(&app.state::<Tunes>().book).tuned(exe).is_some()
}

async fn apply(
    app: &AppHandle,
    exe: &str,
    view: TuneView,
    steps: &[StepId],
) -> Result<TuneView, ControlError> {
    let (engine, controls) = (app.state::<Engine>(), app.state::<Controls>());
    let tunes = app.state::<Tunes>();
    let path = controls.game_path(exe);
    let mut errors = Vec::new();
    let mut t = Tuned {
        at: unix_now(),
        before: view.look.fps,
        ..Tuned::default()
    };
    for step in view.steps.iter().filter(|s| steps.contains(&s.id)) {
        let mut done = true;
        for does in &step.does {
            match does {
                Does::Setting(s) => {
                    let was = {
                        let s = s.clone();
                        blocking(move || crate::controls::read(&s)).await.ok()
                    };
                    let api: Arc<dyn EngineApi> = Arc::clone(&engine.api);
                    match change_setting(api, &controls, s.clone(), None).await {
                        Ok(a) => {
                            if let Some(was) = was.filter(|w| *w != a.now) {
                                t.put.push(Put { was, now: a.now });
                            }
                        }
                        Err(e) => {
                            done = false;
                            errors.push(e);
                        }
                    }
                }
                Does::Boost => t.boost = true,
                Does::File(changes) => {
                    let Some(path) = path.clone() else { continue };
                    let c = changes.clone();
                    match blocking(move || write_file(&path, &c)).await {
                        Ok(written) => {
                            t.file.clone_from(changes);
                            t.waiting = !written;
                        }
                        Err(e) => {
                            done = false;
                            errors.push(e);
                        }
                    }
                }
            }
        }
        if done {
            t.did.push(if step.detail.is_empty() {
                step.what.clone()
            } else {
                format!("{}: {}", step.what, step.detail)
            });
        }
    }
    if !t.did.is_empty() {
        let boost = t.boost;
        tunes.change(|b| {
            let key = exe.to_lowercase();
            let all = match b.tuned.remove(&key) {
                Some(old) => old.again(t),
                None => t,
            };
            b.tuned.insert(key, all);
        });
        // Playing now: the boost starts at once.
        let playing = crate::gaming::effective(app)
            .game
            .is_some_and(|g| g.eq_ignore_ascii_case(exe));
        if boost && playing {
            tunes.boost();
        }
        log::info!("tune: {exe}");
    }
    see(app, exe, errors).await
}

/// Puts back what a game's tuning changed; what was changed again since is left as it is.
#[tauri::command]
pub async fn untune_game(
    app: AppHandle,
    engine: State<'_, Engine>,
    controls: State<'_, Controls>,
    tunes: State<'_, Tunes>,
    exe: String,
) -> Result<TuneView, ControlError> {
    check_exe(&exe)?;
    let Some(t) = lock(&tunes.book).tuned(&exe).cloned() else {
        return see(&app, &exe, Vec::new()).await;
    };
    // The file first: it is the part that has to wait for the game to close.
    if !t.waiting && !t.file.is_empty() {
        let path = controls
            .game_path(&exe)
            .ok_or_else(|| ControlError::NotHere("such game any more".into()))?;
        let back = tune::files::back(&t.file);
        if !blocking(move || write_file(&path, &back)).await? {
            return Err(ControlError::Refused(
                "close the game first, so its own settings can go back".into(),
            ));
        }
    }
    let mut errors = Vec::new();
    for p in t.put.iter().rev() {
        let like = p.now.clone();
        let holds = blocking(move || crate::controls::read(&like)).await.ok();
        if holds.as_ref() != Some(&p.now) {
            continue;
        }
        let api: Arc<dyn EngineApi> = Arc::clone(&engine.api);
        if let Err(e) = change_setting(api, &controls, p.was.clone(), None).await {
            errors.push(e);
        }
    }
    tunes.unboost();
    tunes.change(|b| b.tuned.remove(&exe.to_lowercase()));
    log::info!("tune: {exe} put back");
    see(&app, &exe, errors).await
}

/// The games that run under their goal, by file name in lower case, for the Gaming tab's cards.
#[tauri::command]
pub async fn low_games(
    engine: State<'_, Engine>,
    tunes: State<'_, Tunes>,
) -> Result<Vec<String>, ControlError> {
    let api = Arc::clone(&engine.api);
    let book = lock(&tunes.book).clone();
    blocking(move || {
        let sessions = api.game_sessions().map_err(ControlError::Failed)?;
        let mut games: Vec<String> = sessions.iter().map(|s| s.app.to_lowercase()).collect();
        games.sort();
        games.dedup();
        games.retain(|g| {
            let at = book.tuned(g).map(|t| t.at);
            tune::look(&sessions, g, book.goal(g), at).verdict == Verdict::Low
        });
        Ok(games)
    })
    .await
}

/// A game came on: what its tuning keeps on while it runs.
pub fn started(app: &AppHandle, exe: &str) {
    let Some(tunes) = app.try_state::<Tunes>() else {
        return;
    };
    let boost = lock(&tunes.book).tuned(exe).is_some_and(|t| t.boost);
    if boost && crate::edition::full(app) {
        tunes.boost();
    }
}

/// A game closed: the boost goes back, and its own settings change now if they were waiting.
pub fn ended(app: &AppHandle, exe: &str) {
    let Some(tunes) = app.try_state::<Tunes>() else {
        return;
    };
    tunes.unboost();
    let waiting = lock(&tunes.book)
        .tuned(exe)
        .filter(|t| t.waiting)
        .map(|t| t.file.clone());
    let path = app.try_state::<Controls>().and_then(|c| c.game_path(exe));
    if let (Some(changes), Some(path)) = (waiting, path) {
        match write_file(&path, &changes) {
            Ok(true) => tunes.change(|b| {
                if let Some(t) = b.tuned.get_mut(&exe.to_lowercase()) {
                    t.waiting = false;
                    // The sessions from here on are the tuned game's.
                    t.at = unix_now();
                }
            }),
            // Another copy still runs: at its end, then.
            Ok(false) => {}
            Err(e) => log::warn!("tune: {exe}: {e}"),
        }
    }
}

/// A game's session was logged: if it ran under its goal, says so, at most once a day.
pub fn session_ended(app: &AppHandle, s: &GameSession) {
    let (Some(tunes), Some(engine)) = (app.try_state::<Tunes>(), app.try_state::<Engine>()) else {
        return;
    };
    let now = unix_now();
    let (goal, tuned) = {
        let b = lock(&tunes.book);
        if !b.may_tell(&s.app, now) {
            return;
        }
        (b.goal(&s.app), b.tuned(&s.app).map(|t| t.at))
    };
    let Ok(sessions) = engine.api.game_sessions() else {
        return;
    };
    let look = tune::look(&sessions, &s.app, goal, tuned);
    let Some(fps) = look.fps.filter(|_| look.verdict == Verdict::Low) else {
        return;
    };
    tunes.change(|b| b.told.insert(s.app.to_lowercase(), now));
    let name = s.app.strip_suffix(".exe").unwrap_or(&s.app);
    let shown = app
        .notification()
        .builder()
        .title(format!("{name} runs at {:.0} FPS", fps.avg))
        .body(format!(
            "That is under your goal of {goal} FPS. Clokrix can tune it: open Gaming and choose the game."
        ))
        .show();
    if let Err(e) = shown {
        log::warn!("tune: notification: {e}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_games_file_name_is_taken() {
        assert!(check_exe("Game-Win64-Shipping.exe").is_ok());
        for bad in ["", "game", r"C:\x\game.exe", "../game.exe", "a:b.exe"] {
            assert!(check_exe(bad).is_err(), "{bad}");
        }
    }
}
