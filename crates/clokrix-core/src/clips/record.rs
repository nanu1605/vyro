//! The recorder (3.6): the app's program started a second time for a game (see the module's
//! head). It films the game's window while it is in front, and only then, and writes a clip when
//! the shortcut is pressed or the app asks.

use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender, TryRecvError};
use std::time::{Duration, Instant};

use windows::core::w;
use windows::Win32::Foundation::{POINT, RECT};
use windows::Win32::Graphics::Gdi::{
    ClientToScreen, GetMonitorInfoW, MonitorFromWindow, MONITORINFOEXW, MONITOR_DEFAULTTONEAREST,
};
use windows::Win32::Media::Audio::{PlaySoundW, SND_ALIAS, SND_ASYNC, SND_NODEFAULT};
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
use windows::Win32::System::Performance::{QueryPerformanceCounter, QueryPerformanceFrequency};
use windows::Win32::System::SystemInformation::GetLocalTime;
use windows::Win32::System::Threading::{
    GetCurrentProcess, GetCurrentThread, ProcessPowerThrottling, SetProcessInformation,
    SetThreadPriority, PROCESS_POWER_THROTTLING_CURRENT_VERSION,
    PROCESS_POWER_THROTTLING_EXECUTION_SPEED, PROCESS_POWER_THROTTLING_STATE,
    THREAD_PRIORITY_ABOVE_NORMAL,
};
use windows::Win32::UI::HiDpi::{
    SetProcessDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    RegisterHotKey, HOT_KEY_MODIFIERS, MOD_ALT, MOD_CONTROL, MOD_NOREPEAT, MOD_SHIFT,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetClientRect, GetForegroundWindow, GetMessageW, GetWindowThreadProcessId, IsIconic, MSG,
    WM_HOTKEY,
};

use super::gpu::{Cut, Eye, Gpu, Maker};
use super::ring::{Clock, Picture, Ring, Sound, SECOND};
use super::sound::{aac, Ears};
use super::{boxed, crop, mp4, new_path, place, shortcut, Event, Job, Order, Settings, Shortcut};
use crate::gaming::foreground::Rect;
use crate::screen::capture::{monitors, Capture};
use crate::screen::encode::{Encoded, Encoder};
use crate::screen::frames;
use crate::screen::producer::CaptureError;

/// A keyframe this often: a clip begins at one.
const KEY_EVERY: i64 = 2 * SECOND;
/// The processor's encoder is held to this, whatever was chosen.
const CPU_HEIGHT: u32 = 720;
const CPU_FPS: u32 = 30;
/// A graphics card's encoder that gives nothing for this long has stopped.
const SILENT_FOR: i64 = 5 * SECOND;
/// How often a display that cannot be read just now is tried again (an administrator prompt, a
/// change of mode), and how many times in a row another failure is.
const AGAIN: Duration = Duration::from_millis(400);
const TRIES: u32 = 8;

/// Windows' high-resolution clock, in 100 ns: what Core Audio stamps its sound with too.
fn now() -> i64 {
    let (mut t, mut f) = (0i64, 0i64);
    // SAFETY: plain calls with valid out pointers; both always succeed since Windows XP.
    unsafe {
        let _ = QueryPerformanceCounter(&mut t);
        let _ = QueryPerformanceFrequency(&mut f);
    }
    (i128::from(t) * i128::from(SECOND) / i128::from(f.max(1))) as i64
}

/// The game in front: where the inside of its window is, and its display.
#[derive(Debug, Clone, PartialEq, Eq)]
struct Front {
    window: Rect,
    display: Rect,
    /// The display's name ("\\.\DISPLAY1").
    name: String,
}

impl Front {
    fn cut(&self, picture: (u32, u32), clip: (u32, u32)) -> Option<Cut> {
        let from = crop(self.window, self.display, picture)?;
        Some(Cut {
            from,
            to: place(from.2, from.3, clip),
        })
    }
}

/// The game's window, when it is the one in front.
fn front(pid: u32) -> Option<Front> {
    let mut info = MONITORINFOEXW::default();
    info.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
    // SAFETY: plain queries on the foreground window; every out pointer is a local.
    let (r, from, to) = unsafe {
        let hwnd = GetForegroundWindow();
        let mut owner = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&raw mut owner));
        if hwnd.is_invalid() || owner != pid || IsIconic(hwnd).as_bool() {
            return None;
        }
        let mut r = RECT::default();
        GetClientRect(hwnd, &mut r).ok()?;
        let mut from = POINT::default();
        let mut to = POINT {
            x: r.right,
            y: r.bottom,
        };
        if !ClientToScreen(hwnd, &mut from).as_bool() || !ClientToScreen(hwnd, &mut to).as_bool() {
            return None;
        }
        let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
        if !GetMonitorInfoW(monitor, (&raw mut info).cast()).as_bool() {
            return None;
        }
        (info.monitorInfo.rcMonitor, from, to)
    };
    let len = info.szDevice.iter().position(|c| *c == 0);
    Some(Front {
        window: Rect {
            left: from.x,
            top: from.y,
            right: to.x,
            bottom: to.y,
        },
        display: Rect {
            left: r.left,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
        },
        name: String::from_utf16_lossy(&info.szDevice[..len.unwrap_or(info.szDevice.len())]),
    })
}

/// Says a line to the app.
fn say(e: &Event) {
    if let Ok(line) = serde_json::to_string(e) {
        let mut out = std::io::stdout().lock();
        // An app that is gone hears nothing; its input closing ends this.
        let _ = writeln!(out, "{line}").and_then(|()| out.flush());
    }
}

/// The log's lines go to the app, which keeps them with its own.
struct Tell;

impl log::Log for Tell {
    fn enabled(&self, m: &log::Metadata) -> bool {
        m.level() <= log::Level::Info
    }
    fn log(&self, r: &log::Record) {
        if self.enabled(r.metadata()) {
            say(&Event::Log {
                warn: r.level() <= log::Level::Warn,
                text: r.args().to_string(),
            });
        }
    }
    fn flush(&self) {}
}

/// How far the graphics card is used: each next one asks less of it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Means {
    /// It does everything.
    Card,
    /// It makes the picture small, and the processor encodes it.
    Halves,
    /// Nothing.
    Cpu,
}

impl Means {
    fn less(self) -> Option<Self> {
        match self {
            Self::Card => Some(Self::Halves),
            Self::Halves => Some(Self::Cpu),
            Self::Cpu => None,
        }
    }
}

/// A way to film: through the graphics card, or with the processor alone.
enum Way {
    Card(Box<Gpu>),
    Cpu(Box<Cpu>),
}

/// The processor's way: the picture brought into memory and encoded by Windows' own encoder.
struct Cpu {
    capture: Capture,
    encoder: Encoder,
    /// The last picture as the encoder takes it, for a screen that did not change.
    last: Option<Vec<u8>>,
}

impl Cpu {
    fn film(
        &mut self,
        front: &Front,
        size: (u32, u32),
        at: i64,
        key: bool,
        out: &mut Vec<Encoded>,
    ) -> Result<(), CaptureError> {
        if let Some(p) = self.capture.next(0)? {
            if let Some(Cut { from, to }) = front.cut((p.width, p.height), size) {
                let pitch = p.width as usize * 4;
                let first = from.1 as usize * pitch + from.0 as usize * 4;
                let part = p.bgra.get(first..).unwrap_or_default();
                let nv12 = frames::bgra_to_nv12(part, from.2, from.3, pitch, to.2, to.3);
                self.last = Some(boxed(nv12, to, size));
            }
        }
        if let Some(nv12) = &self.last {
            out.extend(
                self.encoder
                    .encode(nv12, at, key)
                    .map_err(CaptureError::Other)?,
            );
        }
        Ok(())
    }
}

/// What a clip is made of, handed to the thread that writes it.
struct Take {
    pictures: Vec<Picture>,
    pcm: Option<Vec<[i16; 2]>>,
    size: (u32, u32),
    fps: u32,
    bt709: bool,
}

impl Take {
    /// Writes it to `path`, by way of a file beside it so half a clip is never found there;
    /// returns its length in seconds.
    fn write(&self, path: &Path) -> Result<f64, String> {
        let e = |e: std::io::Error| match e.kind() {
            // Controlled folder access refuses a program it does not know either way.
            std::io::ErrorKind::PermissionDenied | std::io::ErrorKind::NotFound => format!(
                "Windows would not let Clokrix write to your Videos folder. Controlled folder \
                 access, in Windows Security, may be blocking it ({e})"
            ),
            _ => format!("{}: {e}", path.display()),
        };
        // A clip whose sound cannot be encoded is kept without it.
        let audio = self.pcm.as_deref().and_then(|p| {
            aac(p)
                .inspect_err(|e| log::warn!("clips: saved without sound: {e}"))
                .ok()
        });
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(e)?;
        }
        let part = path.with_extension("mp4.part");
        let written = (|| {
            let mut f = BufWriter::new(File::create(&part)?);
            let video = mp4::Video {
                width: self.size.0,
                height: self.size.1,
                fps: self.fps,
                pictures: &self.pictures,
                bt709: self.bt709,
            };
            mp4::write(&mut f, &video, audio.as_ref())?;
            f.into_inner()
                .map_err(std::io::IntoInnerError::into_error)?
                .sync_all()?;
            std::fs::rename(&part, path)
        })();
        if written.is_err() {
            let _ = std::fs::remove_file(&part);
        }
        written.map_err(e)?;
        let at = |p: &Picture| p.at;
        let from = self.pictures.iter().map(at).min().unwrap_or(0);
        let to = self.pictures.iter().map(at).max().unwrap_or(0);
        Ok((to - from) as f64 / SECOND as f64)
    }
}

/// The PC's own time, as a clip's name has it.
fn stamp() -> String {
    // SAFETY: a plain call.
    let t = unsafe { GetLocalTime() };
    format!(
        "{:04}-{:02}-{:02} {:02}-{:02}-{:02}",
        t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond
    )
}

/// Windows' own sound for something that worked, or did not: a full-screen game hides every
/// message.
fn chime(good: bool) {
    let name = if good {
        w!("SystemAsterisk")
    } else {
        w!("SystemHand")
    };
    // SAFETY: a plain call with a sound's name.
    let _ = unsafe { PlaySoundW(name, None, SND_ALIAS | SND_ASYNC | SND_NODEFAULT) };
}

/// Writes each clip in turn and says so.
fn writer(takes: Receiver<Take>, folder: &Path, game: &str) {
    for t in takes {
        let path = new_path(folder, game, &stamp());
        let r = t.write(&path);
        chime(r.is_ok());
        say(&match r {
            Ok(secs) => Event::Saved {
                file: path
                    .file_name()
                    .map(|f| f.to_string_lossy().into_owned())
                    .unwrap_or_default(),
                secs,
            },
            Err(why) => Event::NotSaved { why },
        });
    }
}

struct Recorder {
    settings: Settings,
    pid: u32,
    orders: Receiver<Order>,
    takes: Sender<Take>,
    clock: Clock,
    ring: Ring,
    sound: Sound,
    ears: Option<Ears>,
    /// When the sound was last tried for.
    tried: Option<Instant>,
    way: Option<Way>,
    /// The display it films, the clip's size and its pictures a second.
    display: String,
    size: (u32, u32),
    fps: u32,
    /// What it films this game with: what did not work is not tried again.
    means: Means,
    /// When the last keyframe was asked for, and when a picture last came out.
    keyed: Option<i64>,
    came: i64,
    /// Until the card's picture is known to be more than black.
    look_at: Option<i64>,
    blind: u32,
    said: Option<Event>,
}

/// How many pictures' time fits `fps`.
fn frame(fps: u32) -> i64 {
    SECOND / i64::from(fps.max(1))
}

/// The clip's size for a window this large.
fn clip_size(window: (u32, u32), height: u32) -> (u32, u32) {
    frames::fit(window.0, window.1, (height * 32 / 9).min(4096), height)
}

impl Recorder {
    fn new(job: &Job, orders: Receiver<Order>, takes: Sender<Take>) -> Self {
        let s = job.settings.clone();
        Self {
            pid: job.pid,
            orders,
            takes,
            clock: Clock::default(),
            ring: Ring::new(s.secs),
            // As long as the pictures can be, back to their keyframe.
            sound: Sound::new(s.secs + 4),
            ears: None,
            tried: None,
            way: None,
            display: String::new(),
            size: (0, 0),
            fps: s.fps,
            means: Means::Card,
            keyed: None,
            came: 0,
            look_at: Some(0),
            blind: 0,
            said: None,
            settings: s,
        }
    }

    /// Says how it goes, when that changed.
    fn tell(&mut self, e: Event) {
        if self.said.as_ref() != Some(&e) {
            say(&e);
            self.said = Some(e);
        }
    }

    fn recording(&self) -> Event {
        Event::Recording {
            width: self.size.0,
            height: self.size.1,
            fps: self.fps,
            encoder: match &self.way {
                Some(Way::Card(g)) => g.encoder().map(str::to_owned),
                _ => None,
            },
        }
    }

    /// Films until it is told to stop; an error is one it cannot go on from.
    fn run(&mut self) -> Result<(), String> {
        let mut next = now();
        let mut failed = 0u32;
        loop {
            match self.orders.try_recv() {
                Ok(Order::Save) => self.save(),
                Ok(Order::Stop) | Err(TryRecvError::Disconnected) => return Ok(()),
                Err(TryRecvError::Empty) => {}
            }
            let t = now();
            let Some(f) = front(self.pid) else {
                self.clock.hold(t);
                self.listen(t);
                self.tell(Event::Away);
                match self.orders.recv_timeout(Duration::from_millis(100)) {
                    Ok(Order::Save) => self.save(),
                    Ok(Order::Stop) | Err(RecvTimeoutError::Disconnected) => return Ok(()),
                    Err(RecvTimeoutError::Timeout) => {}
                }
                next = now();
                continue;
            };
            match self.film(&f, t) {
                Ok(()) => {
                    failed = 0;
                    let e = self.recording();
                    self.tell(e);
                }
                // Read again in a moment: nothing is wrong with the PC.
                Err(CaptureError::Lost | CaptureError::Secure | CaptureError::Busy) => {
                    self.clock.hold(t);
                    std::thread::sleep(AGAIN);
                    self.reopen();
                }
                Err(CaptureError::Other(why)) => {
                    self.clock.hold(t);
                    self.way = None;
                    if let Some(less) = self.means.less() {
                        log::warn!("clips: {why}; the processor takes over ({less:?})");
                        self.means = less;
                        continue;
                    }
                    failed += 1;
                    if failed >= TRIES {
                        return Err(why);
                    }
                    log::warn!("clips: {why}");
                    std::thread::sleep(AGAIN);
                }
            }
            self.listen(now());
            next += frame(self.fps);
            let left = next - now();
            if left > 0 {
                std::thread::sleep(Duration::from_nanos(left as u64 * 100));
            } else if left < -4 * frame(self.fps) {
                // Far behind: those pictures are missed, not caught up with.
                next = now();
            }
        }
    }

    /// The display can be read again, or will be tried again.
    fn reopen(&mut self) {
        let r = match &mut self.way {
            Some(Way::Card(g)) => g.eye.reopen(),
            Some(Way::Cpu(c)) => c.capture.reopen(),
            None => return,
        };
        match r {
            Ok(()) | Err(CaptureError::Lost | CaptureError::Secure | CaptureError::Busy) => {}
            // The next look opens everything anew.
            Err(CaptureError::Other(e)) => {
                log::warn!("clips: {e}");
                self.way = None;
            }
        }
    }

    /// Opens the way to film `front`: a new game, another display, or the other way.
    fn open(&mut self, front: &Front) -> Result<(), CaptureError> {
        self.way = None;
        self.display.clone_from(&front.name);
        // Another encoder's pictures cannot follow those of the last in one clip.
        self.ring.clear();
        self.sound.clear();
        self.keyed = None;
        (self.look_at, self.blind) = (Some(0), 0);
        let lost = |what: &str| CaptureError::Other(what.to_owned());
        // What the processor encodes is held to what it manages beside a game.
        let light = self.means != Means::Card;
        let height = if light {
            self.settings.height.min(CPU_HEIGHT)
        } else {
            self.settings.height
        };
        self.fps = if light {
            self.settings.fps.min(CPU_FPS)
        } else {
            self.settings.fps
        };
        if self.means != Means::Cpu {
            let mut eye = Eye::open(&front.name)?;
            // The first picture is there at once, or as soon as the game draws.
            for _ in 0..50 {
                if eye.look()? {
                    break;
                }
                std::thread::sleep(Duration::from_millis(10));
            }
            let cut = front.cut(eye.size, (2, 2)).ok_or(CaptureError::Lost)?;
            self.size = clip_size((cut.from.2, cut.from.3), height);
            let bitrate = Settings::bitrate(self.size.0, self.size.1, self.fps);
            let make = if light { Maker::halves } else { Maker::card };
            let g = make(&eye, self.size, self.fps, bitrate)
                .and_then(|maker| Gpu::open(eye, maker, self.size, self.fps))
                .map_err(CaptureError::Other)?;
            self.way = Some(Way::Card(Box::new(g)));
        } else {
            let m = monitors()
                .into_iter()
                .find(|m| m.name == front.name)
                .ok_or_else(|| lost("no such display"))?;
            let whole = (m.rect.width as u32, m.rect.height as u32);
            let cut = front.cut(whole, (2, 2)).ok_or(CaptureError::Lost)?;
            self.size = clip_size((cut.from.2, cut.from.3), height);
            let bitrate = Settings::bitrate(self.size.0, self.size.1, self.fps);
            self.way = Some(Way::Cpu(Box::new(Cpu {
                capture: Capture::open(m.index)?,
                encoder: Encoder::new(self.size.0, self.size.1, self.fps, bitrate)
                    .map_err(CaptureError::Other)?,
                last: None,
            })));
        }
        if let Event::Recording { encoder, .. } = self.recording() {
            log::info!(
                "clips: {}x{} at {} with {}",
                self.size.0,
                self.size.1,
                self.fps,
                match (&encoder, self.means) {
                    (Some(name), _) => name,
                    (None, Means::Cpu) => "the processor",
                    (None, _) => "the processor, after the graphics card",
                }
            );
        }
        Ok(())
    }

    /// One picture of the game, now.
    fn film(&mut self, front: &Front, t: i64) -> Result<(), CaptureError> {
        if self.way.is_none() || self.display != front.name {
            self.clock.hold(t);
            self.open(front)?;
        }
        let t = now();
        self.clock.run(t);
        let Some(at) = self.clock.at(t) else {
            return Ok(());
        };
        let key = self.keyed.is_none_or(|k| at - k >= KEY_EVERY);
        let mut out = Vec::new();
        let given = match self.way.as_mut() {
            None => return Ok(()),
            Some(Way::Cpu(c)) => {
                c.film(front, self.size, at, key, &mut out)?;
                c.last.is_some()
            }
            Some(Way::Card(g)) => {
                g.eye.look()?;
                if self.look_at.is_some_and(|l| at >= l) && g.eye.picture.is_some() {
                    match g.eye.blind() {
                        Some(false) => self.look_at = None,
                        seen => {
                            self.look_at = Some(at + SECOND);
                            self.blind += u32::from(seen == Some(true));
                            if self.blind >= 3 {
                                return Err(CaptureError::Other(
                                    "Desktop Duplication gives a black picture here".into(),
                                ));
                            }
                        }
                    }
                }
                match front.cut(g.eye.size, self.size) {
                    Some(cut) => g
                        .film(cut, at, key, &mut out)
                        .map_err(CaptureError::Other)?,
                    None => false,
                }
            }
        };
        if self.keyed.is_none() {
            self.came = at;
        }
        if key && given {
            self.keyed = Some(at);
        }
        if !out.is_empty() {
            self.came = at;
        } else if at - self.came > SILENT_FOR {
            return Err(CaptureError::Other("the encoder gives nothing".into()));
        }
        for e in out {
            self.ring.push(Picture {
                key: frames::is_keyframe(&e.data),
                at: e.time_100ns,
                data: e.data.into(),
            });
        }
        Ok(())
    }

    /// Takes in what the PC played.
    fn listen(&mut self, t: i64) {
        if !self.settings.sound {
            return;
        }
        if self.ears.as_mut().is_some_and(Ears::moved) {
            self.ears = None;
            self.tried = None;
        }
        if self.ears.is_none()
            && self
                .tried
                .is_none_or(|t| t.elapsed() > Duration::from_secs(5))
        {
            self.tried = Some(Instant::now());
            match Ears::open() {
                Ok(e) => self.ears = Some(e),
                Err(e) => log::warn!("clips: {e}"),
            }
        }
        if let Some(ears) = &mut self.ears {
            if let Err(e) = ears.listen(&self.clock, t, &mut self.sound) {
                log::warn!("clips: {e}");
                self.ears = None;
                self.tried = None;
            }
        }
        // Windows gives nothing while nothing plays.
        if let Some(at) = self.clock.at(t) {
            self.sound.quiet_until(at - SECOND / 2);
        }
    }

    fn save(&mut self) {
        let Some(pictures) = self.ring.last(self.settings.secs) else {
            chime(false);
            say(&Event::NotSaved {
                why: "nothing has been recorded yet".into(),
            });
            return;
        };
        let at = |p: &Picture| p.at;
        let from = pictures.iter().map(at).min().unwrap_or(0);
        let to = pictures.iter().map(at).max().unwrap_or(0) + frame(self.fps);
        let take = Take {
            pcm: self.settings.sound.then(|| self.sound.between(from, to)),
            pictures,
            size: self.size,
            fps: self.fps,
            bt709: matches!(self.way, Some(Way::Card(_))),
        };
        let _ = self.takes.send(take);
    }
}

/// Waits for the shortcut on a thread of its own. It is Windows' own for the whole PC while the
/// game runs, and given back when this program ends.
fn keys(k: Shortcut, orders: Sender<Order>) {
    let _ = std::thread::Builder::new()
        .name("clokrix-clip-key".into())
        .spawn(move || {
            let mut mods = MOD_NOREPEAT;
            for (on, m) in [
                (k.ctrl, MOD_CONTROL),
                (k.alt, MOD_ALT),
                (k.shift, MOD_SHIFT),
            ] {
                if on {
                    mods = HOT_KEY_MODIFIERS(mods.0 | m.0);
                }
            }
            // SAFETY: a shortcut for this thread, whose messages are read below.
            unsafe {
                if let Err(e) = RegisterHotKey(None, 1, mods, k.code) {
                    log::warn!("clips: the shortcut: {e}");
                    say(&Event::KeyTaken);
                    return;
                }
                let mut m = MSG::default();
                while GetMessageW(&mut m, None, 0, 0).0 > 0 {
                    if m.message == WM_HOTKEY && orders.send(Order::Save).is_err() {
                        return;
                    }
                }
            }
        });
}

/// The whole life of the recorder's process: its job on the first line it reads, then an order a
/// line, until it is told to stop or its input closes.
pub fn main() {
    std::panic::set_hook(Box::new(|p| {
        say(&Event::Failed {
            why: format!("a mistake in Clokrix: {p}"),
        });
    }));
    let mut line = String::new();
    let job = std::io::stdin()
        .read_line(&mut line)
        .ok()
        .and_then(|_| serde_json::from_str::<Job>(&line).ok());
    let Some(job) = job else {
        say(&Event::Failed {
            why: "no game to record".into(),
        });
        return;
    };
    if log::set_logger(&Tell).is_ok() {
        log::set_max_level(log::LevelFilter::Info);
    }
    // SAFETY: plain calls about this process and thread. Real pixels, not scaled ones; and
    // Windows is not to slow a program without a window.
    unsafe {
        let _ = SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let state = PROCESS_POWER_THROTTLING_STATE {
            Version: PROCESS_POWER_THROTTLING_CURRENT_VERSION,
            ControlMask: PROCESS_POWER_THROTTLING_EXECUTION_SPEED,
            StateMask: 0,
        };
        let _ = SetProcessInformation(
            GetCurrentProcess(),
            ProcessPowerThrottling,
            (&raw const state).cast(),
            std::mem::size_of_val(&state) as u32,
        );
        let _ = SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_ABOVE_NORMAL);
    }
    let (tx, orders) = mpsc::channel();
    let from_app = tx.clone();
    let _ = std::thread::Builder::new()
        .name("clokrix-clip-orders".into())
        .spawn(move || {
            for l in std::io::stdin().lines().map_while(Result::ok) {
                if let Ok(o) = serde_json::from_str::<Order>(&l) {
                    let _ = from_app.send(o);
                }
            }
            let _ = from_app.send(Order::Stop);
        });
    if let Some(k) = shortcut(&job.settings.key) {
        keys(k, tx);
    }
    let (takes, rx) = mpsc::channel();
    let (folder, game): (PathBuf, String) = (job.folder.clone(), job.game.clone());
    let writing = std::thread::Builder::new()
        .name("clokrix-clip-writer".into())
        .spawn(move || writer(rx, &folder, &game));
    let mut r = Recorder::new(&job, orders, takes);
    if let Err(why) = r.run() {
        say(&Event::Failed { why });
    }
    // A clip still being written is finished first.
    drop(r);
    if let Ok(w) = writing {
        let _ = w.join();
    }
}

/// Named for CI, whose Windows job prints what the tests called `screen::` find.
#[cfg(test)]
mod screen {
    use std::process::{Command, Stdio};

    use super::*;
    use crate::live::dll::Library;
    use crate::screen::encode::{mf, Mf};
    use windows::core::{HRESULT, HSTRING, PCWSTR};
    use windows::Win32::Foundation::{COLORREF, HWND};
    use windows::Win32::Graphics::Gdi::{
        CreateSolidBrush, DeleteObject, FillRect, GdiFlush, GetDC, ReleaseDC,
    };
    use windows::Win32::Media::MediaFoundation::{
        IMFSourceReader, MFSTARTUP_LITE, MF_MT_FRAME_SIZE, MF_SOURCE_READERF_ENDOFSTREAM,
        MF_VERSION,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP,
        VIRTUAL_KEY, VK_F8, VK_MENU,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DestroyWindow, DispatchMessageW, PeekMessageW, SetForegroundWindow,
        PM_REMOVE, WINDOW_STYLE, WS_EX_TOPMOST, WS_POPUP, WS_VISIBLE,
    };

    /// What Windows' own reader finds in a clip: its size, its pictures and its sound's packets,
    /// and the time of the last picture.
    fn read_back(path: &Path) -> ((u32, u32), u32, u32, i64) {
        type Make = unsafe extern "system" fn(
            PCWSTR,
            *mut std::ffi::c_void,
            *mut *mut std::ffi::c_void,
        ) -> HRESULT;
        let mf = mf().unwrap();
        let lib = Library::system32("mfreadwrite.dll").unwrap();
        // SAFETY: the export's documented signature; plain Media Foundation calls after it.
        unsafe {
            let make: Make = lib.get(c"MFCreateSourceReaderFromURL").unwrap();
            (mf.startup)(MF_VERSION, MFSTARTUP_LITE).ok().unwrap();
            let url = HSTRING::from(path.as_os_str());
            let r: IMFSourceReader =
                Mf::make(|p| make(PCWSTR(url.as_ptr()), std::ptr::null_mut(), p))
                    .expect("Windows opens the clip");
            let mut size = (0, 0);
            let (mut counts, mut last) = ([0u32; 2], 0i64);
            for stream in 0..2u32 {
                let Ok(t) = r.GetCurrentMediaType(stream) else {
                    continue;
                };
                r.SetStreamSelection(stream, true).unwrap();
                let video = t.GetUINT64(&MF_MT_FRAME_SIZE).ok();
                if let Some(s) = video {
                    size = ((s >> 32) as u32, s as u32);
                }
                loop {
                    let (mut flags, mut at, mut sample) = (0u32, 0i64, None);
                    r.ReadSample(
                        stream,
                        0,
                        None,
                        Some(&mut flags),
                        Some(&mut at),
                        Some(&mut sample),
                    )
                    .expect("Windows reads the clip");
                    if sample.is_some() {
                        counts[usize::from(video.is_none())] += 1;
                        if video.is_some() {
                            last = last.max(at);
                        }
                    }
                    if flags & MF_SOURCE_READERF_ENDOFSTREAM.0 as u32 != 0 {
                        break;
                    }
                }
            }
            (size, counts[0], counts[1], last)
        }
    }

    /// Four seconds of the test pattern with a tone, constructed: the last two are saved, and
    /// Windows' own reader finds the pictures and the sound in the file.
    #[test]
    fn the_last_seconds_become_a_video_windows_reads() {
        let (w, h, fps) = (640, 360, 30);
        let mut enc = Encoder::new(w, h, fps, 3_000_000).expect("the H.264 encoder");
        let mut ring = Ring::new(2);
        let mut sound = Sound::new(6);
        for n in 0..120u32 {
            let at = i64::from(n) * frame(fps);
            let bgra = frames::test_pattern(w, h, n);
            let nv12 = frames::bgra_to_nv12(&bgra, w, h, w as usize * 4, w, h);
            for e in enc.encode(&nv12, at, n % 30 == 0).unwrap() {
                ring.push(Picture {
                    key: frames::is_keyframe(&e.data),
                    at: e.time_100ns,
                    data: e.data.into(),
                });
            }
            let tone: Vec<[i16; 2]> = (0..1600)
                .map(|i| {
                    let t = f64::from(n * 1600 + i) / 48_000.0;
                    [(f64::sin(t * 440.0 * std::f64::consts::TAU) * 8000.0) as i16; 2]
                })
                .collect();
            sound.put(at, &tone);
        }
        let pictures = ring.last(2).expect("two seconds of pictures");
        let kept = pictures.len() as u32;
        assert!((60..=91).contains(&kept), "{kept} pictures");
        let (from, to) = (pictures[0].at, pictures.last().unwrap().at + frame(fps));
        let pcm = sound.between(from, to);
        let dir = tempfile::tempdir().unwrap();
        let path = new_path(&dir.path().join("Clokrix"), "A constructed game", &stamp());
        let take = Take {
            pictures,
            pcm: Some(pcm),
            size: (w, h),
            fps,
            bt709: false,
        };
        let secs = take.write(&path).expect("the clip");
        let clips = super::super::list(path.parent().unwrap());
        assert_eq!(
            clips.len(),
            1,
            "one clip, and nothing half written beside it"
        );
        assert_eq!(clips[0].game, "A constructed game");
        let said = clips[0].secs.expect("its length");
        assert!((said - secs).abs() < 0.1, "{said} and {secs}");
        let (size, seen, heard, last) = read_back(&path);
        eprintln!(
            "screen: clips: {} bytes, {said} s; Windows read {seen} pictures of {}x{}, the last at {} ms, \
             and {heard} packets of sound",
            clips[0].bytes,
            size.0,
            size.1,
            last / 10_000
        );
        assert_eq!((size, seen), ((w, h), kept));
        assert!(heard > 0, "it has sound");
        assert!(
            (last - (to - from - frame(fps))).abs() < SECOND / 100,
            "{last}"
        );
        eprintln!(
            "screen: clips: thumbnail {:?} bytes",
            super::super::win::thumb(&path).map(|t| t.len())
        );
    }

    /// The display itself, where the test runs on a desktop: on the graphics card where it brings
    /// an encoder, else with the processor. CI's runner has no such card, and says what it has.
    #[test]
    fn films_the_first_display_where_there_is_one() {
        let Some(m) = monitors().into_iter().next() else {
            eprintln!("screen: clips: no display");
            return;
        };
        let r = Rect {
            left: m.rect.left,
            top: m.rect.top,
            right: m.rect.left + m.rect.width,
            bottom: m.rect.top + m.rect.height,
        };
        let f = Front {
            window: r,
            display: r,
            name: m.name,
        };
        let job = Job {
            pid: 0,
            game: String::new(),
            folder: PathBuf::new(),
            settings: Settings {
                on: true,
                ..Settings::default()
            },
        };
        let (_tx, orders) = mpsc::channel();
        let (takes, _rx) = mpsc::channel();
        let mut rec = Recorder::new(&job, orders, takes);
        let until = Instant::now() + Duration::from_secs(6);
        let (mut good, mut why) = (0, String::new());
        while Instant::now() < until && good < 60 {
            match rec.film(&f, now()) {
                Ok(()) => good += 1,
                Err(e) => {
                    let e = e.to_string();
                    if e != why {
                        eprintln!("screen: clips: {e}");
                        why = e;
                    }
                    rec.way = None;
                    rec.means = rec.means.less().unwrap_or(Means::Cpu);
                    std::thread::sleep(Duration::from_millis(200));
                }
            }
            rec.listen(now());
            std::thread::sleep(Duration::from_millis(15));
        }
        eprintln!(
            "screen: clips: filmed {good} pictures, {:?}, {} bytes kept, sound {}",
            rec.recording(),
            rec.ring.bytes(),
            if rec.ears.is_some() { "open" } else { "none" }
        );
        if good == 60 {
            assert!(rec.ring.bytes() > 0, "filmed, and nothing came out");
        }
    }

    /// The recorder's own process, for the test below: this test's program started again with this
    /// test alone. Its input is the app's end of the line.
    #[test]
    #[ignore = "the recorder itself, started by the test below"]
    fn the_recorder_itself() {
        main();
    }

    /// A key pressed and let go, as from a keyboard.
    fn press(keys: &[VIRTUAL_KEY]) {
        let key = |k: &VIRTUAL_KEY, flags: KEYBD_EVENT_FLAGS| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: *k,
                    dwFlags: flags,
                    ..Default::default()
                },
            },
        };
        let down = keys.iter().map(|k| key(k, KEYBD_EVENT_FLAGS(0)));
        let up = keys.iter().rev().map(|k| key(k, KEYEVENTF_KEYUP));
        let all: Vec<INPUT> = down.chain(up).collect();
        // SAFETY: a plain call with whole events.
        unsafe { SendInput(&all, std::mem::size_of::<INPUT>() as i32) };
    }

    /// Small enough for any display a test may run on.
    const WINDOW: (u32, u32) = (640, 480);

    /// A window of this program's that changes colour, as a game would, until `stop` hears of it.
    fn window(stop: Receiver<()>) -> Option<()> {
        // SAFETY: a window of a system class, used and destroyed on this thread.
        unsafe {
            let hwnd: HWND = CreateWindowExW(
                WS_EX_TOPMOST,
                w!("STATIC"),
                w!("A constructed game"),
                WINDOW_STYLE(WS_POPUP.0 | WS_VISIBLE.0),
                100,
                80,
                WINDOW.0 as i32,
                WINDOW.1 as i32,
                None,
                None,
                None,
                None,
            )
            .ok()?;
            // Windows lets the program that had the last key press come to the front.
            press(&[VK_MENU]);
            let _ = SetForegroundWindow(hwnd);
            let mut n = 0u32;
            while matches!(stop.try_recv(), Err(TryRecvError::Empty)) {
                let mut m = MSG::default();
                while PeekMessageW(&mut m, None, 0, 0, PM_REMOVE).as_bool() {
                    DispatchMessageW(&m);
                }
                let dc = GetDC(Some(hwnd));
                let brush = CreateSolidBrush(COLORREF(0x0040_2000 + (n * 3) % 200));
                let r = RECT {
                    left: 0,
                    top: 0,
                    right: WINDOW.0 as i32,
                    bottom: WINDOW.1 as i32,
                };
                FillRect(dc, &r, brush);
                let _ = GdiFlush();
                let _ = DeleteObject(brush.into());
                ReleaseDC(Some(hwnd), dc);
                n += 1;
                std::thread::sleep(Duration::from_millis(16));
            }
            let _ = DestroyWindow(hwnd);
        }
        Some(())
    }

    /// The whole of it, as the app does it: the recorder started as a process for a window in
    /// front, the shortcut pressed, the app's own order, the window gone, and the end.
    #[test]
    fn a_window_in_front_is_recorded_from_the_key_to_the_file() {
        let (close, closed) = mpsc::channel();
        let game = std::thread::spawn(move || window(closed));
        let me = std::process::id();
        let until = Instant::now() + Duration::from_secs(5);
        while front(me).is_none() && Instant::now() < until {
            std::thread::sleep(Duration::from_millis(50));
        }
        let Some(f) = front(me) else {
            eprintln!("screen: clips: no window comes to the front here");
            let _ = close.send(());
            let _ = game.join();
            return;
        };
        let dir = tempfile::tempdir().unwrap();
        let job = Job {
            pid: me,
            game: "A constructed game".into(),
            folder: dir.path().join("Clokrix"),
            settings: Settings {
                on: true,
                secs: 15,
                ..Settings::default()
            },
        };
        let mut child = Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "clips::record::screen::the_recorder_itself"])
            .args(["--ignored", "--nocapture"])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .unwrap();
        let mut input = child.stdin.take().unwrap();
        writeln!(input, "{}", serde_json::to_string(&job).unwrap()).unwrap();
        let out = std::io::BufReader::new(child.stdout.take().unwrap());
        let (tx, events) = mpsc::channel();
        std::thread::spawn(move || {
            // The test program's own lines are not events.
            for l in std::io::BufRead::lines(out).map_while(Result::ok) {
                if let Ok(e) = serde_json::from_str::<Event>(&l) {
                    let _ = tx.send(e);
                }
            }
        });
        // The next event of a kind, telling of the ones before it.
        let next = |what: &str, is: fn(&Event) -> bool| {
            let until = Instant::now() + Duration::from_secs(20);
            loop {
                let left = until.saturating_duration_since(Instant::now());
                match events.recv_timeout(left) {
                    Ok(e) if is(&e) => return e,
                    Ok(Event::Log { text, .. }) => eprintln!("screen: {text}"),
                    Ok(e) => eprintln!("screen: clips: {e:?}, waiting for {what}"),
                    Err(e) => panic!("no {what}: {e}"),
                }
            }
        };
        let began = next("recording", |e| matches!(e, Event::Recording { .. }));
        eprintln!("screen: clips: {began:?} of {f:?}");
        std::thread::sleep(Duration::from_secs(4));
        press(&[VK_MENU, VK_F8]);
        let mut files = Vec::new();
        for how in ["the key", "the app"] {
            if how == "the app" {
                writeln!(input, "\"save\"").unwrap();
            }
            let Event::Saved { file, secs } = next("a clip", |e| {
                matches!(e, Event::Saved { .. } | Event::NotSaved { .. })
            }) else {
                panic!("not saved with {how}");
            };
            let path = super::super::find(&job.folder, &file).expect("the clip it names");
            let (size, seen, heard, last) = read_back(&path);
            eprintln!(
                "screen: clips: saved with {how}: {secs:.1} s of {}x{}, {seen} pictures, the last \
                 at {} ms, {heard} packets of sound",
                size.0,
                size.1,
                last / 10_000
            );
            assert_eq!(size, WINDOW, "only the window");
            assert!(secs > 2.0 && seen >= 20, "{seen} pictures in {secs} s");
            files.push(file);
        }
        assert_ne!(files[0], files[1], "one clip never takes another's place");
        // The game goes: nothing more is recorded, and what there is can still be saved.
        close.send(()).unwrap();
        assert_eq!(game.join().unwrap(), Some(()));
        next("away", |e| matches!(e, Event::Away));
        writeln!(input, "\"save\"").unwrap();
        next("a clip", |e| matches!(e, Event::Saved { .. }));
        // The app is gone: its end of the line closes, and the recorder ends by itself.
        drop(input);
        let until = Instant::now() + Duration::from_secs(10);
        while matches!(child.try_wait(), Ok(None)) {
            assert!(
                Instant::now() < until,
                "the recorder went on without the app"
            );
            std::thread::sleep(Duration::from_millis(50));
        }
        let left: Vec<_> = std::fs::read_dir(&job.folder)
            .unwrap()
            .flatten()
            .map(|e| e.file_name())
            .collect();
        assert_eq!(
            left.len(),
            3,
            "three clips and nothing half written: {left:?}"
        );
    }

    #[test]
    fn a_window_of_another_program_is_not_the_game() {
        assert_eq!(front(0), None);
        assert_eq!(clip_size((2560, 1440), 1080), (1920, 1080));
        assert_eq!(clip_size((3440, 1440), 1080), (2580, 1080));
        assert_eq!(
            clip_size((1280, 720), 1440),
            (1280, 720),
            "never made larger"
        );
        assert!(now() > 0 && stamp().len() == 19);
    }
}
