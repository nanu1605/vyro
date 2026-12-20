//! Weekly reports (3.0): the last [`KEEP`](crate::report::KEEP), as JSON.

use rusqlite::params;

use super::{Error, History, Result};
use crate::report::{WeeklyReport, KEEP};

impl History {
    /// Keeps a report, and only the newest [`KEEP`].
    pub fn add_report(&mut self, r: &WeeklyReport) -> Result<()> {
        let json =
            serde_json::to_string(r).map_err(|e| Error::ToSqlConversionFailure(Box::new(e)))?;
        self.conn.execute(
            "INSERT OR REPLACE INTO weekly_report(ts, json) VALUES (?1, ?2)",
            params![r.ts, json],
        )?;
        self.conn.execute(
            "DELETE FROM weekly_report WHERE ts NOT IN (SELECT ts FROM weekly_report ORDER BY ts DESC LIMIT ?1)",
            [KEEP as i64],
        )?;
        Ok(())
    }

    /// Newest first; rows that no longer parse are skipped.
    pub fn reports(&mut self) -> Result<Vec<WeeklyReport>> {
        let mut st = self
            .conn
            .prepare_cached("SELECT json FROM weekly_report ORDER BY ts DESC")?;
        let rows = st.query_map([], |r| r.get::<_, String>(0))?;
        Ok(rows
            .filter_map(|r| r.ok().and_then(|j| serde_json::from_str(&j).ok()))
            .collect())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::history::HistoryConfig;

    #[test]
    fn only_the_last_eight_are_kept() {
        let mut h = History::open_in_memory(HistoryConfig::default()).unwrap();
        let r = |ts| WeeklyReport {
            ts,
            from: ts - 1,
            score: None,
            score_before: None,
            play_secs: 0,
            games: Vec::new(),
            hottest: None,
            worth: Vec::new(),
        };
        for i in 0..10 {
            h.add_report(&r(i * 1_000)).unwrap();
        }
        let got: Vec<i64> = h.reports().unwrap().iter().map(|r| r.ts).collect();
        assert_eq!(got, (2..10).rev().map(|i| i * 1_000).collect::<Vec<_>>());
    }
}
