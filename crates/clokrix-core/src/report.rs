//! The weekly report (3.0; the owner, 2026-12-20, among the extras: "Weekly report"): the week
//! in a few lines, from what the history already holds. The Performance Score then and now, the
//! games played with their frame rates against the week before, the hottest moment, and what
//! is worth a look. Made every Monday at 10:00, or at the first open after; the last 8 are kept.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::gaming::GameSession;
use crate::history::HistoryPoint;
use crate::score::ScorePoint;

/// Reports kept.
pub const KEEP: usize = 8;
const WEEK: i64 = 7 * 86_400;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct WeeklyReport {
    /// When it was made, unix seconds.
    #[ts(type = "number")]
    pub ts: i64,
    /// The week it covers: the 7 days up to `ts`.
    #[ts(type = "number")]
    pub from: i64,
    /// The latest Performance Score of the week, and the latest of the week before.
    pub score: Option<u32>,
    pub score_before: Option<u32>,
    /// Time in games, seconds.
    #[ts(type = "number")]
    pub play_secs: i64,
    /// The games played most, longest first (at most 5).
    pub games: Vec<GameWeek>,
    pub hottest: Option<Hottest>,
    /// The findings worth a look as the report was made: their titles.
    pub worth: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct GameWeek {
    pub app: String,
    pub sessions: u32,
    #[ts(type = "number")]
    pub secs: i64,
    /// Average frame rate over its sessions, weighted by their length.
    pub fps: Option<f64>,
    /// The same, the week before.
    pub fps_before: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Hottest {
    /// "CPU" or "GPU".
    pub part: String,
    pub temp_c: f64,
    #[ts(type = "number")]
    pub at: i64,
    /// The game being played then, if one was.
    pub game: Option<String>,
}

/// What the report is made from.
pub struct Inputs<'a> {
    pub now: i64,
    /// Daily scores, any order.
    pub scores: &'a [ScorePoint],
    /// Game sessions, any order.
    pub sessions: &'a [GameSession],
    /// The week's 1-minute CPU and GPU temperature buckets (their maxima count).
    pub cpu: &'a [HistoryPoint],
    pub gpu: &'a [HistoryPoint],
    pub worth: Vec<String>,
}

fn fps_of(list: &[&GameSession]) -> Option<f64> {
    let (sum, secs) = list
        .iter()
        .filter_map(|s| Some((s.avg_fps? * s.secs as f64, s.secs as f64)))
        .fold((0.0, 0.0), |(a, b), (x, y)| (a + x, b + y));
    (secs > 0.0).then(|| (sum / secs * 10.0).round() / 10.0)
}

pub fn build(i: Inputs<'_>) -> WeeklyReport {
    let from = i.now - WEEK;
    let latest = |lo: i64, hi: i64| {
        i.scores
            .iter()
            .filter(|s| s.ts > lo && s.ts <= hi)
            .max_by_key(|s| s.ts)
            .map(|s| s.score)
    };
    let this: Vec<&GameSession> = i
        .sessions
        .iter()
        .filter(|s| s.started > from && s.started <= i.now)
        .collect();
    let before: Vec<&GameSession> = i
        .sessions
        .iter()
        .filter(|s| s.started > from - WEEK && s.started <= from)
        .collect();
    let mut apps: Vec<&str> = this.iter().map(|s| s.app.as_str()).collect();
    apps.sort_unstable();
    apps.dedup();
    let mut games: Vec<GameWeek> = apps
        .into_iter()
        .map(|app| {
            let mine: Vec<&GameSession> = this.iter().copied().filter(|s| s.app == app).collect();
            let then: Vec<&GameSession> = before.iter().copied().filter(|s| s.app == app).collect();
            GameWeek {
                app: app.to_owned(),
                sessions: mine.len() as u32,
                secs: mine.iter().map(|s| s.secs).sum(),
                fps: fps_of(&mine),
                fps_before: fps_of(&then),
            }
        })
        .collect();
    games.sort_by(|a, b| b.secs.cmp(&a.secs).then_with(|| a.app.cmp(&b.app)));
    games.truncate(5);
    let peak = |part: &str, pts: &[HistoryPoint]| {
        pts.iter()
            .filter(|p| p.ts > from && p.ts <= i.now)
            .max_by(|a, b| a.max.total_cmp(&b.max))
            .map(|p| (part.to_owned(), p.max, p.ts))
    };
    let hottest = [peak("CPU", i.cpu), peak("GPU", i.gpu)]
        .into_iter()
        .flatten()
        .max_by(|a, b| a.1.total_cmp(&b.1))
        .map(|(part, temp_c, at)| Hottest {
            game: this
                .iter()
                .find(|s| s.started <= at && at <= s.started + s.secs)
                .map(|s| s.app.clone()),
            part,
            temp_c: (temp_c * 10.0).round() / 10.0,
            at,
        });
    WeeklyReport {
        ts: i.now,
        from,
        score: latest(from, i.now),
        score_before: latest(from - WEEK, from),
        play_secs: this.iter().map(|s| s.secs).sum(),
        games,
        hottest,
        worth: i.worth,
    }
}

/// The local clock now, as the app reads it: the day (0 Monday … 6 Sunday) and time of day.
#[derive(Debug, Clone, Copy)]
pub struct LocalClock {
    pub weekday: u32,
    pub hour: u32,
    pub minute: u32,
    pub second: u32,
}

/// When this week's report is due: the latest Monday 10:00, local time, at or before `now`.
pub fn slot(now: i64, c: LocalClock) -> i64 {
    let into = i64::from(c.weekday % 7) * 86_400
        + i64::from(c.hour) * 3_600
        + i64::from(c.minute) * 60
        + i64::from(c.second);
    let since = into - 10 * 3_600;
    now - if since < 0 { since + WEEK } else { since }
}

/// Whether a report is due: none made since this week's slot.
pub fn due(last: Option<i64>, now: i64, c: LocalClock) -> bool {
    last.is_none_or(|t| t < slot(now, c))
}

fn duration(secs: i64) -> String {
    let h = secs / 3_600;
    let m = (secs % 3_600) / 60;
    match (h, m) {
        (0, m) => format!("{m} min"),
        (h, 0) => format!("{h} h"),
        (h, m) => format!("{h} h {m} min"),
    }
}

/// The notification: a title and a line or two. Temperatures in °C; the app converts them.
pub fn words(r: &WeeklyReport) -> (String, String) {
    let title = match (r.score, r.score_before) {
        (Some(s), Some(b)) if s > b => format!("Your week: score {s}, up {}", s - b),
        (Some(s), Some(b)) if s < b => format!("Your week: score {s}, down {}", b - s),
        (Some(s), _) => format!("Your week: score {s}"),
        (None, _) => "Your week with Clokrix".to_owned(),
    };
    let mut parts = Vec::new();
    if let Some(g) = r.games.first() {
        let fps = g.fps.map(|f| format!(" at {f:.0} FPS")).unwrap_or_default();
        parts.push(format!(
            "{} of games, most {}{fps}",
            duration(r.play_secs),
            g.app.trim_end_matches(".exe")
        ));
    }
    if let Some(h) = &r.hottest {
        parts.push(format!("hottest: {} {:.0} °C", h.part, h.temp_c));
    }
    match r.worth.len() {
        0 => parts.push("nothing needs a look".to_owned()),
        1 => parts.push("1 thing worth a look".to_owned()),
        n => parts.push(format!("{n} things worth a look")),
    }
    let mut body = parts.join("; ");
    if let Some(c) = body.get(..1) {
        body = c.to_uppercase() + &body[1..];
    }
    (title, body + ".")
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_800_000_000;

    fn session(app: &str, started: i64, secs: i64, fps: f64) -> GameSession {
        GameSession {
            id: 0,
            app: app.into(),
            runtime: None,
            started,
            secs,
            frames: 0,
            avg_fps: Some(fps),
            ..Default::default()
        }
    }

    fn point(ts: i64, max: f64) -> HistoryPoint {
        HistoryPoint {
            ts,
            avg: max - 5.0,
            min: max - 10.0,
            max,
        }
    }

    #[test]
    fn the_week_in_figures() {
        let scores = [
            ScorePoint {
                ts: NOW - 10 * 86_400,
                score: 80,
                formula: 1,
            },
            ScorePoint {
                ts: NOW - 2 * 86_400,
                score: 84,
                formula: 1,
            },
            ScorePoint {
                ts: NOW - 86_400,
                score: 86,
                formula: 1,
            },
        ];
        let sessions = [
            session("cs2.exe", NOW - 86_400, 3_600, 300.0),
            session("cs2.exe", NOW - 2 * 86_400, 1_800, 330.0),
            session("Hades2.exe", NOW - 3 * 86_400, 7_200, 120.0),
            session("cs2.exe", NOW - 9 * 86_400, 3_600, 280.0),
            session("old.exe", NOW - 30 * 86_400, 3_600, 60.0),
        ];
        let cpu = [
            point(NOW - 86_400 + 600, 88.0),
            point(NOW - 5 * 86_400, 70.0),
            point(NOW - 8 * 86_400, 99.0),
        ];
        let gpu = [point(NOW - 3 * 86_400, 74.0)];
        let r = build(Inputs {
            now: NOW,
            scores: &scores,
            sessions: &sessions,
            cpu: &cpu,
            gpu: &gpu,
            worth: vec!["Slower than usual".into()],
        });
        assert_eq!((r.score, r.score_before), (Some(86), Some(80)));
        assert_eq!(r.play_secs, 12_600);
        assert_eq!(r.games.len(), 2);
        assert_eq!(r.games[0].app, "Hades2.exe");
        let cs = &r.games[1];
        assert_eq!((cs.sessions, cs.secs), (2, 5_400));
        // (300 × 3600 + 330 × 1800) / 5400.
        assert_eq!(cs.fps, Some(310.0));
        assert_eq!(cs.fps_before, Some(280.0));
        // The 99 °C was the week before; this week's hottest was during cs2.
        let h = r.hottest.as_ref().unwrap();
        assert_eq!(
            (h.part.as_str(), h.temp_c, h.game.as_deref()),
            ("CPU", 88.0, Some("cs2.exe"))
        );
        let (title, body) = words(&r);
        assert_eq!(title, "Your week: score 86, up 6");
        assert_eq!(body, "3 h 30 min of games, most Hades2 at 120 FPS; hottest: CPU 88 °C; 1 thing worth a look.");
    }

    #[test]
    fn a_quiet_week() {
        let r = build(Inputs {
            now: NOW,
            scores: &[],
            sessions: &[],
            cpu: &[],
            gpu: &[],
            worth: Vec::new(),
        });
        assert_eq!(r.games, Vec::new());
        assert_eq!(
            words(&r),
            (
                "Your week with Clokrix".to_owned(),
                "Nothing needs a look.".to_owned()
            )
        );
    }

    #[test]
    fn due_every_monday_at_ten() {
        let at = |weekday, hour, minute| LocalClock {
            weekday,
            hour,
            minute,
            second: 0,
        };
        // Monday 10:30: the slot was half an hour ago.
        assert_eq!(slot(NOW, at(0, 10, 30)), NOW - 1_800);
        // Monday 9:00: last Monday's.
        assert_eq!(slot(NOW, at(0, 9, 0)), NOW - 7 * 86_400 + 3_600);
        // Wednesday 8:00: two days less two hours ago.
        assert_eq!(slot(NOW, at(2, 8, 0)), NOW - 2 * 86_400 + 2 * 3_600);
        // Made on Monday at 10:05; on Thursday it is not due again, next Monday at 10 it is.
        let made = NOW;
        assert!(!due(Some(made), made + 3 * 86_400, at(3, 10, 5)));
        assert!(due(Some(made), made + 7 * 86_400 - 5 * 60, at(0, 10, 0)));
        assert!(due(None, NOW, at(4, 12, 0)));
    }
}
