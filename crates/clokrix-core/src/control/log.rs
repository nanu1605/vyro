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
            if last.key.as_ref() == Some(k) && last.undone.is_none() && now - last.at <= MERGE_SECS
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
        });
        if self.changes.len() > KEEP {
            let extra = self.changes.len() - KEEP;
            self.changes.drain(..extra);
        }
        self.next
    }

    /// Whether `id` can be undone now: it has an undo, is not undone, and no later change to the
    /// same setting stands (that one is undone first, so nothing is skipped over).
    pub fn can_undo(&self, id: u64) -> bool {
        let Some(at) = self.changes.iter().position(|c| c.id == id) else {
            return false;
        };
        let c = &self.changes[at];
        c.undo.is_some()
            && c.undone.is_none()
            && !self.changes[at + 1..]
                .iter()
                .any(|l| l.key.is_some() && l.key == c.key && l.undone.is_none())
    }

    /// The setting that undoes `id`, if it can be undone ([`Log::can_undo`]).
    pub fn undo_of(&self, id: u64) -> Option<Setting> {
        self.can_undo(id)
            .then(|| self.get(id).and_then(|c| c.undo.clone()))
            .flatten()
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
        assert_eq!(log.undo_of(a), Some(vol(20)));
    }

    #[test]
    fn the_later_change_is_undone_first() {
        let mut log = Log::default();
        let a = rec(&mut log, 1_000, 20, 50);
        let b = rec(&mut log, 5_000, 50, 80);
        assert_ne!(a, b);
        assert!(!log.can_undo(a));
        assert_eq!(log.undo_of(b), Some(vol(50)));
        log.mark_undone(b, 5_100);
        assert!(!log.can_undo(b));
        assert_eq!(log.undo_of(a), Some(vol(20)));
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

    #[test]
    fn the_log_reads_back_from_its_file() {
        let mut log = Log::default();
        rec(&mut log, 1, 10, 20);
        let json = serde_json::to_string(&log).unwrap();
        assert_eq!(serde_json::from_str::<Log>(&json).unwrap(), log);
    }
}
