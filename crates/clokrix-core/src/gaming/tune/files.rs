//! A game's own settings file (3.3): the quality settings its menu keeps there, read, and lowered
//! where they cost the most frame rate. Pure; `win::file_of` finds the file.
//!
//! Only a setting the file already has is touched, only from a value listed here to another one
//! listed here, and only downwards. Both are values the game's own menu writes, so the file is
//! as if the player had picked them there. The rest of the file stays byte for byte as it was.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::Limit;

/// How a game keeps its settings.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Format {
    /// Unreal Engine's `GameUserSettings.ini`: `[ScalabilityGroups]`, 0 (low) to 4 (cinematic).
    Unreal,
    /// Counter-Strike 2's `cs2_video.txt`.
    Cs2,
    /// Grand Theft Auto V's `settings.xml`.
    GtaV,
    /// Red Dead Redemption 2's `system.xml`.
    Rdr2,
}

/// One quality setting: its name in the file, what it is, its values from the cheapest up, and
/// the highest one kept when tuning gently and strongly.
struct Knob {
    key: &'static str,
    label: &'static str,
    values: &'static [(&'static str, &'static str)],
    gentle: usize,
    strong: usize,
    /// It costs the processor too, so it is lowered when that is the limit.
    cpu: bool,
}

const fn knob(
    key: &'static str,
    label: &'static str,
    values: &'static [(&'static str, &'static str)],
    gentle: usize,
    strong: usize,
) -> Knob {
    Knob {
        key,
        label,
        values,
        gentle,
        strong,
        cpu: false,
    }
}

const fn cpu(k: Knob) -> Knob {
    Knob { cpu: true, ..k }
}

const UE: &[(&str, &str)] = &[
    ("0", "Low"),
    ("1", "Medium"),
    ("2", "High"),
    ("3", "Epic"),
    ("4", "Cinematic"),
];

/// Textures cost video memory rather than time, so they are left alone.
const UNREAL: &[Knob] = &[
    cpu(knob("sg.ShadowQuality", "Shadows", UE, 1, 0)),
    knob(
        "sg.GlobalIlluminationQuality",
        "Global illumination",
        UE,
        1,
        0,
    ),
    knob("sg.ReflectionQuality", "Reflections", UE, 1, 0),
    knob("sg.PostProcessQuality", "Post-processing", UE, 1, 0),
    cpu(knob("sg.EffectsQuality", "Effects", UE, 1, 0)),
    cpu(knob("sg.FoliageQuality", "Foliage", UE, 1, 0)),
    knob("sg.ShadingQuality", "Shading", UE, 1, 0),
    cpu(knob("sg.ViewDistanceQuality", "View distance", UE, 2, 1)),
    knob("sg.AntiAliasingQuality", "Anti-aliasing", UE, 2, 1),
];

const CS2_LEVELS: &[(&str, &str)] = &[
    ("0", "Low"),
    ("1", "Medium"),
    ("2", "High"),
    ("3", "Very high"),
];
const CS2: &[Knob] = &[
    cpu(knob(
        "setting.videocfg_shadow_quality",
        "Global shadow quality",
        CS2_LEVELS,
        1,
        0,
    )),
    knob(
        "setting.shaderquality",
        "Shader detail",
        &[("0", "Low"), ("1", "High")],
        0,
        0,
    ),
    cpu(knob(
        "setting.videocfg_particle_detail",
        "Particle detail",
        CS2_LEVELS,
        1,
        0,
    )),
    knob(
        "setting.videocfg_ao_detail",
        "Ambient occlusion",
        &[("0", "Off"), ("2", "Medium"), ("3", "High")],
        1,
        0,
    ),
    knob(
        "setting.msaa_samples",
        "Multisampling",
        &[("0", "None"), ("2", "2X"), ("4", "4X"), ("8", "8X")],
        2,
        1,
    ),
];

const GTA_LEVELS: &[(&str, &str)] = &[
    ("0", "Normal"),
    ("1", "High"),
    ("2", "Very high"),
    ("3", "Ultra"),
];
const GTA: &[Knob] = &[
    cpu(knob("GrassQuality", "Grass quality", GTA_LEVELS, 1, 0)),
    knob("PostFX", "Post FX", GTA_LEVELS, 1, 0),
    knob("ReflectionQuality", "Reflection quality", GTA_LEVELS, 1, 0),
    cpu(knob(
        "ShadowQuality",
        "Shadow quality",
        &[("1", "Normal"), ("2", "High"), ("3", "Very high")],
        1,
        0,
    )),
    knob("WaterQuality", "Water quality", GTA_LEVELS, 1, 0),
    knob(
        "Tessellation",
        "Tessellation",
        &[
            ("0", "Off"),
            ("1", "Normal"),
            ("2", "High"),
            ("3", "Very high"),
        ],
        1,
        0,
    ),
    knob(
        "MSAA",
        "MSAA",
        &[("0", "Off"), ("2", "X2"), ("4", "X4"), ("8", "X8")],
        0,
        0,
    ),
];

const RDR_LEVELS: &[(&str, &str)] = &[
    ("kSettingLevel_Low", "Low"),
    ("kSettingLevel_Medium", "Medium"),
    ("kSettingLevel_High", "High"),
    ("kSettingLevel_Ultra", "Ultra"),
];
const RDR2: &[Knob] = &[
    cpu(knob("shadowQuality", "Shadow quality", RDR_LEVELS, 1, 0)),
    knob("farShadowQuality", "Far shadow quality", RDR_LEVELS, 1, 0),
    knob(
        "volumetricsQuality",
        "Volumetrics quality",
        RDR_LEVELS,
        1,
        0,
    ),
    knob("reflectionQuality", "Reflection quality", RDR_LEVELS, 1, 0),
    knob("waterQuality", "Water quality", RDR_LEVELS, 1, 0),
    knob("lightingQuality", "Lighting quality", RDR_LEVELS, 1, 0),
    knob("ssao", "Screen space ambient occlusion", RDR_LEVELS, 1, 0),
];

fn knobs(f: Format) -> &'static [Knob] {
    match f {
        Format::Unreal => UNREAL,
        Format::Cs2 => CS2,
        Format::GtaV => GTA,
        Format::Rdr2 => RDR2,
    }
}

/// One quality setting lowered: as the file has it, and in the menu's words.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct FileChange {
    pub key: String,
    pub label: String,
    pub from: String,
    pub to: String,
    pub from_word: String,
    pub to_word: String,
}

/// Where `key`'s value is in the file: the first and last byte, the last not included.
fn span(f: Format, text: &str, key: &str) -> Option<(usize, usize)> {
    match f {
        Format::Unreal => {
            let mut at = 0;
            let mut section = false;
            for line in text.split_inclusive('\n') {
                let t = line.trim();
                if t.starts_with('[') {
                    section = t.eq_ignore_ascii_case("[ScalabilityGroups]");
                } else if section {
                    if let Some((k, _)) = line.split_once('=') {
                        if k.trim().eq_ignore_ascii_case(key) {
                            let from = at + k.len() + 1;
                            let to = at + line.trim_end_matches(['\r', '\n']).len();
                            return Some((from, to));
                        }
                    }
                }
                at += line.len();
            }
            None
        }
        Format::Cs2 => {
            let name = format!("\"{key}\"");
            let end = text.find(&name)? + name.len();
            let rest = &text[end..];
            let open = rest.find('"')?;
            // Only blanks between the name and its value.
            if !rest[..open].trim().is_empty() || rest[..open].contains('\n') {
                return None;
            }
            let from = end + open + 1;
            let len = text[from..].find('"')?;
            Some((from, from + len))
        }
        Format::GtaV => {
            let name = format!("<{key} value=\"");
            let from = text.find(&name)? + name.len();
            let len = text[from..].find('"')?;
            Some((from, from + len))
        }
        Format::Rdr2 => {
            let name = format!("<{key}>");
            let from = text.find(&name)? + name.len();
            let len = text[from..].find("</")?;
            Some((from, from + len))
        }
    }
}

/// How much a game is asked to give up.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "TuneLevel")]
pub enum Level {
    /// Close to the goal: the costliest settings to medium.
    Gentle,
    /// Far from it: the same to low.
    Strong,
}

/// What to lower in the file `text`, for the part that limits the frame rate.
pub fn plan(f: Format, text: &str, limit: Limit, level: Level) -> Vec<FileChange> {
    knobs(f)
        .iter()
        .filter(|k| limit != Limit::Cpu || k.cpu)
        .filter_map(|k| {
            let (from, to) = span(f, text, k.key)?;
            let now = text[from..to].trim();
            let at = k.values.iter().position(|(v, _)| *v == now)?;
            let most = match level {
                Level::Gentle => k.gentle,
                Level::Strong => k.strong,
            };
            (at > most).then(|| FileChange {
                key: k.key.into(),
                label: k.label.into(),
                from: now.into(),
                to: k.values[most].0.into(),
                from_word: k.values[at].1.into(),
                to_word: k.values[most].1.into(),
            })
        })
        .collect()
}

/// `text` with each of `changes` made; one whose setting no longer has the value it is to change
/// from is left as it is. Gives how many were made.
pub fn change(f: Format, text: &str, changes: &[FileChange]) -> (String, usize) {
    let mut out = text.to_owned();
    let mut made = 0;
    for c in changes {
        let known = knobs(f).iter().any(|k| {
            k.key == c.key
                && k.values.iter().any(|(v, _)| *v == c.from)
                && k.values.iter().any(|(v, _)| *v == c.to)
        });
        if !known {
            continue;
        }
        if let Some((from, to)) = span(f, &out, &c.key) {
            if out[from..to].trim() == c.from {
                out.replace_range(from..to, &c.to);
                made += 1;
            }
        }
    }
    (out, made)
}

/// The same changes the other way, for Undo: a setting the player has changed since is left.
pub fn back(changes: &[FileChange]) -> Vec<FileChange> {
    changes
        .iter()
        .map(|c| FileChange {
            from: c.to.clone(),
            to: c.from.clone(),
            from_word: c.to_word.clone(),
            to_word: c.from_word.clone(),
            ..c.clone()
        })
        .collect()
}

/// A settings file's text, and whether it was UTF-16 (Unreal writes that when a value needs it).
pub fn decode(bytes: &[u8]) -> Option<(String, bool)> {
    if let Some(rest) = bytes.strip_prefix(&[0xFF, 0xFE]) {
        let (pairs, odd) = rest.as_chunks::<2>();
        if !odd.is_empty() {
            return None;
        }
        let units: Vec<u16> = pairs.iter().map(|b| u16::from_le_bytes(*b)).collect();
        return String::from_utf16(&units).ok().map(|s| (s, true));
    }
    String::from_utf8(bytes.to_vec()).ok().map(|s| (s, false))
}

pub fn encode(text: &str, utf16: bool) -> Vec<u8> {
    if utf16 {
        let mut out = vec![0xFF, 0xFE];
        out.extend(text.encode_utf16().flat_map(u16::to_le_bytes));
        out
    } else {
        text.as_bytes().to_vec()
    }
}

/// The Unreal project of a game's program: its folder is `<Project>\Binaries\Win64\`, and it keeps
/// its settings under that name.
pub fn unreal_project(exe: &str) -> Option<&str> {
    let parts: Vec<&str> = exe.split('\\').collect();
    let n = parts.len();
    (n >= 5
        && parts[n - 3].eq_ignore_ascii_case("Binaries")
        && ["Win64", "WinGDK"]
            .iter()
            .any(|d| parts[n - 2].eq_ignore_ascii_case(d)))
    .then(|| parts[n - 4])
    .filter(|p| !p.is_empty() && !p.eq_ignore_ascii_case("Engine"))
}

/// Games whose files Clokrix never changes: their makers forbid or undo changes made outside the
/// game's menu. By file name, lower case.
const HANDS_OFF: &[&str] = &[
    "valorant-win64-shipping.exe",
    "r5apex.exe",
    "r5apex_dx12.exe",
    "marvel-win64-shipping.exe",
    "tslgame.exe",
];

pub fn hands_off(exe: &str) -> bool {
    HANDS_OFF.iter().any(|h| exe.eq_ignore_ascii_case(h))
}

/// Folders an anti-cheat puts beside a game.
pub const ANTI_CHEAT: &[&str] = &[
    "EasyAntiCheat",
    "EasyAntiCheat_EOS",
    "BattlEye",
    "AntiCheatExpert",
    "GameGuard",
];
