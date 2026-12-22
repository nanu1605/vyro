//! Clokrix Free and Pro (2.5, docs/pro.md).
//!
//! **Pro** is everything; **Free** is the Dashboard and Settings' own sections. A new install, or
//! one updated to 2.5, is Pro for a 7-day trial. After it, Pro needs a key from the checkout
//! (`licence/`), on one PC: paid once, for life, or month by month (the owner, 2026-12-22). The
//! checkout binds the key to this PC and signs an *activation* saying so, which this checks offline
//! at every start with the public key built in, so Pro needs the internet only to be bought, moved,
//! and looked at again now and then. A monthly key's activation says until when it holds, and the
//! checkout signs the next once the next month is paid.
//!
//! A build without the checkout's settings (a fork, a local or CI build) is Pro: the code is open
//! source, and the lock is for the official builds.

pub mod checkout;
pub(crate) mod https;

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine as _;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use ts_rs::TS;

pub const DAY: i64 = 86_400;
/// The trial: Pro for this long from the first start of 2.5.
pub const TRIAL_DAYS: i64 = 7;
/// An activation is looked at again with the checkout this often, when online.
pub const CHECK_EVERY: i64 = 7 * DAY;
/// A monthly key's activation, past the month it was paid for: asked this often whether the next
/// is paid.
pub const RENEW_EVERY: i64 = 6 * 3600;
/// How long past its end a monthly key is still asked after, for a month paid late.
pub const LATE_DAYS: i64 = 60;
/// What Pro costs, as said in the app: ₹10,000 in India (including all taxes), $100 elsewhere (the
/// owner, 2026-11-16). The checkout charges by the buyer's connection, and offers the other.
pub const PRICE_USD: &str = "$100";
pub const PRICE_INR: &str = "₹10,000";
/// Pro for Mac (3.1; the owner, 2026-12-21: "15000", then "$180 elsewhere").
pub const PRICE_USD_MAC: &str = "$180";
pub const PRICE_INR_MAC: &str = "₹15,000";
/// Pro month by month (the owner, 2026-12-22: "₹199" in India, "$5.99 a month (Recommended)"
/// elsewhere, "₹299 and $8.99 (Recommended)" for a Mac), as `licence/src/rules.ts` `MONTHLY`.
pub const MONTH_USD: &str = "$5.99";
pub const MONTH_INR: &str = "₹199";
pub const MONTH_USD_MAC: &str = "$8.99";
pub const MONTH_INR_MAC: &str = "₹299";

/// What this computer is called in the app's words: "PC", or "Mac" (3.1).
pub const COMPUTER: &str = if cfg!(target_os = "macos") {
    "Mac"
} else {
    "PC"
};

/// How Pro is paid for: month by month until cancelled, or once, for life.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Plan {
    Lifetime,
    Monthly,
}

/// What Pro costs, once and by the month.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Prices {
    pub once: &'static str,
    pub monthly: &'static str,
}

/// The prices to name on this computer, set to `country` (ISO 3166): Pro for Mac's on a Mac.
pub fn prices_for(country: Option<&str>) -> Prices {
    prices_of(country, PLATFORM == Some("mac"))
}

/// Pro's prices in `country`, for Windows or (`mac`) for a Mac.
pub fn prices_of(country: Option<&str>, mac: bool) -> Prices {
    let india = country.is_some_and(|c| c.trim().eq_ignore_ascii_case("IN"));
    let (once, monthly) = match (india, mac) {
        (true, false) => (PRICE_INR, MONTH_INR),
        (false, false) => (PRICE_USD, MONTH_USD),
        (true, true) => (PRICE_INR_MAC, MONTH_INR_MAC),
        (false, true) => (PRICE_USD_MAC, MONTH_USD_MAC),
    };
    Prices { once, monthly }
}

/// The country Windows is set to (Settings → Time & language → Region → Country or region), as
/// ISO 3166; "IN" from India's location number (113) where only that is kept. On a Mac (3.1),
/// the region macOS is set to.
pub fn home_country() -> Option<String> {
    #[cfg(target_os = "macos")]
    return clokrix_mac::sys::appearance::region();
    #[cfg(windows)]
    {
        use crate::winutil::{Key, HKEY_CURRENT_USER};
        let geo = Key::open(HKEY_CURRENT_USER, r"Control Panel\International\Geo")?;
        geo.string("Name")
            .filter(|n| !n.trim().is_empty())
            .or_else(|| (geo.string("Nation")?.trim() == "113").then(|| "IN".to_owned()))
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        None
    }
}

/// What this PC is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Tier {
    /// Paid for, on this PC; or a build without the checkout.
    Pro,
    /// The 7 days' trial: everything, as Pro.
    Trial,
    /// The Dashboard and Settings' own sections.
    Free,
}

impl Tier {
    /// Everything is open.
    pub fn full(self) -> bool {
        self != Self::Free
    }
}

/// What the app shows of it (`get_edition`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Edition {
    pub tier: Tier,
    /// When the trial ends (or ended), Unix seconds; none for a build without the checkout.
    #[ts(type = "number | null")]
    pub trial_ends: Option<i64>,
    /// The key in use, all but its last part hidden.
    pub key: Option<String>,
    /// Said once something changed: Pro moved to another PC, a refund, a key refused.
    pub note: Option<String>,
    /// A purchase was started here and its key is waited for.
    pub buying: bool,
    /// This build can be bought from (it carries the checkout's address and key).
    pub can_buy: bool,
    /// The trial has ended and the app has not said so yet.
    pub ended_unseen: bool,
    /// What Pro costs once, for life.
    pub price: String,
    /// What it costs by the month, while the checkout offers that.
    pub price_monthly: Option<String>,
    /// The key in use is paid for month by month.
    pub month: Option<Month>,
}

/// A monthly plan, as its activation says.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Month {
    /// When the month that was paid for ends (Unix seconds), and the next is charged.
    #[ts(type = "number")]
    pub renews: i64,
    /// Cancelled: nothing more is charged, and Pro ends then.
    pub ending: bool,
}

/// A purchase the app opened in the browser, waited for until `until`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Claim {
    pub code: String,
    pub until: i64,
}

/// What is kept (`edition.json` in the app's folder).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Stored {
    /// The first start of 2.5 or later.
    pub trial_started: Option<i64>,
    /// The key bought, as the checkout gave it.
    pub key: Option<String>,
    /// The checkout's signed word that the key is Pro on this PC.
    pub activation: Option<String>,
    /// When the activation was last looked at with the checkout.
    pub checked: Option<i64>,
    pub note: Option<String>,
    pub claim: Option<Claim>,
    /// The trial's end has been said.
    pub ended_seen: bool,
    /// This PC's id where Windows' own could not be read: made once, then kept.
    pub own_pc: Option<String>,
    /// What was last told the checkout of this PC (2.6): told again soon after it changes.
    pub about_sent: Option<About>,
    /// A monthly key a lifetime one took the place of, whose plan the checkout has not yet said is
    /// cancelled: asked until it does, so nobody pays for both.
    pub to_stop: Option<String>,
    /// The checkout said this monthly key's last month is over; so until it signs another.
    pub month_over: bool,
}

/// What the app tells the checkout of the PC its key is on (2.6), for the owner's dashboard
/// (`licence/src/dashboard.ts`; docs/pro.md, "What is sent"): its name as Windows shows it, its
/// processor and graphics card, and its Windows and Clokrix versions. Nothing else.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct About {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cpu: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gpu: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub windows: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub app: Option<String>,
}

/// The checkout keeps at most this many characters of each.
const ABOUT_CHARS: usize = 100;

fn about_field(s: Option<&str>) -> Option<String> {
    let s = s?;
    let words: Vec<&str> = s
        .split(|c: char| c.is_control() || c.is_whitespace())
        .filter(|w| !w.is_empty())
        .collect();
    let t = words.join(" ");
    (!t.is_empty()).then(|| t.chars().take(ABOUT_CHARS).collect())
}

impl About {
    /// Each part cleaned as the checkout keeps it: control characters and runs of spaces made
    /// one space, at most 100 characters; an empty one left out.
    pub fn new(
        name: Option<&str>,
        cpu: Option<&str>,
        gpu: Option<&str>,
        windows: Option<&str>,
        app: Option<&str>,
    ) -> Self {
        Self {
            name: about_field(name),
            cpu: about_field(cpu),
            gpu: about_field(gpu),
            windows: about_field(windows),
            app: about_field(app),
        }
    }

    pub fn is_empty(&self) -> bool {
        *self == Self::default()
    }
}

/// The graphics card to name: the first with its own memory, else the first.
pub fn main_gpu(gpus: &[crate::info::GpuId]) -> Option<&str> {
    gpus.iter()
        .find(|g| g.vram_mb.is_some_and(|m| m >= 1024.0))
        .or_else(|| gpus.first())
        .map(|g| g.name.as_str())
}

impl Stored {
    /// Starts the trial clock the first time.
    pub fn start(&mut self, now: i64) -> bool {
        if self.trial_started.is_some() {
            return false;
        }
        self.trial_started = Some(now);
        true
    }

    pub fn trial_ends(&self) -> Option<i64> {
        self.trial_started.map(|t| t + TRIAL_DAYS * DAY)
    }

    /// The code Buy Pro opens the checkout with (2.5.2): the purchase still waited for, opened
    /// again (its checkout page shows the key if it was paid meanwhile, so it is never bought
    /// twice), else a new one. Buy Pro stayed greyed out while one was waited for, half an hour
    /// and across restarts, so a checkout tab closed before paying could not be opened again.
    pub fn purchase_code(&self, now: i64) -> String {
        self.claim
            .as_ref()
            .filter(|c| c.until > now)
            .map_or_else(new_claim, |c| c.code.clone())
    }
}

/// What an activation says (signed by the checkout, `licence/src/rules.ts`).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Activation {
    pub v: u32,
    pub lic: String,
    pub pc: String,
    pub edition: String,
    pub issued: i64,
    /// `mac` for Clokrix Pro for Mac (3.1); none on Windows' activations.
    #[serde(default)]
    pub platform: Option<String>,
    /// A monthly key's: Pro until then (Unix seconds), a few days past the month that was paid for.
    /// None on a lifetime key's.
    #[serde(default)]
    pub until: Option<i64>,
    /// When that month ends, and the next is charged.
    #[serde(default)]
    pub renews: Option<i64>,
    /// Cancelled: Pro ends with the month.
    #[serde(default)]
    pub ending: bool,
}

impl Activation {
    /// It holds at `now`: a lifetime key's always does.
    pub fn holds(&self, now: i64) -> bool {
        self.until.is_none_or(|u| now < u)
    }

    /// Its monthly plan, if it has one.
    pub fn month(&self) -> Option<Month> {
        self.renews.or(self.until).map(|renews| Month {
            renews,
            ending: self.ending,
        })
    }

    /// The checkout is to be asked now, last asked at `checked`: weekly for a lifetime key, and
    /// `told` false (what it knows of this PC changed) within a day. A monthly key's daily, and more
    /// often once its month is over; not at all once it was cancelled and has ended, or once its
    /// end is long past.
    pub fn due(&self, checked: Option<i64>, told: bool, now: i64) -> bool {
        let every = match (self.until, self.renews) {
            (Some(u), _) if self.ending && now >= u => return false,
            (Some(u), _) if now > u + LATE_DAYS * DAY => return false,
            (Some(_), Some(r)) if now >= r => RENEW_EVERY,
            (Some(_), _) => DAY,
            _ if told => CHECK_EVERY,
            _ => DAY,
        };
        waited(checked, every, now)
    }
}

/// `every` seconds have gone since `checked`; a clock set back since then counts as gone.
fn waited(checked: Option<i64>, every: i64, now: i64) -> bool {
    checked.is_none_or(|t| now - t >= every || t > now + DAY)
}

/// The computer this app is for, as the checkout names it (3.1): `mac` on a Mac; none on
/// Windows, whose activations have always had none.
pub const PLATFORM: Option<&str> = if cfg!(target_os = "macos") {
    Some("mac")
} else {
    None
};

/// The public key built in (base64url, 32 bytes), if this build has one.
pub fn public_key(text: Option<&str>) -> Option<[u8; 32]> {
    let t = text?.trim();
    if t.is_empty() {
        return None;
    }
    URL_SAFE_NO_PAD.decode(t).ok()?.try_into().ok()
}

/// The activation's word, if `key` signed it and it names this PC and Pro.
pub fn verify(token: &str, key: &[u8; 32], pc: &str) -> Option<Activation> {
    let (payload, sig) = token.split_once('.')?;
    let payload = URL_SAFE_NO_PAD.decode(payload).ok()?;
    let sig = URL_SAFE_NO_PAD.decode(sig).ok()?;
    ring::signature::UnparsedPublicKey::new(&ring::signature::ED25519, key)
        .verify(&payload, &sig)
        .ok()?;
    let a: Activation = serde_json::from_slice(&payload).ok()?;
    // A key turns Pro on on its own product's computers only.
    (a.v == 1 && a.edition == "pro" && a.pc == pc && a.platform.as_deref() == PLATFORM).then_some(a)
}

/// The activation kept, if it is good for this PC (a monthly one past its end too).
pub fn activation(s: &Stored, pc: &str, key: Option<&[u8; 32]>) -> Option<Activation> {
    verify(s.activation.as_deref()?, key?, pc)
}

/// The checkout is to be asked now whether the key kept is still Pro here ([`Activation::due`]).
/// Freed here, or never on: not asked. An activation not for this PC any more: as a lifetime one.
pub fn check_due(s: &Stored, pc: &str, key: Option<&[u8; 32]>, told: bool, now: i64) -> bool {
    if s.key.is_none() || s.activation.is_none() {
        return false;
    }
    match activation(s, pc, key) {
        Some(a) => a.due(s.checked, told, now),
        None => waited(s.checked, if told { CHECK_EVERY } else { DAY }, now),
    }
}

/// The key kept, if its monthly plan goes on: still to be charged, whether or not its last month was
/// paid.
pub fn running_plan(s: &Stored, pc: &str, key: Option<&[u8; 32]>) -> Option<String> {
    let going = activation(s, pc, key)?.month().is_some_and(|m| !m.ending);
    s.key.clone().filter(|_| going)
}

/// What this PC is now: Pro with an activation for it that holds, else the trial while it lasts,
/// else Free. With no public key built in, Pro.
pub fn tier(s: &Stored, now: i64, pc: &str, key: Option<&[u8; 32]>) -> Tier {
    if key.is_none() {
        return Tier::Pro;
    }
    if activation(s, pc, key).is_some_and(|a| a.holds(now) && !s.month_over) {
        return Tier::Pro;
    }
    match s.trial_ends() {
        Some(end) if now < end => Tier::Trial,
        // Not started: the app starts it before asking; until then, as a trial.
        None => Tier::Trial,
        _ => Tier::Free,
    }
}

/// This PC, as the checkout knows it: a salted hash of Windows' own id for the installation
/// (`MachineGuid`), never the id itself.
pub fn pc_id(machine_guid: &str) -> String {
    let d = Sha256::digest(format!(
        "clokrix-pc-1:{}",
        machine_guid.trim().to_ascii_lowercase()
    ));
    d.iter().map(|b| format!("{b:02x}")).collect()
}

/// Windows' id for this installation (`HKLM\SOFTWARE\Microsoft\Cryptography\MachineGuid`); on
/// a Mac (3.1), its hardware's (`IOPlatformUUID`); elsewhere `/etc/machine-id`, for tests and
/// examples. [`pc_id`] hashes it before it goes anywhere.
pub fn machine_guid() -> Option<String> {
    #[cfg(windows)]
    {
        use crate::winutil::{Key, HKEY_LOCAL_MACHINE};
        Key::open(HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Cryptography")?.string("MachineGuid")
    }
    #[cfg(target_os = "macos")]
    {
        clokrix_mac::sys::iokit::platform()
            .and_then(|p| p.get("IOPlatformUUID")?.as_str().map(str::to_owned))
            .filter(|s| !s.is_empty())
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        std::fs::read_to_string("/etc/machine-id")
            .ok()
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty())
    }
}

/// A new purchase's code: 32 random hex digits.
pub fn new_claim() -> String {
    let mut b = [0u8; 16];
    // A failed draw leaves zeroes, which the checkout takes as a code like any other; it only
    // names this purchase, and is never a secret worth more than the purchase it waits for.
    let _ = getrandom::fill(&mut b);
    b.iter().map(|x| format!("{x:02x}")).collect()
}

/// The key with all but its last part hidden.
pub fn mask(key: &str) -> String {
    match key.rsplit_once('-') {
        Some((_, last)) => format!("CLKX-•••••-•••••-•••••-{last}"),
        None => "CLKX-…".into(),
    }
}

/// Said while a monthly key's last month is over and the next is not paid for.
fn month_over(a: &Activation) -> &'static str {
    if a.ending {
        "Your monthly plan has ended, so Clokrix is Free again."
    } else {
        "Clokrix has not heard that this month was paid, so it is Free again. Pro comes back by itself, online, once it is; Razorpay's email says how to pay."
    }
}

/// What the app shows, from what is kept; `prices` as [`prices_for`] names them, and `monthly` while
/// the checkout offers the plan.
pub fn edition(
    s: &Stored,
    now: i64,
    pc: &str,
    key: Option<&[u8; 32]>,
    can_buy: bool,
    prices: Prices,
    monthly: bool,
) -> Edition {
    let tier = tier(s, now, pc, key);
    let trial_ends = key.and(s.trial_ends());
    let activation = activation(s, pc, key);
    let over = activation
        .as_ref()
        .filter(|a| !a.holds(now) || s.month_over);
    Edition {
        tier,
        trial_ends,
        key: s.key.as_deref().filter(|_| tier == Tier::Pro).map(mask),
        note: s
            .note
            .clone()
            .or_else(|| over.map(|a| month_over(a).into())),
        buying: s.claim.as_ref().is_some_and(|c| c.until > now),
        can_buy: can_buy && key.is_some(),
        ended_unseen: tier == Tier::Free && !s.ended_seen && trial_ends.is_some_and(|e| e <= now),
        price: prices.once.into(),
        price_monthly: monthly.then(|| prices.monthly.into()),
        month: activation
            .filter(|_| tier == Tier::Pro)
            .and_then(|a| a.month()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Constructed activations, signed as the checkout signs one (WebCrypto Ed25519 over the
    // JSON's bytes), each with a key pair made only for this test. The Mac's carries
    // "platform":"mac" (3.1). PUB and TOKEN are this computer's.
    const WIN_PUB: &str = "ZUeIFJaQy2ojvL8dLaqjvXUjj25kTZA3B0YSCqdwbhE";
    const WIN_TOKEN: &str = "eyJ2IjoxLCJsaWMiOiIwMTIzNDU2Nzg5YWJjZGVmIiwicGMiOiJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiIiwiZWRpdGlvbiI6InBybyIsImlzc3VlZCI6MTc5NDYwMDAwMH0.tHunaFpsN3KZkY9gLmPqSTaDzl9YuMX2UMAB_hUQMynj6PD-ebqgsPXbTVI_epskI2Wtdj2zBFCQl8GE_7pkAQ";
    const MAC_PUB: &str = "455iLHCkwdVxVH7r7EVK0l_KPdjHTkV_cUQitGhuckE";
    const MAC_TOKEN: &str = "eyJ2IjoxLCJsaWMiOiIwMTIzNDU2Nzg5YWJjZGVmIiwicGMiOiJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiYWJhYmFiIiwiZWRpdGlvbiI6InBybyIsImlzc3VlZCI6MTc5NDYwMDAwMCwicGxhdGZvcm0iOiJtYWMifQ._rfuUd8LJmp639Z0otjD81DPyp_joLcUcduV7shqdiVI3iuHuutl0xqD5yLl7MMsvkzbEzmdtSj1AGU5LL7SDw";
    const ON_A_MAC: bool = cfg!(target_os = "macos");
    const PUB: &str = if ON_A_MAC { MAC_PUB } else { WIN_PUB };
    const TOKEN: &str = if ON_A_MAC { MAC_TOKEN } else { WIN_TOKEN };

    fn pc() -> String {
        "ab".repeat(32)
    }

    #[test]
    fn a_macs_activation_turns_pro_on_on_a_mac_only() {
        use ring::signature::KeyPair as _;
        // A constructed key pair, made only for this test (3.1).
        let pair = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[7u8; 32]).unwrap();
        let key: [u8; 32] = pair.public_key().as_ref().try_into().unwrap();
        let sign = |json: String| {
            let sig = pair.sign(json.as_bytes());
            format!(
                "{}.{}",
                URL_SAFE_NO_PAD.encode(&json),
                URL_SAFE_NO_PAD.encode(sig.as_ref())
            )
        };
        let pc = pc();
        let win = sign(format!(
            r#"{{"v":1,"lic":"l","pc":"{pc}","edition":"pro","issued":1}}"#
        ));
        let mac = sign(format!(
            r#"{{"v":1,"lic":"l","pc":"{pc}","edition":"pro","issued":1,"platform":"mac"}}"#
        ));
        assert_eq!(verify(&win, &key, &pc).is_some(), !ON_A_MAC);
        assert_eq!(verify(&mac, &key, &pc).is_some(), ON_A_MAC);
        // The checkout's own signatures, the same way.
        let win_key = public_key(Some(WIN_PUB)).unwrap();
        let mac_key = public_key(Some(MAC_PUB)).unwrap();
        assert_eq!(verify(WIN_TOKEN, &win_key, &pc).is_some(), !ON_A_MAC);
        assert_eq!(verify(MAC_TOKEN, &mac_key, &pc).is_some(), ON_A_MAC);
    }

    #[test]
    fn takes_the_checkouts_signature_for_this_pc_only() {
        let key = public_key(Some(PUB)).unwrap();
        let a = verify(TOKEN, &key, &pc()).unwrap();
        assert_eq!(a.lic, "0123456789abcdef");
        assert_eq!(a.issued, 1_794_600_000);
        // Another PC, a changed word, another key: refused.
        assert!(verify(TOKEN, &key, &"cd".repeat(32)).is_none());
        let (payload, sig) = TOKEN.split_once('.').unwrap();
        let mut bytes = URL_SAFE_NO_PAD.decode(payload).unwrap();
        bytes[5] ^= 1;
        let forged = format!("{}.{sig}", URL_SAFE_NO_PAD.encode(&bytes));
        assert!(verify(&forged, &key, &pc()).is_none());
        let mut other = key;
        other[0] ^= 1;
        assert!(verify(TOKEN, &other, &pc()).is_none());
        assert!(verify("not.a-token", &key, &pc()).is_none());
        assert!(public_key(Some("too-short")).is_none());
        assert!(public_key(Some("")).is_none());
        assert!(public_key(None).is_none());
    }

    #[test]
    fn a_trial_of_seven_days_then_free_unless_activated() {
        let key = public_key(Some(PUB)).unwrap();
        let mut s = Stored::default();
        let t0 = 1_800_000_000;
        assert!(s.start(t0));
        assert!(!s.start(t0 + 50), "the trial starts once");
        assert_eq!(tier(&s, t0, &pc(), Some(&key)), Tier::Trial);
        assert_eq!(tier(&s, t0 + 7 * DAY - 1, &pc(), Some(&key)), Tier::Trial);
        assert_eq!(tier(&s, t0 + 7 * DAY, &pc(), Some(&key)), Tier::Free);
        s.activation = Some(TOKEN.into());
        assert_eq!(tier(&s, t0 + 400 * DAY, &pc(), Some(&key)), Tier::Pro);
        // On another PC (Windows reinstalled), the activation is not this PC's.
        assert_eq!(
            tier(&s, t0 + 400 * DAY, &"cd".repeat(32), Some(&key)),
            Tier::Free
        );
        // A build without the checkout is Pro.
        assert_eq!(
            tier(&Stored::default(), t0 + 400 * DAY, &pc(), None),
            Tier::Pro
        );
    }

    #[test]
    fn says_what_the_app_shows() {
        let key = public_key(Some(PUB)).unwrap();
        let t0 = 1_800_000_000;
        let mut s = Stored::default();
        s.start(t0);
        let usd = prices_of(None, false);
        let e = edition(&s, t0 + DAY, &pc(), Some(&key), true, usd, false);
        assert_eq!(e.tier, Tier::Trial);
        assert_eq!(e.trial_ends, Some(t0 + 7 * DAY));
        assert!(e.can_buy && !e.ended_unseen && e.key.is_none());
        let e = edition(&s, t0 + 8 * DAY, &pc(), Some(&key), true, usd, false);
        assert_eq!(e.tier, Tier::Free);
        assert!(e.ended_unseen);
        s.ended_seen = true;
        assert!(!edition(&s, t0 + 8 * DAY, &pc(), Some(&key), true, usd, false).ended_unseen);
        s.key = Some("CLKX-ABCDE-FGHJK-MNPQR-STVWX".into());
        s.activation = Some(TOKEN.into());
        let e = edition(&s, t0 + 8 * DAY, &pc(), Some(&key), true, usd, false);
        assert_eq!(e.tier, Tier::Pro);
        assert_eq!(e.key.as_deref(), Some("CLKX-•••••-•••••-•••••-STVWX"));
        s.claim = Some(Claim {
            code: new_claim(),
            until: t0 + 9 * DAY,
        });
        assert!(edition(&s, t0 + 8 * DAY, &pc(), Some(&key), true, usd, false).buying);
        assert!(!edition(&s, t0 + 10 * DAY, &pc(), Some(&key), true, usd, false).buying);
        // No checkout built in: Pro, nothing to buy, no trial.
        let e = edition(&s, t0, &pc(), None, true, usd, false);
        assert_eq!((e.tier, e.can_buy, e.trial_ends), (Tier::Pro, false, None));
    }

    #[test]
    fn names_rupees_in_india_and_dollars_elsewhere() {
        let said = |c, mac| {
            let p = prices_of(c, mac);
            (p.once, p.monthly)
        };
        assert_eq!(said(Some("IN"), false), ("₹10,000", "₹199"));
        assert_eq!(said(Some(" in "), false), ("₹10,000", "₹199"));
        for c in [Some("US"), Some("GB"), Some(""), None] {
            assert_eq!(said(c, false), ("$100", "$5.99"));
        }
        let s = Stored::default();
        let e = edition(&s, 0, &pc(), None, true, prices_of(Some("IN"), false), true);
        assert_eq!(
            (e.price.as_str(), e.price_monthly.as_deref()),
            ("₹10,000", Some("₹199"))
        );
        // Not named while the checkout does not offer it.
        let e = edition(
            &s,
            0,
            &pc(),
            None,
            true,
            prices_of(Some("IN"), false),
            false,
        );
        assert_eq!(e.price_monthly, None);
        // Pro for Mac (3.1): ₹15,000 in India, $180 elsewhere; this computer's own.
        assert_eq!(said(Some("IN"), true), ("₹15,000", "₹299"));
        assert_eq!(said(Some("US"), true), ("$180", "$8.99"));
        assert_eq!(said(None, true), ("$180", "$8.99"));
        let mac = cfg!(target_os = "macos");
        assert_eq!(prices_for(Some("IN")), prices_of(Some("IN"), mac));
        assert_eq!(COMPUTER, if mac { "Mac" } else { "PC" });
    }

    /// A monthly key (2026-12-22), in constructed activations signed for this test: Pro until its
    /// month and the days a charge is tried again in are over, then Free with the reason, and Pro
    /// again with the next month's activation.
    #[test]
    fn a_monthly_key_is_pro_while_it_is_paid_for() {
        use ring::signature::KeyPair as _;
        let pair = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[7u8; 32]).unwrap();
        let key: [u8; 32] = pair.public_key().as_ref().try_into().unwrap();
        let platform = PLATFORM.map_or(String::new(), |p| format!(r#","platform":"{p}""#));
        let sign = |more: &str| {
            let json = format!(
                r#"{{"v":1,"lic":"l","pc":"{}","edition":"pro","issued":1{platform}{more}}}"#,
                pc()
            );
            let sig = pair.sign(json.as_bytes());
            format!(
                "{}.{}",
                URL_SAFE_NO_PAD.encode(&json),
                URL_SAFE_NO_PAD.encode(sig.as_ref())
            )
        };
        let t0 = 1_800_000_000;
        let renews = t0 + 30 * DAY;
        let until = renews + 5 * DAY;
        let mut s = Stored {
            trial_started: Some(t0 - 100 * DAY),
            key: Some("CLKX-ABCDE-FGHJK-MNPQR-STVWX".into()),
            activation: Some(sign(&format!(r#","until":{until},"renews":{renews}"#))),
            ..Default::default()
        };
        let at = |s: &Stored, now| {
            edition(
                s,
                now,
                &pc(),
                Some(&key),
                true,
                prices_of(None, false),
                true,
            )
        };
        let e = at(&s, t0);
        assert_eq!((e.tier, e.note), (Tier::Pro, None));
        assert_eq!(
            e.month,
            Some(Month {
                renews,
                ending: false
            })
        );
        assert_eq!(at(&s, until - 1).tier, Tier::Pro);
        let e = at(&s, until);
        assert_eq!((e.tier, e.month, e.key), (Tier::Free, None, None));
        assert!(e
            .note
            .unwrap()
            .contains("has not heard that this month was paid"));
        assert_eq!(running_plan(&s, &pc(), Some(&key)), s.key, "still charged");
        // The checkout's word that it is over counts before this PC's clock does.
        s.month_over = true;
        assert_eq!(at(&s, t0).tier, Tier::Free);
        // The next month, paid late.
        s.month_over = false;
        s.activation = Some(sign(&format!(
            r#","until":{},"renews":{}"#,
            until + 30 * DAY,
            renews + 30 * DAY
        )));
        assert_eq!(at(&s, until).tier, Tier::Pro);

        // Cancelled: Pro to the end of the month, then Free, and nothing more is asked.
        let ending = sign(&format!(
            r#","until":{renews},"renews":{renews},"ending":true"#
        ));
        s.activation = Some(ending);
        assert_eq!(at(&s, t0).month.map(|m| m.ending), Some(true));
        assert_eq!(running_plan(&s, &pc(), Some(&key)), None);
        let e = at(&s, renews);
        assert_eq!(e.tier, Tier::Free);
        assert!(e.note.unwrap().contains("has ended"));

        // How often the checkout is asked.
        let paid = verify(
            &sign(&format!(r#","until":{until},"renews":{renews}"#)),
            &key,
            &pc(),
        )
        .unwrap();
        assert!(!paid.due(Some(t0), true, t0 + DAY - 1) && paid.due(Some(t0), true, t0 + DAY));
        assert!(paid.due(Some(renews), true, renews + RENEW_EVERY));
        assert!(paid.due(Some(until), true, until + 30 * DAY), "paid late");
        assert!(!paid.due(Some(until), true, until + 61 * DAY));
        assert!(paid.due(None, true, t0) && paid.due(Some(t0 + 3 * DAY), true, t0));
        let ending = activation(&s, &pc(), Some(&key)).unwrap();
        assert!(ending.due(Some(t0), true, t0 + DAY) && !ending.due(None, true, renews));
        // A lifetime key's: weekly, or within a day once this PC changed; no month to show.
        let life = verify(&sign(""), &key, &pc()).unwrap();
        assert!(life.holds(i64::MAX) && life.month().is_none());
        assert!(!life.due(Some(t0), true, t0 + 6 * DAY) && life.due(Some(t0), true, t0 + 7 * DAY));
        assert!(life.due(Some(t0), false, t0 + DAY) && !life.due(Some(t0), false, t0 + DAY - 1));
        let due = |s: &Stored, now| check_due(s, &pc(), Some(&key), true, now);
        s.checked = Some(t0);
        s.activation = Some("no longer this PC's".into());
        assert!(due(&s, t0 + 7 * DAY) && !due(&s, t0 + 6 * DAY));
        s.activation = None;
        assert!(!due(&s, t0 + 7 * DAY), "freed here");
    }

    #[test]
    fn names_this_pc_by_a_hash_of_its_id() {
        let a = pc_id("6F1B0C4E-0000-4000-8000-123456789ABC");
        assert_eq!(a.len(), 64);
        assert!(a.bytes().all(|b| b.is_ascii_hexdigit()));
        assert_eq!(a, pc_id(" 6f1b0c4e-0000-4000-8000-123456789abc\n"));
        assert_ne!(a, pc_id("6F1B0C4E-0000-4000-8000-123456789ABD"));
        assert!(!a.contains("6f1b0c4e"));
        let c = new_claim();
        assert_eq!(c.len(), 32);
        assert_ne!(c, new_claim());
    }

    /// Buy Pro again while a purchase is waited for opens that purchase, not a new one; once
    /// its wait is over, a new one.
    #[test]
    fn buy_pro_again_opens_the_purchase_waited_for() {
        let mut s = Stored::default();
        let first = s.purchase_code(1000);
        assert_eq!(first.len(), 32);
        assert_ne!(first, s.purchase_code(1000));
        s.claim = Some(Claim {
            code: first.clone(),
            until: 2800,
        });
        assert_eq!(s.purchase_code(1000), first);
        assert_eq!(s.purchase_code(2799), first);
        let after = s.purchase_code(2800);
        assert_eq!(after.len(), 32);
        assert_ne!(after, first);
    }

    #[test]
    fn tells_the_checkout_only_what_it_keeps_of_the_pc() {
        let long = "x".repeat(300);
        let a = About::new(
            Some(" DESK\u{7}TOP\n 1 "),
            Some(&long),
            Some("  "),
            None,
            Some("2.6.0"),
        );
        assert_eq!(a.name.as_deref(), Some("DESK TOP 1"));
        assert_eq!(a.cpu.as_deref().map(str::len), Some(100));
        assert_eq!((a.gpu.as_deref(), a.windows.as_deref()), (None, None));
        assert_eq!(
            serde_json::to_value(&a).unwrap(),
            serde_json::json!({ "name": "DESK TOP 1", "cpu": "x".repeat(100), "app": "2.6.0" })
        );
        assert!(About::new(None, Some(" "), None, None, None).is_empty());
        // Kept with the rest; a file from before has none.
        let s: Stored = serde_json::from_str(r#"{"key":"CLKX-ABCDE-FGHJK-MNPQR-STVWX"}"#).unwrap();
        assert_eq!(s.about_sent, None);
    }

    #[test]
    fn names_the_graphics_card_with_its_own_memory() {
        let gpu = |name: &str, vram: Option<f64>| crate::info::GpuId {
            name: name.into(),
            vram_mb: vram,
            ..Default::default()
        };
        assert_eq!(main_gpu(&[]), None);
        assert_eq!(
            main_gpu(&[
                gpu("AMD Radeon(TM) Graphics", Some(512.0)),
                gpu("NVIDIA GeForce RTX 5060 Ti", Some(16_384.0))
            ]),
            Some("NVIDIA GeForce RTX 5060 Ti")
        );
        assert_eq!(
            main_gpu(&[gpu("Intel(R) UHD Graphics", None)]),
            Some("Intel(R) UHD Graphics")
        );
    }
}
