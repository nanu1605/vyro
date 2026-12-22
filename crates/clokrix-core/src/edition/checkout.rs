//! The checkout's calls (2.5, `licence/src/index.ts`): the key of a purchase the app opened,
//! and a key bound to, freed from or looked at on this PC.

use serde::Deserialize;
use serde_json::json;

use super::{https, About, Plan};

/// Why a call did not give what was asked.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Refusal {
    /// The checkout could not be reached, or answered nothing it should.
    Unreachable(String),
    /// No such key.
    NoKey,
    /// The key's payment was refunded.
    Revoked,
    /// The key was cancelled by its seller (2.6, the owner's dashboard).
    Cancelled,
    /// The key is Pro on another PC.
    InUse,
    /// The key moved less than 30 days ago; it may move again from `until` (Unix seconds).
    MovedRecently { until: Option<i64> },
    /// The purchase's key was already collected (by this app, or another with its code).
    Collected,
    /// The key is not on this PC (to free it).
    NotHere,
    /// Asked too often from this address: wait a minute.
    Busy,
    /// The key is for the other kind of computer (3.1): a Mac's key on Windows, or Windows' on a
    /// Mac.
    OtherProduct { mac_key: bool },
    /// A monthly key whose last month is over (its plan cancelled, or a month not paid).
    Expired,
    /// The key has no monthly plan here to cancel.
    NoPlan,
    /// Anything else the checkout said.
    Other(u16, String),
}

impl std::fmt::Display for Refusal {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Unreachable(e) => write!(f, "Can't reach Clokrix's checkout: {e}"),
            Self::NoKey => f.write_str("That is not a Clokrix Pro key. Check it against the one you were given."),
            Self::OtherProduct { mac_key: true } => f.write_str(
                "That key is for Clokrix Pro for Mac, so it turns Pro on on a Mac only. Clokrix Pro for Windows is a purchase of its own.",
            ),
            Self::OtherProduct { mac_key: false } => f.write_str(
                "That key is for Clokrix Pro for Windows, so it turns Pro on on a Windows PC only. Clokrix Pro for Mac is a purchase of its own.",
            ),
            Self::Revoked => f.write_str("This key's payment was refunded, so it no longer turns Pro on."),
            Self::Cancelled => f.write_str(
                "This key was cancelled by its seller, so it no longer turns Pro on. Write to them if you think it should not be.",
            ),
            Self::InUse => write!(
                f,
                "This key is Pro on another {c}. Free it there (Settings → Clokrix Pro → Free this {c}), or move Pro here.",
                c = super::COMPUTER
            ),
            Self::MovedRecently { .. } => write!(
                f,
                "Pro moved to another {} less than 30 days ago; it can move again 30 days after that.",
                super::COMPUTER
            ),
            Self::Collected => f.write_str("This purchase's key was already collected. Enter it in Settings → Clokrix Pro."),
            Self::NotHere => write!(f, "This key is not Pro on this {}.", super::COMPUTER),
            Self::Expired => f.write_str(
                "This key's monthly plan has ended, so it no longer turns Pro on. Start a new one, or buy Pro for life.",
            ),
            Self::NoPlan => f.write_str("This key has no monthly plan to cancel."),
            Self::Busy => f.write_str("The checkout was asked too often from here. Try again in a minute."),
            Self::Other(status, e) => write!(f, "The checkout answered {status}: {e}"),
        }
    }
}

/// Still Pro here, and if not, why.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Standing {
    /// With a monthly key's activation signed again, for the months paid by now.
    Here {
        activation: Option<String>,
    },
    /// A monthly key's last month is over.
    Expired,
    Moved,
    Released,
    Revoked,
    /// Cancelled by the seller (2.6).
    Cancelled,
    NoKey,
}

/// The checkout at `base` (`CLOKRIX_LICENCE_URL`).
#[derive(Debug, Clone)]
pub struct Checkout {
    base: String,
}

#[derive(Deserialize)]
struct Wrong {
    error: Option<String>,
    until: Option<i64>,
    /// Who turned a key off: "owner" for its seller (2.6); a refund says nothing.
    by: Option<String>,
    /// With `other-product` (3.1): what the key is for.
    product: Option<String>,
}

fn refusal(status: u16, body: &str) -> Refusal {
    let w: Wrong = serde_json::from_str(body).unwrap_or(Wrong {
        error: None,
        until: None,
        by: None,
        product: None,
    });
    match w.error.as_deref() {
        // A key typed wrong is refused before it is looked up.
        Some("no-key" | "key") => Refusal::NoKey,
        Some("too-many") => Refusal::Busy,
        Some("revoked") if w.by.as_deref() == Some("owner") => Refusal::Cancelled,
        Some("revoked") => Refusal::Revoked,
        Some("in-use") => Refusal::InUse,
        Some("moved-recently") => Refusal::MovedRecently { until: w.until },
        Some("collected") => Refusal::Collected,
        Some("not-here") => Refusal::NotHere,
        Some("expired") => Refusal::Expired,
        Some("no-plan") => Refusal::NoPlan,
        Some("other-product") => Refusal::OtherProduct {
            mac_key: w.product.as_deref() == Some("mac"),
        },
        Some(e) => Refusal::Other(status, e.to_owned()),
        None => Refusal::Other(status, body.chars().take(120).collect()),
    }
}

impl Checkout {
    pub fn new(base: &str) -> Self {
        Self {
            base: base.trim().trim_end_matches('/').to_owned(),
        }
    }

    /// The page that pays, for the purchase `claim` (opened in the browser), with `plan` chosen;
    /// on a Mac (3.1), Clokrix Pro for Mac's.
    pub fn buy_url(&self, claim: &str, plan: Plan) -> String {
        let mut url = format!("{}/buy?c={claim}", self.base);
        if let Some(p) = super::PLATFORM {
            url.push_str(&format!("&p={p}"));
        }
        if plan == Plan::Monthly {
            url.push_str("&plan=monthly");
        }
        url
    }

    fn call(
        &self,
        method: &str,
        path: &str,
        body: Option<&serde_json::Value>,
    ) -> Result<https::Answer, Refusal> {
        let text = body.map(serde_json::Value::to_string);
        https::request(method, &format!("{}{path}", self.base), text.as_deref())
            .map_err(Refusal::Unreachable)
    }

    /// The key of the purchase `claim`, once paid: none yet while unpaid.
    pub fn claim(&self, claim: &str) -> Result<Option<String>, Refusal> {
        let a = self.call("GET", &format!("/claim/{claim}"), None)?;
        match a.status {
            200 => {
                #[derive(Deserialize)]
                struct Got {
                    key: String,
                }
                serde_json::from_str::<Got>(&a.body)
                    .map(|g| Some(g.key))
                    .map_err(|e| Refusal::Unreachable(format!("unexpected answer: {e}")))
            }
            404 => Ok(None),
            s => Err(refusal(s, &a.body)),
        }
    }

    /// `key` Pro on `pc`; with `move_here`, also from another PC. Answers the signed activation.
    /// `about` is what the checkout is told of this PC (2.6).
    pub fn activate(
        &self,
        key: &str,
        pc: &str,
        move_here: bool,
        about: Option<&About>,
    ) -> Result<String, Refusal> {
        let mut body = json!({ "key": key, "pc": pc, "move": move_here });
        if let Some(a) = about.filter(|a| !a.is_empty()) {
            body["about"] = json!(a);
        }
        // A Mac says so (3.1); Windows' app says nothing, as before.
        if let Some(p) = super::PLATFORM {
            body["platform"] = json!(p);
        }
        let a = self.call("POST", "/activate", Some(&body))?;
        if a.status != 200 {
            return Err(refusal(a.status, &a.body));
        }
        #[derive(Deserialize)]
        struct Got {
            activation: String,
        }
        serde_json::from_str::<Got>(&a.body)
            .map(|g| g.activation)
            .map_err(|e| Refusal::Unreachable(format!("unexpected answer: {e}")))
    }

    /// `key` off `pc`, for another PC to take.
    pub fn release(&self, key: &str, pc: &str) -> Result<(), Refusal> {
        let a = self.call("POST", "/release", Some(&json!({ "key": key, "pc": pc })))?;
        if a.status == 200 {
            Ok(())
        } else {
            Err(refusal(a.status, &a.body))
        }
    }

    /// Whether the checkout offers the monthly plan now. One from before 3.4 does not know the
    /// question, and has none.
    pub fn monthly(&self) -> Result<bool, Refusal> {
        #[derive(Deserialize)]
        struct Got {
            monthly: bool,
        }
        let a = self.call("GET", "/plans", None)?;
        match a.status {
            200 => serde_json::from_str::<Got>(&a.body)
                .map(|g| g.monthly)
                .map_err(|e| Refusal::Unreachable(format!("unexpected answer: {e}"))),
            404 => Ok(false),
            s => Err(refusal(s, &a.body)),
        }
    }

    /// `key`'s monthly plan, cancelled: nothing more is charged, and Pro stays on to the end of the
    /// month that was paid for.
    pub fn stop(&self, key: &str, pc: &str) -> Result<(), Refusal> {
        let a = self.call("POST", "/stop", Some(&json!({ "key": key, "pc": pc })))?;
        if a.status == 200 {
            Ok(())
        } else {
            Err(refusal(a.status, &a.body))
        }
    }

    /// Whether `key` is still Pro on `pc`, telling the checkout `about` this PC (2.6).
    pub fn check(&self, key: &str, pc: &str, about: Option<&About>) -> Result<Standing, Refusal> {
        let mut body = json!({ "key": key, "pc": pc });
        if let Some(a) = about.filter(|a| !a.is_empty()) {
            body["about"] = json!(a);
        }
        let a = self.call("POST", "/check", Some(&body))?;
        if a.status != 200 {
            return Err(refusal(a.status, &a.body));
        }
        #[derive(Deserialize)]
        struct Got {
            ok: bool,
            reason: Option<String>,
            by: Option<String>,
            activation: Option<String>,
        }
        let g: Got = serde_json::from_str(&a.body)
            .map_err(|e| Refusal::Unreachable(format!("unexpected answer: {e}")))?;
        Ok(match (g.ok, g.reason.as_deref()) {
            (true, _) => Standing::Here {
                activation: g.activation,
            },
            (false, Some("expired")) => Standing::Expired,
            (false, Some("moved")) => Standing::Moved,
            (false, Some("released")) => Standing::Released,
            (false, Some("revoked")) if g.by.as_deref() == Some("owner") => Standing::Cancelled,
            (false, Some("revoked")) => Standing::Revoked,
            (false, _) => Standing::NoKey,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::thread;

    /// A stand-in checkout answering each request with the next of `answers`.
    fn serve(answers: Vec<(u16, &'static str)>) -> (Checkout, thread::JoinHandle<Vec<String>>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://127.0.0.1:{}", listener.local_addr().unwrap().port());
        let t = thread::spawn(move || {
            let mut asked = Vec::new();
            for (status, body) in answers {
                let (mut s, _) = listener.accept().unwrap();
                let mut got = Vec::new();
                let mut buf = [0u8; 2048];
                loop {
                    let n = s.read(&mut buf).unwrap();
                    got.extend_from_slice(&buf[..n]);
                    let text = String::from_utf8_lossy(&got);
                    if let Some(end) = text.find("\r\n\r\n") {
                        let len = text
                            .lines()
                            .find_map(|l| l.strip_prefix("Content-Length: "))
                            .map_or(0, |n| n.trim().parse::<usize>().unwrap());
                        if got.len() >= end + 4 + len {
                            break;
                        }
                    }
                }
                let reply = format!(
                    "HTTP/1.1 {status} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}",
                    body.len()
                );
                s.write_all(reply.as_bytes()).unwrap();
                asked.push(String::from_utf8(got).unwrap());
            }
            asked
        });
        (Checkout::new(&format!("{base}/")), t)
    }

    #[test]
    fn collects_a_purchase_once_paid() {
        let (c, t) = serve(vec![
            (404, r#"{"error":"not-paid"}"#),
            (200, r#"{"key":"CLKX-ABCDE-FGHJK-MNPQR-STVWX"}"#),
            (410, r#"{"error":"collected"}"#),
        ]);
        let code = "0123456789abcdef0123456789abcdef";
        assert_eq!(c.claim(code), Ok(None));
        assert_eq!(
            c.claim(code),
            Ok(Some("CLKX-ABCDE-FGHJK-MNPQR-STVWX".into()))
        );
        assert_eq!(c.claim(code), Err(Refusal::Collected));
        let asked = t.join().unwrap();
        assert!(asked[0].starts_with(&format!("GET /claim/{code} HTTP/1.1")));
        // A Mac's app (3.1) buys Clokrix Pro for Mac.
        let tail = match crate::edition::PLATFORM {
            Some(p) => format!("/buy?c={code}&p={p}"),
            None => format!("/buy?c={code}"),
        };
        assert!(c.buy_url(code, Plan::Lifetime).ends_with(&tail));
        assert!(c
            .buy_url(code, Plan::Monthly)
            .ends_with(&format!("{tail}&plan=monthly")));
    }

    #[test]
    fn activates_frees_and_checks() {
        let (c, t) = serve(vec![
            (
                200,
                r#"{"activation":"payload.sig","key":"CLKX-ABCDE-FGHJK-MNPQR-STVWX"}"#,
            ),
            (409, r#"{"error":"in-use"}"#),
            (409, r#"{"error":"moved-recently","until":1800000000}"#),
            (200, r#"{"ok":true}"#),
            (200, r#"{"ok":false,"reason":"moved"}"#),
            (200, r#"{"ok":true}"#),
            (409, r#"{"error":"not-here"}"#),
            (403, r#"{"error":"revoked"}"#),
            (400, r#"{"error":"key"}"#),
            (429, r#"{"error":"too-many"}"#),
            (403, r#"{"error":"revoked","by":"owner"}"#),
            (200, r#"{"ok":false,"reason":"revoked","by":"owner"}"#),
            (200, r#"{"ok":false,"reason":"revoked"}"#),
        ]);
        let pc = "ab".repeat(32);
        let key = "CLKX-ABCDE-FGHJK-MNPQR-STVWX";
        let about = About::new(
            Some("DESK\u{1}TOP  1"),
            Some("AMD Ryzen 7 7800X3D"),
            None,
            Some("Windows 11 Pro 25H2"),
            Some("2.6.0"),
        );
        assert_eq!(
            c.activate(key, &pc, false, Some(&about)),
            Ok("payload.sig".into())
        );
        assert_eq!(c.activate(key, &pc, false, None), Err(Refusal::InUse));
        assert_eq!(
            c.activate(key, &pc, true, None),
            Err(Refusal::MovedRecently {
                until: Some(1_800_000_000)
            })
        );
        assert_eq!(
            c.check(key, &pc, Some(&about)),
            Ok(Standing::Here { activation: None })
        );
        assert_eq!(c.check(key, &pc, None), Ok(Standing::Moved));
        assert_eq!(c.release(key, &pc), Ok(()));
        assert_eq!(c.release(key, &pc), Err(Refusal::NotHere));
        assert_eq!(c.activate(key, &pc, false, None), Err(Refusal::Revoked));
        assert_eq!(
            c.activate("CLKX-typo", &pc, false, None),
            Err(Refusal::NoKey)
        );
        assert_eq!(c.check(key, &pc, None), Err(Refusal::Busy));
        // Cancelled by the seller (2.6): said so, not as a refund.
        assert_eq!(c.activate(key, &pc, false, None), Err(Refusal::Cancelled));
        assert_eq!(c.check(key, &pc, None), Ok(Standing::Cancelled));
        assert_eq!(c.check(key, &pc, None), Ok(Standing::Revoked));
        let asked = t.join().unwrap();
        let body = |i: usize| -> serde_json::Value {
            serde_json::from_str(asked[i].split("\r\n\r\n").nth(1).unwrap()).unwrap()
        };
        assert!(asked[0].starts_with("POST /activate HTTP/1.1"));
        // A Mac's app (3.1) also says its platform; Windows' says nothing more.
        let with_platform = |mut v: serde_json::Value| {
            if let Some(p) = crate::edition::PLATFORM {
                v["platform"] = json!(p);
            }
            v
        };
        assert_eq!(
            body(0),
            with_platform(json!({ "key": key, "move": false, "pc": pc, "about": {
                "name": "DESK TOP 1", "cpu": "AMD Ryzen 7 7800X3D",
                "windows": "Windows 11 Pro 25H2", "app": "2.6.0" } }))
        );
        // Nothing of the PC when there is nothing to tell.
        assert_eq!(
            body(1),
            with_platform(json!({ "key": key, "move": false, "pc": pc }))
        );
        assert!(asked[2].contains(r#""move":true"#));
        assert_eq!(body(3)["about"]["name"], "DESK TOP 1");
        assert_eq!(body(4), json!({ "key": key, "pc": pc }));
        assert!(asked[5].starts_with("POST /release "));
    }

    #[test]
    fn a_monthly_key_is_renewed_ends_and_is_cancelled() {
        let (c, t) = serve(vec![
            (200, r#"{"ok":true,"activation":"next.sig"}"#),
            (200, r#"{"ok":false,"reason":"expired"}"#),
            (402, r#"{"error":"expired","until":1800000000}"#),
            (200, r#"{"ok":true,"until":1800000000}"#),
            (404, r#"{"error":"no-plan"}"#),
            (502, r#"{"error":"razorpay"}"#),
            (200, r#"{"monthly":true}"#),
            (404, r#"{"error":"not-found"}"#),
        ]);
        let pc = "ab".repeat(32);
        let key = "CLKX-ABCDE-FGHJK-MNPQR-STVWX";
        assert_eq!(
            c.check(key, &pc, None),
            Ok(Standing::Here {
                activation: Some("next.sig".into())
            })
        );
        assert_eq!(c.check(key, &pc, None), Ok(Standing::Expired));
        assert_eq!(c.activate(key, &pc, false, None), Err(Refusal::Expired));
        assert_eq!(c.stop(key, &pc), Ok(()));
        assert_eq!(c.stop(key, &pc), Err(Refusal::NoPlan));
        assert_eq!(
            c.stop(key, &pc),
            Err(Refusal::Other(502, "razorpay".into()))
        );
        assert_eq!((c.monthly(), c.monthly()), (Ok(true), Ok(false)));
        let asked = t.join().unwrap();
        assert!(asked[6].starts_with("GET /plans HTTP/1.1"));
        assert!(!asked[6].contains(key) && !asked[6].contains(&pc));
        assert!(asked[3].starts_with("POST /stop HTTP/1.1"));
        assert!(asked[3].ends_with(&json!({ "key": key, "pc": pc }).to_string()));
    }

    #[test]
    fn a_key_for_the_other_computer_says_which_it_is_for() {
        assert_eq!(
            refusal(409, r#"{"error":"other-product","product":"mac"}"#),
            Refusal::OtherProduct { mac_key: true }
        );
        assert_eq!(
            refusal(409, r#"{"error":"other-product","product":"windows"}"#),
            Refusal::OtherProduct { mac_key: false }
        );
        assert!(Refusal::OtherProduct { mac_key: true }
            .to_string()
            .contains("Clokrix Pro for Mac"));
    }

    #[test]
    fn an_unreachable_checkout_says_so() {
        // Nothing listens on a port just freed.
        let port = TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port();
        let c = Checkout::new(&format!("http://127.0.0.1:{port}"));
        assert!(matches!(
            c.check("CLKX-ABCDE-FGHJK-MNPQR-STVWX", &"ab".repeat(32), None),
            Err(Refusal::Unreachable(_))
        ));
    }
}
