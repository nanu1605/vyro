//! A MacBook's battery (3.1), from the `AppleSmartBattery` entry's properties. On Apple silicon
//! `CurrentCapacity` and `MaxCapacity` are percentages; the capacities in mAh are the `AppleRaw`
//! ones. Its wear is the full charge now against `DesignCapacity`.

use crate::value::{Dict, DictExt};

#[derive(Debug, Clone, PartialEq)]
pub struct Battery {
    /// Charge now, in percent.
    pub charge_pct: f64,
    pub cycles: Option<u32>,
    pub design_mah: Option<u32>,
    /// What a full charge holds now.
    pub full_mah: Option<u32>,
    pub now_mah: Option<u32>,
    pub voltage_mv: Option<u32>,
    /// Into the battery while charging (positive), out of it on battery (negative).
    pub current_ma: Option<i32>,
    pub temp_c: Option<f64>,
    pub charging: bool,
    pub plugged_in: bool,
    pub fully_charged: bool,
    /// Minutes to empty (on battery) or full (charging), when macOS has worked it out.
    pub minutes_left: Option<u32>,
}

impl Battery {
    /// What a full charge holds now against new, in percent.
    pub fn health_pct(&self) -> Option<f64> {
        let (full, design) = (self.full_mah?, self.design_mah?);
        (design > 0).then(|| f64::from(full) * 100.0 / f64::from(design))
    }

    /// Watts into the battery (positive) or out of it (negative).
    pub fn watts(&self) -> Option<f64> {
        Some(f64::from(self.voltage_mv?) * f64::from(self.current_ma?) / 1e6)
    }
}

fn mah(d: &Dict, key: &str) -> Option<u32> {
    d.int(key)
        .filter(|&v| v > 0 && v < 1_000_000)
        .map(|v| v as u32)
}

/// The battery from its properties; `None` where there is none (a Mac without one, or one
/// marked absent).
pub fn from_props(d: &Dict) -> Option<Battery> {
    if d.flag("BatteryInstalled") == Some(false) {
        return None;
    }
    let raw_now = mah(d, "AppleRawCurrentCapacity");
    let raw_full = mah(d, "AppleRawMaxCapacity").or_else(|| mah(d, "NominalChargeCapacity"));
    let pct = match (d.int("CurrentCapacity"), d.int("MaxCapacity")) {
        (Some(now), Some(100)) => now as f64,
        (Some(now), Some(max)) if max > 0 => now as f64 * 100.0 / max as f64,
        _ => match (raw_now, raw_full) {
            (Some(n), Some(f)) if f > 0 => f64::from(n) * 100.0 / f64::from(f),
            _ => return None,
        },
    };
    // Amperage is a signed 64-bit number, sometimes kept unsigned.
    let current = d
        .int("Amperage")
        .or_else(|| d.int("InstantAmperage"))
        .map(|a| a as i32);
    Some(Battery {
        charge_pct: pct.clamp(0.0, 100.0),
        cycles: d.int("CycleCount").filter(|&c| c >= 0).map(|c| c as u32),
        design_mah: mah(d, "DesignCapacity"),
        full_mah: raw_full,
        now_mah: raw_now,
        voltage_mv: mah(d, "Voltage"),
        current_ma: current,
        temp_c: d
            .int("Temperature")
            .filter(|&t| t > 0)
            .map(|t| t as f64 / 100.0),
        charging: d.flag("IsCharging").unwrap_or(false),
        plugged_in: d.flag("ExternalConnected").unwrap_or(false),
        fully_charged: d.flag("FullyCharged").unwrap_or(false),
        minutes_left: d
            .int("TimeRemaining")
            .or_else(|| d.int("AvgTimeToEmpty"))
            .filter(|&m| m > 0 && m < 65_535)
            .map(|m| m as u32),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::value::Value;

    fn dict(pairs: &[(&str, Value)]) -> Dict {
        pairs
            .iter()
            .map(|(k, v)| (k.to_string(), v.clone()))
            .collect()
    }

    #[test]
    fn reads_an_apple_silicon_battery() {
        let d = dict(&[
            ("CurrentCapacity", Value::Int(76)),
            ("MaxCapacity", Value::Int(100)),
            ("AppleRawCurrentCapacity", Value::Int(3890)),
            ("AppleRawMaxCapacity", Value::Int(5120)),
            ("DesignCapacity", Value::Int(5600)),
            ("CycleCount", Value::Int(212)),
            ("Voltage", Value::Int(12_400)),
            ("Amperage", Value::Int(-1_250)),
            ("Temperature", Value::Int(3_010)),
            ("IsCharging", Value::Bool(false)),
            ("ExternalConnected", Value::Bool(false)),
            ("TimeRemaining", Value::Int(214)),
        ]);
        let b = from_props(&d).unwrap();
        assert_eq!(b.charge_pct, 76.0);
        assert_eq!(
            (b.cycles, b.design_mah, b.full_mah),
            (Some(212), Some(5600), Some(5120))
        );
        assert!((b.health_pct().unwrap() - 91.428_571).abs() < 1e-4);
        assert!((b.watts().unwrap() + 15.5).abs() < 1e-9);
        assert_eq!(b.temp_c, Some(30.1));
        assert_eq!(b.minutes_left, Some(214));
        assert!(!b.charging && !b.plugged_in);
    }

    #[test]
    fn unknown_time_and_no_battery() {
        let d = dict(&[
            ("CurrentCapacity", Value::Int(100)),
            ("MaxCapacity", Value::Int(100)),
            ("TimeRemaining", Value::Int(65_535)),
            ("FullyCharged", Value::Bool(true)),
            ("ExternalConnected", Value::Bool(true)),
        ]);
        let b = from_props(&d).unwrap();
        assert_eq!((b.minutes_left, b.health_pct()), (None, None));
        assert!(b.fully_charged && b.plugged_in);
        assert_eq!(
            from_props(&dict(&[("BatteryInstalled", Value::Bool(false))])),
            None
        );
        assert_eq!(from_props(&Dict::new()), None);
    }

    #[test]
    fn percent_from_raw_capacities_when_needed() {
        let d = dict(&[
            ("AppleRawCurrentCapacity", Value::Int(2000)),
            ("AppleRawMaxCapacity", Value::Int(4000)),
        ]);
        assert_eq!(from_props(&d).unwrap().charge_pct, 50.0);
    }
}
