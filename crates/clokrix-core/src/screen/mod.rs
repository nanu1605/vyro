//! The PC's screen on the phone (1.7): a session per phone allowed to see it, set up through the
//! relay and then direct (`rtc`), video from the monitor (`capture`, `frames`, `encode`), input
//! back from the phone (`input`, `inject`); the rules the app keeps around it (`share`); the
//! phone's voice, as clips and as a microphone (`voice`). Also the window behind Clokrix's, made
//! small for the accent that follows it (`behind`, 3.0).

#[cfg(windows)]
pub mod behind;
#[cfg(windows)]
pub mod capture;
#[cfg(windows)]
pub mod encode;
pub mod frames;
#[cfg(windows)]
pub mod hdr;
#[cfg(windows)]
pub mod inject;
pub mod input;
#[cfg(windows)]
pub mod jpeg;
pub mod producer;
#[cfg(windows)]
pub mod reduce;
pub mod rtc;
pub mod share;
pub mod stun;
#[cfg(test)]
mod tests;
pub mod voice;
