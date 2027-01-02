//! "Changes Clokrix made": every Windows setting Clokrix changed, newest first, with what it was
//! before, so each can be undone; and what it did that cannot be undone (emptying the Recycle
//! Bin), so that is on record too. The app keeps it in a file of its own.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::Setting;

/// How many changes are kept; the oldest go first.
pub const KEEP: usize = 200;

/// Changes to the same setting this close together are one change (a slider dragged).
pub const MERGE_SECS: i64 = 60;

/// Something else a change changed under the same words: an extra's second service.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "ChangePart")]
pub struct Part {
    pub key: Option<String>,
    pub undo: Option<Setting>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Change {
    pub id: u64,
    /// Unix seconds.
    #[ts(type = "number")]
    pub at: i64,
    /// What was done, in words: "Power mode: Best performance".
    pub what: String,
    /// The setting this changed ([`Setting::key`]); `None` for an action.
    pub key: Option<String>,
    /// What writes it back as it was; `None` where it cannot be undone.
    pub undo: Option<Setting>,
    /// Through the service, as administrator.
    pub admin: bool,
    /// When it was undone.
    #[ts(type = "number | null")]
    pub undone: Option<i64>,
    /// What else the same click changed under the same words; undone with it.
    #[serde(default)]
    pub also: Vec<Part>,
}

impl Change {
    fn keys(&self) -> impl Iterator<Item = &String> {
        self.key
            .iter()
            .chain(self.also.iter().filter_map(|p| p.key.as_ref()))
    }

    /// What writes all of it back, the last changed first.
    fn undos(&self) -> Vec<Setting> {
        self.undo
            .iter()
            .chain(self.also.iter().filter_map(|p| p.undo.as_ref()))
            .rev()
            .cloned()
            .collect()
    }

    /// Takes in `later`, a change under the same words.
    fn take_in(&mut self, later: Change) {
        self.at = later.at;
        self.admin |= later.admin;
        self.undone = self.undone.max(later.undone);
        self.also.push(Part {
            key: later.key,
            undo: later.undo,
        });
        self.also.extend(later.also);
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Log {
    next: u64,
    /// Oldest first.
    changes: Vec<Change>,
}

impl Log {
    /// Newest first.
    pub fn list(&self) -> Vec<Change> {
        self.changes.iter().rev().cloned().collect()
    }

    pub fn get(&self, id: u64) -> Option<&Change> {
        self.changes.iter().find(|c| c.id == id)
    }

    /// Records a change; one to the same setting within [`MERGE_SECS`] of the last, not undone,
    /// joins it (keeping the first's undo, so Undo goes back to before both). Returns its id.
    pub fn record(
        &mut self,
        now: i64,
        what: String,
        key: Option<String>,
        undo: Option<Setting>,
        admin: bool,
    ) -> u64 {
        if let (Some(k), Some(last)) = (&key, self.changes.last_mut()) {
            if last.key.as_ref() == Some(k)
                && last.also.is_empty()
                && last.undone.is_none()
                && now - last.at <= MERGE_SECS
            {
                last.at = now;
                last.what = what;
                last.admin |= admin;
                return last.id;
            }
        }
        self.next += 1;
        self.changes.push(Change {
            id: self.next,
            at: now,
            what,
            key,
            undo,
            admin,
            undone: None,
            also: Vec::new(),
        });
        if self.changes.len() > KEEP {
            let extra = self.changes.len() - KEEP;
            self.changes.drain(..extra);
        }
        self.next
    }

    /// Makes one change of those in `ids` that read the same: one click turned off an extra's
    /// several services, and a list that says so once has one Undo for them.
    pub fn join(&mut self, ids: &[u64]) {
        let mut at = 0;
        while at < self.changes.len() {
            let first = (0..at).find(|&f| {
                let (a, b) = (&self.changes[f], &self.changes[at]);
                ids.contains(&a.id) && ids.contains(&b.id) && a.what == b.what
            });
            match first {
                Some(f) => {
                    let later = self.changes.remove(at);
                    self.changes[f].take_in(later);
                }
                None => at += 1,
            }
        }
    }

    /// Joins what was written down before [`Log::join`] (up to 3.6.2): services turned off one
    /// after another under the same words. Returns whether there were any.
    pub fn join_old(&mut self) -> bool {
        let had = self.changes.len();
        let service = |c: &Change| c.key.as_ref().is_some_and(|k| k.starts_with("service:"));
        let mut at = 1;
        while at < self.changes.len() {
            let (a, b) = (&self.changes[at - 1], &self.changes[at]);
            let one = a.what == b.what
                && service(a)
                && service(b)
                && !a.keys().any(|k| Some(k) == b.key.as_ref())
                && b.at - a.at <= MERGE_SECS
                && a.undone.is_some() == b.undone.is_some();
            if one {
                let later = self.changes.remove(at);
                self.changes[at - 1].take_in(later);
            } else {
                at += 1;
            }
        }
        self.changes.len() != had
    }

    /// Whether `id` can be undone now: it has an undo, is not undone, and no later change to the
    /// same setting stands (that one is undone first, so nothing is skipped over).
    pub fn can_undo(&self, id: u64) -> bool {
        let Some(at) = self.changes.iter().position(|c| c.id == id) else {
            return false;
        };
        let c = &self.changes[at];
        (c.undo.is_some() || c.also.iter().any(|p| p.undo.is_some()))
            && c.undone.is_none()
            && !self.changes[at + 1..]
                .iter()
                .any(|l| l.undone.is_none() && l.keys().any(|k| c.keys().any(|own| own == k)))
    }

    /// The settings that undo `id`, in the order to write them; none when it cannot be undone
    /// ([`Log::can_undo`]).
    pub fn undo_of(&self, id: u64) -> Vec<Setting> {
        match self.get(id) {
            Some(c) if self.can_undo(id) => c.undos(),
            _ => Vec::new(),
        }
    }

    /// Marks `id` undone, once its undo has been written.
    pub fn mark_undone(&mut self, id: u64, now: i64) {
        if let Some(c) = self.changes.iter_mut().find(|c| c.id == id) {
            c.undone = Some(now);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::control::ServiceStart;

    fn vol(p: u8) -> Setting {
        Setting::Volume {
            device: "spk".into(),
            percent: p,
        }
    }

    fn rec(log: &mut Log, now: i64, p_before: u8, p: u8) -> u64 {
        let after = vol(p);
        log.record(
            now,
            format!("Volume: {p}%"),
            Some(after.key()),
            Some(vol(p_before)),
            false,
        )
    }

    #[test]
    fn a_dragged_slider_is_one_change_undone_to_the_start() {
        let mut log = Log::default();
        let a = rec(&mut log, 1_000, 20, 30);
        let b = rec(&mut log, 1_010, 30, 50);
        let c = rec(&mut log, 1_060, 50, 70);
        assert_eq!(a, b);
        assert_eq!(b, c);
        assert_eq!(log.list().len(), 1);
        assert_eq!(log.list()[0].what, "Volume: 70%");
        assert_eq!(log.undo_of(a), [vol(20)]);
    }

    #[test]
    fn the_later_change_is_undone_first() {
        let mut log = Log::default();
        let a = rec(&mut log, 1_000, 20, 50);
        let b = rec(&mut log, 5_000, 50, 80);
        assert_ne!(a, b);
        assert!(!log.can_undo(a));
        assert_eq!(log.undo_of(b), [vol(50)]);
        log.mark_undone(b, 5_100);
        assert!(!log.can_undo(b));
        assert!(log.undo_of(b).is_empty());
        assert_eq!(log.undo_of(a), [vol(20)]);
        // A change after an undo is a change of its own.
        let c = rec(&mut log, 5_110, 50, 60);
        assert_ne!(c, b);
    }

    #[test]
    fn actions_stay_on_record_without_undo() {
        let mut log = Log::default();
        let id = log.record(
            10,
            "Emptied the Recycle Bin: 1.2 GB".into(),
            None,
            None,
            false,
        );
        assert!(!log.can_undo(id));
        // Two actions never merge.
        let id2 = log.record(11, "Emptied the Recycle Bin: 0 B".into(), None, None, false);
        assert_ne!(id, id2);
        assert_eq!(log.list()[0].id, id2);
    }

    #[test]
    fn only_the_newest_are_kept() {
        let mut log = Log::default();
        for i in 0..(KEEP as i64 + 10) {
            log.record(
                i * 1_000,
                format!("{i}"),
                Some(format!("k{i}")),
                None,
                false,
            );
        }
        let list = log.list();
        assert_eq!(list.len(), KEEP);
        assert_eq!(list.last().unwrap().what, "10");
        // Ids keep counting up after the oldest go.
        let id = log.record(1_000_000, "new".into(), None, None, false);
        assert_eq!(id, KEEP as u64 + 11);
    }

    fn service(name: &str, start: ServiceStart, running: bool) -> Setting {
        Setting::Service {
            name: name.into(),
            start,
            running,
        }
    }

    /// Turns a service off under `what`, which was as `was`.
    fn off(log: &mut Log, now: i64, what: &str, was: Setting) -> u64 {
        log.record(now, what.into(), Some(was.key()), Some(was), true)
    }

    const TELEMETRY: &str = "Windows telemetry service: off";

    /// The owner, 2027-01-02: "in changes the activity showed twice".
    #[test]
    fn one_click_on_an_extra_with_two_services_is_one_change() {
        let track = service("DiagTrack", ServiceStart::Automatic, true);
        let push = service("dmwappushservice", ServiceStart::Manual, false);
        let mut log = Log::default();
        let before = rec(&mut log, 500, 20, 30);
        let a = off(&mut log, 1_000, TELEMETRY, track.clone());
        let b = off(&mut log, 1_003, TELEMETRY, push.clone());
        let other = off(
            &mut log,
            1_004,
            "Downloaded Maps Manager service: off",
            service("MapsBroker", ServiceStart::Delayed, false),
        );
        assert_ne!(a, b);
        log.join(&[a, b, other]);
        let list = log.list();
        assert_eq!(
            list.iter().map(|c| c.id).collect::<Vec<_>>(),
            [other, a, before]
        );
        assert_eq!((list[1].at, list[1].what.as_str()), (1_003, TELEMETRY));
        // One Undo writes both back.
        assert_eq!(log.undo_of(a), [push.clone(), track]);
        // While either is changed again, that is undone first.
        let again = log.record(2_000, "x".into(), Some(push.key()), Some(push), true);
        assert!(!log.can_undo(a));
        log.mark_undone(again, 2_001);
        assert!(log.can_undo(a));
        log.mark_undone(a, 2_002);
        assert!(!log.can_undo(a) && log.undo_of(a).is_empty());
    }

    #[test]
    fn a_change_soon_after_a_joined_one_is_its_own() {
        let was = |n: &str| service(n, ServiceStart::Automatic, true);
        let mut log = Log::default();
        let a = off(&mut log, 10, TELEMETRY, was("a"));
        let b = off(&mut log, 11, TELEMETRY, was("b"));
        log.join(&[a, b]);
        assert_ne!(off(&mut log, 12, TELEMETRY, was("a")), a);
    }

    #[test]
    fn what_cannot_be_undone_does_not_keep_the_rest_from_it() {
        let mut log = Log::default();
        let a = log.record(1, TELEMETRY.into(), Some("service:a".into()), None, true);
        let b = off(
            &mut log,
            2,
            TELEMETRY,
            service("b", ServiceStart::Manual, false),
        );
        log.join(&[a, b]);
        assert_eq!(log.undo_of(a).len(), 1);
    }

    #[test]
    fn pairs_written_down_before_are_joined_once() {
        let was = |n: &str| service(n, ServiceStart::Automatic, true);
        let mut log = Log::default();
        // The owner's own list: both turned off, then both undone.
        let a = off(&mut log, 1_000, TELEMETRY, was("DiagTrack"));
        let b = off(&mut log, 1_003, TELEMETRY, was("dmwappushservice"));
        log.mark_undone(a, 1_020);
        log.mark_undone(b, 1_025);
        // Turned off again later: another change, and one of its two already undone stays apart.
        let c = off(&mut log, 9_000, TELEMETRY, was("DiagTrack"));
        let d = off(&mut log, 9_001, TELEMETRY, was("dmwappushservice"));
        log.mark_undone(d, 9_010);
        // The Recycle Bin emptied twice is two changes.
        let e = log.record(9_020, "Emptied".into(), None, None, false);
        let f = log.record(9_021, "Emptied".into(), None, None, false);
        assert!(log.join_old());
        let list = log.list();
        assert_eq!(
            list.iter().map(|c| c.id).collect::<Vec<_>>(),
            [f, e, d, c, a]
        );
        assert_eq!(list[4].undone, Some(1_025));
        assert!(!log.join_old());
    }

    #[test]
    fn a_list_from_before_reads_without_the_new_part() {
        let old = r#"{"next":1,"changes":[{"id":1,"at":5,"what":"x","key":"k","undo":null,
            "admin":false,"undone":null}]}"#;
        let log: Log = serde_json::from_str(old).unwrap();
        assert!(log.list()[0].also.is_empty());
    }

    #[test]
    fn the_log_reads_back_from_its_file() {
        let mut log = Log::default();
        rec(&mut log, 1, 10, 20);
        let json = serde_json::to_string(&log).unwrap();
        assert_eq!(serde_json::from_str::<Log>(&json).unwrap(), log);
    }
}
