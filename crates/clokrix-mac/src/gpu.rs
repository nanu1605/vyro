//! The GPU (3.1), from its `IOAccelerator` entry: its name and core count, and
//! `PerformanceStatistics`, which macOS keeps for Activity Monitor's GPU History (how busy it
//! is, and the memory it has in use; Apple silicon's GPU shares the system's memory).

use crate::value::{Dict, DictExt};

#[derive(Debug, Clone, PartialEq)]
pub struct GpuInfo {
    pub name: String,
    pub cores: Option<u32>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct GpuStats {
    /// Busy, in percent.
    pub busy_pct: Option<f64>,
    /// Memory in use for the GPU, in bytes.
    pub memory_used: Option<u64>,
}

pub fn info(d: &Dict) -> Option<GpuInfo> {
    let name = d
        .text("model")
        .or_else(|| d.text("IOGLBundleName"))?
        .trim()
        .to_string();
    Some(GpuInfo {
        name,
        cores: d.int("gpu-core-count").filter(|&c| c > 0).map(|c| c as u32),
    })
}

pub fn stats(d: &Dict) -> GpuStats {
    let Some(p) = d.dict("PerformanceStatistics") else {
        return GpuStats::default();
    };
    GpuStats {
        busy_pct: p.float("Device Utilization %").map(|v| v.clamp(0.0, 100.0)),
        memory_used: p
            .int("In use system memory")
            .filter(|&b| b >= 0)
            .map(|b| b as u64),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::value::Value;

    #[test]
    fn reads_name_cores_and_statistics() {
        let mut perf = Dict::new();
        perf.insert("Device Utilization %".into(), Value::Int(37));
        perf.insert("In use system memory".into(), Value::Int(1_234_567_890));
        let mut d = Dict::new();
        d.insert("model".into(), Value::Str("Apple M2".into()));
        d.insert("gpu-core-count".into(), Value::Int(10));
        d.insert("PerformanceStatistics".into(), Value::Dict(perf));
        assert_eq!(
            info(&d),
            Some(GpuInfo {
                name: "Apple M2".into(),
                cores: Some(10)
            })
        );
        let s = stats(&d);
        assert_eq!(s.busy_pct, Some(37.0));
        assert_eq!(s.memory_used, Some(1_234_567_890));
        assert_eq!(stats(&Dict::new()), GpuStats::default());
        assert_eq!(info(&Dict::new()), None);
    }
}
