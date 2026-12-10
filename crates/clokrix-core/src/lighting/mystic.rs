//! Lighting through MSI Center's Mystic Light (2.6.4; the owner, 2026-11-29: "openRGB Still
//! can't change the color neither clokrix. Is there any other option to achieve this?", then
//! choosing "Through MSI Center (Recommended)"). OpenRGB finds their MSI board, but its colours
//! never reach the fans, while MSI Center's Mystic Light did change them. MSI's own Mystic Light
//! SDK sets colours through MSI Center: it needs MSI Center with Mystic Light running, and
//! administrator rights, so it runs in Clokrix's service (LocalSystem), on one thread of its own.
//!
//! Nothing of MSI's ships with Clokrix. When the owner presses Set up, the service downloads
//! MSI's kit from MSI, checks it against the size and SHA-256 pinned here, and keeps only its
//! 64-bit DLL in its own data folder, which only administrators can change. The DLL is checked
//! against its own pin again before it is loaded, by its full path.
//!
//! What may be written (docs/control-safety.md, "Lighting through MSI's Mystic Light kit"):
//! - only the areas the owner ticks;
//! - their style set to the single-colour style MSI's kit lists for each ([`SINGLE`]), then
//!   colours, at most 30 a second and only when the colour changes, or again after [`REFRESH`]
//!   (10 until the owner's "The light change on the keyboard and CPU is not at all smooth",
//!   2026-11-29);
//! - an area that refuses is put back and left alone; the others go on; one that has taken
//!   colours is tried again first, for [`PATIENCE`], and again after [`RETRY`] (2.6.5: on the
//!   owner's PC MSI's kit refuses one colour now and then, the owner's service.log showed);
//! - while MSI Center stalls, each colour is tried again, for at most [`PATIENCE`]; then the areas
//!   go back (2.6.5; the owner, 2026-12-09: "the CPU color sometime froze on any random color").
//!
//! The first try on the owner's PC (2026-11-29: "not able to tick the devices"): MSI Center
//! answered from the service with 4 lights, but none listed a style named "Steady". MSI's own
//! sample names the single-colour style "No animation", and meskill's wrapper "NoAnimation", so
//! any of those names is taken.
//!
//! Each area's style and colour are noted (`mystic-saved.json`) before its first change. They are
//! put back when lighting stops, when the app has not asked for 5 s, when the service stops, or
//! at the service's next start after a crash.
//!
//! MSI's API, read for behaviour from MSI's reference documentation and two wrappers (meskill's
//! mystic-light-sdk and RGB.NET.Devices.Msi; no code copied):
//! - `MLAPI_Initialize`;
//! - `MLAPI_GetDeviceInfo`: each device's type, such as "MSI_MB", and its count of LED areas,
//!   both as BSTR arrays;
//! - `MLAPI_GetLedInfo`: an area's name and styles;
//! - `MLAPI_GetLedStyle`, `MLAPI_SetLedStyle`, `MLAPI_GetLedColor` and `MLAPI_SetLedColor`.
//!
//! Each returns 0 or a code ([`words`]). The SDK is not safe to call from two threads at once.

use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::{mpsc, Arc, Mutex};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use ts_rs::TS;

use super::colour::Rgb8;
use super::LightDevice;
use crate::lock;

/// MSI's kit, where RGB.NET.Devices.Msi's README points to it. MSI's server sends it on from
/// another of its download servers, over HTTPS (`edition::https::fetch` follows that).
pub const URL: &str = "https://download.msi.com/uti_exe/Mystic_light_SDK.zip";
/// Its size in bytes, and its SHA-256: MSI's kit 1.0.0.8 of January 2022, downloaded on
/// 2026-11-29. It holds MSI's reference documentation, a 32-bit and a 64-bit DLL, and two
/// samples, and no licence or terms of use. Only the 64-bit DLL is kept.
pub const SIZE: usize = 1_030_509;
pub const SHA256: &str = "799f06c8cbaba8854d6b30883c3e15c2d992c0a86130427fdc7df5f5f2dc7307";
/// The 64-bit DLL inside it (in its folder `Mystic_light_SDK_1.0.0.08`), kept under this name,
/// with its size and SHA-256. Its version block says MysticLight_SDK 1.0.0.8, Micro-Star Int'l
/// Co., Ltd., and it carries a code signature; it uses only Windows' own DLLs.
pub const DLL: &str = "MysticLight_SDK_x64.dll";
pub const DLL_SIZE: usize = 411_960;
pub const DLL_SHA256: &str = "ad1bd5a464c120f086839631cf9cb7a56e8e7373209158e66c628a89be06d166";
/// The DLL's folder in the service's data folder.
pub const FOLDER: &str = "mystic-light";
/// The styles and colours to put back, in the service's data folder.
pub const SAVED: &str = "mystic-saved.json";
/// The names of the style that takes one colour, the first an area lists winning: "Steady"
/// (Mystic Light's own word, and RGB.NET's), "NoAnimation" (meskill's wrapper; MSI's sample
/// writes "No animation") and "Static". Case, spaces, `_` and `-` are ignored.
pub const SINGLE: [&str; 3] = ["Steady", "NoAnimation", "Static"];
/// An area's styles kept for the view, at most, and each name's length.
const MAX_STYLES: usize = 32;
const MAX_NAME: usize = 32;
/// The app sends a new colour at most this often: 30 a second, as OpenRGB's devices take it
/// (2.6.5; 10 a second before). Constructed: MSI's documentation gives no limit, and the worker
/// takes only the newest colour, so a kit slower than this sets the pace itself.
pub const GAP: Duration = Duration::from_millis(33);
/// An area takes a colour at most this often in the service: under [`GAP`], so that the app's
/// timing never makes it drop one.
pub const FLOOR: Duration = Duration::from_millis(15);
/// How fast MSI Center takes colours is told from this many rounds, the latest.
const ROUNDS: usize = 20;
/// The most colours a second there are to take.
pub const MOST: u32 = 30;
/// An area is sent its colour again this often while the colour stays the same, so that a colour
/// MSI Center missed does not stay wrong (2.6.5). Constructed; the app repeats its colour once a
/// second, so this is how often it is taken.
pub const REFRESH: Duration = Duration::from_secs(1);
/// How long MSI's kit may fail before Clokrix gives up on it (2.6.5). Until then each colour is
/// tried again, so that a moment's stall in MSI Center does not leave the lights on an old colour:
/// before, one "did not answer" stopped everything for [`RETRY`], the areas still on the last
/// colour sent. A light failing this long is put back; the kit failing this long is not answering,
/// and the areas go back. Constructed.
pub const PATIENCE: Duration = Duration::from_secs(5);
/// The app asks at least once a second while lighting is on. Silent this long, the areas go back.
pub const SILENCE: Duration = Duration::from_secs(5);
/// A kit that did not answer is asked again after this, while the app asks or notes remain; so is
/// a light that had taken colours and then refused them for [`PATIENCE`].
pub const RETRY: Duration = Duration::from_secs(30);
/// The app's asking counts this long.
const ASKED: Duration = Duration::from_secs(60);
/// Areas asked for in one go, at most.
pub const MAX_AREAS: usize = 64;

/// The codes MSI's kit returns.
pub const OK: i32 = 0;
pub const ERROR: i32 = -1;
pub const TIMEOUT: i32 = -2;
pub const NOT_IMPLEMENTED: i32 = -3;
pub const NOT_INITIALIZED: i32 = -4;
pub const INVALID_ARGUMENT: i32 = -101;
pub const DEVICE_NOT_FOUND: i32 = -102;
pub const NOT_SUPPORTED: i32 = -103;

/// A code in words, as a sentence for the view and the log.
pub fn words(code: i32) -> String {
    match code {
        ERROR => "MSI's kit reported an error.".into(),
        TIMEOUT => "MSI Center did not answer: is it running, with Mystic Light?".into(),
        NOT_IMPLEMENTED => "MSI Center's Mystic Light is missing or too old.".into(),
        NOT_INITIALIZED => "MSI's kit was not started.".into(),
        INVALID_ARGUMENT => "MSI's kit refused what Clokrix asked.".into(),
        DEVICE_NOT_FOUND => "MSI Center no longer has that light.".into(),
        NOT_SUPPORTED => "That light does not take this.".into(),
        c => format!("MSI's kit returned code {c}."),
    }
}

/// Where MSI's kit is, to Clokrix.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum MysticState {
    /// No service runs it: the app's own engine, or not Windows.
    #[default]
    NoService,
    /// MSI's kit is not downloaded.
    NotSetUp,
    /// It downloads now.
    SettingUp,
    /// It is loaded and MSI Center is asked; no answer yet.
    Starting,
    Answering,
    NotAnswering,
}

/// MSI's kit as the Lighting view shows it.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct MysticStatus {
    pub state: MysticState,
    /// Its areas, while it answers.
    pub areas: Vec<MysticArea>,
    /// Why it does not answer, or why the set-up failed, in words.
    pub note: Option<String>,
    /// While it takes the screen's colour: how many colours a second it keeps up with, at most
    /// [`MOST`] (2.6.5: fewer, and the lights change in steps).
    #[serde(default)]
    pub pace: Option<u32>,
}

/// A light MSI Center drives: an area of an MSI device, such as a board's header.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct MysticArea {
    /// MSI's device type, such as "MSI_MB".
    pub kind: String,
    pub index: u32,
    pub name: String,
    /// Its single-colour style, exactly as MSI's kit names it: then it can follow the screen.
    pub single: Option<String>,
    /// The styles it lists, cleaned for the view (at most 32).
    pub styles: Vec<String>,
    /// Why it refused the screen's colour, in words, until lighting is released.
    pub problem: Option<String>,
}

/// A light and the colour it is to take, as the app asks for it: each light with its own colour
/// balance (2.6.5).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AreaColour {
    /// [`area_id`].
    pub area: String,
    pub colour: Rgb8,
}

/// `s` without control characters, trimmed, at most `max` characters.
fn clean(s: &str, max: usize) -> String {
    let s: String = s.chars().filter(|c| !c.is_control()).take(max).collect();
    s.trim().to_owned()
}

/// A style name as compared: lower case, letters and digits only ("No animation" is
/// "noanimation").
fn plain(style: &str) -> String {
    style
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .map(|c| c.to_ascii_lowercase())
        .collect()
}

/// The single-colour style among `styles`, as MSI's kit names it ([`SINGLE`], in that order).
pub fn single(styles: &[String]) -> Option<String> {
    SINGLE.iter().find_map(|want| {
        styles
            .iter()
            .find(|s| s.chars().count() <= 64 && plain(s) == plain(want))
            .cloned()
    })
}

/// An area as MSI's kit names it, its name and styles cleaned for the view.
pub fn area(kind: &str, index: u32, name: &str, styles: &[String]) -> MysticArea {
    let name = clean(name, 64);
    MysticArea {
        kind: kind.to_owned(),
        index,
        name: if name.is_empty() {
            format!("Light {}", index + 1)
        } else {
            name
        },
        single: single(styles),
        styles: styles
            .iter()
            .map(|s| clean(s, MAX_NAME))
            .filter(|s| !s.is_empty())
            .take(MAX_STYLES)
            .collect(),
        problem: None,
    }
}

/// An area's lasting name in the settings: `mystic:{kind}:{index}`.
pub fn area_id(kind: &str, index: u32) -> String {
    format!("mystic:{kind}:{index}")
}

/// The area an id names, if it names one.
pub fn parse_id(id: &str) -> Option<(String, u32)> {
    let rest = id.strip_prefix("mystic:")?;
    let (kind, index) = rest.rsplit_once(':')?;
    let ok = !kind.is_empty()
        && kind.len() <= 32
        && kind.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_');
    ok.then_some(())?;
    Some((kind.to_owned(), index.parse().ok()?))
}

/// MSI's device types, in words.
pub fn kind_words(kind: &str) -> &'static str {
    match kind {
        "MSI_MB" => "Motherboard",
        "MSI_VGA" => "Graphics card",
        "MSI_MOUSE" => "Mouse",
        "MSI_KEYBOARD" => "Keyboard",
        "MSI_HEADSET" => "Headset",
        _ => "MSI device",
    }
}

/// Why an area cannot follow the screen, in words for the view, if it cannot.
pub fn why_not(a: &MysticArea) -> Option<String> {
    if let Some(p) = &a.problem {
        return Some(format!(
            "MSI Center refused its colour ({}); turn lighting off and on to try again",
            p.trim_end_matches('.')
        ));
    }
    if a.single.is_some() {
        return None;
    }
    Some(if a.styles.is_empty() {
        "MSI Center lists no styles for it, so it cannot follow the screen".into()
    } else {
        format!(
            "MSI Center offers no single-colour style for it, so it cannot follow the screen \
             (it offers: {})",
            a.styles.join(", ")
        )
    })
}

/// An area as the Lighting view lists it.
pub fn info(a: &MysticArea, picked: &[String]) -> LightDevice {
    let id = area_id(&a.kind, a.index);
    let note = why_not(a);
    LightDevice {
        picked: picked.contains(&id),
        id,
        name: a.name.clone(),
        kind: kind_words(&a.kind).to_owned(),
        leds: 0,
        direct: note.is_none(),
        slow: false,
        zones: Vec::new(),
        through: Some("MSI Center".into()),
        note,
    }
}

fn hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

/// `bytes` are `size` bytes long with SHA-256 `sha256`.
fn pinned(bytes: &[u8], size: usize, sha256: &str, what: &str) -> Result<(), String> {
    if sha256.len() != 64 || size == 0 {
        return Err(format!(
            "Clokrix has no pin for {what}: nothing was set up."
        ));
    }
    if bytes.len() != size {
        return Err(format!(
            "{what} is not the one Clokrix knows ({} bytes, not {size}): nothing was set up.",
            bytes.len()
        ));
    }
    if hex(bytes) != sha256 {
        return Err(format!(
            "{what} is not the one Clokrix knows (its SHA-256 differs): nothing was set up."
        ));
    }
    Ok(())
}

/// What Clokrix knows of MSI's kit: the zip's size and SHA-256, and its DLL's.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Pins {
    pub size: usize,
    pub sha256: String,
    pub dll_size: usize,
    pub dll_sha256: String,
}

impl Pins {
    /// MSI's kit as pinned above.
    pub fn msi() -> Self {
        Self {
            size: SIZE,
            sha256: SHA256.into(),
            dll_size: DLL_SIZE,
            dll_sha256: DLL_SHA256.into(),
        }
    }

    /// Both are pinned: a size, and a SHA-256 in hex.
    pub fn known(&self) -> bool {
        let sha = |s: &str| s.len() == 64 && s.bytes().all(|b| b.is_ascii_hexdigit());
        self.size > 0 && self.dll_size > 0 && sha(&self.sha256) && sha(&self.dll_sha256)
    }

    /// The download is the kit pinned.
    pub fn verify(&self, bytes: &[u8]) -> Result<(), String> {
        pinned(bytes, self.size, &self.sha256, "MSI's lighting kit")
    }

    /// The DLL is the one pinned.
    pub fn verify_dll(&self, bytes: &[u8]) -> Result<(), String> {
        pinned(bytes, self.dll_size, &self.dll_sha256, "MSI's lighting DLL")
    }
}

/// Why Set up MSI lighting is refused while the kit is not pinned.
pub const NOT_PINNED: &str =
    "This version of Clokrix can't set up MSI lighting yet: it doesn't know MSI's kit.";

fn u16_at(b: &[u8], at: usize) -> Option<usize> {
    Some(u16::from_le_bytes(b.get(at..at + 2)?.try_into().ok()?) as usize)
}

fn u32_at(b: &[u8], at: usize) -> Option<usize> {
    Some(u32::from_le_bytes(b.get(at..at + 4)?.try_into().ok()?) as usize)
}

/// The file named `name` (in any folder, case ignored) out of the zip archive `zip`, at most `max`
/// bytes: stored or deflated, the only methods taken. Its central directory says where it is.
pub fn unzip(zip: &[u8], name: &str, max: usize) -> Result<Vec<u8>, String> {
    const END: [u8; 4] = [0x50, 0x4b, 0x05, 0x06];
    const CENTRAL: [u8; 4] = [0x50, 0x4b, 0x01, 0x02];
    const LOCAL: [u8; 4] = [0x50, 0x4b, 0x03, 0x04];
    let bad = || "MSI's kit is not a zip archive Clokrix reads".to_owned();
    // The end record is in the last 22 bytes and a comment of up to 64 KiB.
    let from = zip.len().saturating_sub(22 + 0xffff);
    let end = (from..zip.len().saturating_sub(21))
        .rev()
        .find(|&i| zip[i..i + 4] == END)
        .ok_or_else(bad)?;
    let count = u16_at(zip, end + 10).ok_or_else(bad)?;
    let mut at = u32_at(zip, end + 16).ok_or_else(bad)?;
    let mut found = None;
    for _ in 0..count {
        if zip.get(at..at + 4) != Some(&CENTRAL[..]) {
            return Err(bad());
        }
        let method = u16_at(zip, at + 10).ok_or_else(bad)?;
        let packed = u32_at(zip, at + 20).ok_or_else(bad)?;
        let size = u32_at(zip, at + 24).ok_or_else(bad)?;
        let name_len = u16_at(zip, at + 28).ok_or_else(bad)?;
        let extra = u16_at(zip, at + 30).ok_or_else(bad)?;
        let comment = u16_at(zip, at + 32).ok_or_else(bad)?;
        let local = u32_at(zip, at + 42).ok_or_else(bad)?;
        let path = zip.get(at + 46..at + 46 + name_len).ok_or_else(bad)?;
        let path = String::from_utf8_lossy(path);
        let file = path.rsplit(['/', '\\']).next().unwrap_or_default();
        if file.eq_ignore_ascii_case(name) {
            if found.is_some() {
                return Err(format!("MSI's kit has more than one {name}"));
            }
            found = Some((method, packed, size, local));
        }
        at += 46 + name_len + extra + comment;
    }
    let (method, packed, size, local) = found.ok_or_else(|| format!("MSI's kit has no {name}"))?;
    if size > max {
        return Err(format!("{name} in MSI's kit is too large"));
    }
    if zip.get(local..local + 4) != Some(&LOCAL[..]) {
        return Err(bad());
    }
    let start = local
        + 30
        + u16_at(zip, local + 26).ok_or_else(bad)?
        + u16_at(zip, local + 28).ok_or_else(bad)?;
    let data = zip.get(start..start + packed).ok_or_else(bad)?;
    let out = match method {
        0 => data.to_vec(),
        8 => {
            let mut out = Vec::with_capacity(size);
            flate2::read::DeflateDecoder::new(data)
                .take(max as u64 + 1)
                .read_to_end(&mut out)
                .map_err(|_| bad())?;
            out
        }
        m => {
            return Err(format!(
                "{name} in MSI's kit is packed in a way Clokrix doesn't read ({m})"
            ))
        }
    };
    if out.len() != size {
        return Err(bad());
    }
    Ok(out)
}

/// The DLL out of MSI's kit, each checked against its pin.
pub fn dll_from_kit(zip: &[u8], pins: &Pins) -> Result<Vec<u8>, String> {
    pins.verify(zip)?;
    let dll = unzip(zip, DLL, 16 << 20)?;
    pins.verify_dll(&dll)?;
    Ok(dll)
}

/// An area's style and colour before Clokrix's first change, to put back.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SavedArea {
    pub kind: String,
    pub index: u32,
    pub style: String,
    pub colour: Option<Rgb8>,
}

/// An area: its device type and index.
pub type Key = (String, u32);

impl SavedArea {
    fn key(&self) -> Key {
        (self.kind.clone(), self.index)
    }
}

/// MSI's kit as the worker uses it (a stand-in in tests).
pub trait Sdk {
    /// Starts it (again) and lists the areas.
    fn start(&mut self) -> Result<Vec<MysticArea>, i32>;
    fn style(&mut self, kind: &str, index: u32) -> Result<String, i32>;
    fn set_style(&mut self, kind: &str, index: u32, style: &str) -> Result<(), i32>;
    fn colour(&mut self, kind: &str, index: u32) -> Result<Rgb8, i32>;
    fn set_colour(&mut self, kind: &str, index: u32, colour: Rgb8) -> Result<(), i32>;
}

/// Puts `s` back: its style, then its colour where the style takes one.
fn put_back_one(sdk: &mut dyn Sdk, s: &SavedArea) -> Result<(), i32> {
    sdk.set_style(&s.kind, s.index, &s.style)?;
    if let Some(c) = s.colour {
        match sdk.set_colour(&s.kind, s.index, c) {
            Ok(()) | Err(NOT_SUPPORTED) => {}
            Err(e) => return Err(e),
        }
    }
    Ok(())
}

/// Codes that say MSI's kit itself is not answering, rather than one area refusing.
fn kit_down(code: i32) -> bool {
    matches!(code, TIMEOUT | NOT_INITIALIZED)
}

/// Codes that say an area cannot take what was asked, whenever asked: one that has never taken a
/// colour is put back at once. Others ("reported an error", or a code MSI does not document) are
/// tried again for [`PATIENCE`], and so is every code from an area that has taken colours: on the
/// owner's PC (service.log, 2026-11-30 to 2026-12-09), MSI's kit answered "refused what Clokrix
/// asked" (`INVALID_ARGUMENT`) or -20 to one colour now and then, on a light that had taken
/// hundreds and took the next one.
fn lasting(code: i32) -> bool {
    matches!(
        code,
        NOT_IMPLEMENTED | INVALID_ARGUMENT | DEVICE_NOT_FOUND | NOT_SUPPORTED
    )
}

/// The areas Clokrix drives: what each was before, those in their single-colour style now, and
/// what each was sent.
#[derive(Debug, Default)]
pub struct Driver {
    pub saved: Vec<SavedArea>,
    held: HashSet<Key>,
    sent: HashMap<Key, (Rgb8, Instant)>,
    /// Areas failing since then, tried again until [`PATIENCE`] has passed.
    failing: HashMap<Key, Instant>,
    /// Areas that have taken a colour since the service started.
    proven: HashSet<Key>,
    /// How long the latest rounds of colours took MSI's kit, the newest last.
    took: std::collections::VecDeque<Duration>,
}

/// The colours a second a kit keeps up with, from how long its latest rounds took: at most
/// [`MOST`]; none until a few rounds are in.
pub fn pace_of(took: &[Duration]) -> Option<u32> {
    if took.len() < 5 {
        return None;
    }
    let mean = took.iter().sum::<Duration>().as_secs_f64() / took.len() as f64;
    let n = if mean > 0.0 {
        1.0 / mean
    } else {
        f64::INFINITY
    };
    Some((n.floor() as u32).clamp(1, MOST))
}

impl Driver {
    /// With the notes a crash left.
    pub fn new(saved: Vec<SavedArea>) -> Self {
        Self {
            saved,
            ..Self::default()
        }
    }

    /// Some area is in Clokrix's single colour now, or being tried.
    pub fn holding(&self) -> bool {
        !self.held.is_empty() || !self.failing.is_empty()
    }

    /// `k` has taken a colour since the service started: a refusal from it is tried again.
    pub fn proven(&self, k: &Key) -> bool {
        self.proven.contains(k)
    }

    /// The colours a second MSI's kit keeps up with, while some area is held ([`pace_of`]).
    pub fn pace(&self) -> Option<u32> {
        if !self.holding() {
            return None;
        }
        pace_of(&self.took.iter().copied().collect::<Vec<_>>())
    }

    /// `colour` on `areas`, each with its single-colour style: each noted and put in that style
    /// first, then sent when it changed and its gap has passed, and again after [`REFRESH`].
    /// Areas no longer asked for go back. An area that refuses for good, or fails for
    /// [`PATIENCE`], is put back and returned with its code, and the others go on; one that fails
    /// for less is tried again with the next colour. A code that says the kit itself is not
    /// answering ends the round (the worker tries again, for [`PATIENCE`]).
    pub fn colour(
        &mut self,
        sdk: &mut dyn Sdk,
        areas: &[(Key, String)],
        colour: Rgb8,
        now: Instant,
    ) -> Result<Vec<(Key, i32)>, i32> {
        let each: Vec<(Key, String, Rgb8)> = areas
            .iter()
            .map(|(k, s)| (k.clone(), s.clone(), colour))
            .collect();
        self.colours(sdk, &each, now)
    }

    /// As [`Driver::colour`], each area with a colour of its own.
    pub fn colours(
        &mut self,
        sdk: &mut dyn Sdk,
        areas: &[(Key, String, Rgb8)],
        now: Instant,
    ) -> Result<Vec<(Key, i32)>, i32> {
        let gone: Vec<Key> = self
            .held
            .iter()
            .chain(self.failing.keys())
            .filter(|k| !areas.iter().any(|(a, _, _)| a == *k))
            .cloned()
            .collect();
        if !gone.is_empty() {
            self.put_back(sdk, Some(&gone));
        }
        let mut refused = Vec::new();
        let started = Instant::now();
        let mut sent = false;
        for (k, style, colour) in areas {
            match self.drive(sdk, k, style, *colour, now) {
                Ok(s) => {
                    sent |= s;
                    if let Some(since) = self.failing.remove(k) {
                        log::info!(
                            "mystic light: {} {} takes colours again, after {} ms",
                            k.0,
                            k.1,
                            now.saturating_duration_since(since).as_millis()
                        );
                    }
                }
                Err(code) if kit_down(code) => return Err(code),
                Err(code) => {
                    let first = !self.failing.contains_key(k);
                    let since = *self.failing.entry(k.clone()).or_insert(now);
                    let for_good = lasting(code) && !self.proven.contains(k);
                    if !for_good && now.saturating_duration_since(since) < PATIENCE {
                        // Its style set again first next time, in case MSI Center changed it.
                        self.held.remove(k);
                        if first {
                            log::info!(
                                "mystic light: {} {}: {} Tried again.",
                                k.0,
                                k.1,
                                words(code)
                            );
                        }
                        continue;
                    }
                    log::info!("mystic light: {} {} refused: {}", k.0, k.1, words(code));
                    self.put_back(sdk, Some(std::slice::from_ref(k)));
                    refused.push((k.clone(), code));
                }
            }
        }
        // How long MSI's kit took for a round that sent colours.
        if sent {
            if self.took.len() >= ROUNDS {
                self.took.pop_front();
            }
            self.took.push_back(started.elapsed());
        }
        Ok(refused)
    }

    /// One area: noted, put in `style`, and sent `colour` when due. Says whether it was sent.
    fn drive(
        &mut self,
        sdk: &mut dyn Sdk,
        k: &Key,
        style: &str,
        colour: Rgb8,
        now: Instant,
    ) -> Result<bool, i32> {
        if !self.held.contains(k) {
            // A note a crash left is the one to keep: it is from before Clokrix's style.
            if !self.saved.iter().any(|s| s.key() == *k) {
                let was_style = sdk.style(&k.0, k.1)?;
                let was = sdk.colour(&k.0, k.1).ok();
                self.saved.push(SavedArea {
                    kind: k.0.clone(),
                    index: k.1,
                    style: was_style,
                    colour: was,
                });
            }
            // Held once in its style: one that failed to take it is set again next time.
            sdk.set_style(&k.0, k.1, style)?;
            self.held.insert(k.clone());
            self.sent.remove(k);
            log::info!("mystic light: {} {} in {style}", k.0, k.1);
        }
        let due = self.sent.get(k).is_none_or(|(was, at)| {
            let since = now.saturating_duration_since(*at);
            (*was != colour && since >= FLOOR) || since >= REFRESH
        });
        if due {
            sdk.set_colour(&k.0, k.1, colour)?;
            self.sent.insert(k.clone(), (colour, now));
            self.proven.insert(k.clone());
        }
        Ok(due)
    }

    /// Puts back the areas noted (`only`: those), forgetting the notes of those put back or gone.
    /// Once MSI's kit does not answer, the rest are kept untried, for when it answers again.
    pub fn put_back(&mut self, sdk: &mut dyn Sdk, only: Option<&[Key]>) {
        let mut kept = Vec::new();
        let mut down = false;
        match only {
            None => self.failing.clear(),
            Some(o) => self.failing.retain(|k, _| !o.contains(k)),
        }
        for s in std::mem::take(&mut self.saved) {
            let k = s.key();
            if only.is_some_and(|o| !o.contains(&k)) {
                kept.push(s);
                continue;
            }
            self.held.remove(&k);
            self.sent.remove(&k);
            if self.held.is_empty() {
                self.took.clear();
            }
            if down {
                kept.push(s);
                continue;
            }
            match put_back_one(sdk, &s) {
                Ok(()) => log::info!("mystic light: {} {} back in {}", s.kind, s.index, s.style),
                Err(DEVICE_NOT_FOUND) => {
                    log::info!("mystic light: {} {} is gone", s.kind, s.index);
                }
                Err(e) => {
                    log::info!(
                        "mystic light: {} {} not put back: {}",
                        s.kind,
                        s.index,
                        words(e)
                    );
                    down = kit_down(e);
                    kept.push(s);
                }
            }
        }
        self.saved = kept;
    }
}

/// What the app asks of the worker.
enum Cmd {
    Look,
    SetUp,
    Colour(Vec<(Key, Rgb8)>),
    Release,
    Stop,
}

/// How the worker loads MSI's DLL.
pub type Loader = Box<dyn Fn(&Path) -> Result<Box<dyn Sdk>, String> + Send>;
/// How it downloads MSI's kit.
pub type Fetcher = Box<dyn Fn() -> Result<Vec<u8>, String> + Send>;

/// What the worker is given: what it knows of MSI's kit, and how it loads and downloads it
/// (stand-ins in tests).
pub struct Hooks {
    pub pins: Pins,
    pub load: Loader,
    pub fetch: Fetcher,
}

impl Hooks {
    /// MSI's DLL and the pinned download.
    pub fn real() -> Self {
        let pins = Pins::msi();
        let check = pins.clone();
        Self {
            load: Box::new(move |path| {
                #[cfg(windows)]
                {
                    native::Dll::load(path, &check).map(|d| Box::new(d) as Box<dyn Sdk>)
                }
                #[cfg(not(windows))]
                {
                    let _ = (path, &check);
                    Err("MSI's kit runs on Windows only".into())
                }
            }),
            fetch: Box::new(|| {
                crate::edition::https::fetch(URL, SIZE)
                    .map_err(|e| format!("MSI's lighting kit did not download: {e}"))
            }),
            pins,
        }
    }
}

/// MSI's kit in the service: one thread owns it, the app's requests reach it through a channel.
pub struct Mystic {
    dir: PathBuf,
    status: Arc<Mutex<MysticStatus>>,
    tx: Mutex<Option<mpsc::Sender<Cmd>>>,
    hooks: Mutex<Option<Hooks>>,
    worker: Mutex<Option<std::thread::JoinHandle<()>>>,
    /// MSI's kit is pinned: without that, nothing is downloaded.
    pinned: bool,
}

impl Mystic {
    /// Kept in `dir` (the service's data folder). The worker starts at once when a crash left
    /// notes, to put them back; otherwise when the app first asks.
    pub fn new(dir: PathBuf, hooks: Hooks) -> Self {
        let m = Self {
            status: Arc::new(Mutex::new(MysticStatus {
                state: if dll_path(&dir).exists() {
                    MysticState::Starting
                } else {
                    MysticState::NotSetUp
                },
                ..MysticStatus::default()
            })),
            dir,
            tx: Mutex::new(None),
            pinned: hooks.pins.known(),
            hooks: Mutex::new(Some(hooks)),
            worker: Mutex::new(None),
        };
        if !read_saved(&m.dir).is_empty() {
            m.send(Cmd::Look);
        }
        m
    }

    fn send(&self, cmd: Cmd) {
        let mut tx = lock(&self.tx);
        if tx.is_none() {
            let Some(hooks) = lock(&self.hooks).take() else {
                return;
            };
            let (send, recv) = mpsc::channel();
            let (dir, status) = (self.dir.clone(), Arc::clone(&self.status));
            match std::thread::Builder::new()
                .name("clokrix-mystic-light".into())
                .spawn(move || run(&dir, &status, &recv, &hooks))
            {
                Ok(h) => {
                    *lock(&self.worker) = Some(h);
                    *tx = Some(send);
                }
                Err(e) => {
                    log::warn!("mystic light: not started: {e}");
                    return;
                }
            }
        }
        if let Some(tx) = tx.as_ref() {
            let _ = tx.send(cmd);
        }
    }

    /// How it is now; the worker loads MSI's kit if it is set up.
    pub fn status(&self) -> MysticStatus {
        self.send(Cmd::Look);
        lock(&self.status).clone()
    }

    /// Downloads MSI's kit, checks it and keeps its DLL (in the background).
    pub fn set_up(&self) -> Result<(), String> {
        if !self.pinned {
            return Err(NOT_PINNED.into());
        }
        let mut s = lock(&self.status);
        if s.state == MysticState::SettingUp {
            return Err("MSI's lighting kit is being set up already.".into());
        }
        s.state = MysticState::SettingUp;
        s.note = None;
        drop(s);
        self.send(Cmd::SetUp);
        Ok(())
    }

    /// `colour` on the areas `ids` names (others are ignored).
    pub fn colour(&self, ids: &[String], colour: Rgb8) -> Result<(), String> {
        let each: Vec<AreaColour> = ids
            .iter()
            .map(|id| AreaColour {
                area: id.clone(),
                colour,
            })
            .collect();
        self.colours(&each)
    }

    /// Each area named its own colour (others are ignored).
    pub fn colours(&self, areas: &[AreaColour]) -> Result<(), String> {
        if areas.len() > MAX_AREAS {
            return Err("Too many lights at once.".into());
        }
        let each: Vec<(Key, Rgb8)> = areas
            .iter()
            .filter_map(|a| Some((parse_id(&a.area)?, a.colour)))
            .collect();
        self.send(Cmd::Colour(each));
        Ok(())
    }

    /// Every area back as it was.
    pub fn release(&self) {
        if lock(&self.tx).is_some() {
            self.send(Cmd::Release);
        }
    }

    /// Every area back, then the worker ends (waiting a moment for it).
    pub fn shutdown(&self) {
        if let Some(tx) = lock(&self.tx).take() {
            let _ = tx.send(Cmd::Stop);
        }
        if let Some(h) = lock(&self.worker).take() {
            let until = Instant::now() + Duration::from_secs(3);
            while !h.is_finished() && Instant::now() < until {
                std::thread::sleep(Duration::from_millis(20));
            }
            if h.is_finished() {
                let _ = h.join();
            }
        }
    }
}

impl Drop for Mystic {
    fn drop(&mut self) {
        self.shutdown();
    }
}

/// Where the DLL is kept.
pub fn dll_path(dir: &Path) -> PathBuf {
    dir.join(FOLDER).join(DLL)
}

fn read_saved(dir: &Path) -> Vec<SavedArea> {
    match crate::files::read_json::<Vec<SavedArea>>(&dir.join(SAVED), |_| Ok(())) {
        Ok(v) => v.unwrap_or_default(),
        Err(e) => {
            log::warn!("mystic light: {SAVED}: {e}");
            Vec::new()
        }
    }
}

fn write_saved(dir: &Path, saved: &[SavedArea]) {
    let path = dir.join(SAVED);
    let done = if saved.is_empty() {
        match std::fs::remove_file(&path) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e),
            _ => Ok(()),
        }
    } else {
        crate::files::write_json(&path, &saved)
    };
    if let Err(e) = done {
        log::warn!("mystic light: cannot write {}: {e}", path.display());
    }
}

/// Downloads MSI's kit and keeps its DLL.
fn set_up(dir: &Path, hooks: &Hooks) -> Result<(), String> {
    let dll = dll_from_kit(&(hooks.fetch)()?, &hooks.pins)?;
    let path = dll_path(dir);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("Clokrix cannot keep it: {e}"))?;
    }
    crate::files::write_atomic(&path, &dll).map_err(|e| format!("Clokrix cannot keep it: {e}"))
}

/// Areas that refused: why, in words, and when one is tried again (none: not until lighting is
/// released or MSI's kit restarts).
type Refused = HashMap<Key, (String, Option<Instant>)>;

/// Forgets the refused areas whose time to be tried again has come; says whether there were any.
fn forget_due(refused: &mut Refused, now: Instant) -> bool {
    let before = refused.len();
    refused.retain(|_, (_, again)| again.is_none_or(|t| now < t));
    refused.len() != before
}

/// The worker: until told to stop, the app's colours to the areas, through MSI's kit.
fn run(dir: &Path, status: &Mutex<MysticStatus>, rx: &mpsc::Receiver<Cmd>, hooks: &Hooks) {
    let set = |state: MysticState, areas: Vec<MysticArea>, note: Option<String>| {
        *lock(status) = MysticStatus {
            state,
            areas,
            note,
            pace: None,
        };
    };
    let mut sdk: Option<Box<dyn Sdk>> = None;
    let mut ready = false;
    let mut driver = Driver::new(read_saved(dir));
    let mut written = driver.saved.clone();
    let mut retry_at = Instant::now();
    let mut asked = Instant::now();
    let mut heard = Instant::now();
    let mut failed: Option<String> = None;
    // MSI's kit not answering a colour since then: tried again until PATIENCE has passed.
    let mut stalled: Option<Instant> = None;
    // Areas that refused, with why, left alone until lighting is released or the kit restarts;
    // one that had taken colours, only until the time given.
    let mut refused: Refused = HashMap::new();
    let show_refused = |refused: &Refused| {
        for a in &mut lock(status).areas {
            a.problem = refused.get(&(a.kind.clone(), a.index)).map(|r| r.0.clone());
        }
    };
    loop {
        // The newest colour wins; a stop, a set-up and a release are each kept.
        let mut stop = false;
        let mut setup = false;
        let mut release = false;
        let mut colour: Option<Vec<(Key, Rgb8)>> = None;
        let first = rx.recv_timeout(Duration::from_millis(500));
        let disconnected = matches!(first, Err(mpsc::RecvTimeoutError::Disconnected));
        for cmd in first.into_iter().chain(rx.try_iter()) {
            match cmd {
                Cmd::Look => asked = Instant::now(),
                Cmd::SetUp => setup = true,
                Cmd::Colour(each) => {
                    asked = Instant::now();
                    colour = Some(each);
                }
                Cmd::Release => {
                    release = true;
                    colour = None;
                }
                Cmd::Stop => stop = true,
            }
        }
        let now = Instant::now();

        if setup {
            match set_up(dir, hooks) {
                Ok(()) => {
                    log::info!("mystic light: MSI's kit set up");
                    set(MysticState::Starting, Vec::new(), None);
                    retry_at = now;
                }
                Err(e) => {
                    log::warn!("mystic light: {e}");
                    let state = if dll_path(dir).exists() {
                        MysticState::Starting
                    } else {
                        MysticState::NotSetUp
                    };
                    set(state, Vec::new(), Some(e));
                }
            }
        }

        // MSI's kit, loaded once (a vendor library stays loaded) and started again after a
        // failure, while the app asks or notes remain to put back.
        let wanted = now.saturating_duration_since(asked) < ASKED || !driver.saved.is_empty();
        if !ready && wanted && now >= retry_at && !stop {
            let path = dll_path(dir);
            if sdk.is_none() && path.exists() {
                match (hooks.load)(&path) {
                    Ok(s) => sdk = Some(s),
                    Err(e) => {
                        if failed.as_deref() != Some(e.as_str()) {
                            log::warn!("mystic light: {e}");
                            failed = Some(e.clone());
                        }
                        set(MysticState::NotAnswering, Vec::new(), Some(e));
                        retry_at = now + RETRY;
                    }
                }
            } else if !path.exists() {
                let note = lock(status).note.clone();
                set(MysticState::NotSetUp, Vec::new(), note);
                retry_at = now + RETRY;
            }
            if let Some(s) = sdk.as_mut() {
                match s.start() {
                    Ok(areas) => {
                        log::info!(
                            "mystic light: MSI Center answers: {}",
                            areas
                                .iter()
                                .map(|a| format!(
                                    "{} {} {} ({})",
                                    a.kind,
                                    a.index,
                                    a.name,
                                    a.single.as_deref().unwrap_or("no single-colour style")
                                ))
                                .collect::<Vec<_>>()
                                .join(", ")
                        );
                        ready = true;
                        failed = None;
                        refused.clear();
                        set(MysticState::Answering, areas, None);
                        // What a crash left, back first.
                        driver.put_back(s.as_mut(), None);
                    }
                    Err(code) => {
                        let said = words(code);
                        if failed.as_deref() != Some(said.as_str()) {
                            log::info!("mystic light: not answering ({code}): {said}");
                            failed = Some(said.clone());
                        }
                        set(MysticState::NotAnswering, Vec::new(), Some(said));
                        retry_at = now + RETRY;
                    }
                }
            }
        }

        if let (true, Some(s)) = (ready, sdk.as_mut()) {
            if let Some(each) = colour {
                heard = now;
                if forget_due(&mut refused, now) {
                    show_refused(&refused);
                }
                // Each area asked for with its single-colour style, as MSI's kit listed it; those
                // without one, or that refused, are left alone.
                let areas: Vec<(Key, String, Rgb8)> = {
                    let st = lock(status);
                    each.iter()
                        .filter(|(k, _)| !refused.contains_key(k))
                        .filter_map(|(k, c)| {
                            let a = st.areas.iter().find(|a| a.kind == k.0 && a.index == k.1)?;
                            Some((k.clone(), a.single.clone()?, *c))
                        })
                        .collect()
                };
                let result = driver.colours(s.as_mut(), &areas, now);
                let pace = driver.pace();
                let was = std::mem::replace(&mut lock(status).pace, pace);
                if let (Some(n), None) = (pace, was) {
                    log::info!("mystic light: MSI Center takes up to {n} colours a second");
                }
                match result {
                    Ok(no) => {
                        if let Some(since) = stalled.take() {
                            log::info!(
                                "mystic light: MSI Center answers again, after {} ms",
                                now.saturating_duration_since(since).as_millis()
                            );
                        }
                        if !no.is_empty() {
                            for (k, code) in no {
                                let again = driver.proven(&k).then(|| now + RETRY);
                                refused.insert(k, (words(code), again));
                            }
                            show_refused(&refused);
                        }
                    }
                    Err(code) => {
                        // A stall: the next colour tries again. Only one that lasts ends it, and
                        // then the areas go back rather than stay on the last colour sent.
                        let since = *stalled.get_or_insert_with(|| {
                            log::info!("mystic light: {} Tried again.", words(code));
                            now
                        });
                        if now.saturating_duration_since(since) >= PATIENCE {
                            log::info!(
                                "mystic light: {} For {} s: the lights go back.",
                                words(code),
                                now.saturating_duration_since(since).as_secs()
                            );
                            stalled = None;
                            driver.put_back(s.as_mut(), None);
                            ready = false;
                            set(MysticState::NotAnswering, Vec::new(), Some(words(code)));
                            retry_at = now + RETRY;
                        }
                    }
                }
            }
            let silent = now.saturating_duration_since(heard) >= SILENCE;
            if release || stop || disconnected || (silent && driver.holding()) {
                driver.put_back(s.as_mut(), None);
                lock(status).pace = None;
                stalled = None;
            }
        }
        if release && !refused.is_empty() {
            refused.clear();
            show_refused(&refused);
        }
        if driver.saved != written {
            write_saved(dir, &driver.saved);
            written = driver.saved.clone();
        }
        if stop || disconnected {
            break;
        }
    }
}

#[cfg(windows)]
mod native {
    //! MSI's DLL, loaded by its full path, its functions called on the worker thread only.

    use std::ffi::CStr;
    use std::path::Path;
    use std::ptr::{null, null_mut};

    use windows::core::{BSTR, HSTRING, PCSTR};
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED, SAFEARRAY};
    use windows::Win32::System::LibraryLoader::{
        GetProcAddress, LoadLibraryExW, LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR,
        LOAD_LIBRARY_SEARCH_SYSTEM32,
    };
    use windows::Win32::System::Ole::{
        SafeArrayAccessData, SafeArrayDestroy, SafeArrayGetLBound, SafeArrayGetUBound,
        SafeArrayUnaccessData,
    };

    use super::{area, MysticArea, Pins, Rgb8, Sdk, OK};

    /// An export as `GetProcAddress` gives it.
    type Raw = unsafe extern "system" fn() -> isize;
    type Initialize = unsafe extern "C" fn() -> i32;
    type GetDeviceInfo = unsafe extern "C" fn(*mut *mut SAFEARRAY, *mut *mut SAFEARRAY) -> i32;
    type GetLedInfo =
        unsafe extern "C" fn(*const u16, u32, *mut *const u16, *mut *mut SAFEARRAY) -> i32;
    type GetLedStyle = unsafe extern "C" fn(*const u16, u32, *mut *const u16) -> i32;
    type SetLedStyle = unsafe extern "C" fn(*const u16, u32, *const u16) -> i32;
    type GetLedColor = unsafe extern "C" fn(*const u16, u32, *mut u32, *mut u32, *mut u32) -> i32;
    type SetLedColor = unsafe extern "C" fn(*const u16, u32, u32, u32, u32) -> i32;

    pub struct Dll {
        initialize: Initialize,
        device_info: GetDeviceInfo,
        led_info: GetLedInfo,
        get_style: GetLedStyle,
        set_style: SetLedStyle,
        get_colour: GetLedColor,
        set_colour: SetLedColor,
    }

    /// A BSTR's pointer, as the DLL takes it (`BSTR` is a transparent pointer).
    fn raw(b: &BSTR) -> *const u16 {
        // SAFETY: BSTR is `#[repr(transparent)]` over `*const u16`.
        unsafe { std::mem::transmute_copy(b) }
    }

    /// A BSTR the DLL gave, taken and freed.
    ///
    /// # Safety
    /// `p` is null or a BSTR the caller owns.
    unsafe fn take(p: *const u16) -> String {
        if p.is_null() {
            String::new()
        } else {
            // SAFETY: the caller owns `p`; it is freed when the BSTR drops.
            unsafe { BSTR::from_raw(p) }.to_string()
        }
    }

    /// A one-dimensional SAFEARRAY of BSTRs the DLL gave, read and destroyed.
    ///
    /// # Safety
    /// `sa` is null or a SAFEARRAY of BSTRs the caller owns.
    unsafe fn strings(sa: *mut SAFEARRAY) -> Vec<String> {
        if sa.is_null() {
            return Vec::new();
        }
        let mut out = Vec::new();
        // SAFETY: `sa` is a valid SAFEARRAY; its data is read between access and unaccess, each
        // element borrowed (never freed here: SafeArrayDestroy frees them).
        unsafe {
            let lo = SafeArrayGetLBound(sa, 1).unwrap_or(0);
            let hi = SafeArrayGetUBound(sa, 1).unwrap_or(-1);
            let n = usize::try_from(i64::from(hi) - i64::from(lo) + 1).unwrap_or(0);
            let mut data = null_mut();
            if SafeArrayAccessData(sa, &mut data).is_ok() && !data.is_null() {
                let items = data as *const *const u16;
                for i in 0..n.min(256) {
                    let p = *items.add(i);
                    if !p.is_null() {
                        let b = std::mem::ManuallyDrop::new(BSTR::from_raw(p));
                        out.push(b.to_string());
                    } else {
                        out.push(String::new());
                    }
                }
                let _ = SafeArrayUnaccessData(sa);
            }
            let _ = SafeArrayDestroy(sa);
        }
        out
    }

    fn ok(code: i32) -> Result<(), i32> {
        if code == OK {
            Ok(())
        } else {
            Err(code)
        }
    }

    impl Dll {
        /// The DLL at `path`, if it is the one pinned.
        pub fn load(path: &Path, pins: &Pins) -> Result<Self, String> {
            let bytes = std::fs::read(path).map_err(|e| format!("MSI's lighting DLL: {e}"))?;
            pins.verify_dll(&bytes)?;
            // SAFETY: COM for this thread (the worker's), as MSI's kit may use it.
            let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
            // SAFETY: a full path; the DLL's own folder and System32 only for what it needs.
            let module = unsafe {
                LoadLibraryExW(
                    &HSTRING::from(path.as_os_str()),
                    None,
                    LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32,
                )
            }
            .map_err(|e| format!("MSI's lighting DLL did not load: {e}"))?;
            let find = |name: &CStr| {
                // SAFETY: a loaded module and a NUL-terminated name.
                unsafe { GetProcAddress(module, PCSTR(name.as_ptr().cast())) }
                    .ok_or_else(|| format!("MSI's lighting DLL has no {}", name.to_string_lossy()))
            };
            // SAFETY: each export cast to its type as MSI's reference documentation gives it.
            unsafe {
                Ok(Self {
                    initialize: std::mem::transmute::<Raw, Initialize>(find(c"MLAPI_Initialize")?),
                    device_info: std::mem::transmute::<Raw, GetDeviceInfo>(find(
                        c"MLAPI_GetDeviceInfo",
                    )?),
                    led_info: std::mem::transmute::<Raw, GetLedInfo>(find(c"MLAPI_GetLedInfo")?),
                    get_style: std::mem::transmute::<Raw, GetLedStyle>(find(c"MLAPI_GetLedStyle")?),
                    set_style: std::mem::transmute::<Raw, SetLedStyle>(find(c"MLAPI_SetLedStyle")?),
                    get_colour: std::mem::transmute::<Raw, GetLedColor>(find(
                        c"MLAPI_GetLedColor",
                    )?),
                    set_colour: std::mem::transmute::<Raw, SetLedColor>(find(
                        c"MLAPI_SetLedColor",
                    )?),
                })
            }
        }
    }

    impl Sdk for Dll {
        fn start(&mut self) -> Result<Vec<MysticArea>, i32> {
            // SAFETY: the DLL's functions as documented; out pointers are ours.
            unsafe {
                ok((self.initialize)())?;
                let (mut types, mut counts) = (null_mut(), null_mut());
                let code = (self.device_info)(&mut types, &mut counts);
                let types = strings(types);
                let counts = strings(counts);
                ok(code)?;
                let mut areas = Vec::new();
                for (kind, n) in types.iter().zip(&counts) {
                    let n = n.trim().parse::<u32>().unwrap_or(0).min(64);
                    let k = BSTR::from(kind.as_str());
                    for index in 0..n {
                        let (mut name, mut styles) = (null(), null_mut());
                        let code = (self.led_info)(raw(&k), index, &mut name, &mut styles);
                        let name = take(name);
                        let styles = strings(styles);
                        if code != OK {
                            log::info!("mystic light: {kind} {index}: code {code}");
                            continue;
                        }
                        // Its styles, for the field check: an area without a single-colour style
                        // is not driven, and this says what it has instead.
                        log::info!(
                            "mystic light: {kind} {index} {name}: styles {}",
                            styles.join(", ")
                        );
                        areas.push(area(kind, index, &name, &styles));
                    }
                }
                Ok(areas)
            }
        }

        fn style(&mut self, kind: &str, index: u32) -> Result<String, i32> {
            let k = BSTR::from(kind);
            let mut out = null();
            // SAFETY: as documented; the BSTR given back is ours.
            unsafe {
                let code = (self.get_style)(raw(&k), index, &mut out);
                let s = take(out);
                ok(code).map(|()| s)
            }
        }

        fn set_style(&mut self, kind: &str, index: u32, style: &str) -> Result<(), i32> {
            let (k, s) = (BSTR::from(kind), BSTR::from(style));
            // SAFETY: as documented; the BSTRs live through the call.
            ok(unsafe { (self.set_style)(raw(&k), index, raw(&s)) })
        }

        fn colour(&mut self, kind: &str, index: u32) -> Result<Rgb8, i32> {
            let k = BSTR::from(kind);
            let (mut r, mut g, mut b) = (0u32, 0u32, 0u32);
            // SAFETY: as documented; the out values are ours.
            ok(unsafe { (self.get_colour)(raw(&k), index, &mut r, &mut g, &mut b) })?;
            let c = |v: u32| u8::try_from(v.min(255)).unwrap_or(255);
            Ok(Rgb8 {
                r: c(r),
                g: c(g),
                b: c(b),
            })
        }

        fn set_colour(&mut self, kind: &str, index: u32, c: Rgb8) -> Result<(), i32> {
            let k = BSTR::from(kind);
            // SAFETY: as documented; the BSTR lives through the call.
            ok(unsafe {
                (self.set_colour)(
                    raw(&k),
                    index,
                    u32::from(c.r),
                    u32::from(c.g),
                    u32::from(c.b),
                )
            })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const RED: Rgb8 = Rgb8 { r: 255, g: 0, b: 0 };
    const BLUE: Rgb8 = Rgb8 { r: 0, g: 0, b: 255 };

    /// A stand-in for MSI's kit: its areas' styles and colours, and every call written down.
    #[derive(Default)]
    struct Kit {
        areas: Vec<MysticArea>,
        styles: HashMap<Key, String>,
        colours: HashMap<Key, Rgb8>,
        calls: Arc<Mutex<Vec<String>>>,
        /// `start` answers this code until it is cleared.
        fail: Option<i32>,
        /// Areas whose style cannot be set to a single colour: they answer this code.
        refuse: HashMap<Key, i32>,
        /// Areas whose single colour answers this code, while set (MSI Center stalling).
        stall: HashMap<Key, i32>,
        /// Every call answers this code, while set (MSI Center down).
        down: Option<i32>,
    }

    fn mb(i: u32) -> Key {
        ("MSI_MB".into(), i)
    }

    fn names(s: &[&str]) -> Vec<String> {
        s.iter().map(|&s| s.to_owned()).collect()
    }

    impl Kit {
        /// Three headers: one with "Steady", one with MSI's sample's "No animation", one with
        /// no single-colour style (names constructed).
        fn board() -> Self {
            let mut k = Self {
                areas: vec![
                    area("MSI_MB", 0, "JRGB1", &names(&["Steady", "Breathing"])),
                    area(
                        "MSI_MB",
                        1,
                        "JARGB_V2_1",
                        &names(&["Rainbow", "No animation"]),
                    ),
                    area("MSI_MB", 2, "JCORSAIR1", &names(&["Rainbow"])),
                ],
                ..Self::default()
            };
            for i in 0..3 {
                k.styles.insert(mb(i), "Rainbow".into());
                k.colours.insert(mb(i), BLUE);
            }
            k
        }

        fn log(&self, s: String) {
            lock(&self.calls).push(s);
        }

        fn down(&self) -> Result<(), i32> {
            match self.down {
                Some(c) => {
                    self.log("down".into());
                    Err(c)
                }
                None => Ok(()),
            }
        }
    }

    impl Sdk for Kit {
        fn start(&mut self) -> Result<Vec<MysticArea>, i32> {
            self.log("start".into());
            match self.fail {
                Some(c) => Err(c),
                None => Ok(self.areas.clone()),
            }
        }
        fn style(&mut self, kind: &str, index: u32) -> Result<String, i32> {
            self.down()?;
            let k = (kind.to_owned(), index);
            self.styles.get(&k).cloned().ok_or(DEVICE_NOT_FOUND)
        }
        fn set_style(&mut self, kind: &str, index: u32, style: &str) -> Result<(), i32> {
            self.down()?;
            let k = (kind.to_owned(), index);
            if let Some(&code) = self.refuse.get(&k) {
                if single(&[style.to_owned()]).is_some() {
                    self.log(format!("refused {kind} {index} {style}"));
                    return Err(code);
                }
            }
            self.log(format!("style {kind} {index} {style}"));
            self.styles.insert(k, style.to_owned());
            Ok(())
        }
        fn colour(&mut self, kind: &str, index: u32) -> Result<Rgb8, i32> {
            self.down()?;
            self.colours
                .get(&(kind.to_owned(), index))
                .copied()
                .ok_or(DEVICE_NOT_FOUND)
        }
        fn set_colour(&mut self, kind: &str, index: u32, c: Rgb8) -> Result<(), i32> {
            self.down()?;
            // Only a single-colour style takes a colour.
            let now = self.styles.get(&(kind.to_owned(), index)).cloned();
            if single(&now.into_iter().collect::<Vec<_>>()).is_none() {
                return Err(NOT_SUPPORTED);
            }
            if let Some(&code) = self.stall.get(&(kind.to_owned(), index)) {
                self.log(format!("stalled {kind} {index}"));
                return Err(code);
            }
            self.log(format!("colour {kind} {index} {} {} {}", c.r, c.g, c.b));
            self.colours.insert((kind.to_owned(), index), c);
            Ok(())
        }
    }

    #[test]
    fn names_areas_lastingly_and_lists_them_for_the_view() {
        assert_eq!(area_id("MSI_MB", 1), "mystic:MSI_MB:1");
        assert_eq!(parse_id("mystic:MSI_MB:1"), Some(mb(1)));
        for bad in [
            "MSI_MB:1",
            "mystic::1",
            "mystic:MSI MB:1",
            "mystic:MSI_MB:x",
            "0123abcd",
        ] {
            assert_eq!(parse_id(bad), None, "{bad}");
        }
        let a = area(
            "MSI_MB",
            1,
            " JRAINBOW1\u{7}\n",
            &names(&["Rainbow", "steady", " Meteor\u{7}"]),
        );
        assert_eq!(
            (a.name.as_str(), a.single.as_deref()),
            ("JRAINBOW1", Some("steady"))
        );
        assert_eq!(a.styles, ["Rainbow", "steady", "Meteor"]);
        assert_eq!(area("MSI_MB", 2, "", &names(&["Rainbow"])).name, "Light 3");
        assert_eq!(
            area("MSI_MB", 2, "JCORSAIR1", &names(&["Rainbow"])).single,
            None
        );
        let d = info(&a, &["mystic:MSI_MB:1".into()]);
        assert!(d.picked && d.direct && !d.slow && d.note.is_none());
        assert_eq!(
            (d.kind.as_str(), d.through.as_deref()),
            ("Motherboard", Some("MSI Center"))
        );
        assert_eq!(kind_words("MSI_VGA"), "Graphics card");
        assert_eq!(kind_words("MSI_SPEAKER"), "MSI device");
    }

    #[test]
    fn picks_msi_s_single_colour_style_by_any_of_its_names() {
        // The first try's lesson: not every board calls it "Steady". The name is kept exactly
        // as MSI's kit gave it, to be sent back.
        for (styles, want) in [
            (&["Rainbow", "NoAnimation"][..], Some("NoAnimation")),
            (&["Rainbow", "No animation"], Some("No animation")),
            (&["no_animation", "Breathing"], Some("no_animation")),
            (&["NoAnimation", "STEADY"], Some("STEADY")),
            (&["Breathing", "static"], Some("static")),
            (&["Static", "No-Animation"], Some("No-Animation")),
            (&["Rainbow", "Breathing", "Off"], None),
            (&[], None),
        ] {
            assert_eq!(single(&names(styles)).as_deref(), want, "{styles:?}");
        }
        // A name past what MSI's kit could mean is not taken.
        assert_eq!(single(&[format!("Steady{}", " ".repeat(80))]), None);
    }

    #[test]
    fn says_why_a_light_cannot_follow_the_screen() {
        let none = area("MSI_MB", 2, "JCORSAIR1", &names(&["Rainbow", "Meteor"]));
        let d = info(&none, &[]);
        assert!(!d.direct);
        assert_eq!(
            d.note.as_deref(),
            Some(
                "MSI Center offers no single-colour style for it, so it cannot follow the \
                 screen (it offers: Rainbow, Meteor)"
            )
        );
        let empty = area("MSI_MB", 3, "JRGB2", &[]);
        assert!(info(&empty, &[]).note.unwrap().contains("lists no styles"));
        let mut refused = area("MSI_MB", 1, "JARGB_V2_1", &names(&["NoAnimation"]));
        assert!(info(&refused, &[]).direct);
        refused.problem = Some(words(NOT_SUPPORTED));
        let d = info(&refused, &["mystic:MSI_MB:1".into()]);
        assert!(!d.direct && d.picked);
        assert!(d.note.unwrap().contains("refused its colour"));
    }

    #[test]
    fn says_each_code_in_words() {
        assert!(words(TIMEOUT).contains("MSI Center did not answer"));
        assert!(words(NOT_IMPLEMENTED).contains("missing or too old"));
        assert_eq!(words(-7), "MSI's kit returned code -7.");
    }

    /// A zip archive of `files` (stored, or deflated when `pack`), as a zip tool writes one.
    fn zip(files: &[(&str, &[u8])], pack: bool) -> Vec<u8> {
        use flate2::write::DeflateEncoder;
        use std::io::Write;
        let mut out = Vec::new();
        let mut central = Vec::new();
        for (name, data) in files {
            let (method, body) = if pack {
                let mut e = DeflateEncoder::new(Vec::new(), flate2::Compression::default());
                e.write_all(data).unwrap();
                (8u16, e.finish().unwrap())
            } else {
                (0u16, data.to_vec())
            };
            let at = out.len() as u32;
            let head = |sig: u32, central: bool| {
                let mut h = sig.to_le_bytes().to_vec();
                if central {
                    h.extend(20u16.to_le_bytes());
                }
                h.extend(20u16.to_le_bytes());
                h.extend(0u16.to_le_bytes());
                h.extend(method.to_le_bytes());
                h.extend([0u8; 8]); // time, date, CRC (not checked: the pins are)
                h.extend((body.len() as u32).to_le_bytes());
                h.extend((data.len() as u32).to_le_bytes());
                h.extend((name.len() as u16).to_le_bytes());
                h.extend(0u16.to_le_bytes());
                if central {
                    // Comment length, disk, internal and external attributes.
                    h.extend([0u8; 10]);
                    h.extend(at.to_le_bytes());
                }
                h.extend(name.as_bytes());
                h
            };
            out.extend(head(0x0403_4b50, false));
            out.extend(&body);
            central.extend(head(0x0201_4b50, true));
        }
        let dir_at = out.len() as u32;
        out.extend(&central);
        out.extend(0x0605_4b50u32.to_le_bytes());
        out.extend([0u8; 4]);
        out.extend((files.len() as u16).to_le_bytes());
        out.extend((files.len() as u16).to_le_bytes());
        out.extend((central.len() as u32).to_le_bytes());
        out.extend(dir_at.to_le_bytes());
        out.extend(0u16.to_le_bytes());
        out
    }

    #[test]
    fn takes_only_the_dll_out_of_the_kit() {
        let dll = b"MZ the 64-bit DLL".repeat(50);
        for pack in [false, true] {
            let kit = zip(
                &[
                    ("SDK/Doc.pdf", b"%PDF"),
                    ("SDK/x86/MysticLight_SDK.dll", b"MZ 32-bit"),
                    ("SDK/x64/mysticlight_sdk_x64.DLL", &dll),
                ],
                pack,
            );
            assert_eq!(unzip(&kit, DLL, 1 << 20).unwrap(), dll, "packed: {pack}");
            assert!(unzip(&kit, DLL, 100).unwrap_err().contains("too large"));
            assert!(unzip(&kit, "other.dll", 1 << 20)
                .unwrap_err()
                .contains("no other.dll"));
        }
        let twice = zip(
            &[
                ("a/MysticLight_SDK_x64.dll", b"1"),
                ("b/MysticLight_SDK_x64.dll", b"2"),
            ],
            false,
        );
        assert!(unzip(&twice, DLL, 1 << 20)
            .unwrap_err()
            .contains("more than one"));
        assert!(unzip(b"not a zip", DLL, 1 << 20).is_err());
        let mut cut = zip(&[("MysticLight_SDK_x64.dll", &dll)], false);
        cut.drain(40..60);
        assert!(unzip(&cut, DLL, 1 << 20).is_err());
    }

    #[test]
    fn takes_only_what_is_pinned() {
        let bytes = b"MSI's kit".to_vec();
        let sha = hex(&bytes);
        assert_eq!(pinned(&bytes, bytes.len(), &sha, "it"), Ok(()));
        assert!(pinned(&bytes, bytes.len() + 1, &sha, "it")
            .unwrap_err()
            .contains("bytes"));
        assert!(pinned(b"MSI's kiT", bytes.len(), &sha, "it")
            .unwrap_err()
            .contains("SHA-256"));
        assert!(pinned(&bytes, 0, "", "it").unwrap_err().contains("no pin"));
    }

    #[test]
    fn msi_s_kit_is_pinned_whole() {
        // Both the kit and its DLL, so Set up MSI lighting downloads it, and takes only these.
        let p = Pins::msi();
        assert!(p.known(), "{p:?}");
        assert!(URL.starts_with("https://download.msi.com/"));
        const { assert!(SIZE > DLL_SIZE) };
        let tampered = vec![0u8; DLL_SIZE];
        assert!(p
            .verify_dll(&tampered)
            .unwrap_err()
            .contains("SHA-256 differs"));
        assert!(p.verify(&tampered).unwrap_err().contains("not 1030509"));
    }

    /// Area `i` asked for in `style`.
    fn on(i: u32, style: &str) -> (Key, String) {
        (mb(i), style.to_owned())
    }

    #[test]
    fn drives_each_area_in_the_style_msi_lists_for_it_and_not_too_often() {
        let mut kit = Kit::board();
        let calls = Arc::clone(&kit.calls);
        let mut d = Driver::default();
        let t = Instant::now();
        let both = [on(0, "Steady"), on(1, "No animation")];
        assert_eq!(d.colour(&mut kit, &both, RED, t), Ok(Vec::new()));
        let saved = |i: u32| SavedArea {
            kind: "MSI_MB".into(),
            index: i,
            style: "Rainbow".into(),
            colour: Some(BLUE),
        };
        assert_eq!(d.saved, [saved(0), saved(1)]);
        // Each in its own style, named exactly as MSI's kit listed it.
        assert_eq!(
            *lock(&calls),
            [
                "style MSI_MB 0 Steady",
                "colour MSI_MB 0 255 0 0",
                "style MSI_MB 1 No animation",
                "colour MSI_MB 1 255 0 0"
            ]
        );
        // The same colour again, or a new one within the floor: nothing sent.
        d.colour(&mut kit, &both[1..], RED, t + FLOOR).unwrap();
        assert_eq!(kit.styles[&mb(0)], "Rainbow", "unticked: back at once");
        lock(&calls).clear();
        d.colour(&mut kit, &both[1..], BLUE, t + FLOOR / 2).unwrap();
        assert!(lock(&calls).is_empty());
        d.colour(&mut kit, &both[1..], BLUE, t + FLOOR).unwrap();
        assert_eq!(*lock(&calls), ["colour MSI_MB 1 0 0 255"]);
        assert!(d.holding());
        // The same colour, sent again once REFRESH has passed, in case MSI Center missed it.
        lock(&calls).clear();
        d.colour(&mut kit, &both[1..], BLUE, t + FLOOR + REFRESH / 2)
            .unwrap();
        assert!(lock(&calls).is_empty());
        d.colour(&mut kit, &both[1..], BLUE, t + FLOOR + REFRESH)
            .unwrap();
        assert_eq!(*lock(&calls), ["colour MSI_MB 1 0 0 255"]);
        // Unticked: back in its own style and colour, its note forgotten.
        d.colour(&mut kit, &[], RED, t + FLOOR * 3).unwrap();
        assert_eq!(kit.styles[&mb(1)], "Rainbow");
        assert!(d.saved.is_empty() && !d.holding());
    }

    #[test]
    fn tells_how_many_colours_a_second_msi_center_keeps_up_with() {
        let ms = |n: u64| Duration::from_millis(n);
        assert_eq!(pace_of(&[ms(2); 4]), None, "too few rounds yet");
        assert_eq!(
            pace_of(&[ms(2); 5]),
            Some(MOST),
            "quick: the most there are"
        );
        assert_eq!(pace_of(&[ms(100); 20]), Some(10));
        assert_eq!(
            pace_of(&[ms(250), ms(250), ms(250), ms(250), ms(250)]),
            Some(4)
        );
        assert_eq!(pace_of(&[ms(3000); 5]), Some(1), "never below one");
        assert_eq!(pace_of(&[Duration::ZERO; 5]), Some(MOST));
        // Through the driver: a pace while it holds an area, none once it is put back.
        let mut kit = Kit::board();
        let mut d = Driver::default();
        let t = Instant::now();
        for i in 0..6u8 {
            let c = Rgb8 { r: i, g: 0, b: 0 };
            d.colour(&mut kit, &[on(0, "Steady")], c, t + FLOOR * u32::from(i))
                .unwrap();
        }
        assert_eq!(d.pace(), Some(MOST));
        d.put_back(&mut kit, None);
        assert_eq!(d.pace(), None);
    }

    #[test]
    fn one_refusing_area_is_put_back_and_the_others_go_on() {
        let mut kit = Kit::board();
        kit.refuse.insert(mb(0), NOT_SUPPORTED);
        let calls = Arc::clone(&kit.calls);
        let mut d = Driver::default();
        let t = Instant::now();
        let both = [on(0, "Steady"), on(1, "No animation")];
        assert_eq!(
            d.colour(&mut kit, &both, RED, t),
            Ok(vec![(mb(0), NOT_SUPPORTED)])
        );
        // The refused one is as it was, its note gone; the other follows the screen.
        assert_eq!(kit.styles[&mb(0)], "Rainbow");
        assert_eq!(d.saved.len(), 1);
        assert!(lock(&calls).contains(&"colour MSI_MB 1 255 0 0".to_owned()));
        // MSI's kit itself not answering ends it all.
        struct Down;
        impl Sdk for Down {
            fn start(&mut self) -> Result<Vec<MysticArea>, i32> {
                Err(TIMEOUT)
            }
            fn style(&mut self, _: &str, _: u32) -> Result<String, i32> {
                Err(TIMEOUT)
            }
            fn set_style(&mut self, _: &str, _: u32, _: &str) -> Result<(), i32> {
                Err(TIMEOUT)
            }
            fn colour(&mut self, _: &str, _: u32) -> Result<Rgb8, i32> {
                Err(TIMEOUT)
            }
            fn set_colour(&mut self, _: &str, _: u32, _: Rgb8) -> Result<(), i32> {
                Err(TIMEOUT)
            }
        }
        let mut d = Driver::default();
        assert_eq!(d.colour(&mut Down, &both, RED, t), Err(TIMEOUT));
    }

    #[test]
    fn a_light_that_stalls_is_tried_again_and_put_back_only_after_a_while() {
        let mut kit = Kit::board();
        let mut d = Driver::default();
        let t = Instant::now();
        let s = Duration::from_secs(1);
        let both = [on(0, "Steady"), on(1, "No animation")];
        d.colour(&mut kit, &both, RED, t).unwrap();
        assert!(d.proven(&mb(1)));
        // MSI's kit refuses a colour for JARGB_V2_1, which has taken colours (as on the owner's
        // PC): the other goes on, and it is tried again, in its style again first.
        kit.stall.insert(mb(1), INVALID_ARGUMENT);
        assert_eq!(d.colour(&mut kit, &both, BLUE, t + s), Ok(Vec::new()));
        assert_eq!(kit.colours[&mb(0)], BLUE);
        let calls = Arc::clone(&kit.calls);
        lock(&calls).clear();
        assert_eq!(
            d.colour(&mut kit, &both, BLUE, t + s * 3 / 2),
            Ok(Vec::new())
        );
        assert_eq!(
            *lock(&calls),
            ["style MSI_MB 1 No animation", "stalled MSI_MB 1"]
        );
        assert_eq!(kit.styles[&mb(1)], "No animation", "not put back yet");
        assert!(d.holding());
        // It answers again: it takes the colour it missed, though the colour did not change.
        kit.stall.clear();
        assert_eq!(kit.colours[&mb(1)], RED);
        assert_eq!(d.colour(&mut kit, &both, BLUE, t + s * 3), Ok(Vec::new()));
        assert_eq!(kit.colours[&mb(1)], BLUE);
        // Failing for PATIENCE: put back, its effect on again, rather than left on a colour.
        kit.stall.insert(mb(1), ERROR);
        let from = t + s * 4;
        assert_eq!(d.colour(&mut kit, &both, RED, from), Ok(Vec::new()));
        assert_eq!(
            d.colour(&mut kit, &both, RED, from + PATIENCE),
            Ok(vec![(mb(1), ERROR)])
        );
        assert_eq!(kit.styles[&mb(1)], "Rainbow");
        assert_eq!(kit.colours[&mb(0)], RED);
        // A light that never took a colour and is refused for good is put back at once.
        let mut kit = Kit::board();
        kit.refuse.insert(mb(1), INVALID_ARGUMENT);
        let mut d = Driver::default();
        assert_eq!(
            d.colour(&mut kit, &both, RED, t),
            Ok(vec![(mb(1), INVALID_ARGUMENT)])
        );
        assert!(!d.proven(&mb(1)) && d.proven(&mb(0)));

        // A light whose style failed to take is set to it again next time.
        let mut kit = Kit::board();
        kit.refuse.insert(mb(0), ERROR);
        let mut d = Driver::default();
        assert_eq!(d.colour(&mut kit, &both[..1], RED, t), Ok(Vec::new()));
        assert_eq!(d.saved.len(), 1);
        assert!(d.holding());
        kit.refuse.clear();
        assert_eq!(d.colour(&mut kit, &both[..1], RED, t + s), Ok(Vec::new()));
        assert_eq!(kit.styles[&mb(0)], "Steady");
        assert_eq!(kit.colours[&mb(0)], RED);

        // MSI's kit down: the round ends, and the colour goes with the next one.
        let calls = Arc::clone(&kit.calls);
        kit.down = Some(TIMEOUT);
        assert_eq!(d.colour(&mut kit, &both, BLUE, t + s * 2), Err(TIMEOUT));
        assert_eq!(*lock(&calls).last().unwrap(), "down");
        kit.down = None;
        assert_eq!(d.colour(&mut kit, &both, BLUE, t + s * 3), Ok(Vec::new()));
        assert_eq!((kit.colours[&mb(0)], kit.colours[&mb(1)]), (BLUE, BLUE));
        // Put back while it is down: one is tried, the rest kept for when it answers.
        kit.down = Some(TIMEOUT);
        lock(&calls).clear();
        d.put_back(&mut kit, None);
        assert_eq!(*lock(&calls), ["down"]);
        assert_eq!(d.saved.len(), 2);
        assert!(!d.holding());
        kit.down = None;
        d.put_back(&mut kit, None);
        assert!(d.saved.is_empty());
        assert_eq!(kit.styles[&mb(0)], "Rainbow");
    }

    #[test]
    fn puts_back_what_a_crash_left_without_noting_clokrix_s_own_style() {
        let mut kit = Kit::board();
        // The service stopped while JARGB_V2_1 was in Clokrix's single colour.
        kit.styles.insert(mb(1), "No animation".into());
        kit.colours.insert(mb(1), RED);
        let left = vec![SavedArea {
            kind: "MSI_MB".into(),
            index: 1,
            style: "Rainbow".into(),
            colour: Some(BLUE),
        }];
        let mut d = Driver::new(left.clone());
        d.colour(&mut kit, &[on(1, "No animation")], RED, Instant::now())
            .unwrap();
        assert_eq!(d.saved, left);
        d.put_back(&mut kit, None);
        // Rainbow takes no colour: its style alone goes back, and the note is done.
        assert_eq!(kit.styles[&mb(1)], "Rainbow");
        assert!(d.saved.is_empty());
        // A light MSI Center no longer has is forgotten.
        let mut d = Driver::new(vec![SavedArea {
            kind: "MSI_MB".into(),
            index: 9,
            style: "Steady".into(),
            colour: None,
        }]);
        let mut gone = Kit::board();
        gone.styles.clear();
        struct Gone(Kit);
        impl Sdk for Gone {
            fn start(&mut self) -> Result<Vec<MysticArea>, i32> {
                self.0.start()
            }
            fn style(&mut self, k: &str, i: u32) -> Result<String, i32> {
                self.0.style(k, i)
            }
            fn set_style(&mut self, _: &str, _: u32, _: &str) -> Result<(), i32> {
                Err(DEVICE_NOT_FOUND)
            }
            fn colour(&mut self, k: &str, i: u32) -> Result<Rgb8, i32> {
                self.0.colour(k, i)
            }
            fn set_colour(&mut self, k: &str, i: u32, c: Rgb8) -> Result<(), i32> {
                self.0.set_colour(k, i, c)
            }
        }
        d.put_back(&mut Gone(gone), None);
        assert!(d.saved.is_empty());
    }

    /// Waits for the worker to report `state`.
    fn wait_for(m: &Mystic, state: MysticState) -> MysticStatus {
        let until = Instant::now() + Duration::from_secs(5);
        loop {
            let s = m.status();
            if s.state == state || Instant::now() > until {
                return s;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
    }

    fn hooks(kit: Arc<Mutex<Option<Kit>>>, kit_zip: Vec<u8>) -> Hooks {
        struct Shared(Arc<Mutex<Option<Kit>>>);
        impl Sdk for Shared {
            fn start(&mut self) -> Result<Vec<MysticArea>, i32> {
                lock(&self.0).as_mut().unwrap().start()
            }
            fn style(&mut self, k: &str, i: u32) -> Result<String, i32> {
                lock(&self.0).as_mut().unwrap().style(k, i)
            }
            fn set_style(&mut self, k: &str, i: u32, s: &str) -> Result<(), i32> {
                lock(&self.0).as_mut().unwrap().set_style(k, i, s)
            }
            fn colour(&mut self, k: &str, i: u32) -> Result<Rgb8, i32> {
                lock(&self.0).as_mut().unwrap().colour(k, i)
            }
            fn set_colour(&mut self, k: &str, i: u32, c: Rgb8) -> Result<(), i32> {
                lock(&self.0).as_mut().unwrap().set_colour(k, i, c)
            }
        }
        Hooks {
            pins: pins_for(&kit_zip),
            load: Box::new(move |_| Ok(Box::new(Shared(Arc::clone(&kit))) as Box<dyn Sdk>)),
            fetch: Box::new(move || Ok(kit_zip.clone())),
        }
    }

    /// A constructed DLL, and the pins of a zip that holds it.
    const STAND_IN_DLL: &[u8] = b"MZ a constructed stand-in for MSI's DLL";

    fn pins_for(kit_zip: &[u8]) -> Pins {
        Pins {
            size: kit_zip.len().max(1),
            sha256: hex(kit_zip),
            dll_size: STAND_IN_DLL.len(),
            dll_sha256: hex(STAND_IN_DLL),
        }
    }

    #[test]
    fn sets_up_only_the_kit_pinned_and_keeps_only_its_dll() {
        let kit_zip = zip(
            &[
                ("SDK/Doc.pdf", b"%PDF"),
                ("SDK/x64/MysticLight_SDK_x64.dll", STAND_IN_DLL),
            ],
            true,
        );
        // Another archive than the one pinned: refused, nothing kept.
        let dir = tempfile::tempdir().unwrap();
        let kit = Arc::new(Mutex::new(Some(Kit::board())));
        let mut other = hooks(Arc::clone(&kit), kit_zip.clone());
        let mut changed = kit_zip.clone();
        changed[40] ^= 1;
        other.fetch = Box::new(move || Ok(changed.clone()));
        let m = Mystic::new(dir.path().to_owned(), other);
        assert_eq!(m.status().state, MysticState::NotSetUp);
        m.set_up().unwrap();
        let until = Instant::now() + Duration::from_secs(5);
        let s = loop {
            let s = m.status();
            if s.note.is_some() || Instant::now() > until {
                break s;
            }
            std::thread::sleep(Duration::from_millis(20));
        };
        assert_eq!(s.state, MysticState::NotSetUp);
        assert!(s.note.is_some_and(|n| n.contains("SHA-256 differs")));
        assert!(!dll_path(dir.path()).exists());
        drop(m);

        // The kit pinned: only its DLL is kept, then loaded, and MSI Center answers.
        let m = Mystic::new(dir.path().to_owned(), hooks(kit, kit_zip));
        m.set_up().unwrap();
        assert_eq!(m.status().state, MysticState::SettingUp);
        assert_eq!(wait_for(&m, MysticState::Answering).areas.len(), 3);
        assert_eq!(std::fs::read(dll_path(dir.path())).unwrap(), STAND_IN_DLL);
        let kept: Vec<_> = std::fs::read_dir(dir.path().join(FOLDER))
            .unwrap()
            .collect();
        assert_eq!(kept.len(), 1);
    }

    #[test]
    fn an_unpinned_kit_is_never_downloaded() {
        let dir = tempfile::tempdir().unwrap();
        let fetched = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let seen = Arc::clone(&fetched);
        let m = Mystic::new(
            dir.path().to_owned(),
            Hooks {
                pins: Pins {
                    size: 0,
                    sha256: String::new(),
                    dll_size: 0,
                    dll_sha256: String::new(),
                },
                load: Box::new(|_| Err("not loaded".into())),
                fetch: Box::new(move || {
                    seen.store(true, std::sync::atomic::Ordering::SeqCst);
                    Err("not fetched".into())
                }),
            },
        );
        assert_eq!(m.set_up(), Err(NOT_PINNED.to_owned()));
        std::thread::sleep(Duration::from_millis(100));
        assert_eq!(m.status().state, MysticState::NotSetUp);
        assert!(!fetched.load(std::sync::atomic::Ordering::SeqCst));
    }

    #[test]
    fn drives_the_areas_through_the_worker_and_puts_them_back_after() {
        let dir = tempfile::tempdir().unwrap();
        // As if set up: the DLL is in its folder (the stand-in loads whatever is there).
        std::fs::create_dir_all(dir.path().join(FOLDER)).unwrap();
        std::fs::write(dll_path(dir.path()), b"MZ").unwrap();
        let kit = Arc::new(Mutex::new(Some(Kit {
            fail: Some(TIMEOUT),
            ..Kit::board()
        })));
        let calls = Arc::clone(&lock(&kit).as_ref().unwrap().calls);
        let m = Mystic::new(dir.path().to_owned(), hooks(Arc::clone(&kit), Vec::new()));
        let s = wait_for(&m, MysticState::NotAnswering);
        assert_eq!(s.note.as_deref(), Some(words(TIMEOUT).as_str()));
        drop(m);

        // MSI Center answers now. JRGB1 refuses a single colour; JCORSAIR1 has none.
        lock(&kit).as_mut().unwrap().fail = None;
        lock(&kit)
            .as_mut()
            .unwrap()
            .refuse
            .insert(mb(0), NOT_SUPPORTED);
        let m = Mystic::new(dir.path().to_owned(), hooks(Arc::clone(&kit), Vec::new()));
        let s = wait_for(&m, MysticState::Answering);
        assert_eq!(s.areas.len(), 3);
        let ids: Vec<String> = (0..3)
            .map(|i| area_id("MSI_MB", i))
            .chain(["0123abcd".into()])
            .collect();
        m.colour(&ids, RED).unwrap();
        let until = Instant::now() + Duration::from_secs(5);
        while !lock(&calls).iter().any(|c| c == "colour MSI_MB 1 255 0 0")
            || m.status().areas[0].problem.is_none()
        {
            assert!(Instant::now() < until, "{:?}", lock(&calls));
            std::thread::sleep(Duration::from_millis(20));
        }
        assert_eq!(
            m.status().areas[0].problem.as_deref(),
            Some(words(NOT_SUPPORTED).as_str())
        );
        assert!(!lock(&calls).iter().any(|c| c.contains("MSI_MB 2")));
        // Refused, it is left alone while lighting stays on (the app asks again each second;
        // here each 50 ms, past the gap).
        let until = Instant::now() + Duration::from_secs(5);
        while !lock(&calls).iter().any(|c| c == "colour MSI_MB 1 0 0 255") {
            assert!(Instant::now() < until, "{:?}", lock(&calls));
            m.colour(&ids, BLUE).unwrap();
            std::thread::sleep(Duration::from_millis(50));
        }
        let tries = lock(&calls)
            .iter()
            .filter(|c| c.starts_with("refused"))
            .count();
        assert_eq!(tries, 1);
        // Its note is kept on disk while it is driven, for a crash.
        let until = Instant::now() + Duration::from_secs(5);
        while read_saved(dir.path()).is_empty() {
            assert!(Instant::now() < until);
            std::thread::sleep(Duration::from_millis(20));
        }
        m.release();
        let until = Instant::now() + Duration::from_secs(5);
        while !read_saved(dir.path()).is_empty() {
            assert!(Instant::now() < until);
            std::thread::sleep(Duration::from_millis(20));
        }
        assert_eq!(
            lock(&kit).as_ref().unwrap().styles[&mb(1)],
            "Rainbow",
            "{:?}",
            lock(&calls)
        );
        // Released: the refusal is forgotten, to be tried again next time.
        let until = Instant::now() + Duration::from_secs(5);
        while m.status().areas[0].problem.is_some() {
            assert!(Instant::now() < until);
            std::thread::sleep(Duration::from_millis(20));
        }
        m.shutdown();
    }

    #[test]
    fn a_refused_light_that_had_taken_colours_is_tried_again_later() {
        let t = Instant::now();
        let mut refused: Refused = HashMap::new();
        refused.insert(mb(0), ("taken colours".into(), Some(t + RETRY)));
        refused.insert(mb(1), ("never took one".into(), None));
        assert!(!forget_due(&mut refused, t + RETRY / 2));
        assert_eq!(refused.len(), 2);
        assert!(forget_due(&mut refused, t + RETRY));
        assert_eq!(refused.keys().collect::<Vec<_>>(), [&mb(1)]);
        assert!(!forget_due(&mut refused, t + RETRY * 100));
    }

    #[test]
    fn a_stall_in_msi_center_is_tried_again_then_the_lights_go_back() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(dir.path().join(FOLDER)).unwrap();
        std::fs::write(dll_path(dir.path()), b"MZ").unwrap();
        let kit = Arc::new(Mutex::new(Some(Kit::board())));
        let calls = Arc::clone(&lock(&kit).as_ref().unwrap().calls);
        let stall = |code: Option<i32>| {
            let mut k = lock(&kit);
            let k = k.as_mut().unwrap();
            match code {
                Some(c) => drop(k.stall.insert(mb(1), c)),
                None => k.stall.clear(),
            }
        };
        let style = || lock(&kit).as_ref().unwrap().styles[&mb(1)].clone();
        let m = Mystic::new(dir.path().to_owned(), hooks(Arc::clone(&kit), Vec::new()));
        wait_for(&m, MysticState::Answering);
        let ids = [area_id("MSI_MB", 1)];
        // The app's colours, each 50 ms, until `done`.
        let send_until = |c: Rgb8, done: &dyn Fn() -> bool, within: Duration| {
            let from = Instant::now();
            while !done() {
                assert!(from.elapsed() < within, "{:?}", lock(&calls));
                m.colour(&ids, c).unwrap();
                std::thread::sleep(Duration::from_millis(50));
            }
            from.elapsed()
        };
        let sent = |c: &str| lock(&calls).iter().any(|s| s == c);
        let five = Duration::from_secs(5);
        send_until(RED, &|| sent("colour MSI_MB 1 255 0 0"), five);

        // MSI Center stalls for a second: still answering, each colour tried again.
        stall(Some(TIMEOUT));
        let from = Instant::now();
        while from.elapsed() < Duration::from_secs(1) {
            m.colour(&ids, BLUE).unwrap();
            assert_eq!(m.status().state, MysticState::Answering);
            std::thread::sleep(Duration::from_millis(50));
        }
        let tries = lock(&calls)
            .iter()
            .filter(|s| *s == "stalled MSI_MB 1")
            .count();
        assert!(tries > 1, "{:?}", lock(&calls));
        // It answers again: the colour it missed goes, and the light was never put back.
        stall(None);
        send_until(BLUE, &|| sent("colour MSI_MB 1 0 0 255"), five);
        assert_eq!(style(), "No animation");
        assert_eq!(m.status().state, MysticState::Answering);

        // A stall that lasts: the light goes back to its effect rather than stay on a colour.
        stall(Some(TIMEOUT));
        let took = send_until(
            RED,
            &|| m.status().state == MysticState::NotAnswering,
            PATIENCE + five,
        );
        assert!(took >= PATIENCE, "{took:?}");
        assert_eq!(style(), "Rainbow");
        let until = Instant::now() + five;
        while !read_saved(dir.path()).is_empty() {
            assert!(Instant::now() < until);
            std::thread::sleep(Duration::from_millis(20));
        }
        m.shutdown();
    }
}
