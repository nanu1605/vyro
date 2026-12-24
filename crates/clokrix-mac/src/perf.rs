//! Clocks, load and power from IOReport (3.1). A cluster of cores (or the GPU) spends each
//! interval in states: idle ones (`IDLE`, `OFF`, `DOWN`) and active ones, one per step of its
//! clock table. Its load is the share of time active, its clock the active steps' frequencies
//! weighted by their time. The clock tables are `voltage-states*` data in the power manager's
//! IORegistry entry: pairs of 32-bit little-endian numbers, frequency then voltage, in hertz on
//! M1 to M3 and in kilohertz on M4.

/// A clock table's frequencies in MHz, lowest step first, as the data holds them.
pub fn table_mhz(data: &[u8]) -> Vec<f64> {
    let freqs: Vec<u64> = data
        .as_chunks::<8>()
        .0
        .iter()
        .map(|p| u64::from(u32::from_le_bytes([p[0], p[1], p[2], p[3]])))
        .collect();
    // 100 MHz in hertz is above any clock in kilohertz (M4's highest is about 4.5 million).
    let per_mhz = if freqs.iter().any(|&f| f >= 100_000_000) {
        1e6
    } else {
        1e3
    };
    freqs.into_iter().map(|f| f as f64 / per_mhz).collect()
}

/// One IOReport channel's change over an interval.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Channel {
    pub group: String,
    pub subgroup: String,
    pub name: String,
    pub unit: String,
    /// A counter's change (energy): set for channels without states.
    pub value: i64,
    /// Time in each state (clocks): empty for counters.
    pub states: Vec<State>,
}

/// A state's name and its time in the interval (IOReport's residency, in its own units).
#[derive(Debug, Clone, PartialEq)]
pub struct State {
    pub name: String,
    pub residency: i64,
}

fn idle(name: &str) -> bool {
    matches!(name.trim(), "IDLE" | "OFF" | "DOWN")
}

/// The share of time active (0 to 1) and the clock while active (MHz), from one interval's
/// states and the clock table; `None` without any time in the interval. With no active time the
/// clock is the table's lowest step. Active states past the table's end take its last step.
pub fn load_and_clock(states: &[State], table: &[f64]) -> Option<(f64, f64)> {
    let total: i64 = states.iter().map(|s| s.residency.max(0)).sum();
    if total <= 0 {
        return None;
    }
    let mut active = 0i64;
    let mut weighted = 0.0;
    for (step, s) in states.iter().filter(|s| !idle(&s.name)).enumerate() {
        let r = s.residency.max(0);
        let mhz = table.get(step).or(table.last()).copied().unwrap_or(0.0);
        active += r;
        weighted += r as f64 * mhz;
    }
    let load = active as f64 / total as f64;
    let clock = if active > 0 {
        weighted / active as f64
    } else {
        table.first().copied().unwrap_or(0.0)
    };
    Some((load, clock))
}

/// Watts from an energy counter's change over `secs`, in the counter's unit (`mJ`, `uJ` or `nJ`).
pub fn watts(energy: i64, unit: &str, secs: f64) -> Option<f64> {
    let per_joule = match unit.trim() {
        "mJ" => 1e3,
        "uJ" | "µJ" => 1e6,
        "nJ" => 1e9,
        _ => return None,
    };
    (secs > 0.0 && energy >= 0).then_some(energy as f64 / per_joule / secs)
}

/// Each core's load in percent from two readings of its ticks (user, system, idle, nice), as
/// `host_processor_info` counts them. Counters wrap at 2^32; a core missing from either reading
/// is left out.
pub fn core_loads(before: &[[u32; 4]], now: &[[u32; 4]]) -> Vec<f64> {
    before
        .iter()
        .zip(now)
        .map(|(b, n)| {
            let d: [u64; 4] = std::array::from_fn(|i| u64::from(n[i].wrapping_sub(b[i])));
            let total = d.iter().sum::<u64>();
            if total == 0 {
                0.0
            } else {
                (d[0] + d[1] + d[3]) as f64 * 100.0 / total as f64
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn table(pairs: &[(u32, u32)]) -> Vec<u8> {
        pairs
            .iter()
            .flat_map(|(f, v)| [f.to_le_bytes(), v.to_le_bytes()].concat())
            .collect()
    }

    fn st(name: &str, residency: i64) -> State {
        State {
            name: name.into(),
            residency,
        }
    }

    #[test]
    fn reads_clock_tables_in_hertz_or_kilohertz() {
        // M2's efficiency cluster, in hertz.
        let m2 = table(&[
            (600_000_000, 800),
            (912_000_000, 820),
            (2_424_000_000, 1050),
        ]);
        assert_eq!(table_mhz(&m2), vec![600.0, 912.0, 2424.0]);
        // M4's, in kilohertz.
        let m4 = table(&[(1_020_000, 800), (2_592_000, 1000)]);
        assert_eq!(table_mhz(&m4), vec![1020.0, 2592.0]);
        assert!(table_mhz(&[1, 2, 3]).is_empty());
    }

    #[test]
    fn load_and_clock_from_residency() {
        let t = [600.0, 1000.0, 2000.0];
        // Half idle; the active half split 1:3 between 1000 and 2000 MHz.
        let states = [
            st("IDLE", 50),
            st("V0P5", 0),
            st("V1P0", 12),
            st("V2P0", 38),
        ];
        let (load, clock) = load_and_clock(&states, &t).unwrap();
        assert!((load - 0.5).abs() < 1e-9);
        assert!((clock - (12.0 * 1000.0 + 38.0 * 2000.0) / 50.0).abs() < 1e-9);
        // All idle: no load, the lowest step.
        assert_eq!(
            load_and_clock(&[st("OFF", 10), st("DOWN", 5)], &t),
            Some((0.0, 600.0))
        );
        // More active states than steps: the last step.
        let (_, c) =
            load_and_clock(&[st("A", 1), st("B", 1), st("C", 1), st("D", 1)], &t[..2]).unwrap();
        assert!((c - (600.0 + 1000.0 * 3.0) / 4.0).abs() < 1e-9);
        assert_eq!(load_and_clock(&[], &t), None);
    }

    #[test]
    fn watts_from_energy() {
        assert_eq!(watts(5_000, "mJ", 1.0), Some(5.0));
        assert_eq!(watts(2_500_000, "uJ", 0.5), Some(5.0));
        assert_eq!(watts(3_000_000_000, "nJ", 2.0), Some(1.5));
        assert_eq!(watts(1, "W", 1.0), None);
        assert_eq!(watts(1, "mJ", 0.0), None);
    }

    #[test]
    fn core_loads_from_ticks() {
        let before = [[100, 50, 850, 0], [u32::MAX - 9, 0, 0, 0]];
        let now = [[130, 60, 900, 10], [10, 0, 80, 0]];
        let l = core_loads(&before, &now);
        // 30 + 10 + 10 busy of 100.
        assert!((l[0] - 50.0).abs() < 1e-9);
        // Wrapped: 20 user ticks and 80 idle.
        assert!((l[1] - 20.0).abs() < 1e-9);
        assert_eq!(core_loads(&before, &before), vec![0.0, 0.0]);
    }
}
