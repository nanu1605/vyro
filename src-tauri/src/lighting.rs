//! Ambient lighting in the app (2.6, `clokrix_core::lighting`): the colour glowing most on the
//! screen on the devices the owner picks, through OpenRGB. It runs here, as the signed-in user,
//! because only the user's session sees the screen; nothing goes to the service, and nothing of
//! the screen leaves the PC: each picture is made small on the GPU and kept only as one colour.
//!
//! While a phone's screen session has the same monitor (Windows lets the app duplicate it once),
//! lighting lets go of it and takes its colour from the session's own pictures instead. Each
//! device's mode is noted (`lighting.json`) before Clokrix puts it in Direct, and put back when
//! lighting stops, Pro ends, Clokrix closes, or at the next start after a crash.
//!
//! OpenRGB (2.6.1, `lighting::setup`): when it is not on this PC, the view offers Set up OpenRGB,
//! which downloads its pinned installer and runs it with one administrator prompt; its service
//! then answers. An OpenRGB installed without the service is started here, once, while lighting
//! is on and it does not answer.
//!
//! Another lighting program (2.6.2, `lighting::others`): while lighting is on, the names of the
//! services and processes running are read every 10 s, and the view names each lighting program
//! Clokrix recognises among them, with how to stop it. Clokrix never stops or touches it.
//!
//! A header's LED count (2.6.3): a board's header for fans or a strip has none until its size is
//! set, so its lights stay dark. The owner types the count in the view and presses Set; the
//! thread sends it to OpenRGB (within the zone's bounds), which keeps it, and reads the device
//! again. A size set in OpenRGB itself tells no client, so the devices are read again every 10 s.
//!
//! MSI Center's Mystic Light (2.6.4, `lighting::mystic`): MSI's kit needs administrator rights,
//! so the service runs it and the app asks the service for its areas every 2 s. While it answers,
//! its areas are listed with OpenRGB's devices, and those picked get the colour through the
//! service: when it changes (at most 30 a second, 10 before 2.6.5) and at least once a second, or
//! the service puts them back. OpenRGB's MSI motherboard is then neither listed nor driven, as the
//! two would fight for its controller, and MSI Center is not named as a program taking the lights.
//!
//! A Royal Kludge keyboard (2.6.5, `lighting::royal`): lit by the app itself over its USB cable,
//! looked for every 10 s, kept open while it takes the colour: as the colour visibly changes, up
//! to 3 a second (`royal::Pace`: 20 a second made its keys flicker; 2 s apart at first, careful
//! until the owner's field check found it keeps none).
//! Its own effect cannot be read, so its rainbow is what lighting off, unticking, closing or the
//! next start after a crash puts on it. The keyboards and mice Windows lists (the Devices tab's last
//! read) that nothing lights are named in the view, while OpenRGB answers.

use std::collections::{hash_map::Entry, HashMap, HashSet};
use std::net::{Ipv4Addr, SocketAddr};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use clokrix_core::engine::EngineApi;
use clokrix_core::lighting::colour::{Picker, Rgb8, Target, Thumb};
use clokrix_core::lighting::mystic::{self, MysticState, MysticStatus};
use clokrix_core::lighting::openrgb::{Client, Controller, PORT};
use clokrix_core::lighting::others::{OtherLighting, MSI_CENTER};
use clokrix_core::lighting::royal::{self, Found, Look, Pace};
use clokrix_core::lighting::setup::{self, Next};
use clokrix_core::lighting::{
    self, device_id, info, interval, is_msi, is_msi_board, location_ids, restore_mode, saved_mode,
    LightDevice, LightLink, LightingSettings, LightingStatus, SavedMode, SetupStep, ZoneSize,
};
use clokrix_core::{files, lock};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

/// Emitted with a [`LightingStatus`] while the Lighting view is open.
pub const EVENT: &str = "lighting-status";
const FILE: &str = "lighting.json";
/// OpenRGB is looked for this often while it does not answer.
const RETRY: Duration = Duration::from_secs(5);
/// The screen is looked at this often at most.
const FRAME: Duration = Duration::from_millis(33);
/// The view hears of the colour this often at most.
const TELL: Duration = Duration::from_millis(250);
/// Other lighting programs are looked for this often.
const OTHERS: Duration = Duration::from_secs(10);
/// OpenRGB's devices are read again this often, for sizes set in OpenRGB.
const REREAD: Duration = Duration::from_secs(10);
/// The owner's Sets waiting for the thread, at most.
const SIZES: usize = 16;
/// MSI Center's Mystic Light is asked about this often, through the service.
const MYSTIC_LOOK: Duration = Duration::from_secs(2);
/// The colour goes to MSI Center's areas at least this often: silent for 5 s, the service puts
/// them back.
const MYSTIC_KEEP: Duration = Duration::from_secs(1);

/// What is kept: the settings, and the modes to put back.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Stored {
    settings: LightingSettings,
    saved: Vec<SavedMode>,
    /// Royal Kludge keyboards left in Clokrix's colour (2.6.5), by [`royal::device_id`]: their
    /// rainbow goes back on at the next start after a crash.
    royal: Vec<String>,
}

pub struct LightingState {
    path: Option<PathBuf>,
    stored: Mutex<Stored>,
    status: Mutex<LightingStatus>,
    /// The thread runs.
    running: AtomicBool,
    /// The thread is to stop, putting every device back.
    stop: Arc<AtomicBool>,
    /// The monitor a screen session has; lighting takes the session's pictures for it.
    yielded: Mutex<Option<u32>>,
    /// The thread holds a capture of the monitor it follows.
    holding: AtomicBool,
    /// The latest picture from the screen session, made small.
    tapped: Mutex<Option<Thumb>>,
    /// The view is open until then.
    watched: Mutex<Instant>,
    /// OpenRGB's set-up runs: this step.
    setting_up: Mutex<Option<SetupStep>>,
    /// OpenRGB was just set up: the thread looks for it afresh.
    fresh: AtomicBool,
    /// The owner's Sets of a header's LED count, for the thread to send (2.6.3).
    sizes: Mutex<Vec<ZoneSize>>,
    /// MSI's kit was just set up: the thread asks about it at once (2.6.4).
    mystic_look: AtomicBool,
    /// The owner's ask of the Royal Kludge fade test, for the thread (2.6.5).
    royal_ask: Mutex<Option<royal::TestAsk>>,
}

impl LightingState {
    pub fn load(app: &AppHandle) -> Self {
        let path = app.path().app_config_dir().ok().map(|d| d.join(FILE));
        let mut stored: Stored = path
            .as_deref()
            .and_then(|p| files::read_json(p, |_: &Stored| Ok(())).ok().flatten())
            .unwrap_or_default();
        stored.settings = stored.settings.clamped();
        Self {
            path,
            stored: Mutex::new(stored),
            status: Mutex::new(LightingStatus::default()),
            running: AtomicBool::new(false),
            stop: Arc::new(AtomicBool::new(false)),
            yielded: Mutex::new(None),
            holding: AtomicBool::new(false),
            tapped: Mutex::new(None),
            watched: Mutex::new(Instant::now()),
            setting_up: Mutex::new(None),
            fresh: AtomicBool::new(false),
            sizes: Mutex::new(Vec::new()),
            mystic_look: AtomicBool::new(false),
            royal_ask: Mutex::new(None),
        }
    }

    fn save(&self) {
        let Some(path) = &self.path else { return };
        let s = lock(&self.stored).clone();
        if let Err(e) = files::write_json(path, &s) {
            log::warn!("lighting: cannot write {}: {e}", path.display());
        }
    }

    fn settings(&self) -> LightingSettings {
        lock(&self.stored).settings.clone()
    }

    fn status(&self) -> LightingStatus {
        let mut s = lock(&self.status).clone();
        s.offer = cfg!(windows).then(|| setup::VERSION.to_owned());
        s.setup = *lock(&self.setting_up);
        if s.setup.is_some() && s.link != LightLink::Off {
            s.link = LightLink::SettingUp;
        }
        s
    }
}

/// What the view gets: the settings and how lighting is now.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LightingView {
    pub settings: LightingSettings,
    pub status: LightingStatus,
    /// Monitors to follow, the primary first.
    pub monitors: usize,
}

fn view(state: &LightingState) -> LightingView {
    #[cfg(windows)]
    let monitors = clokrix_core::screen::capture::monitors().len().max(1);
    #[cfg(not(windows))]
    let monitors = 1;
    LightingView {
        settings: state.settings(),
        status: state.status(),
        monitors,
    }
}

fn tell(app: &AppHandle, state: &LightingState) {
    if Instant::now() < *lock(&state.watched) {
        if let Err(e) = app.emit(EVENT, state.status()) {
            log::debug!("emit {EVENT}: {e}");
        }
    }
}

/// At start: puts back the modes a crash left noted, then starts lighting if it was on.
pub fn start(app: &AppHandle) {
    let Some(state) = app.try_state::<LightingState>() else {
        return;
    };
    let noted = {
        let s = lock(&state.stored);
        !s.saved.is_empty() || !s.royal.is_empty()
    };
    if noted {
        let app = app.clone();
        let spawned = std::thread::Builder::new()
            .name("clokrix-lighting-restore".into())
            .spawn(move || {
                if let Some(state) = app.try_state::<LightingState>() {
                    if !lock(&state.stored).saved.is_empty() {
                        if let Ok(mut c) = Client::connect(openrgb()) {
                            if let Ok(devices) = c.controllers() {
                                restore_all(&state, &mut c, &devices, None);
                            }
                        }
                    }
                    royal_after_crash(&app, &state);
                }
                resume(&app);
            });
        if let Err(e) = spawned {
            log::warn!("lighting: {e}");
        }
        return;
    }
    resume(app);
}

/// Lighting on, if it is set on and Pro is open; off otherwise.
fn resume(app: &AppHandle) {
    let Some(state) = app.try_state::<LightingState>() else {
        return;
    };
    let wanted = state.settings().on && crate::edition::full(app);
    if !wanted {
        state.stop.store(true, Ordering::SeqCst);
        return;
    }
    if state.running.swap(true, Ordering::SeqCst) {
        state.stop.store(false, Ordering::SeqCst);
        return;
    }
    state.stop.store(false, Ordering::SeqCst);
    let app = app.clone();
    let spawned = std::thread::Builder::new()
        .name("clokrix-lighting".into())
        .spawn(move || {
            run(&app);
            if let Some(s) = app.try_state::<LightingState>() {
                s.running.store(false, Ordering::SeqCst);
                s.holding.store(false, Ordering::SeqCst);
                *lock(&s.status) = LightingStatus::default();
                tell(&app, &s);
                // Turned on again while it was stopping.
                if s.settings().on && !s.stop.load(Ordering::SeqCst) && crate::edition::full(&app) {
                    resume(&app);
                }
            }
        });
    if let Err(e) = spawned {
        log::warn!("lighting: not started: {e}");
        state.running.store(false, Ordering::SeqCst);
    }
}

/// Pro on or off (`edition::apply`): off stops lighting, putting the devices back; on brings it
/// back if it was on.
pub fn set_pro(app: &AppHandle, on: bool) {
    if on {
        resume(app);
    } else if let Some(state) = app.try_state::<LightingState>() {
        state.stop.store(true, Ordering::SeqCst);
    }
}

/// As Clokrix closes: lighting stops and the devices go back, waiting a moment for it.
pub fn wind_down(app: &AppHandle) {
    let Some(state) = app.try_state::<LightingState>() else {
        return;
    };
    state.stop.store(true, Ordering::SeqCst);
    let until = Instant::now() + Duration::from_secs(2);
    while state.running.load(Ordering::SeqCst) && Instant::now() < until {
        std::thread::sleep(Duration::from_millis(20));
    }
}

/// What hands a screen session's pictures to lighting.
pub type Tap = Box<dyn Fn(&clokrix_core::screen::producer::Picture) + Send>;

/// A screen session is about to capture `monitor`: lighting lets go of it (waiting a moment for
/// that) and returns what hands the session's pictures to it. None when lighting does not follow
/// that monitor.
pub fn yield_output(app: &AppHandle, monitor: usize) -> Option<Tap> {
    let state = app.try_state::<LightingState>()?;
    if !state.running.load(Ordering::SeqCst) || state.settings().monitor as usize != monitor {
        return None;
    }
    *lock(&state.yielded) = Some(monitor as u32);
    let until = Instant::now() + Duration::from_secs(1);
    while state.holding.load(Ordering::SeqCst) && Instant::now() < until {
        std::thread::sleep(Duration::from_millis(10));
    }
    let app = app.clone();
    Some(Box::new(move |p| {
        if let Some(s) = app.try_state::<LightingState>() {
            // Every 4th pixel each way: the session paid for the picture already.
            *lock(&s.tapped) = Some(Thumb::from_bgra(&p.bgra, p.width, p.height, 4));
        }
    }))
}

/// The screen session ended: lighting takes the monitor again.
pub fn resume_output(app: &AppHandle) {
    if let Some(state) = app.try_state::<LightingState>() {
        *lock(&state.yielded) = None;
        *lock(&state.tapped) = None;
    }
}

fn openrgb() -> SocketAddr {
    SocketAddr::from((Ipv4Addr::LOCALHOST, PORT))
}

/// Puts each noted device back in its mode (`only`: those devices only), and forgets the notes
/// of those put back or gone.
fn restore_all(
    state: &LightingState,
    c: &mut Client,
    devices: &[Controller],
    only: Option<&HashSet<String>>,
) {
    let saved = lock(&state.stored).saved.clone();
    let mut kept = Vec::new();
    for s in saved {
        if only.is_some_and(|o| !o.contains(&s.device)) {
            kept.push(s);
            continue;
        }
        let Some(d) = devices.iter().find(|d| device_id(d) == s.device) else {
            continue;
        };
        match restore_mode(d, &s, c.version) {
            Some((mode, raw)) => {
                if let Err(e) = c.set_mode(d.index, mode, &raw) {
                    log::info!("lighting: {} not put back: {e}", d.name);
                    kept.push(s);
                } else {
                    log::info!("lighting: {} back in {}", d.name, s.name);
                }
            }
            None => log::info!("lighting: {}'s mode {} is gone", d.name, s.name),
        }
    }
    lock(&state.stored).saved = kept;
    state.save();
}

/// OpenRGB does not answer: what the view says, and OpenRGB started if it is installed without
/// its service (once a run of the thread).
fn silent(
    state: &LightingState,
    now: Instant,
    silent_since: &mut Option<Instant>,
    started_at: &mut Option<Instant>,
) -> LightLink {
    if lock(&state.setting_up).is_some() {
        return LightLink::SettingUp;
    }
    let since = *silent_since.get_or_insert(now);
    let found = setup::find();
    match setup::next(
        &found,
        now - since,
        started_at.map(|at| now.saturating_duration_since(at)),
    ) {
        Next::Missing => LightLink::Missing,
        Next::Wait => LightLink::Starting,
        Next::NotRunning => LightLink::NotRunning,
        Next::Start(exe) => {
            *started_at = Some(now);
            #[cfg(windows)]
            {
                match setup::start(&exe) {
                    Ok(()) => {
                        log::info!("lighting: started {}", exe.display());
                        LightLink::Starting
                    }
                    Err(e) => {
                        log::warn!("lighting: {e}");
                        LightLink::NotRunning
                    }
                }
            }
            #[cfg(not(windows))]
            {
                let _ = exe;
                LightLink::NotRunning
            }
        }
    }
}

/// The lighting programs of `others::KNOWN` running now, from the names of the services and
/// processes running (read only).
fn other_lighting() -> Vec<OtherLighting> {
    #[cfg(windows)]
    return clokrix_core::lighting::others::found(
        &clokrix_core::ipc::transport::running_services(),
        &clokrix_core::live::names(),
    );
    #[cfg(not(windows))]
    Vec::new()
}

/// Each program as the log names it: with its services running, or its processes.
fn others_named(found: &[OtherLighting]) -> Vec<String> {
    found
        .iter()
        .map(|o| {
            let what = if o.services.is_empty() {
                &o.processes
            } else {
                &o.services
            };
            format!("{} ({})", o.name, what.join(", "))
        })
        .collect()
}

/// The engine: the service's, or the app's own (which has no MSI Center).
fn engine(app: &AppHandle) -> Option<Arc<dyn EngineApi>> {
    app.try_state::<crate::engine::Engine>()
        .map(|e| Arc::clone(&e.api))
}

/// MSI Center's areas picked that take one colour, while it answers. One that refused stays in:
/// the service leaves it alone until lighting is released, so leaving it out (and releasing
/// when it was the only one) would only have it tried again and again.
fn mystic_picked(m: &MysticStatus, picked: &[String]) -> Vec<String> {
    if m.state != MysticState::Answering {
        return Vec::new();
    }
    m.areas
        .iter()
        .filter(|a| a.single.is_some())
        .map(|a| mystic::area_id(&a.kind, a.index))
        .filter(|id| picked.contains(id))
        .collect()
}

/// The Royal Kludge keyboards a crash left in Clokrix's colour: their rainbow back on, unless
/// lighting is about to drive them again.
fn royal_after_crash(app: &AppHandle, state: &LightingState) {
    let settings = state.settings();
    let driving = settings.on && crate::edition::full(app);
    let noted = std::mem::take(&mut lock(&state.stored).royal);
    let (keep, back): (Vec<String>, Vec<String>) = noted
        .into_iter()
        .partition(|id| driving && settings.devices.contains(id));
    let mut kept = keep;
    if !back.is_empty() {
        let found = royal_find(&mut Vec::new());
        for id in back {
            let mine: Vec<&Found> = found
                .iter()
                .filter(|f| royal::device_id(f.product) == id)
                .collect();
            if mine.is_empty() {
                // Not plugged in now: next time.
                kept.push(id);
                continue;
            }
            for f in mine {
                match royal_send(f, Look::Rainbow) {
                    Ok(()) => log::info!("lighting: {id}: its rainbow back on after a crash"),
                    Err(e) => log::info!("lighting: {id}: its rainbow not put back: {e}"),
                }
            }
        }
    }
    lock(&state.stored).royal = kept;
    state.save();
}

/// The Royal Kludge keyboards Clokrix drives, present now. Those of a driven model without the
/// lighting report are logged when they change from `logged`.
fn royal_find(logged: &mut Vec<String>) -> Vec<Found> {
    #[cfg(windows)]
    {
        let (found, other) = royal::native::find();
        if other != *logged {
            for o in &other {
                log::info!("lighting: Royal Kludge collection without the lighting report: {o}");
            }
            *logged = other;
        }
        found
    }
    #[cfg(not(windows))]
    {
        let _ = logged;
        Vec::new()
    }
}

fn royal_send(f: &Found, look: Look) -> Result<(), String> {
    #[cfg(windows)]
    return royal::native::send(f, look);
    #[cfg(not(windows))]
    {
        let _ = (f, look);
        Ok(())
    }
}

/// A keyboard kept open while it takes the screen's colour (2.6.5: up to 3 a second).
#[cfg(windows)]
type RoyalLink = royal::native::Link;
#[cfg(not(windows))]
struct RoyalLink;

fn royal_open(f: &Found) -> Result<RoyalLink, String> {
    #[cfg(windows)]
    return RoyalLink::open(f);
    #[cfg(not(windows))]
    {
        let _ = f;
        Ok(RoyalLink)
    }
}

fn royal_link_send(link: &mut RoyalLink, f: &Found, look: Look) -> Result<(), String> {
    #[cfg(windows)]
    return link.send(f, look);
    #[cfg(not(windows))]
    {
        let _ = (link, f, look);
        Ok(())
    }
}

/// The fade test's reports, in order, to a keyboard kept open.
fn royal_link_reports(
    link: &mut RoyalLink,
    f: &Found,
    reports: &[[u8; royal::REPORT_LEN]],
) -> Result<(), String> {
    #[cfg(windows)]
    return reports.iter().try_for_each(|r| link.send_report(f, r));
    #[cfg(not(windows))]
    {
        let _ = (link, f, reports);
        Ok(())
    }
}

/// A keyboard that refused a colour is asked again this long after.
const ROYAL_RETRY: Duration = Duration::from_secs(5);
/// A colour taking this long to reach a keyboard is logged, once a run: it holds up the screen.
const ROYAL_SLOW: Duration = Duration::from_millis(20);

/// The Royal Kludge keyboards (2.6.5) in a run of the lighting thread.
#[derive(Default)]
struct Royal {
    found: Vec<Found>,
    /// Collections without the lighting report, as last logged.
    logged: Vec<String>,
    /// Each keyboard's pace, by path.
    pace: HashMap<String, Pace>,
    /// Keyboards in Clokrix's colour now, by path.
    held: HashSet<String>,
    /// What a keyboard last failed with, by path: logged once, and shown on its row.
    failed: HashMap<String, String>,
    /// Keyboards open while they take the colour, by path.
    links: HashMap<String, RoyalLink>,
    /// A keyboard that refused, by path: when it is asked again.
    wait: HashMap<String, Instant>,
    /// A slow colour was logged this run.
    slow: bool,
    /// The fade test (2.6.5), once the owner runs it.
    test: Option<royal::Test>,
}

impl Royal {
    /// Looks for the keyboards again; those gone are forgotten.
    fn look(&mut self) {
        let found = royal_find(&mut self.logged);
        if found != self.found {
            for f in &found {
                if !self.found.contains(f) {
                    log::info!(
                        "lighting: {} ({}) found",
                        royal::model(royal::VENDOR, f.product).unwrap_or("Royal Kludge"),
                        royal::ids(f.product)
                    );
                }
            }
        }
        let paths: HashSet<&String> = found.iter().map(|f| &f.path).collect();
        self.pace.retain(|p, _| paths.contains(p));
        self.held.retain(|p| paths.contains(p));
        self.failed.retain(|p, _| paths.contains(p));
        self.links.retain(|p, _| paths.contains(p));
        self.wait.retain(|p, _| paths.contains(p));
        self.found = found;
    }

    /// Any found keyboard is picked.
    fn wanted(&self, picked: &[String]) -> bool {
        self.found
            .iter()
            .any(|f| picked.contains(&royal::device_id(f.product)))
    }

    /// The owner's ask of the fade test: the keyboards looked for at once, as one may just have
    /// been plugged back in.
    fn ask(&mut self, ask: royal::TestAsk) {
        self.look();
        royal::Test::ask(&mut self.test, ask, Instant::now());
        log::info!("lighting: the Royal Kludge fade test: {ask:?}");
    }

    /// The fade test holds the keyboards: the screen's colour waits.
    fn testing(&self) -> bool {
        self.test.as_ref().is_some_and(royal::Test::holds)
    }

    fn test_status(&self) -> royal::TestStatus {
        self.test
            .as_ref()
            .map(|t| t.status().clone())
            .unwrap_or_default()
    }

    /// The fade test's reports to every keyboard found (none: it waits, unplugged). Once it is
    /// over, each picked keyboard takes the screen's colour at once, and the others their
    /// rainbow.
    fn run_test(&mut self, state: &LightingState, picked: &[String]) {
        let Some(mut test) = self.test.take() else {
            return;
        };
        let was = test.step();
        if !self.found.is_empty() {
            let due = test.next(Instant::now());
            if !due.is_empty() {
                for f in self.found.clone() {
                    let started = Instant::now();
                    let link = match self.links.entry(f.path.clone()) {
                        Entry::Occupied(e) => Ok(e.into_mut()),
                        Entry::Vacant(e) => royal_open(&f).map(|l| e.insert(l)),
                    };
                    match link.and_then(|l| royal_link_reports(l, &f, &due)) {
                        Ok(()) => {
                            test.took(started.elapsed());
                            self.hold(state, &f);
                        }
                        Err(e) => {
                            self.links.remove(&f.path);
                            log::info!(
                                "lighting: {}: the fade test's report did not reach it: {e}",
                                royal::device_id(f.product)
                            );
                            test.failed(e);
                            break;
                        }
                    }
                }
            }
        }
        if test.step() != was {
            let s = test.status();
            log::info!(
                "lighting: the Royal Kludge fade test: {:?}, {} colours, the slowest {} ms",
                s.step,
                s.colours,
                s.slowest_ms.map_or("—".to_owned(), |m| m.to_string())
            );
        }
        let over = !test.holds();
        self.test = Some(test);
        if over {
            for f in self.found.clone() {
                if picked.contains(&royal::device_id(f.product)) {
                    self.pace.remove(&f.path);
                } else if self.held.contains(&f.path) {
                    self.back(state, &f);
                }
            }
        }
    }

    /// A keyboard in Clokrix's colours: noted, so its rainbow goes back on after a crash.
    fn hold(&mut self, state: &LightingState, f: &Found) {
        if self.held.insert(f.path.clone()) {
            let id = royal::device_id(f.product);
            log::info!("lighting: {id}: in Clokrix's colours");
            let noted = {
                let mut s = lock(&state.stored);
                let new = !s.royal.contains(&id);
                if new {
                    s.royal.push(id.clone());
                }
                new
            };
            if noted {
                state.save();
            }
        }
    }

    /// The colour to each picked keyboard at its pace; those unpicked, their rainbow back on.
    /// While the fade test holds them, the test's colours instead.
    fn drive(&mut self, state: &LightingState, picked: &[String], colour: Option<Rgb8>) {
        if self.testing() {
            self.run_test(state, picked);
            return;
        }
        let now = Instant::now();
        for f in self.found.clone() {
            let id = royal::device_id(f.product);
            if !picked.contains(&id) {
                if self.held.contains(&f.path) {
                    self.back(state, &f);
                }
                // Unticked, it can be ticked again to try afresh.
                self.failed.remove(&f.path);
                self.wait.remove(&f.path);
                continue;
            }
            let Some(colour) = colour else { continue };
            // A refusing keyboard is not asked many times a second.
            if self.wait.get(&f.path).is_some_and(|at| now < *at) {
                continue;
            }
            let pace = self.pace.entry(f.path.clone()).or_default();
            if !pace.due(colour, now) {
                continue;
            }
            pace.sent(colour, now);
            let started = Instant::now();
            let link = match self.links.entry(f.path.clone()) {
                Entry::Occupied(e) => Ok(e.into_mut()),
                Entry::Vacant(e) => royal_open(&f).map(|l| e.insert(l)),
            };
            let sent = link.and_then(|l| royal_link_send(l, &f, Look::Steady(colour)));
            let took = started.elapsed();
            if took >= ROYAL_SLOW && !self.slow {
                self.slow = true;
                log::info!(
                    "lighting: {id}: a colour took {} ms to reach it",
                    took.as_millis()
                );
            }
            if sent.is_err() {
                self.links.remove(&f.path);
                self.wait.insert(f.path.clone(), now + ROYAL_RETRY);
            }
            match sent {
                Ok(()) => {
                    self.hold(state, &f);
                    self.failed.remove(&f.path);
                }
                Err(e) => {
                    if self.failed.get(&f.path) != Some(&e) {
                        log::info!("lighting: {id}: the colour did not reach it: {e}");
                        self.failed.insert(f.path.clone(), e);
                    }
                }
            }
        }
    }

    /// Its rainbow back on.
    fn back(&mut self, state: &LightingState, f: &Found) {
        let id = royal::device_id(f.product);
        self.links.remove(&f.path);
        match royal_send(f, Look::Rainbow) {
            Ok(()) => log::info!("lighting: {id}: its rainbow back on"),
            Err(e) => log::info!("lighting: {id}: its rainbow not put back: {e}"),
        }
        self.held.remove(&f.path);
        self.pace.remove(&f.path);
        let others = self
            .found
            .iter()
            .any(|o| o.path != f.path && self.held.contains(&o.path) && o.product == f.product);
        if !others {
            lock(&state.stored).royal.retain(|r| *r != id);
            state.save();
        }
    }

    /// Every keyboard in Clokrix's colour, its rainbow back on.
    fn release(&mut self, state: &LightingState) {
        for f in self.found.clone() {
            if self.held.contains(&f.path) {
                self.back(state, &f);
            }
        }
    }

    /// The keyboards as the view lists them, each model once.
    fn listed(&self, picked: &[String]) -> Vec<LightDevice> {
        let mut seen = HashSet::new();
        self.found
            .iter()
            .filter(|f| seen.insert(f.product))
            .filter_map(|f| {
                let mut d = royal::info(f.product, picked)?;
                if let Some(e) = self
                    .found
                    .iter()
                    .filter(|o| o.product == f.product)
                    .find_map(|o| self.failed.get(&o.path))
                {
                    // Flagged as not following, as MSI Center's refused lights are; it can be
                    // unticked, and is tried again at its pace.
                    d.direct = false;
                    d.note = Some(format!("Clokrix's colour did not reach it ({e})"));
                }
                Some(d)
            })
            .collect()
    }
}

/// Whether a game is in front (for the Auto speed).
fn game_in_front(app: &AppHandle) -> bool {
    crate::gaming::game_in_front(app)
}

/// The lighting thread: until stopped, the screen's colour to the devices picked.
fn run(app: &AppHandle) {
    let Some(state) = app.try_state::<LightingState>() else {
        return;
    };
    log::info!("lighting: on");
    // Sets from an earlier run are not this one's.
    lock(&state.sizes).clear();
    let mut client: Option<Client> = None;
    let mut devices: Vec<Controller> = Vec::new();
    let mut look_at = Instant::now();
    let mut reread_at = Instant::now() + REREAD;
    // OpenRGB not answering since then; started here then (once a run).
    let mut silent_since: Option<Instant> = None;
    let mut started_at: Option<Instant> = None;
    // What OpenRGB last failed with, logged once until it changes.
    let mut failed: Option<String> = None;
    // Other lighting programs: looked for then; those last logged.
    let mut others_at = Instant::now();
    let mut others_logged: Vec<String> = Vec::new();
    // Devices in Direct now, and what each was last sent.
    let mut direct: HashSet<String> = HashSet::new();
    let mut sent: HashMap<String, (Rgb8, Instant)> = HashMap::new();
    // OpenRGB's devices as the view lists them.
    let mut listed: Vec<LightDevice> = Vec::new();
    // MSI Center's Mystic Light: asked about then, as it was, and what its areas were last sent.
    let mut mystic_at = Instant::now();
    let mut mystic = MysticStatus::default();
    let mut mystic_sent: Option<(Vec<String>, Rgb8, Instant)> = None;
    let mut mystic_failed: Option<String> = None;
    // Royal Kludge keyboards (2.6.5): looked for then; the keyboards and mice nothing lights.
    let mut royal = Royal::default();
    let mut royal_at = Instant::now();
    let mut unlit: Vec<lighting::UnlitDevice> = Vec::new();
    let mut picker = Picker::new();
    let mut target: Option<Target> = None;
    let mut stepped = Instant::now();
    let mut told = Instant::now();
    #[cfg(windows)]
    let mut capture: Option<clokrix_core::screen::capture::Capture> = None;
    #[cfg(windows)]
    let mut open_at = Instant::now();
    while !state.stop.load(Ordering::SeqCst) {
        let tick = Instant::now();
        let settings = state.settings();

        // MSI Center's Mystic Light, through the service.
        if tick >= mystic_at || state.mystic_look.swap(false, Ordering::SeqCst) {
            mystic_at = tick + MYSTIC_LOOK;
            let now =
                engine(app).map_or_else(|| Ok(MysticStatus::default()), |api| api.mystic_status());
            let now = now.unwrap_or_else(|e| {
                if mystic_failed.as_deref() != Some(e.as_str()) {
                    log::info!("lighting: MSI Center's Mystic Light: {e}");
                    mystic_failed = Some(e);
                }
                MysticStatus::default()
            });
            if (now.state, &now.note) != (mystic.state, &mystic.note) {
                log::info!(
                    "lighting: MSI Center's Mystic Light: {:?}{}{}",
                    now.state,
                    now.note.as_deref().map_or("", |_| ": "),
                    now.note.as_deref().unwrap_or("")
                );
            }
            mystic = now;
            lock(&state.status).mystic = mystic.clone();
        }
        let answering = mystic.state == MysticState::Answering;

        // Other lighting programs, which take the lights back: named, never touched.
        if tick >= others_at {
            others_at = tick + OTHERS;
            let mut found = other_lighting();
            let msi_center = found.iter().any(|o| o.name == MSI_CENTER);
            // Where the service can drive through it, MSI Center is offered, not named.
            if mystic.state != MysticState::NoService {
                found.retain(|o| o.name != MSI_CENTER);
            }
            let named = others_named(&found);
            if named != others_logged {
                if named.is_empty() {
                    log::info!("lighting: no other lighting program runs now");
                } else {
                    log::info!(
                        "lighting: {} runs: it takes the lights back",
                        named.join("; ")
                    );
                }
                others_logged = named;
            }
            let mut status = lock(&state.status);
            status.others = found;
            status.msi_center = msi_center;
        }

        // OpenRGB.
        if state.fresh.swap(false, Ordering::SeqCst) {
            silent_since = None;
            started_at = None;
            look_at = tick;
        }
        if client.is_none() && tick >= look_at {
            look_at = tick + RETRY;
            match Client::connect(openrgb()).and_then(|mut c| c.controllers().map(|d| (c, d))) {
                Ok((c, d)) => {
                    log::info!(
                        "lighting: OpenRGB (protocol {}) has {} devices",
                        c.version,
                        d.len()
                    );
                    client = Some(c);
                    devices = d;
                    direct.clear();
                    sent.clear();
                    silent_since = None;
                    failed = None;
                    reread_at = tick + REREAD;
                }
                Err(e) => {
                    let said = e.to_string();
                    if failed.as_deref() != Some(said.as_str()) {
                        log::info!("lighting: OpenRGB does not answer: {said}");
                        failed = Some(said);
                    }
                    let link = silent(&state, tick, &mut silent_since, &mut started_at);
                    lock(&state.status).link = link;
                }
            }
        }
        if let Some(c) = &mut client {
            match c.devices_changed() {
                Ok(false) => {}
                Ok(true) => match c.controllers() {
                    Ok(d) => {
                        devices = d;
                        direct.clear();
                        sent.clear();
                    }
                    Err(e) => {
                        log::info!("lighting: OpenRGB: {e}");
                        client = None;
                    }
                },
                Err(e) => {
                    log::info!("lighting: OpenRGB went: {e}");
                    client = None;
                }
            }
        }

        // A size set in OpenRGB (its Edit Zone) tells no client: the devices read again.
        if tick >= reread_at {
            reread_at = tick + REREAD;
            if let Some(c) = &mut client {
                match c.controllers() {
                    Ok(now) => {
                        let ids = |l: &[Controller]| l.iter().map(device_id).collect::<Vec<_>>();
                        if ids(&now) != ids(&devices) {
                            // Another list: as when OpenRGB says its devices changed.
                            direct.clear();
                            sent.clear();
                        } else {
                            for (was, d) in devices.iter().zip(&now) {
                                if was.leds != d.leds {
                                    log::info!("lighting: {} now has {} LEDs", d.name, d.leds);
                                    sent.remove(&device_id(d));
                                }
                            }
                        }
                        devices = now;
                    }
                    Err(e) => {
                        log::info!("lighting: OpenRGB: {e}");
                        client = None;
                    }
                }
            }
        }

        // Royal Kludge keyboards, and the keyboards and mice nothing lights (named while OpenRGB
        // answers, as its devices count among those lit).
        if tick >= royal_at {
            royal_at = tick + REREAD;
            royal.look();
            unlit = if client.is_some() {
                let reached: HashSet<String> = devices
                    .iter()
                    .filter_map(|d| location_ids(&d.location))
                    .chain(royal.found.iter().map(|f| royal::ids(f.product)))
                    .collect();
                lighting::unlit(&crate::device_watch::last(app), &reached)
            } else {
                Vec::new()
            };
        }

        // The owner's Set: a header's LED count, then the device read again for its new count.
        if let Some(c) = client.as_mut().filter(|_| !lock(&state.sizes).is_empty()) {
            let asked = std::mem::take(&mut *lock(&state.sizes));
            for z in asked {
                let Some(i) = devices.iter().position(|d| device_id(d) == z.device) else {
                    log::info!("lighting: no device for {}'s LEDs now", z.zone);
                    continue;
                };
                let (index, name) = (devices[i].index, devices[i].name.clone());
                let Some((zone, leds)) = devices[i].zone_size(&z.zone, z.leds) else {
                    log::info!("lighting: {name} has no {} whose LEDs can be set", z.zone);
                    continue;
                };
                match c
                    .resize_zone(index, zone, leds)
                    .and_then(|()| c.controller(index))
                {
                    Ok(again) => {
                        let has = again.zones.get(zone as usize).map_or(0, |z| z.count);
                        if has == leds {
                            log::info!("lighting: {name}: {} set to {leds} LEDs", z.zone);
                        } else {
                            log::info!(
                                "lighting: {name}: {} asked for {leds} LEDs, OpenRGB has {has}",
                                z.zone
                            );
                        }
                        sent.remove(&z.device);
                        devices[i] = again;
                    }
                    Err(e) => {
                        log::info!("lighting: OpenRGB: {e}");
                        client = None;
                        break;
                    }
                }
            }
        }

        // The devices picked, in Direct (their mode noted first); those unpicked, put back. An MSI
        // board is MSI Center's while it answers.
        let boards: HashSet<String> = if answering {
            devices
                .iter()
                .filter(|d| is_msi_board(d))
                .map(device_id)
                .collect()
        } else {
            HashSet::new()
        };
        if let Some(c) = &mut client {
            let picked: HashSet<String> = settings.devices.iter().cloned().collect();
            let unpicked: HashSet<String> = direct
                .iter()
                .filter(|d| !picked.contains(*d) || boards.contains(*d))
                .cloned()
                .collect();
            if !unpicked.is_empty() {
                restore_all(&state, c, &devices, Some(&unpicked));
                for d in &unpicked {
                    direct.remove(d);
                    sent.remove(d);
                }
            }
            for d in &devices {
                let id = device_id(d);
                if !picked.contains(&id) || direct.contains(&id) || boards.contains(&id) {
                    continue;
                }
                let Some(m) = d.direct_mode() else { continue };
                {
                    let mut stored = lock(&state.stored);
                    if !stored.saved.iter().any(|s| s.device == id) {
                        if let Some(s) = saved_mode(d, c.version) {
                            stored.saved.push(s);
                        }
                    }
                }
                state.save();
                match c.set_mode(d.index, m as i32, &d.modes[m].raw) {
                    Ok(()) => {
                        let empty = d.empty_zones();
                        if empty.is_empty() {
                            log::info!("lighting: {} in Direct, {} LEDs", d.name, d.leds);
                        } else {
                            log::info!(
                                "lighting: {} in Direct, {} LEDs; no LEDs set in OpenRGB for {}",
                                d.name,
                                d.leds,
                                empty.join(", ")
                            );
                        }
                        direct.insert(id);
                    }
                    Err(e) => {
                        log::info!("lighting: OpenRGB: {e}");
                        client = None;
                        break;
                    }
                }
            }
            let mut status = lock(&state.status);
            status.link = if client.is_some() {
                LightLink::Connected
            } else {
                LightLink::NotRunning
            };
            status.msi_device = devices.iter().any(is_msi);
            listed = devices
                .iter()
                .filter(|d| !boards.contains(&device_id(d)))
                .map(|d| info(d, &settings.devices))
                .collect();
        }
        // The view's list: OpenRGB's devices, then MSI Center's areas.
        let to_mystic = mystic_picked(&mystic, &settings.devices);
        {
            let mut status = lock(&state.status);
            status.devices = listed.clone();
            if answering {
                status.devices.extend(
                    mystic
                        .areas
                        .iter()
                        .map(|a| mystic::info(a, &settings.devices)),
                );
            }
            status.devices.extend(royal.listed(&settings.devices));
            status.unlit.clone_from(&unlit);
        }

        // The screen: looked at only while a device takes its colour, or the view shows it.
        let mut thumb: Option<Thumb> = None;
        let mut held: Option<String> = None;
        let wanted = !direct.is_empty()
            || !to_mystic.is_empty()
            || royal.wanted(&settings.devices)
            || royal.testing()
            || Instant::now() < *lock(&state.watched);
        let yielded = *lock(&state.yielded) == Some(settings.monitor);
        if !wanted {
            #[cfg(windows)]
            {
                capture = None;
            }
            state.holding.store(false, Ordering::SeqCst);
            lock(&state.status).capture = None;
            std::thread::sleep(Duration::from_millis(250));
        } else if yielded {
            #[cfg(windows)]
            {
                capture = None;
            }
            state.holding.store(false, Ordering::SeqCst);
            thumb = lock(&state.tapped).take();
            lock(&state.status).capture = Some("with the phone's screen session".into());
            std::thread::sleep(FRAME);
        } else {
            #[cfg(windows)]
            {
                use clokrix_core::screen::capture::{Capture, CaptureError};
                if capture
                    .as_ref()
                    .is_some_and(|c| c.monitor.index != settings.monitor as usize)
                {
                    capture = None;
                }
                if capture.is_none() && tick >= open_at {
                    match Capture::open(settings.monitor as usize) {
                        Ok(c) => {
                            capture = Some(c);
                            state.holding.store(true, Ordering::SeqCst);
                        }
                        Err(e) => {
                            open_at = tick + Duration::from_millis(500);
                            held = Some(e.to_string());
                        }
                    }
                }
                state.holding.store(capture.is_some(), Ordering::SeqCst);
                match capture
                    .as_mut()
                    .map(|c| c.next_thumb(FRAME.as_millis() as u32))
                {
                    Some(Ok(t)) => thumb = t,
                    Some(Err(CaptureError::Lost)) => {
                        std::thread::sleep(Duration::from_millis(100));
                        if let Some(c) = &mut capture {
                            let _ = c.reopen();
                        }
                    }
                    Some(Err(CaptureError::Secure)) => {
                        held = Some(CaptureError::Secure.to_string());
                        std::thread::sleep(Duration::from_millis(500));
                        if let Some(c) = &mut capture {
                            let _ = c.reopen();
                        }
                    }
                    Some(Err(e)) => {
                        log::info!("lighting: the screen: {e}");
                        held = Some(e.to_string());
                        capture = None;
                        state.holding.store(false, Ordering::SeqCst);
                        open_at = Instant::now() + Duration::from_secs(2);
                    }
                    None => std::thread::sleep(FRAME),
                }
                lock(&state.status).capture = capture.as_ref().map(|c| {
                    if c.method() == "GDI" {
                        "GDI".to_owned()
                    } else {
                        "Desktop Duplication".to_owned()
                    }
                });
            }
            #[cfg(not(windows))]
            std::thread::sleep(FRAME);
        }

        // The colour, eased, to each device picked as often as it takes one.
        let accent = lighting::colour::PickSettings::default().accent;
        let pick = lighting::pick_settings(&settings, game_in_front(app), accent);
        if let Some(t) = &thumb {
            target = Some(picker.target(t, &pick));
        }
        let dt = stepped.elapsed().as_secs_f32();
        stepped = Instant::now();
        let colour = target.as_ref().map(|t| picker.step(t, dt, &pick));
        if let (Some(colour), Some(c)) = (colour, &mut client) {
            for d in &devices {
                let id = device_id(d);
                if !direct.contains(&id) {
                    continue;
                }
                let due = sent
                    .get(&id)
                    .is_none_or(|(was, at)| *was != colour && at.elapsed() >= interval(d));
                if !due {
                    continue;
                }
                if let Err(e) = c.set_colour(d.index, d.leds, colour) {
                    log::info!("lighting: OpenRGB: {e}");
                    client = None;
                    break;
                }
                sent.insert(id, (colour, Instant::now()));
            }
        }
        // MSI Center's areas picked: the colour through the service, when it changes and at least
        // once a second; none picked any more, back as they were.
        if to_mystic.is_empty() {
            if mystic_sent.take().is_some() {
                if let Some(api) = engine(app) {
                    let _ = api.mystic_release();
                }
            }
        } else if let Some(colour) = colour {
            let due = mystic_sent.as_ref().is_none_or(|(ids, was, at)| {
                *ids != to_mystic
                    || (*was != colour && at.elapsed() >= mystic::GAP)
                    || at.elapsed() >= MYSTIC_KEEP
            });
            if let (true, Some(api)) = (due, engine(app)) {
                match api.mystic_colour(to_mystic.clone(), colour) {
                    Ok(()) => mystic_sent = Some((to_mystic, colour, Instant::now())),
                    Err(e) => {
                        if mystic_failed.as_deref() != Some(e.as_str()) {
                            log::info!("lighting: MSI Center's Mystic Light: {e}");
                            mystic_failed = Some(e);
                        }
                    }
                }
            }
        }
        // Royal Kludge keyboards picked: the colour at their pace; unpicked, rainbow. The fade
        // test, when the owner runs it, before either.
        if let Some(ask) = lock(&state.royal_ask).take() {
            royal.ask(ask);
        }
        royal.drive(&state, &settings.devices, colour);
        {
            let mut status = lock(&state.status);
            status.colour = colour;
            status.held = held;
            status.royal_test = royal.test_status();
        }
        if told.elapsed() >= TELL {
            told = Instant::now();
            tell(app, &state);
        }
    }
    // Every device back as it was.
    if let Some(c) = &mut client {
        restore_all(&state, c, &devices, None);
    }
    if mystic_sent.is_some() {
        if let Some(api) = engine(app) {
            let _ = api.mystic_release();
        }
    }
    royal.release(&state);
    lock(&state.status).royal_test = royal::TestStatus::default();
    state.holding.store(false, Ordering::SeqCst);
    log::info!("lighting: off");
}

#[tauri::command]
pub fn get_lighting(state: tauri::State<'_, LightingState>) -> LightingView {
    view(&state)
}

/// Lighting set from the view: turned on or off, devices picked, speed and the rest.
#[tauri::command]
pub fn set_lighting(
    app: AppHandle,
    state: tauri::State<'_, LightingState>,
    settings: LightingSettings,
) -> Result<LightingView, String> {
    if settings.on && !crate::edition::full(&app) {
        return Err("Ambient lighting is part of Clokrix Pro.".into());
    }
    lock(&state.stored).settings = settings.clamped();
    state.save();
    resume(&app);
    Ok(view(&state))
}

/// The owner's Set (2.6.3): a header's LED count, sent to OpenRGB by the lighting thread, within
/// the zone's bounds. The view sees the new count in its status.
#[tauri::command]
pub fn set_light_zone(
    app: AppHandle,
    state: tauri::State<'_, LightingState>,
    size: ZoneSize,
) -> Result<(), String> {
    if !crate::edition::full(&app) {
        return Err("Ambient lighting is part of Clokrix Pro.".into());
    }
    if !state.settings().on {
        return Err("Turn ambient lighting on first.".into());
    }
    let mut sizes = lock(&state.sizes);
    // The newest for a zone wins.
    sizes.retain(|z| (&z.device, &z.zone) != (&size.device, &size.zone));
    if sizes.len() >= SIZES {
        return Err("Too many at once: wait a moment.".into());
    }
    sizes.push(size);
    Ok(())
}

/// The view is open: it hears the colour for the next few seconds.
#[tauri::command]
pub fn watch_lighting(state: tauri::State<'_, LightingState>) -> LightingStatus {
    *lock(&state.watched) = Instant::now() + Duration::from_secs(5);
    state.status()
}

/// "Set up OpenRGB": its pinned installer downloaded and checked, then run after an
/// administrator prompt on this PC. Says what came of it.
#[tauri::command]
pub async fn set_up_openrgb(app: AppHandle) -> Result<String, String> {
    let state = app
        .try_state::<LightingState>()
        .ok_or("Clokrix is starting.")?;
    if !crate::edition::full(&app) {
        return Err("Ambient lighting is part of Clokrix Pro.".into());
    }
    if !cfg!(windows) {
        return Err("Clokrix sets up OpenRGB on Windows only.".into());
    }
    if setup::find().exe.is_some() {
        return Ok("OpenRGB is on this PC already.".into());
    }
    {
        let mut step = lock(&state.setting_up);
        if step.is_some() {
            return Err("OpenRGB's set-up is running already.".into());
        }
        *step = Some(SetupStep::Downloading);
    }
    tell(&app, &state);
    let dir = app
        .path()
        .app_local_data_dir()
        .ok()
        .map(|d| d.join("openrgb"));
    let worker = app.clone();
    let done = tauri::async_runtime::spawn_blocking(move || set_up(&worker, dir))
        .await
        .map_err(|e| e.to_string())
        .and_then(|r| r);
    *lock(&state.setting_up) = None;
    state.fresh.store(true, Ordering::SeqCst);
    tell(&app, &state);
    match done {
        Ok(setup::Installed::Done) => {
            log::info!("lighting: OpenRGB {} set up", setup::VERSION);
            Ok(format!(
                "OpenRGB {} is set up: Clokrix finds your devices in a moment.",
                setup::VERSION
            ))
        }
        Ok(setup::Installed::Restart) => {
            Ok("Almost: restart this PC to finish setting up OpenRGB.".into())
        }
        Err(e) => {
            log::warn!("lighting: OpenRGB not set up: {e}");
            Err(e)
        }
    }
}

/// "Set up MSI lighting" (2.6.4): the service downloads MSI's kit, checks it against its pin and
/// keeps its DLL, in the background; the view sees how it went in the status.
#[tauri::command]
pub async fn set_up_mystic(app: AppHandle) -> Result<(), String> {
    if !crate::edition::full(&app) {
        return Err("Ambient lighting is part of Clokrix Pro.".into());
    }
    let api = engine(&app).ok_or("Clokrix is starting.")?;
    tauri::async_runtime::spawn_blocking(move || api.set_up_mystic())
        .await
        .map_err(|e| e.to_string())??;
    if let Some(state) = app.try_state::<LightingState>() {
        state.mystic_look.store(true, Ordering::SeqCst);
    }
    Ok(())
}

/// MSI's own page for MSI Center, where Mystic Light comes from.
const MSI_CENTER_PAGE: &str = "https://www.msi.com/Landing/mystic-light-rgb-gaming-pc/download";

/// "Open MSI's page" in the Lighting view's steps (2.6.4): MSI's page, in the browser. Only this
/// one address: none comes from the page.
/// The Royal Kludge fade test (2.6.5, the owner's choice "Test custom mode"): "Fade red to
/// blue", then, once the keyboard has been unplugged and plugged back, "Check". The lighting
/// thread runs it.
#[tauri::command]
pub fn royal_test(
    state: tauri::State<'_, LightingState>,
    ask: royal::TestAsk,
) -> Result<(), String> {
    if !state.running.load(Ordering::SeqCst) {
        return Err("Turn ambient lighting on first.".into());
    }
    *lock(&state.royal_ask) = Some(ask);
    Ok(())
}

#[tauri::command]
pub fn open_msi_center_page() -> Result<(), String> {
    crate::edition::open_in_browser(MSI_CENTER_PAGE)
}

/// The download, then the install.
fn set_up(app: &AppHandle, dir: Option<PathBuf>) -> Result<setup::Installed, String> {
    let bytes = setup::download()?;
    if let Some(state) = app.try_state::<LightingState>() {
        *lock(&state.setting_up) = Some(SetupStep::Installing);
        tell(app, &state);
    }
    #[cfg(windows)]
    {
        let dir = dir.ok_or("Clokrix has no folder for the download.")?;
        let package = setup::Package::write(&bytes, &dir)?;
        setup::install(&package)
    }
    #[cfg(not(windows))]
    {
        let _ = (bytes, dir);
        Err("Clokrix sets up OpenRGB on Windows only.".into())
    }
}
