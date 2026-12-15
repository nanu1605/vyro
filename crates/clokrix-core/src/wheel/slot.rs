//! Who holds the virtual controller (2.6.6): the session steering through it, and whether it
//! stays plugged in between sessions ("Keep the controller plugged in"). A game started before
//! the controller is plugged in may never look for it (the owner's Euro Truck Simulator 2,
//! started first, ignored a controller Windows saw move), so a kept controller is plugged in
//! while Clokrix runs and every session steers through that one.
//!
//! Generic over the controller, so these rules are tested without ViGEmBus. The caller holds the
//! slot under one lock, decides `keep` under that same lock, and acts on what comes back: lets go
//! of a controller given back, and unplugs it when told to.

use std::sync::Arc;

/// The controller, plugged in or not, and the session steering through it.
#[derive(Debug)]
pub struct Slot<P> {
    pad: Option<Arc<P>>,
    /// The session steering now, by its serial number.
    steering: Option<u64>,
}

impl<P> Default for Slot<P> {
    fn default() -> Self {
        Self {
            pad: None,
            steering: None,
        }
    }
}

/// A session's controller, given back at its end.
#[derive(Debug)]
pub struct Given<P> {
    pub pad: Arc<P>,
    /// Not kept: unplug it.
    pub unplug: bool,
}

impl<P> Slot<P> {
    /// A controller is plugged in, steered or kept.
    pub fn plugged(&self) -> bool {
        self.pad.is_some()
    }

    /// The session `serial` steers now.
    pub fn steering(&self, serial: u64) -> bool {
        self.steering == Some(serial)
    }

    /// The controller for session `serial`: the one plugged in (kept, or a session it replaces
    /// still letting go), else a new one from `plug`. Nothing changes if `plug` fails.
    pub fn take(
        &mut self,
        serial: u64,
        plug: impl FnOnce() -> Result<Arc<P>, String>,
    ) -> Result<Arc<P>, String> {
        let pad = match &self.pad {
            Some(p) => Arc::clone(p),
            None => {
                let p = plug()?;
                self.pad = Some(Arc::clone(&p));
                p
            }
        };
        self.steering = Some(serial);
        Ok(pad)
    }

    /// Session `serial` is over. Its controller, to let go of, if no newer session took it
    /// meanwhile; unplugged unless `keep`.
    pub fn give_back(&mut self, serial: u64, keep: bool) -> Option<Given<P>> {
        if self.steering != Some(serial) {
            return None;
        }
        self.steering = None;
        let pad = if keep {
            Arc::clone(self.pad.as_ref()?)
        } else {
            self.pad.take()?
        };
        Some(Given { pad, unplug: !keep })
    }

    /// "Keep the controller plugged in" is now `keep` (with Pro and the driver): plugs one in
    /// when none is; when it is off, the controller to unplug, if no session steers through it
    /// (that session's end unplugs it).
    pub fn keep(
        &mut self,
        keep: bool,
        plug: impl FnOnce() -> Result<Arc<P>, String>,
    ) -> Result<Option<Arc<P>>, String> {
        match (&self.pad, keep) {
            (None, true) => {
                self.pad = Some(plug()?);
                Ok(None)
            }
            (Some(_), false) if self.steering.is_none() => Ok(self.pad.take()),
            _ => Ok(None),
        }
    }

    /// Clokrix quits: the controller to unplug, whoever holds it. A session's later end finds
    /// nothing to give back.
    pub fn release(&mut self) -> Option<Arc<P>> {
        self.steering = None;
        self.pad.take()
    }
}

#[cfg(test)]
mod tests {
    use std::cell::Cell;

    use super::*;

    /// A stand-in controller, numbered as plugged in.
    #[derive(Debug, PartialEq, Eq)]
    struct Fake(u32);

    struct Bus {
        plugged: Cell<u32>,
        broken: Cell<bool>,
    }

    impl Bus {
        fn new() -> Self {
            Self {
                plugged: Cell::new(0),
                broken: Cell::new(false),
            }
        }

        fn plug(&self) -> impl FnOnce() -> Result<Arc<Fake>, String> + '_ {
            move || {
                if self.broken.get() {
                    return Err("ViGEmBus has no free place for a controller".into());
                }
                self.plugged.set(self.plugged.get() + 1);
                Ok(Arc::new(Fake(self.plugged.get())))
            }
        }
    }

    #[test]
    fn without_keeping_each_session_plugs_its_own_and_unplugs_it() {
        let bus = Bus::new();
        let mut s = Slot::default();
        assert!(!s.plugged());
        let a = s.take(1, bus.plug()).unwrap();
        assert_eq!(*a, Fake(1));
        assert!(s.plugged() && s.steering(1));
        let g = s.give_back(1, false).unwrap();
        assert!(g.unplug && Arc::ptr_eq(&g.pad, &a));
        assert!(!s.plugged());
        let b = s.take(2, bus.plug()).unwrap();
        assert_eq!(*b, Fake(2), "a new controller for the next session");
    }

    #[test]
    fn a_kept_controller_is_plugged_in_before_steering_and_stays_after() {
        let bus = Bus::new();
        let mut s = Slot::default();
        assert!(s.keep(true, bus.plug()).unwrap().is_none());
        assert!(s.plugged(), "plugged in before any phone steers");
        assert!(s.keep(true, bus.plug()).unwrap().is_none());
        let a = s.take(1, bus.plug()).unwrap();
        assert_eq!(*a, Fake(1), "the session steers through the kept one");
        let g = s.give_back(1, true).unwrap();
        assert!(!g.unplug, "let go of, not unplugged");
        assert!(s.plugged() && !s.steering(1));
        let b = s.take(2, bus.plug()).unwrap();
        assert!(Arc::ptr_eq(&a, &b), "the next session too");
        assert_eq!(bus.plugged.get(), 1, "only ever one plugged in");
    }

    #[test]
    fn keeping_turned_off_unplugs_now_or_when_the_session_ends() {
        let bus = Bus::new();
        let mut s = Slot::default();
        s.keep(true, bus.plug()).unwrap();
        // Nobody steers: unplugged now.
        let gone = s.keep(false, bus.plug()).unwrap();
        assert_eq!(gone.as_deref(), Some(&Fake(1)));
        assert!(!s.plugged());
        // Someone steers: theirs until the end, then unplugged.
        s.keep(true, bus.plug()).unwrap();
        s.take(5, bus.plug()).unwrap();
        assert!(s.keep(false, bus.plug()).unwrap().is_none());
        assert!(s.plugged(), "the phone keeps steering");
        assert!(s.give_back(5, false).unwrap().unplug);
        assert!(!s.plugged());
    }

    #[test]
    fn a_session_replaced_meanwhile_gives_back_nothing() {
        let bus = Bus::new();
        let mut s = Slot::default();
        let a = s.take(1, bus.plug()).unwrap();
        // The same phone starts again before the first session's thread has let go.
        let b = s.take(2, bus.plug()).unwrap();
        assert!(Arc::ptr_eq(&a, &b));
        assert!(
            s.give_back(1, false).is_none(),
            "the old session neither lets go of nor unplugs the new one's controller"
        );
        assert!(s.plugged() && s.steering(2));
        assert!(s.give_back(2, false).unwrap().unplug);
    }

    #[test]
    fn a_failed_plug_changes_nothing() {
        let bus = Bus::new();
        bus.broken.set(true);
        let mut s: Slot<Fake> = Slot::default();
        assert!(s.take(1, bus.plug()).is_err());
        assert!(!s.plugged() && !s.steering(1));
        assert!(s.keep(true, bus.plug()).is_err());
        assert!(!s.plugged());
        assert!(s.give_back(1, false).is_none());
    }

    #[test]
    fn quitting_releases_it_whoever_holds_it() {
        let bus = Bus::new();
        let mut s = Slot::default();
        s.keep(true, bus.plug()).unwrap();
        s.take(3, bus.plug()).unwrap();
        assert_eq!(s.release().as_deref(), Some(&Fake(1)));
        assert!(!s.plugged());
        assert!(
            s.give_back(3, true).is_none(),
            "the session's end finds nothing"
        );
    }
}
