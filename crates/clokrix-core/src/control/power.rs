//! Power settings: Windows 11's power mode, power plans, the screen and sleep times, and what the
//! lid and the power button do. The names and GUIDs here; the reads and writes in `win`.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// The longest screen-off or sleep time offered: 5 hours, as Windows Settings offers.
pub const MAX_MINUTES: u32 = 300;

/// The times Windows Settings offers, in minutes (0 is never).
pub const MINUTES: [u32; 14] = [1, 2, 3, 5, 10, 15, 20, 25, 30, 45, 60, 120, 180, 300];

/// Windows 11's power mode (Settings → System → Power & battery → Power mode).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum PowerMode {
    /// Best power efficiency.
    Efficiency,
    Balanced,
    /// Best performance.
    Performance,
}

impl PowerMode {
    /// The overlay scheme Windows keeps the mode as. Balanced is no overlay (all zeros).
    pub fn guid(self) -> &'static str {
        match self {
            PowerMode::Efficiency => "961cc777-2547-4f9d-8174-7d86181b8a7a",
            PowerMode::Balanced => "00000000-0000-0000-0000-000000000000",
            PowerMode::Performance => "ded574b5-45a0-4f42-8737-46345c09c238",
        }
    }

    /// The mode an overlay scheme is, if it is one of the three. Windows 10's laptops also have
    /// "Better battery" (`3af9b8d9-…`), between the first two; it reads as none of them.
    pub fn from_guid(guid: &str) -> Option<PowerMode> {
        let g = guid.trim_matches(['{', '}']).to_ascii_lowercase();
        [
            PowerMode::Efficiency,
            PowerMode::Balanced,
            PowerMode::Performance,
        ]
        .into_iter()
        .find(|m| m.guid() == g)
    }
}

/// Plugged in (AC) or on battery (DC).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum PowerSource {
    Ac,
    Dc,
}

/// The screen turning off, or the PC going to sleep.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Timeout {
    Screen,
    Sleep,
}

impl Timeout {
    /// The power setting's subgroup and setting GUIDs (`GUID_VIDEO_SUBGROUP`/`VIDEOIDLE`,
    /// `GUID_SLEEP_SUBGROUP`/`STANDBYIDLE` in winnt.h).
    pub fn guids(self) -> (&'static str, &'static str) {
        match self {
            Timeout::Screen => (
                "7516b95f-f776-4464-8c53-06167f40cc99",
                "3c0bc021-c8a8-4e07-a973-6b14cbcb2b7e",
            ),
            Timeout::Sleep => (
                "238c9fa8-0aad-41ed-83f4-97be242c8f20",
                "29f6c1db-86da-48c5-9fdb-f2b67b1f44da",
            ),
        }
    }
}

/// The laptop's lid, or the power button.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Button {
    Lid,
    Power,
}

impl Button {
    /// `GUID_SYSTEM_BUTTON_SUBGROUP` and `GUID_LIDCLOSE_ACTION` / `GUID_POWERBUTTON_ACTION`.
    pub fn guids(self) -> (&'static str, &'static str) {
        let sub = "4f971e89-eebd-4455-a8de-9e59040e7347";
        match self {
            Button::Lid => (sub, "5ca83367-6e45-459f-a27b-476b1d01c936"),
            Button::Power => (sub, "7648efa3-dd9c-4e3e-b566-50f929386280"),
        }
    }
}

/// What the lid or the power button does, as the power setting's index stores it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum ButtonAction {
    Nothing,
    Sleep,
    Hibernate,
    ShutDown,
    /// Turn off the display (the power button only, Windows 10 1803 and later).
    DisplayOff,
}

impl ButtonAction {
    pub fn index(self) -> u32 {
        match self {
            ButtonAction::Nothing => 0,
            ButtonAction::Sleep => 1,
            ButtonAction::Hibernate => 2,
            ButtonAction::ShutDown => 3,
            ButtonAction::DisplayOff => 4,
        }
    }

    pub fn from_index(i: u32) -> Option<ButtonAction> {
        Some(match i {
            0 => ButtonAction::Nothing,
            1 => ButtonAction::Sleep,
            2 => ButtonAction::Hibernate,
            3 => ButtonAction::ShutDown,
            4 => ButtonAction::DisplayOff,
            _ => return None,
        })
    }
}

/// A power plan Windows lists.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct PowerPlan {
    pub guid: String,
    pub name: String,
    pub active: bool,
}

/// A time plugged in, and on battery where the PC has one (minutes, 0 is never).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Times {
    pub ac: u32,
    pub dc: Option<u32>,
}

/// What a button does plugged in, and on battery where the PC has one.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Actions {
    pub ac: ButtonAction,
    pub dc: Option<ButtonAction>,
}

/// The power settings as Windows holds them now.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct PowerSettings {
    /// Windows 11's power mode; `None` where Windows has none, or another one than the three.
    pub mode: Option<PowerMode>,
    /// Whether the power mode can be changed from here (Windows 11's way in was found).
    pub modes: bool,
    pub plans: Vec<PowerPlan>,
    pub screen: Times,
    pub sleep: Times,
    /// The lid, on a PC that has one.
    pub lid: Option<Actions>,
    pub button: Actions,
    pub battery: bool,
}

/// Seconds as a power setting stores a time, from minutes.
pub fn seconds(minutes: u32) -> u32 {
    minutes.saturating_mul(60)
}

/// Minutes from a stored time, rounded up so a time never reads as shorter than it is.
pub fn minutes(seconds: u32) -> u32 {
    seconds.div_ceil(60)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn modes_by_guid() {
        for m in [
            PowerMode::Efficiency,
            PowerMode::Balanced,
            PowerMode::Performance,
        ] {
            assert_eq!(PowerMode::from_guid(m.guid()), Some(m));
        }
        assert_eq!(
            PowerMode::from_guid("{DED574B5-45A0-4F42-8737-46345C09C238}"),
            Some(PowerMode::Performance)
        );
        assert_eq!(
            PowerMode::from_guid("3af9b8d9-7c97-431d-ad78-34a8bfea439f"),
            None
        );
    }

    #[test]
    fn actions_round_trip() {
        for i in 0..5 {
            assert_eq!(
                ButtonAction::from_index(i).map(ButtonAction::index),
                Some(i)
            );
        }
        assert_eq!(ButtonAction::from_index(5), None);
    }

    #[test]
    fn times() {
        assert_eq!(seconds(15), 900);
        assert_eq!(minutes(900), 15);
        assert_eq!(minutes(61), 2);
        assert_eq!(minutes(0), 0);
        assert!(MINUTES.iter().all(|&m| m <= MAX_MINUTES));
    }
}
