//! The benchmark's GPU workloads on a Mac (3.1), in Metal's shading language: the same work at
//! the same sizes as Windows' Direct3D shaders (clokrix-core's `bench::win::gpu`), so a Mac's
//! numbers mean what a PC's do. Their sizes match the core's (`bench::gpu`, a test there checks
//! them). `sys::metal` runs them.

/// Threads per threadgroup in every compute dispatch.
pub const GROUP: u64 = 256;
/// Threadgroups in the FP32 dispatch, and FLOPs per thread per iteration: 16 steps of 4 chains
/// of float4 multiply-adds, 2 operations each.
pub const FMA_GROUPS: u64 = 1024;
pub const FLOPS_PER_ITER: u64 = 16 * 4 * 4 * 2;
/// Bytes the copy reads and writes, half each.
pub const COPY_BYTES: u64 = 256 << 20;
/// Elements the check hashes.
pub const CHECK_N: u32 = 1 << 20;
/// A batch of work aims to take about this long, s; a stop waits at most for one batch.
pub const BATCH_SECS: f64 = 0.02;
/// Bytes of a scene frame's constants (a 4×4 matrix and three float4s).
pub const FRAME_BYTES: usize = 112;

/// The shaders: `fma`, `copy`, `check`, and the scene's `scene_vs` and `scene_fs`. Matrices are
/// stored row by row, as for Windows, so a position is multiplied on the left (`v * m`).
pub const SHADERS: &str = r"
#include <metal_stdlib>
using namespace metal;

kernel void fma_kernel(device float4* out [[buffer(0)]], constant uint4& p [[buffer(1)]],
                       uint id [[thread_position_in_grid]]) {
    float4 ka = float4(as_type<float>(p.y));
    float4 kb = float4(as_type<float>(p.z));
    float4 x0 = float4(id, id + 1, id + 2, id + 3) * 1e-6;
    float4 x1 = x0 + 0.5;
    float4 x2 = x0 + 0.25;
    float4 x3 = x0 + 0.75;
    for (uint i = 0; i < p.x; i++) {
        #pragma unroll
        for (int k = 0; k < 16; k++) {
            x0 = fma(x0, ka, kb); x1 = fma(x1, ka, kb);
            x2 = fma(x2, ka, kb); x3 = fma(x3, ka, kb);
        }
    }
    out[id] = x0 + x1 + x2 + x3;
}

kernel void copy_kernel(device const uint4* src [[buffer(0)]], device uint4* dst [[buffer(1)]],
                        uint id [[thread_position_in_grid]]) {
    dst[id] = src[id];
}

kernel void check_kernel(device uint* out [[buffer(0)]], uint id [[thread_position_in_grid]]) {
    uint x = (id * 0x9E3779B9u) ^ 0x56524F21u;
    for (uint i = 0; i < 64; i++) {
        x ^= x >> 16; x *= 0x7FEB352Du;
        x ^= x >> 15; x *= 0x846CA68Bu;
        x ^= x >> 16;
    }
    out[id] = x;
}

struct Frame { float4x4 viewProj; float4 light; float4 eye; float4 clock; };
struct VOut { float4 pos [[position]]; float3 wpos; float3 nrm; float hue; };

vertex VOut scene_vs(uint vid [[vertex_id]], uint inst [[instance_id]],
                     device const float* verts [[buffer(0)]], constant Frame& f [[buffer(1)]],
                     constant float4& base [[buffer(2)]]) {
    float3 pos = float3(verts[vid * 6], verts[vid * 6 + 1], verts[vid * 6 + 2]);
    float3 nrm = float3(verts[vid * 6 + 3], verts[vid * 6 + 4], verts[vid * 6 + 5]);
    float3 off = float3(inst % 4, inst / 4, 0) * 2.5;
    float a = f.clock.x + base.w * 0.37 + inst * 0.11;
    float s = sin(a), c = cos(a);
    float3 p = float3(c * pos.x - s * pos.z, pos.y, s * pos.x + c * pos.z);
    float3 n = float3(c * nrm.x - s * nrm.z, nrm.y, s * nrm.x + c * nrm.z);
    float3 w = p + base.xyz + off;
    VOut o;
    o.pos = float4(w, 1) * f.viewProj;
    o.wpos = w;
    o.nrm = n;
    o.hue = fract(base.w * 0.618 + inst * 0.05);
    return o;
}

float h3(float3 p) { return fract(sin(dot(p, float3(12.9898, 78.233, 37.719))) * 43758.5453); }
float noise3(float3 p) {
    float3 i = floor(p); float3 f = fract(p); f = f * f * (3 - 2 * f);
    return mix(mix(mix(h3(i), h3(i + float3(1, 0, 0)), f.x),
                   mix(h3(i + float3(0, 1, 0)), h3(i + float3(1, 1, 0)), f.x), f.y),
               mix(mix(h3(i + float3(0, 0, 1)), h3(i + float3(1, 0, 1)), f.x),
                   mix(h3(i + float3(0, 1, 1)), h3(i + float3(1, 1, 1)), f.x), f.y), f.z);
}

fragment float4 scene_fs(VOut i [[stage_in]], constant Frame& f [[buffer(0)]]) {
    float3 n = normalize(i.nrm);
    float t = 0; float amp = 0.5; float3 q = i.wpos * 2.0;
    for (int k = 0; k < 6; k++) { t += noise3(q) * amp; q *= 2.03; amp *= 0.5; }
    float3 col = 0.5 + 0.5 * cos(6.2831 * (i.hue + float3(0, 0.33, 0.67)));
    float3 l = normalize(f.light.xyz - i.wpos);
    float3 v = normalize(f.eye.xyz - i.wpos);
    float d = saturate(dot(n, l));
    float sp = pow(saturate(dot(reflect(-l, n), v)), 32.0);
    return float4(col * (0.15 + 0.85 * d) * (0.6 + 0.4 * t) + sp, 1);
}
";

/// What the scene draws, from the core (`bench::gpu`): Windows' scene, the same on a Mac.
pub struct ScenePlan {
    /// Position and normal per vertex, and the triangles' corners.
    pub verts: Vec<[f32; 6]>,
    pub indices: Vec<u16>,
    /// Instances per draw, and each draw's place in the grid.
    pub instances: u32,
    pub bases: Vec<[f32; 4]>,
    /// The picture's width and height.
    pub size: (u32, u32),
    /// Frame `n`'s constants, [`FRAME_BYTES`] of them.
    pub frame: Box<dyn Fn(u64) -> [f32; 28]>,
}

/// How many batches of `per` units of work make about [`BATCH_SECS`], from one that took `took`
/// seconds: between `min` and `max`.
pub fn sized(per: f64, took: f64, min: f64, max: f64) -> f64 {
    (per * BATCH_SECS / took.max(1e-6)).clamp(min, max)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_batch_is_sized_to_its_time() {
        // 16 iterations took 1 ms: 320 make 20 ms.
        assert_eq!(sized(16.0, 0.001, 16.0, 65_536.0), 320.0);
        // Never under the floor, never over the ceiling, never by nothing.
        assert_eq!(sized(16.0, 10.0, 16.0, 65_536.0), 16.0);
        assert_eq!(sized(16.0, 0.0, 16.0, 65_536.0), 65_536.0);
        assert_eq!(FRAME_BYTES, 28 * 4);
    }
}
