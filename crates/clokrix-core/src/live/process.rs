//! Top processes by CPU, RAM and GPU from one `NtQuerySystemInformation` call per tick, plus
//! the app's own footprint (itself and its WebView2 processes).

use std::time::Instant;

use windows::Wdk::System::SystemInformation::{NtQuerySystemInformation, SystemProcessInformation};
use windows::Win32::Foundation::STATUS_INFO_LENGTH_MISMATCH;

use super::{logical_processors, GpuShare};
use crate::engine::ClientPids;
use crate::lock;
use crate::provider::{BoxError, Provider};
use crate::registry::Registry;
use crate::snapshot::SensorSnapshot;
use crate::usage::process::{
    footprint, parse_process_list, top_processes, ProcessTracker, RawProcess,
};

/// How many processes each ranking (CPU, RAM, GPU) contributes to the snapshot.
const TOP_N: usize = 25;

pub struct ProcessProvider {
    gpu: GpuShare,
    /// Connected UI processes, counted in the app footprint with this process.
    clients: ClientPids,
    tracker: ProcessTracker,
    /// Reused between ticks; u64 storage keeps the records 8-byte aligned.
    buf: Vec<u64>,
    started: Instant,
}

impl ProcessProvider {
    pub fn new(gpu: GpuShare, clients: ClientPids) -> Self {
        Self {
            gpu,
            clients,
            tracker: ProcessTracker::new(logical_processors()),
            buf: vec![0; 64 * 1024],
            started: Instant::now(),
        }
    }

    fn query(&mut self) -> Result<&[u8], BoxError> {
        query(&mut self.buf)
    }
}

/// The process list into `buf` (grown as needed): the bytes `parse_process_list` reads.
fn query(buf: &mut Vec<u64>) -> Result<&[u8], BoxError> {
    for _ in 0..6 {
        let len = u32::try_from(buf.len() * 8).unwrap_or(u32::MAX);
        let mut needed = 0u32;
        // SAFETY: the buffer holds `len` writable bytes.
        let status = unsafe {
            NtQuerySystemInformation(
                SystemProcessInformation,
                buf.as_mut_ptr().cast(),
                len,
                &mut needed,
            )
        };
        if status == STATUS_INFO_LENGTH_MISMATCH {
            // Grow with headroom: processes start between calls.
            let want = (needed as usize).max(len as usize) * 5 / 4;
            buf.resize(want.div_ceil(8), 0);
            continue;
        }
        status.ok()?;
        let used = (needed as usize).min(buf.len() * 8);
        // SAFETY: reinterpreting initialised u64 storage as bytes.
        let bytes = unsafe { std::slice::from_raw_parts(buf.as_ptr().cast::<u8>(), buf.len() * 8) };
        return Ok(&bytes[..used]);
    }
    Err("process list kept growing".into())
}

/// Whether a process named `image` (as "OpenRGB.exe") runs now, for any user.
pub fn running(image: &str) -> bool {
    names().iter().any(|n| n.eq_ignore_ascii_case(image))
}

/// The image name of every process now ("OpenRGB.exe"), for any user: empty if the list cannot
/// be read.
pub fn names() -> Vec<String> {
    all().into_iter().map(|p| p.name).collect()
}

/// Every process now, for any user: empty if the list cannot be read.
pub fn all() -> Vec<RawProcess> {
    let mut buf = vec![0u64; 64 * 1024];
    let Ok(bytes) = query(&mut buf) else {
        return Vec::new();
    };
    let base = bytes.as_ptr() as usize;
    parse_process_list(bytes, base)
}

impl Provider for ProcessProvider {
    fn name(&self) -> &'static str {
        "processes"
    }

    fn init(&mut self, _reg: &mut Registry) -> Result<(), BoxError> {
        self.query().map(|_| ())
    }

    fn poll(&mut self, _reg: &mut Registry, snap: &mut SensorSnapshot) -> Result<(), BoxError> {
        let now = u64::try_from(self.started.elapsed().as_nanos() / 100).unwrap_or(u64::MAX);
        let bytes = self.query()?;
        let list = parse_process_list(bytes, bytes.as_ptr() as usize);
        // The Memory Compression process's working set is the compressed store.
        if let Some(p) = list
            .iter()
            .find(|p| matches!(p.name.as_str(), "Memory Compression" | "MemCompression"))
        {
            snap.memory.compressed_mb = Some(p.working_set as f64 / (1024.0 * 1024.0));
        }
        let samples = self.tracker.update(list, now);
        let gpu = lock(&self.gpu).clone();
        let mut roots = vec![std::process::id()];
        roots.extend(lock(&self.clients).iter().copied());
        if let Some(f) = footprint(&roots, &samples, &gpu) {
            snap.app.cpu_pct = Some(f.cpu_pct);
            snap.app.ram_mb = Some(f.ram_mb);
            snap.app.gpu_pct = (!gpu.is_empty()).then_some(f.gpu_pct);
            snap.app.parts = f.parts;
        }
        snap.processes = top_processes(samples, &gpu, TOP_N);
        Ok(())
    }
}
