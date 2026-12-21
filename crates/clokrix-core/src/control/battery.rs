//! Battery health: how much of its first capacity the battery still holds, its charge cycles,
//! the rate it charges or drains at, and the time left; from the battery driver's own figures
//! (`IOCTL_BATTERY_QUERY_INFORMATION` and `_STATUS`, documented), or on a Mac (3.1) from its
//! `AppleSmartBattery` entry. The capacity is kept once a week in the history database, so its
//! fall shows over months.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct BatteryHealth {
    pub name: Option<String>,
    pub maker: Option<String>,
    /// "LION", "LiP"…, as the driver names it.
    pub chemistry: Option<String>,
    /// Capacities in mWh (or the driver's own units where `relative`).
    pub designed: Option<u32>,
    pub full: Option<u32>,
    pub now: Option<u32>,
    /// The driver gives capacities as relative units, not mWh.
    pub relative: bool,
    /// Capacities in mAh, as a Mac gives them (3.1), not mWh.
    #[serde(default)]
    pub mah: bool,
    /// What it still holds of its first capacity, in %.
    pub health: Option<f64>,
    pub cycles: Option<u32>,
    /// mW: more than 0 charging, less than 0 draining.
    pub rate: Option<i32>,
    pub plugged: bool,
    pub charging: bool,
    /// Minutes until empty (draining) or full (charging).
    pub minutes: Option<u32>,
}

/// This PC's batteries: Windows' battery driver, or a Mac's (3.1); none elsewhere.
pub fn batteries() -> Vec<BatteryHealth> {
    #[cfg(windows)]
    return super::win::battery::batteries();
    #[cfg(target_os = "macos")]
    return crate::mac::batteries();
    #[cfg(not(any(windows, target_os = "macos")))]
    Vec::new()
}

/// A week's reading of the capacity, as kept.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CapacityPoint {
    #[ts(type = "number")]
    pub ts: i64,
    pub designed: u32,
    pub full: u32,
    pub cycles: Option<u32>,
}

/// One reading a week is kept: whether `now` comes a week or more after the last.
pub fn due(last: Option<i64>, now: i64) -> bool {
    last.is_none_or(|t| now - t >= 7 * 86_400)
}

/// Full against designed, in %, to one place; nothing for figures that cannot be right (a full
/// capacity over 150% of the design is a driver's mistake, not a better battery).
pub fn health(designed: Option<u32>, full: Option<u32>) -> Option<f64> {
    let (d, f) = (designed?, full?);
    if d == 0 || f == 0 || f > d.saturating_mul(3) / 2 {
        return None;
    }
    Some((f64::from(f) * 1000.0 / f64::from(d)).round() / 10.0)
}

/// Minutes to empty when draining, to full when charging, from the rate; none at rest.
pub fn minutes(now: Option<u32>, full: Option<u32>, rate: Option<i32>) -> Option<u32> {
    let (now, rate) = (now?, rate?);
    if rate < 0 {
        Some((f64::from(now) * 60.0 / f64::from(-rate)).round() as u32)
    } else if rate > 0 {
        let left = full?.saturating_sub(now);
        Some((f64::from(left) * 60.0 / f64::from(rate)).round() as u32)
    } else {
        None
    }
}

/// The four bytes of chemistry as text.
pub fn chemistry(bytes: [u8; 4]) -> Option<String> {
    let s: String = bytes
        .iter()
        .take_while(|b| **b != 0)
        .map(|b| *b as char)
        .collect();
    let s = s.trim();
    (!s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric())).then(|| s.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn health_from_capacities() {
        assert_eq!(health(Some(57_000), Some(48_450)), Some(85.0));
        assert_eq!(health(Some(50_000), Some(50_500)), Some(101.0));
        assert_eq!(health(Some(50_000), Some(90_000)), None);
        assert_eq!(health(Some(0), Some(1)), None);
        assert_eq!(health(None, Some(1)), None);
    }

    #[test]
    fn time_left() {
        // 30 Wh left at 10 W: three hours.
        assert_eq!(
            minutes(Some(30_000), Some(50_000), Some(-10_000)),
            Some(180)
        );
        // 20 Wh to go at 40 W: half an hour.
        assert_eq!(minutes(Some(30_000), Some(50_000), Some(40_000)), Some(30));
        assert_eq!(minutes(Some(30_000), Some(50_000), Some(0)), None);
        assert_eq!(minutes(None, Some(50_000), Some(-1)), None);
    }

    #[test]
    fn a_reading_a_week() {
        assert!(due(None, 100));
        assert!(!due(Some(0), 6 * 86_400));
        assert!(due(Some(0), 7 * 86_400));
    }

    #[test]
    fn chemistry_names() {
        assert_eq!(chemistry(*b"LION").as_deref(), Some("LION"));
        assert_eq!(chemistry([b'L', b'i', b'P', 0]).as_deref(), Some("LiP"));
        assert_eq!(chemistry([0, 0, 0, 0]), None);
        assert_eq!(chemistry([0xff, 1, 2, 3]), None);
    }
}
