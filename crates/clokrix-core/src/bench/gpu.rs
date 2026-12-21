//! GPU workloads (method v1), behind [`Gpu`] so the runner stays testable. On Windows,
//! [`factory`] gives the Direct3D 11 implementation on the high-performance GPU, and on a Mac
//! (3.1) the Metal one (`clokrix_mac::sys::metal`), with the same workloads and the same scene
//! (its sizes, camera and sphere here); elsewhere there is none and the GPU areas are missing.
//!
//! Direct3D devices are used on the thread that made them: the runner calls a [`GpuFactory`]
//! on the worker thread that runs the GPU area.

use std::sync::atomic::AtomicBool;

/// Offscreen scene size.
pub const SCENE_W: u32 = 2560;
pub const SCENE_H: u32 = 1440;
/// Bytes copied by the bandwidth shader.
pub const COPY_BYTES: u64 = 256 << 20;
/// A batch of GPU work aims to take about this long, s; a stop waits at most for one batch.
pub const BATCH_SECS: f64 = 0.02;
/// Threads in the FP32 dispatch (256 per group) and FLOPs per thread per iteration: 16 steps of
/// 4 chains of float4 multiply-adds, 2 operations each.
pub const FMA_GROUPS: u32 = 1024;
pub const FMA_THREADS: u64 = FMA_GROUPS as u64 * 256;
pub const FLOPS_PER_ITER: u64 = 16 * 4 * 4 * 2;
/// Elements the check shader hashes, and every how many the CPU checks.
pub const CHECK_N: u32 = 1 << 20;
pub const CHECK_EVERY: usize = 256;
/// Scene: draw calls a frame, instances per draw, sphere tessellation.
pub const DRAWS: u32 = 400;
pub const INSTANCES: u32 = 16;
pub const STACKS: u32 = 12;
pub const SLICES: u32 = 24;

/// A scene frame's constants, as the shaders read them (Windows' and the Mac's, 3.1).
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct FrameConsts {
    pub view_proj: [[f32; 4]; 4],
    pub light: [f32; 4],
    pub eye: [f32; 4],
    pub clock: [f32; 4],
}

/// Frame `frame`'s constants for a scene `aspect` wide to 1 high.
pub fn frame_consts(frame: u64, aspect: f32) -> FrameConsts {
    FrameConsts {
        view_proj: view_proj(aspect),
        light: [40.0, 120.0, -30.0, 0.0],
        eye: [EYE[0], EYE[1], EYE[2], 0.0],
        clock: [frame as f32 * 0.01, 0.0, 0.0, 0.0],
    }
}

/// Draw `d`'s place in the scene's grid (20 across), and its number, which turns it.
pub fn draw_base(d: u32) -> [f32; 4] {
    [
        (d % 20) as f32 * 11.0 - 104.5,
        0.0,
        (d / 20) as f32 * 11.0 + 10.0,
        d as f32,
    ]
}

/// A GPU failure: a driver reset ("device removed") counts towards Stability.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum GpuError {
    Reset(String),
    Other(String),
}

impl std::fmt::Display for GpuError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Reset(m) => write!(f, "the GPU driver reset ({m})"),
            Self::Other(m) => f.write_str(m),
        }
    }
}

pub trait Gpu {
    /// The adapter's name, as Windows gives it.
    fn name(&self) -> String;
    /// FP32 throughput over about `secs`, GFLOPS (2 operations per multiply-add).
    fn compute(&mut self, secs: f64, stop: &AtomicBool) -> Result<f64, GpuError>;
    /// Video memory copy bandwidth over about `secs`, GB/s (bytes read plus written).
    fn bandwidth(&mut self, secs: f64, stop: &AtomicBool) -> Result<f64, GpuError>;
    /// Runs the integer hash shader and checks a sample on the CPU: the wrong values.
    fn check(&mut self) -> Result<u32, GpuError>;
    /// Renders scene frames for about `secs` (two in flight), pushing each frame's time in ms.
    /// `on_frame` is called after each frame (Sustained counts them).
    fn frames(
        &mut self,
        secs: f64,
        stop: &AtomicBool,
        times: &mut Vec<f64>,
        on_frame: &mut dyn FnMut(),
    ) -> Result<(), GpuError>;
    /// Renders one fixed frame of the scene and hashes it (GPU tuning's stability test, 1.6):
    /// a card renders it the same every time, unless it makes mistakes.
    fn frame_hash(&mut self) -> Result<u64, GpuError> {
        Err(GpuError::Other("not available".into()))
    }
    /// Writes a pattern made from `seed` over about `mb` MB of video memory, then reads it back
    /// on the GPU: the words that came back different, and the GB/s written and read.
    fn vram_check(&mut self, mb: u32, seed: u32) -> Result<(u64, f64), GpuError> {
        let _ = (mb, seed);
        Err(GpuError::Other("not available".into()))
    }
    /// Video memory Windows lets this program use now, MB.
    fn free_vram_mb(&self) -> Option<u64> {
        None
    }
}

/// FNV-1a over `bytes`, continuing from `h` (start with [`FNV_START`]).
pub fn fnv1a(mut h: u64, bytes: &[u8]) -> u64 {
    for b in bytes {
        h ^= u64::from(*b);
        h = h.wrapping_mul(0x0000_0100_0000_01B3);
    }
    h
}

pub const FNV_START: u64 = 0xCBF2_9CE4_8422_2325;

/// The pattern word `i` of [`Gpu::vram_check`] holds for `seed` (the shader works it out the
/// same way).
pub fn vram_pattern(i: u32, seed: u32) -> u32 {
    let mut x = i.wrapping_mul(0x9E37_79B9) ^ seed;
    x ^= x >> 15;
    x = x.wrapping_mul(0x2C1B_3C6D);
    x ^= x >> 12;
    x
}

/// Makes a [`Gpu`] on the calling thread.
pub type GpuFactory = std::sync::Arc<dyn Fn() -> Result<Box<dyn Gpu>, GpuError> + Send + Sync>;

/// The integer hash both the shader and the CPU check work out for element `i`.
pub fn check_hash(i: u32) -> u32 {
    let mut x = i.wrapping_mul(0x9E37_79B9) ^ 0x5652_4F21;
    for _ in 0..64 {
        x ^= x >> 16;
        x = x.wrapping_mul(0x7FEB_352D);
        x ^= x >> 15;
        x = x.wrapping_mul(0x846C_A68B);
        x ^= x >> 16;
    }
    x
}

/// The frame rate and the 1 % low (1000 ÷ the 99th-percentile frame time) from frame times in
/// ms.
pub fn frame_stats(times: &[f64], secs: f64) -> Option<(f64, f64)> {
    if times.is_empty() || secs <= 0.0 {
        return None;
    }
    let mut s = times.to_vec();
    s.sort_by(f64::total_cmp);
    let idx = ((s.len() as f64 * 0.99).ceil() as usize).clamp(1, s.len()) - 1;
    let p99 = s[idx];
    Some((
        times.len() as f64 / secs,
        if p99 > 0.0 { 1000.0 / p99 } else { 0.0 },
    ))
}

/// The high-performance GPU's name, without making a device; `None` when there is no hardware
/// Direct3D 11 GPU. On a Mac (3.1), its GPU as Metal names it.
pub fn adapter_name() -> Option<String> {
    #[cfg(windows)]
    return super::win::gpu::adapter_name();
    #[cfg(target_os = "macos")]
    return clokrix_mac::sys::metal::device_name();
    #[cfg(not(any(windows, target_os = "macos")))]
    None
}

/// The Direct3D 11 implementation on the high-performance GPU, where there is one; on a Mac
/// (3.1), the Metal one.
pub fn factory() -> Option<GpuFactory> {
    #[cfg(windows)]
    {
        adapter_name()?;
        Some(std::sync::Arc::new(|| {
            super::win::gpu::D3d::open(false).map(|g| Box::new(g) as Box<dyn Gpu>)
        }))
    }
    #[cfg(target_os = "macos")]
    {
        adapter_name()?;
        Some(std::sync::Arc::new(|| {
            super::mac::MacGpu::open().map(|g| Box::new(g) as Box<dyn Gpu>)
        }))
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    None
}

/// Windows' scene for the Mac's Metal workloads (3.1): the same sphere, grid, camera and frames.
#[cfg(any(target_os = "macos", test))]
pub fn scene_plan() -> clokrix_mac::gpubench::ScenePlan {
    let (verts, indices) = sphere(STACKS, SLICES);
    let aspect = SCENE_W as f32 / SCENE_H as f32;
    clokrix_mac::gpubench::ScenePlan {
        verts,
        indices,
        instances: INSTANCES,
        bases: (0..DRAWS).map(draw_base).collect(),
        size: (SCENE_W, SCENE_H),
        frame: Box::new(move |n| {
            let c = frame_consts(n, aspect);
            let mut out = [0f32; 28];
            for (i, v) in c
                .view_proj
                .iter()
                .flatten()
                .chain(&c.light)
                .chain(&c.eye)
                .chain(&c.clock)
                .enumerate()
            {
                out[i] = *v;
            }
            out
        }),
    }
}

pub const EYE: [f32; 3] = [0.0, 45.0, -60.0];

/// The fixed camera: from [`EYE`] towards the middle of the grid, 60° vertical field of view,
/// depth 0–1 (left-handed, column vectors, stored row by row).
pub fn view_proj(aspect: f32) -> [[f32; 4]; 4] {
    let sub = |a: [f32; 3], b: [f32; 3]| [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    let dot = |a: [f32; 3], b: [f32; 3]| a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    let cross = |a: [f32; 3], b: [f32; 3]| {
        [
            a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0],
        ]
    };
    let norm = |a: [f32; 3]| {
        let l = dot(a, a).sqrt();
        [a[0] / l, a[1] / l, a[2] / l]
    };
    let z = norm(sub([0.0, 0.0, 110.0], EYE));
    let x = norm(cross([0.0, 1.0, 0.0], z));
    let y = cross(z, x);
    let view = [
        [x[0], x[1], x[2], -dot(x, EYE)],
        [y[0], y[1], y[2], -dot(y, EYE)],
        [z[0], z[1], z[2], -dot(z, EYE)],
        [0.0, 0.0, 0.0, 1.0],
    ];
    let (near, far) = (1.0f32, 400.0f32);
    let ys = 1.0 / (30f32.to_radians()).tan();
    let xs = ys / aspect;
    let proj = [
        [xs, 0.0, 0.0, 0.0],
        [0.0, ys, 0.0, 0.0],
        [0.0, 0.0, far / (far - near), -near * far / (far - near)],
        [0.0, 0.0, 1.0, 0.0],
    ];
    let mut m = [[0.0f32; 4]; 4];
    for (r, row) in m.iter_mut().enumerate() {
        for (c, v) in row.iter_mut().enumerate() {
            *v = (0..4).map(|k| proj[r][k] * view[k][c]).sum();
        }
    }
    m
}

/// A unit sphere: position and normal per vertex, and triangle indices.
pub fn sphere(stacks: u32, slices: u32) -> (Vec<[f32; 6]>, Vec<u16>) {
    use std::f32::consts::PI;
    let mut v = Vec::new();
    for i in 0..=stacks {
        let phi = PI * i as f32 / stacks as f32;
        for j in 0..=slices {
            let th = 2.0 * PI * j as f32 / slices as f32;
            let n = [phi.sin() * th.cos(), phi.cos(), phi.sin() * th.sin()];
            v.push([n[0], n[1], n[2], n[0], n[1], n[2]]);
        }
    }
    let mut idx = Vec::new();
    for i in 0..stacks {
        for j in 0..slices {
            let a = (i * (slices + 1) + j) as u16;
            let b = a + slices as u16 + 1;
            idx.extend_from_slice(&[a, b, a + 1, a + 1, b, b + 1]);
        }
    }
    (v, idx)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_camera_sees_the_grid() {
        let m = view_proj(16.0 / 9.0);
        // The grid's middle lands near the middle of the screen, in front of the camera.
        let p = [0.0, 0.0, 110.0, 1.0];
        let clip: Vec<f32> = (0..4)
            .map(|r| (0..4).map(|c| m[r][c] * p[c]).sum())
            .collect();
        let (x, y, z) = (clip[0] / clip[3], clip[1] / clip[3], clip[2] / clip[3]);
        assert!(
            x.abs() < 0.01 && y.abs() < 0.01 && (0.0..1.0).contains(&z),
            "{x} {y} {z}"
        );
        let (v, i) = sphere(STACKS, SLICES);
        assert_eq!((v.len(), i.len()), (325, 1728));
    }

    /// The Mac's workloads (3.1) are Windows' at the same sizes, on the same scene.
    #[test]
    fn a_mac_runs_the_same_work_on_the_same_scene() {
        use clokrix_mac::gpubench as mac;
        assert_eq!(mac::FMA_GROUPS * mac::GROUP, FMA_THREADS);
        assert_eq!(mac::FLOPS_PER_ITER, FLOPS_PER_ITER);
        assert_eq!(mac::COPY_BYTES, COPY_BYTES);
        assert_eq!(mac::CHECK_N, CHECK_N);
        assert_eq!(u64::from(CHECK_N) % mac::GROUP, 0);
        assert!((mac::BATCH_SECS - BATCH_SECS).abs() < 1e-12);
        assert_eq!(mac::FRAME_BYTES, std::mem::size_of::<FrameConsts>());
        let plan = scene_plan();
        assert_eq!((plan.verts.len(), plan.indices.len()), (325, 1728));
        assert_eq!(
            (plan.bases.len(), plan.instances),
            (DRAWS as usize, INSTANCES)
        );
        assert_eq!(plan.bases[21], draw_base(21));
        assert_eq!(plan.size, (2560, 1440));
        // Frame 100's constants, flattened in the order the shaders read them.
        let c = frame_consts(100, 2560.0 / 1440.0);
        let f = (plan.frame)(100);
        assert_eq!(f[..4], c.view_proj[0]);
        assert_eq!(f[12..16], c.view_proj[3]);
        assert_eq!(f[16..20], c.light);
        assert_eq!(f[20..24], c.eye);
        assert_eq!(f[24], 1.0);
        // The hash both work out, and the CPU checks.
        assert_ne!(check_hash(1), check_hash(2));
    }
}
