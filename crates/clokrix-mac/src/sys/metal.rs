//! The benchmark's GPU workloads on a Mac (3.1), through Metal on the Mac's own GPU
//! (`crate::gpubench` has the shaders and sizes). Work goes out in batches of about
//! [`crate::gpubench::BATCH_SECS`] with two command buffers in flight, timed from the first submitted to the last
//! finished, as on Windows; a stop waits at most for the batches already sent.

use std::collections::VecDeque;
use std::ffi::c_void;
use std::ptr::NonNull;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use objc2::rc::Retained;
use objc2::runtime::ProtocolObject;
use objc2_foundation::NSString;
use objc2_metal::{
    MTLBuffer, MTLClearColor, MTLCommandBuffer, MTLCommandBufferStatus, MTLCommandEncoder,
    MTLCommandQueue, MTLCompareFunction, MTLComputeCommandEncoder, MTLComputePipelineState,
    MTLCreateSystemDefaultDevice, MTLCullMode, MTLDepthStencilDescriptor, MTLDepthStencilState,
    MTLDevice, MTLIndexType, MTLLibrary, MTLLoadAction, MTLPixelFormat, MTLPrimitiveType,
    MTLRenderCommandEncoder, MTLRenderPassDescriptor, MTLRenderPipelineDescriptor,
    MTLRenderPipelineState, MTLResourceOptions, MTLSize, MTLStorageMode, MTLStoreAction,
    MTLTexture, MTLTextureDescriptor, MTLTextureUsage, MTLViewport,
};

use crate::gpubench::{
    sized, ScenePlan, CHECK_N, COPY_BYTES, FLOPS_PER_ITER, FMA_GROUPS, FRAME_BYTES, GROUP, SHADERS,
};

type Device = ProtocolObject<dyn MTLDevice>;
type Buffer = Retained<ProtocolObject<dyn MTLBuffer>>;
type Pipeline = Retained<ProtocolObject<dyn MTLComputePipelineState>>;
type Commands = Retained<ProtocolObject<dyn MTLCommandBuffer>>;
type Compute = ProtocolObject<dyn MTLComputeCommandEncoder>;

/// The Mac's GPU, as Metal names it; `None` without one.
pub fn device_name() -> Option<String> {
    MTLCreateSystemDefaultDevice().map(|d| d.name().to_string())
}

struct Fma {
    pipe: Pipeline,
    out: Buffer,
    iters: u32,
}

struct Copy {
    pipe: Pipeline,
    src: Buffer,
    dst: Buffer,
    per_batch: u32,
}

struct Scene {
    pipe: Retained<ProtocolObject<dyn MTLRenderPipelineState>>,
    depth_state: Retained<ProtocolObject<dyn MTLDepthStencilState>>,
    color: Retained<ProtocolObject<dyn MTLTexture>>,
    depth: Retained<ProtocolObject<dyn MTLTexture>>,
    verts: Buffer,
    indices: Buffer,
    count: usize,
    plan: ScenePlan,
    frame: u64,
}

/// The GPU and the workloads made on it so far. Used on the thread that made it.
pub struct Metal {
    device: Retained<Device>,
    queue: Retained<ProtocolObject<dyn MTLCommandQueue>>,
    library: Retained<ProtocolObject<dyn MTLLibrary>>,
    fma: Option<Fma>,
    copy: Option<Copy>,
    scene: Option<Scene>,
}

fn err(what: &str, e: &objc2_foundation::NSError) -> String {
    format!("{what}: {}", e.localizedDescription())
}

/// Waits for `cb` and says if it failed.
fn finish(cb: &Commands) -> Result<(), String> {
    cb.waitUntilCompleted();
    if cb.status() == MTLCommandBufferStatus::Error {
        return Err(cb
            .error()
            .map_or_else(|| "the GPU failed the work".into(), |e| err("the GPU", &e)));
    }
    Ok(())
}

impl Metal {
    /// The Mac's GPU, with the shaders compiled.
    pub fn open() -> Result<Self, String> {
        let device = MTLCreateSystemDefaultDevice().ok_or("no Metal GPU")?;
        let queue = device.newCommandQueue().ok_or("no Metal command queue")?;
        let library = device
            .newLibraryWithSource_options_error(&NSString::from_str(SHADERS), None)
            .map_err(|e| err("the shaders", &e))?;
        Ok(Self {
            device,
            queue,
            library,
            fma: None,
            copy: None,
            scene: None,
        })
    }

    pub fn name(&self) -> String {
        self.device.name().to_string()
    }

    fn function(
        &self,
        name: &str,
    ) -> Result<Retained<ProtocolObject<dyn objc2_metal::MTLFunction>>, String> {
        self.library
            .newFunctionWithName(&NSString::from_str(name))
            .ok_or_else(|| format!("no shader {name}"))
    }

    fn pipeline(&self, name: &str) -> Result<Pipeline, String> {
        self.device
            .newComputePipelineStateWithFunction_error(&*self.function(name)?)
            .map_err(|e| err(name, &e))
    }

    /// A buffer of `bytes`: in the GPU's own memory, or shared to be read here.
    fn buffer(&self, bytes: u64, shared: bool) -> Result<Buffer, String> {
        let mode = if shared {
            MTLResourceOptions::StorageModeShared
        } else {
            MTLResourceOptions::StorageModePrivate
        };
        self.device
            .newBufferWithLength_options(bytes as usize, mode)
            .ok_or_else(|| format!("no GPU buffer of {} MB", bytes >> 20))
    }

    /// Encodes compute work with `encode` and sends it.
    fn send(&self, encode: &dyn Fn(&Compute)) -> Result<Commands, String> {
        let cb = self.queue.commandBuffer().ok_or("no command buffer")?;
        let enc = cb.computeCommandEncoder().ok_or("no compute encoder")?;
        encode(&enc);
        enc.endEncoding();
        cb.commit();
        Ok(cb)
    }

    /// Sends a batch with `encode` again and again for `secs`, two in flight; the batches done
    /// and the seconds they took.
    fn batches(
        &self,
        secs: f64,
        stop: &AtomicBool,
        encode: &dyn Fn(&Compute),
    ) -> Result<(u64, f64), String> {
        let start = Instant::now();
        let until = start + Duration::from_secs_f64(secs);
        let mut flying = VecDeque::new();
        let mut n = 0u64;
        loop {
            flying.push_back(self.send(encode)?);
            n += 1;
            while flying.len() > 1 {
                finish(&flying.pop_front().expect("one in flight"))?;
            }
            if Instant::now() >= until || stop.load(Ordering::Relaxed) {
                break;
            }
        }
        while let Some(cb) = flying.pop_front() {
            finish(&cb)?;
        }
        Ok((n, start.elapsed().as_secs_f64()))
    }

    /// One batch, timed, for sizing the next ones.
    fn time_one(&self, encode: &dyn Fn(&Compute)) -> Result<f64, String> {
        let start = Instant::now();
        finish(&self.send(encode)?)?;
        Ok(start.elapsed().as_secs_f64())
    }

    /// FP32 throughput over about `secs`, GFLOPS (2 operations per multiply-add).
    pub fn compute(&mut self, secs: f64, stop: &AtomicBool) -> Result<f64, String> {
        if self.fma.is_none() {
            let mut f = Fma {
                pipe: self.pipeline("fma_kernel")?,
                out: self.buffer(FMA_GROUPS * GROUP * 16, false)?,
                iters: 16,
            };
            // Twice: the first guess is skewed by the cost of sending a tiny batch.
            for _ in 0..2 {
                let t = self.time_one(&|e| encode_fma(e, &f))?;
                f.iters = sized(f64::from(f.iters), t, 16.0, 65_536.0) as u32;
            }
            self.fma = Some(f);
        }
        let f = self.fma.as_ref().ok_or("FP32: not ready")?;
        let (n, took) = self.batches(secs, stop, &|e| encode_fma(e, f))?;
        Ok((n * FMA_GROUPS * GROUP * u64::from(f.iters) * FLOPS_PER_ITER) as f64 / took / 1e9)
    }

    /// Memory copy bandwidth over about `secs`, GB/s (bytes read plus written).
    pub fn bandwidth(&mut self, secs: f64, stop: &AtomicBool) -> Result<f64, String> {
        if self.copy.is_none() {
            let mut c = Copy {
                pipe: self.pipeline("copy_kernel")?,
                src: self.buffer(COPY_BYTES / 2, false)?,
                dst: self.buffer(COPY_BYTES / 2, false)?,
                per_batch: 1,
            };
            for _ in 0..2 {
                let t = self.time_one(&|e| encode_copy(e, &c))?;
                c.per_batch = sized(f64::from(c.per_batch), t, 1.0, 64.0) as u32;
            }
            self.copy = Some(c);
        }
        let c = self.copy.as_ref().ok_or("copy: not ready")?;
        let (n, took) = self.batches(secs, stop, &|e| encode_copy(e, c))?;
        Ok((n * u64::from(c.per_batch) * COPY_BYTES) as f64 / took / 1e9)
    }

    /// The integer hash of every element, worked out on the GPU (the core checks a sample).
    pub fn check(&mut self) -> Result<Vec<u32>, String> {
        let pipe = self.pipeline("check_kernel")?;
        let out = self.buffer(u64::from(CHECK_N) * 4, true)?;
        finish(&self.send(&|e| {
            e.setComputePipelineState(&pipe);
            // SAFETY: a live buffer, bound for this dispatch.
            unsafe { e.setBuffer_offset_atIndex(Some(&out), 0, 0) };
            e.dispatchThreadgroups_threadsPerThreadgroup(
                size(u64::from(CHECK_N) / GROUP),
                size(GROUP),
            );
        })?)?;
        // SAFETY: a shared buffer of CHECK_N words, which the finished work wrote.
        let got = unsafe {
            std::slice::from_raw_parts(out.contents().as_ptr().cast::<u32>(), CHECK_N as usize)
        };
        Ok(got.to_vec())
    }

    fn scene_setup(&mut self, plan: ScenePlan) -> Result<(), String> {
        let desc = MTLRenderPipelineDescriptor::new();
        let (vs, fs) = (self.function("scene_vs")?, self.function("scene_fs")?);
        desc.setVertexFunction(Some(&vs));
        desc.setFragmentFunction(Some(&fs));
        // SAFETY: attachment 0 is always there.
        unsafe { desc.colorAttachments().objectAtIndexedSubscript(0) }
            .setPixelFormat(MTLPixelFormat::RGBA8Unorm);
        desc.setDepthAttachmentPixelFormat(MTLPixelFormat::Depth32Float);
        let pipe = self
            .device
            .newRenderPipelineStateWithDescriptor_error(&desc)
            .map_err(|e| err("the scene's shaders", &e))?;
        let ds = MTLDepthStencilDescriptor::new();
        ds.setDepthCompareFunction(MTLCompareFunction::Less);
        ds.setDepthWriteEnabled(true);
        let depth_state = self
            .device
            .newDepthStencilStateWithDescriptor(&ds)
            .ok_or("no depth state")?;
        let (w, h) = plan.size;
        let texture = |format| {
            // SAFETY: a plain 2-D texture's description.
            let t = unsafe {
                MTLTextureDescriptor::texture2DDescriptorWithPixelFormat_width_height_mipmapped(
                    format, w as usize, h as usize, false,
                )
            };
            t.setUsage(MTLTextureUsage::RenderTarget);
            t.setStorageMode(MTLStorageMode::Private);
            self.device
                .newTextureWithDescriptor(&t)
                .ok_or("no render target")
        };
        let color = texture(MTLPixelFormat::RGBA8Unorm)?;
        let depth = texture(MTLPixelFormat::Depth32Float)?;
        let verts = self.filled(&plan.verts)?;
        let indices = self.filled(&plan.indices)?;
        self.scene = Some(Scene {
            pipe,
            depth_state,
            color,
            depth,
            verts,
            indices,
            count: plan.indices.len(),
            plan,
            frame: 0,
        });
        Ok(())
    }

    /// A shared buffer holding `items`.
    fn filled<T: std::marker::Copy>(&self, items: &[T]) -> Result<Buffer, String> {
        let bytes = std::mem::size_of_val(items);
        let ptr =
            NonNull::new(items.as_ptr().cast_mut().cast::<c_void>()).ok_or("nothing to draw")?;
        // SAFETY: `ptr` points at `bytes` bytes, which Metal copies.
        unsafe {
            self.device.newBufferWithBytes_length_options(
                ptr,
                bytes,
                MTLResourceOptions::StorageModeShared,
            )
        }
        .ok_or_else(|| "no vertex buffer".into())
    }

    /// Sends the scene's next frame.
    fn draw(&mut self) -> Result<Commands, String> {
        let s = self.scene.as_mut().ok_or("scene: not ready")?;
        s.frame += 1;
        let consts = (s.plan.frame)(s.frame);
        let cb = self.queue.commandBuffer().ok_or("no command buffer")?;
        let pass = MTLRenderPassDescriptor::renderPassDescriptor();
        // SAFETY: attachment 0 is always there.
        let color = unsafe { pass.colorAttachments().objectAtIndexedSubscript(0) };
        color.setTexture(Some(&s.color));
        color.setLoadAction(MTLLoadAction::Clear);
        color.setClearColor(MTLClearColor {
            red: 0.02,
            green: 0.02,
            blue: 0.05,
            alpha: 1.0,
        });
        color.setStoreAction(MTLStoreAction::Store);
        let depth = pass.depthAttachment();
        depth.setTexture(Some(&s.depth));
        depth.setLoadAction(MTLLoadAction::Clear);
        depth.setClearDepth(1.0);
        depth.setStoreAction(MTLStoreAction::DontCare);
        let enc = cb
            .renderCommandEncoderWithDescriptor(&pass)
            .ok_or("no render encoder")?;
        let (w, h) = s.plan.size;
        enc.setRenderPipelineState(&s.pipe);
        enc.setDepthStencilState(Some(&s.depth_state));
        enc.setCullMode(MTLCullMode::None);
        enc.setViewport(MTLViewport {
            originX: 0.0,
            originY: 0.0,
            width: f64::from(w),
            height: f64::from(h),
            znear: 0.0,
            zfar: 1.0,
        });
        let frame = NonNull::from(&consts).cast::<c_void>();
        // SAFETY: live buffers; the constants are copied by Metal while encoding.
        unsafe {
            enc.setVertexBuffer_offset_atIndex(Some(&s.verts), 0, 0);
            enc.setVertexBytes_length_atIndex(frame, FRAME_BYTES, 1);
            enc.setFragmentBytes_length_atIndex(frame, FRAME_BYTES, 0);
            for base in &s.plan.bases {
                enc.setVertexBytes_length_atIndex(NonNull::from(base).cast::<c_void>(), 16, 2);
                enc.drawIndexedPrimitives_indexCount_indexType_indexBuffer_indexBufferOffset_instanceCount(
                    MTLPrimitiveType::Triangle,
                    s.count,
                    MTLIndexType::UInt16,
                    &s.indices,
                    0,
                    s.plan.instances as usize,
                );
            }
        }
        enc.endEncoding();
        cb.commit();
        Ok(cb)
    }

    /// Renders scene frames for about `secs`, two in flight, pushing each frame's time in ms;
    /// `on_frame` after each. The scene is made from `plan` the first time.
    pub fn frames(
        &mut self,
        secs: f64,
        stop: &AtomicBool,
        plan: impl FnOnce() -> ScenePlan,
        times: &mut Vec<f64>,
        on_frame: &mut dyn FnMut(),
    ) -> Result<(), String> {
        if self.scene.is_none() {
            self.scene_setup(plan())?;
        }
        let until = Instant::now() + Duration::from_secs_f64(secs);
        let mut flying: VecDeque<Commands> = VecDeque::new();
        let mut last: Option<Instant> = None;
        let mut done = |cb: Commands, times: &mut Vec<f64>| -> Result<(), String> {
            finish(&cb)?;
            let now = Instant::now();
            if let Some(l) = last {
                times.push(now.duration_since(l).as_secs_f64() * 1000.0);
            }
            last = Some(now);
            on_frame();
            Ok(())
        };
        while Instant::now() < until && !stop.load(Ordering::Relaxed) {
            flying.push_back(self.draw()?);
            // Two frames in flight, as in games.
            while flying.len() > 2 {
                done(flying.pop_front().expect("one in flight"), times)?;
            }
        }
        while let Some(cb) = flying.pop_front() {
            done(cb, times)?;
        }
        Ok(())
    }
}

fn size(width: u64) -> MTLSize {
    MTLSize {
        width: width as usize,
        height: 1,
        depth: 1,
    }
}

fn encode_fma(e: &Compute, f: &Fma) {
    let p: [u32; 4] = [f.iters, 0.9999f32.to_bits(), 0.0001f32.to_bits(), 0];
    e.setComputePipelineState(&f.pipe);
    // SAFETY: a live buffer, and 16 bytes of constants Metal copies while encoding.
    unsafe {
        e.setBuffer_offset_atIndex(Some(&f.out), 0, 0);
        e.setBytes_length_atIndex(NonNull::from(&p).cast::<c_void>(), 16, 1);
    }
    e.dispatchThreadgroups_threadsPerThreadgroup(size(FMA_GROUPS), size(GROUP));
}

fn encode_copy(e: &Compute, c: &Copy) {
    e.setComputePipelineState(&c.pipe);
    // SAFETY: live buffers, bound for these dispatches.
    unsafe {
        e.setBuffer_offset_atIndex(Some(&c.src), 0, 0);
        e.setBuffer_offset_atIndex(Some(&c.dst), 0, 1);
    }
    for _ in 0..c.per_batch {
        e.dispatchThreadgroups_threadsPerThreadgroup(
            size(COPY_BYTES / 2 / 16 / GROUP),
            size(GROUP),
        );
    }
}
