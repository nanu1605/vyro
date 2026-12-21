//! The benchmark's GPU on a Mac (3.1): Metal (`clokrix_mac::sys::metal`) behind [`Gpu`], with
//! Windows' scene (`gpu::scene_plan`). A Mac has no GPU tuning, so its stability checks keep
//! their defaults.

use std::sync::atomic::AtomicBool;

use clokrix_mac::sys::metal::Metal;

use super::gpu::{check_hash, scene_plan, Gpu, GpuError, CHECK_EVERY};

pub struct MacGpu(Metal);

impl MacGpu {
    pub fn open() -> Result<Self, GpuError> {
        Metal::open().map(Self).map_err(GpuError::Other)
    }
}

impl Gpu for MacGpu {
    fn name(&self) -> String {
        self.0.name()
    }

    fn compute(&mut self, secs: f64, stop: &AtomicBool) -> Result<f64, GpuError> {
        self.0.compute(secs, stop).map_err(GpuError::Other)
    }

    fn bandwidth(&mut self, secs: f64, stop: &AtomicBool) -> Result<f64, GpuError> {
        self.0.bandwidth(secs, stop).map_err(GpuError::Other)
    }

    fn check(&mut self) -> Result<u32, GpuError> {
        let got = self.0.check().map_err(GpuError::Other)?;
        let bad = got
            .iter()
            .enumerate()
            .step_by(CHECK_EVERY)
            .filter(|&(i, &v)| v != check_hash(i as u32))
            .count();
        Ok(bad as u32)
    }

    fn frames(
        &mut self,
        secs: f64,
        stop: &AtomicBool,
        times: &mut Vec<f64>,
        on_frame: &mut dyn FnMut(),
    ) -> Result<(), GpuError> {
        self.0
            .frames(secs, stop, scene_plan, times, on_frame)
            .map_err(GpuError::Other)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Every workload runs on the Mac's GPU, and its hashes match the CPU's. A Mac with no Metal
    /// GPU has none for the benchmark to offer.
    #[test]
    fn every_workload_runs_on_the_macs_gpu() {
        let Some(name) = super::super::gpu::adapter_name() else {
            assert!(super::super::gpu::factory().is_none());
            return;
        };
        let stop = AtomicBool::new(false);
        let mut g = MacGpu::open().expect("the Mac's GPU");
        assert_eq!(g.name(), name);
        let gflops = g.compute(0.2, &stop).unwrap();
        let gbs = g.bandwidth(0.2, &stop).unwrap();
        println!("{name}: {gflops:.0} GFLOPS, {gbs:.0} GB/s");
        assert!(gflops > 0.0 && gbs > 0.0);
        assert_eq!(g.check().unwrap(), 0, "the GPU's hashes match the CPU's");
        let (mut times, mut n) = (Vec::new(), 0);
        g.frames(0.3, &stop, &mut times, &mut || n += 1).unwrap();
        println!("{n} frames in 0.3 s");
        assert!(
            n >= 2 && times.len() + 1 == n,
            "{n} frames, {} times",
            times.len()
        );
        // A stop ends it after the frames in flight.
        let stop = AtomicBool::new(true);
        let mut times = Vec::new();
        g.frames(60.0, &stop, &mut times, &mut || {}).unwrap();
        assert!(times.len() <= 2);
    }
}
