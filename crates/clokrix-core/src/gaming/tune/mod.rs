//! Tuning a game (3.3; the owner, 2026-12-22: "If any game is running low on FPS, Clokrix should
//! be able to suggest the tuning, the game settings which they should apply … Also, there should
//! be a button which is pressed if the user wants to tune. Automatically, the game should be
//! tuned by the press of a button.").
//!
//! [`look`] says how a game runs against its goal and what limits it, from its logged sessions;
//! [`tips`] says which settings to change, most frame rate first. What the button does is a list
//! of [`Step`]s: Windows' own settings, the game's own file ([`files`]) and what holds while it
//! runs. Pure but `win`, which finds and writes the game's file.

pub mod files;
#[cfg(windows)]
pub mod win;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::{Bound, GameSession};
use crate::control::Setting;
use files::{FileChange, Level};

/// The goal of a game without its own, FPS.
pub const GOAL: u32 = 60;
/// The goals offered, FPS.
pub const GOALS: [u32; 7] = [30, 60, 90, 120, 144, 165, 240];
/// Sessions shorter than this say little: loading, menus.
const LONG_ENOUGH: i64 = 180;
/// How many of the latest sessions count.
const LATEST: usize = 3;
/// Under this share of its goal a game runs low; a little under is noise.
const NEAR: f64 = 0.95;
/// Under this share, the costliest settings go to low rather than medium.
const FAR: f64 = 0.75;
/// The 1 % low under this share of the average feels uneven.
const UNEVEN: f64 = 0.5;

/// What holds a game's frame rate down.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "TuneLimit")]
pub enum Limit {
    Gpu,
    Cpu,
    /// V-Sync or a frame limiter.
    Capped,
    Unknown,
}

impl From<Option<Bound>> for Limit {
    fn from(b: Option<Bound>) -> Self {
        match b {
            Some(Bound::Gpu) => Limit::Gpu,
            Some(Bound::Cpu) => Limit::Cpu,
            Some(Bound::Capped) => Limit::Capped,
            None => Limit::Unknown,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "TuneVerdict")]
pub enum Verdict {
    /// Not played long enough yet.
    Unknown,
    /// At its goal, and even.
    Good,
    /// At its goal, but its slowest frames are far slower than the rest.
    Uneven,
    /// Under its goal.
    Low,
}

/// How a game runs: over its latest sessions, or before or after it was tuned.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "TuneFps")]
pub struct Fps {
    pub avg: f64,
    pub low1: Option<f64>,
    /// How many sessions this is from.
    pub sessions: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "TuneLook")]
pub struct Look {
    pub verdict: Verdict,
    pub goal: u32,
    pub fps: Option<Fps>,
    pub limit: Limit,
}

fn counts(s: &GameSession, exe: &str) -> bool {
    s.app.eq_ignore_ascii_case(exe) && s.secs >= LONG_ENOUGH && s.avg_fps.is_some()
}

/// The frame rate over `sessions` (each by how long it was), at most [`LATEST`] of them.
fn over<'a>(sessions: impl Iterator<Item = &'a GameSession>) -> Option<Fps> {
    let (mut sum, mut secs, mut low, mut low_secs, mut n) = (0.0, 0.0, 0.0, 0.0, 0);
    for s in sessions.take(LATEST) {
        let Some(avg) = s.avg_fps else { continue };
        #[allow(clippy::cast_precision_loss)]
        let w = s.secs as f64;
        sum += avg * w;
        secs += w;
        if let Some(l) = s.low1_fps {
            low += l * w;
            low_secs += w;
        }
        n += 1;
    }
    (n > 0).then(|| Fps {
        avg: sum / secs,
        low1: (low_secs > 0.0).then_some(low / low_secs),
        sessions: n,
    })
}

/// How `exe` ran in its latest sessions before `at` (Unix seconds).
pub fn before(sessions: &[GameSession], exe: &str, at: i64) -> Option<Fps> {
    let mut s: Vec<&GameSession> = sessions
        .iter()
        .filter(|s| counts(s, exe) && s.started < at)
        .collect();
    s.sort_by_key(|s| std::cmp::Reverse(s.started));
    over(s.into_iter())
}

/// How `exe` has run in the sessions begun since `at`.
pub fn since(sessions: &[GameSession], exe: &str, at: i64) -> Option<Fps> {
    let mut s: Vec<&GameSession> = sessions
        .iter()
        .filter(|s| counts(s, exe) && s.started >= at)
        .collect();
    s.sort_by_key(|s| std::cmp::Reverse(s.started));
    over(s.into_iter())
}

/// How `exe` runs against `goal`: from its sessions since it was last tuned, else its latest.
pub fn look(sessions: &[GameSession], exe: &str, goal: u32, tuned: Option<i64>) -> Look {
    let from = tuned.filter(|at| since(sessions, exe, *at).is_some());
    let fps = match from {
        Some(at) => since(sessions, exe, at),
        None => before(sessions, exe, i64::MAX),
    };
    let limit = sessions
        .iter()
        .filter(|s| counts(s, exe) && from.is_none_or(|at| s.started >= at))
        .max_by_key(|s| s.started)
        .map_or(Limit::Unknown, |s| s.bound.into());
    Look {
        verdict: verdict(fps, goal),
        goal,
        fps,
        limit,
    }
}

pub fn verdict(fps: Option<Fps>, goal: u32) -> Verdict {
    let Some(f) = fps else {
        return Verdict::Unknown;
    };
    if f.avg < f64::from(goal) * NEAR {
        Verdict::Low
    } else if f.low1.is_some_and(|l| l < f.avg * UNEVEN) {
        Verdict::Uneven
    } else {
        Verdict::Good
    }
}

/// How far the game's own settings go down: gently near the goal, strongly far under it.
pub fn level(l: &Look) -> Level {
    match l.fps {
        Some(f) if f.avg < f64::from(l.goal) * FAR => Level::Strong,
        _ => Level::Gentle,
    }
}

/// How much a tip usually gives.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "TuneGain")]
pub enum Gain {
    Big,
    Medium,
    Small,
}

/// A setting to change in the game's own menu.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "TuneTip")]
pub struct Tip {
    /// What to change, and to what: "Shadows to Medium".
    pub what: String,
    /// Why it helps here.
    pub why: String,
    pub gain: Gain,
}

fn tip(what: &str, why: &str, gain: Gain) -> Tip {
    Tip {
        what: what.into(),
        why: why.into(),
        gain,
    }
}

/// What to change in the game's menu, the most frame rate first: by what limits it, and by the
/// maker of the main graphics card (its name, as Windows gives it).
pub fn tips(l: &Look, gpu: Option<&str>) -> Vec<Tip> {
    let low = matches!(level(l), Level::Strong);
    let to = if low { "Low" } else { "Medium" };
    let upscaler = match gpu.map(str::to_lowercase) {
        Some(g) if g.contains("nvidia") || g.contains("geforce") => {
            if g.contains("rtx") {
                "DLSS"
            } else {
                "FSR"
            }
        }
        Some(g) if g.contains("arc") => "XeSS",
        _ => "FSR",
    };
    let mode = if low { "Balanced" } else { "Quality" };
    match l.limit {
        Limit::Gpu | Limit::Unknown => vec![
            tip(
                &format!("{upscaler} to {mode}"),
                "The graphics card draws a smaller picture and sharpens it to full size.",
                Gain::Big,
            ),
            tip(
                "Ray tracing off",
                "It is the costliest setting a game has.",
                Gain::Big,
            ),
            tip(
                &format!("Shadows to {to}"),
                "Shadows are drawn again for every light.",
                Gain::Medium,
            ),
            tip(
                &format!("Volumetric fog and clouds to {to}"),
                "They cover the whole screen, so each step down frees a lot.",
                Gain::Medium,
            ),
            tip(
                &format!("Reflections and ambient occlusion to {to}"),
                "Both are worked out for every pixel.",
                Gain::Medium,
            ),
            tip(
                "Motion blur, film grain and depth of field off",
                "Small savings, and a clearer picture.",
                Gain::Small,
            ),
        ],
        Limit::Cpu => vec![
            tip(
                "Crowd density, traffic and simulation down",
                "The processor works out every person and vehicle; the graphics card is waiting.",
                Gain::Big,
            ),
            tip(
                &format!("View distance to {to}"),
                "Fewer things to keep track of far away.",
                Gain::Big,
            ),
            tip(
                "Ray tracing off",
                "It loads the processor too, not only the graphics card.",
                Gain::Medium,
            ),
            tip(
                &format!("Shadows and foliage to {to}"),
                "Each is more objects for the processor to send to the graphics card.",
                Gain::Medium,
            ),
            tip(
                "Leave the resolution as it is",
                "The graphics card has room to spare, so a lower one would not help.",
                Gain::Small,
            ),
        ],
        Limit::Capped => vec![
            tip(
                "V-Sync off, or your display's own G-SYNC or FreeSync on",
                "V-Sync holds the game at your display's rate or half of it.",
                Gain::Big,
            ),
            tip(
                "The frame rate limit higher, or off",
                "The game itself holds the frame rate; both chips have room to spare.",
                Gain::Big,
            ),
        ],
    }
}

/// One thing the Tune button does.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "TuneStep")]
pub struct Step {
    pub id: StepId,
    /// What it does, in a line.
    pub what: String,
    /// More about it: the values it changes.
    pub detail: String,
    /// Done unless the owner turns it off.
    pub on: bool,
    /// Something to know first.
    pub caution: Option<String>,
    #[serde(skip)]
    pub does: Vec<Does>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "TuneStepId")]
pub enum StepId {
    /// Windows' Game Mode.
    GameMode,
    /// The game's own Windows graphics settings: the fast card, and windowed optimisations.
    Graphics,
    /// Windows' Best performance power mode while the game runs.
    Boost,
    /// The game's own settings file.
    File,
}

/// How a step is done.
#[derive(Debug, Clone, PartialEq)]
pub enum Does {
    Setting(Setting),
    /// Best performance while the game runs.
    Boost,
    File(Vec<FileChange>),
}

/// What a PC and a game are like now, for [`steps`].
#[derive(Debug, Clone, Default)]
pub struct Now {
    pub game_mode: Option<bool>,
    /// The game's full path, once it has been found, and its graphics settings.
    pub path: Option<String>,
    pub gpu: crate::control::GpuChoice,
    pub windowed: Option<bool>,
    pub vrr: Option<bool>,
    /// Windowed optimisations for every game without its own choice.
    pub windowed_default: bool,
    /// How many graphics cards the PC has.
    pub cards: usize,
    /// Windows' power mode; `None` where this PC has none.
    pub power_mode: Option<crate::control::PowerMode>,
    /// The game's file: what would change in it.
    pub file: Option<Vec<FileChange>>,
    pub anti_cheat: bool,
}

/// What the button would do here. A step that would change nothing is left out.
pub fn steps(now: &Now) -> Vec<Step> {
    use crate::control::{GpuChoice, PowerMode};
    let mut out = Vec::new();
    let mut add = |id, what: &str, detail: String, on, caution: Option<&str>, does| {
        out.push(Step {
            id,
            what: what.into(),
            detail,
            on,
            caution: caution.map(str::to_owned),
            does,
        });
    };
    if let Some(changes) = now.file.as_ref().filter(|c| !c.is_empty()) {
        let detail = changes
            .iter()
            .map(|c| format!("{}: {} → {}", c.label, c.from_word, c.to_word))
            .collect::<Vec<_>>()
            .join(" · ");
        let caution = now.anti_cheat.then_some(
            "This game has anti-cheat. Clokrix changes only what its own menu offers, while it \
             is closed. To be safest, change these in the game's menu yourself.",
        );
        add(
            StepId::File,
            "Lower the game's costliest graphics settings",
            detail,
            !now.anti_cheat,
            caution,
            vec![Does::File(changes.clone())],
        );
    }
    if let Some(exe) = &now.path {
        let card = now.cards > 1 && now.gpu != GpuChoice::Performance;
        let windowed = !now.windowed.unwrap_or(now.windowed_default);
        if card || windowed {
            let mut parts = Vec::new();
            if card {
                parts.push("High performance graphics card");
            }
            if windowed {
                parts.push("Optimisations for windowed games");
            }
            add(
                StepId::Graphics,
                "Give the game Windows' fastest graphics settings",
                parts.join(" · "),
                true,
                None,
                vec![Does::Setting(Setting::GameGraphics {
                    exe: exe.clone(),
                    gpu: if card {
                        GpuChoice::Performance
                    } else {
                        now.gpu
                    },
                    windowed: if windowed { Some(true) } else { now.windowed },
                    vrr: now.vrr,
                })],
            );
        }
    }
    if now.game_mode == Some(false) {
        add(
            StepId::GameMode,
            "Turn on Game Mode",
            "Windows puts the game first and holds back updates while it runs".into(),
            true,
            None,
            vec![Does::Setting(Setting::GameMode { on: true })],
        );
    }
    if now.power_mode.is_some_and(|m| m != PowerMode::Performance) {
        add(
            StepId::Boost,
            "Best performance while you play",
            "Windows' power mode goes up when the game starts, and back when it closes".into(),
            true,
            None,
            vec![Does::Boost],
        );
    }
    out
}

/// What Tune and play does without showing its steps first (3.4): each that is on, but the game's
/// own settings only once it was seen to run under its goal, or unevenly. A game that runs well, or
/// has not been measured, keeps its looks.
pub fn at_play(steps: &[Step], verdict: Verdict) -> Vec<StepId> {
    let slow = matches!(verdict, Verdict::Low | Verdict::Uneven);
    steps
        .iter()
        .filter(|s| s.on && (s.id != StepId::File || slow))
        .map(|s| s.id)
        .collect()
}

/// A Windows setting a tuning changed: as it was, and as it was put.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Put {
    pub was: Setting,
    pub now: Setting,
}

/// What was done for a game, kept so it can be put back and its effect shown.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Tuned {
    /// Unix seconds.
    pub at: i64,
    /// How it ran before.
    pub before: Option<Fps>,
    /// Windows' settings it changed, to put back; the latest last.
    pub put: Vec<Put>,
    /// The file changes made, or to make once the game closes.
    pub file: Vec<FileChange>,
    /// The file changes still wait for the game to close.
    pub waiting: bool,
    pub boost: bool,
    /// What was done, in words.
    pub did: Vec<String>,
}

impl Tuned {
    /// Tuning the game once more: the first "before" stays, and each setting goes back to where
    /// the first tuning found it.
    pub fn again(mut self, next: Tuned) -> Tuned {
        // A change to the game's file still waiting for it to close goes on waiting, unless this
        // time it was written.
        let waiting = next.waiting || (self.waiting && next.file.is_empty());
        for c in next.file {
            match self.file.iter_mut().find(|f| f.key == c.key) {
                Some(f) => {
                    f.to = c.to;
                    f.to_word = c.to_word;
                }
                None => self.file.push(c),
            }
        }
        for p in next.put {
            match self.put.iter_mut().find(|q| q.now.key() == p.now.key()) {
                Some(q) => q.now = p.now,
                None => self.put.push(p),
            }
        }
        for d in next.did {
            if !self.did.contains(&d) {
                self.did.push(d);
            }
        }
        Tuned {
            at: next.at,
            before: self.before.or(next.before),
            waiting,
            boost: self.boost || next.boost,
            ..self
        }
    }
}

/// Every game's goal and tuning, by its file name in lower case: `game-tunes.json`.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Book {
    pub goals: std::collections::BTreeMap<String, u32>,
    pub tuned: std::collections::BTreeMap<String, Tuned>,
    /// Windows' power mode as it was before a game's boost, while one is on: put back when the
    /// game closes, or at the next start if Clokrix did not see it close.
    pub power_before: Option<crate::control::PowerMode>,
    /// When the owner was last told a game runs low (Unix seconds).
    pub told: std::collections::BTreeMap<String, i64>,
}

impl Book {
    pub fn goal(&self, exe: &str) -> u32 {
        self.goals.get(&exe.to_lowercase()).copied().unwrap_or(GOAL)
    }

    pub fn tuned(&self, exe: &str) -> Option<&Tuned> {
        self.tuned.get(&exe.to_lowercase())
    }

    /// Whether to say now that `exe` runs low: at most once a day for each game, and not again
    /// once it has been tuned, unless it still runs low a day later.
    pub fn may_tell(&self, exe: &str, now: i64) -> bool {
        let key = exe.to_lowercase();
        let last = self.told.get(&key).copied();
        let tuned = self.tuned.get(&key).map(|t| t.at);
        last.max(tuned).is_none_or(|t| now - t >= 86_400)
    }
}

#[cfg(test)]
mod tests;
