//! The battery's capacity, once a week (3.0's battery health): kept as long as the history is,
//! so the fall over months shows.

use rusqlite::{params, OptionalExtension};

use super::{History, Result};
use crate::control::battery::CapacityPoint;

impl History {
    pub fn add_capacity(&mut self, p: &CapacityPoint) -> Result<()> {
        self.conn.execute(
            "INSERT OR REPLACE INTO battery_capacity(ts, designed, full, cycles) VALUES (?1, ?2, ?3, ?4)",
            params![p.ts, p.designed, p.full, p.cycles],
        )?;
        Ok(())
    }

    /// Oldest first.
    pub fn capacities(&mut self) -> Result<Vec<CapacityPoint>> {
        let mut st = self.conn.prepare_cached(
            "SELECT ts, designed, full, cycles FROM battery_capacity ORDER BY ts",
        )?;
        let rows = st.query_map([], |r| {
            Ok(CapacityPoint {
                ts: r.get(0)?,
                designed: r.get(1)?,
                full: r.get(2)?,
                cycles: r.get(3)?,
            })
        })?;
        rows.collect()
    }

    pub fn last_capacity_ts(&mut self) -> Result<Option<i64>> {
        self.conn
            .query_row("SELECT MAX(ts) FROM battery_capacity", [], |r| {
                r.get::<_, Option<i64>>(0)
            })
            .optional()
            .map(Option::flatten)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn capacities_kept_in_order() {
        let mut h = History::open_in_memory(crate::history::HistoryConfig::default()).unwrap();
        assert_eq!(h.last_capacity_ts().unwrap(), None);
        let p = |ts, full| CapacityPoint {
            ts,
            designed: 57_000,
            full,
            cycles: Some(100),
        };
        h.add_capacity(&p(2_000, 50_000)).unwrap();
        h.add_capacity(&p(1_000, 51_000)).unwrap();
        assert_eq!(
            h.capacities().unwrap(),
            vec![p(1_000, 51_000), p(2_000, 50_000)]
        );
        assert_eq!(h.last_capacity_ts().unwrap(), Some(2_000));
    }
}
