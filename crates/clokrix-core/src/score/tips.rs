//! What would raise the Performance Score (3.0; the owner, 2026-12-20: "In the Insights section
//! the performance score is shown, but there is no suggestion on how to increase the performance
//! score of your computer").
//!
//! One suggestion for each part of an input that scores under 100: the reading now, the reading
//! at which formula v1 gives it full marks (from the same breakpoints, `curves`), and how many
//! points the whole score would gain if that part got there with everything else as it is. An
//! input takes the worst of its parts, so a part only gains up to the next-worst part's score;
//! and the score is the weighted average over the inputs with data, so the gain is the input's
//! rise times its weight over theirs. The page words each kind of suggestion from these numbers
//! only (`src/score.ts`).

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::{curves, PartKind, ScoreInput, ScoreInputId};

/// A suggestion: one part of one input, what full marks take, and what it is worth.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ScoreTip {
    pub input: ScoreInputId,
    pub kind: PartKind,
    /// The part as the input shows it: "CPU clock sag over long full load".
    pub label: String,
    pub value: f64,
    pub unit: String,
    pub difference: bool,
    /// The part's score now, 0–100.
    pub score: f64,
    /// The reading at which the part scores 100; `None` where it is not a reading to reach (a
    /// drive's health, which only changes with the drive).
    pub target: Option<f64>,
    /// Points the whole score gains with this part at full marks, everything else as it is.
    pub points: f64,
}

/// The reading that gives full marks for a kind of part, by formula v1's breakpoints.
pub fn full_marks(kind: PartKind) -> Option<f64> {
    use curves::*;
    // The first breakpoint at 100 on a rising curve, the last on a falling one.
    let rising = |c: &[(f64, f64)]| c.iter().find(|p| p.1 >= 100.0).map(|p| p.0);
    let falling = |c: &[(f64, f64)]| c.iter().rev().find(|p| p.1 >= 100.0).map(|p| p.0);
    match kind {
        PartKind::Headroom => rising(&HEADROOM),
        PartKind::Sag => falling(&SAG),
        PartKind::Throttle => falling(&THROTTLE),
        PartKind::Hotter => falling(&HOTTER),
        PartKind::Fan => rising(&FAN),
        PartKind::SsdLife => rising(&LIFE),
        PartKind::FreeSpace => rising(&FREE),
        PartKind::Memory => falling(&MEMORY),
        PartKind::Ping => falling(&PING),
        PartKind::Loss => falling(&LOSS),
        PartKind::Shutdowns | PartKind::HardwareErrors | PartKind::Warnings => Some(0.0),
        PartKind::DriveHealth | PartKind::Other => None,
    }
}

/// The suggestions for `inputs`, most points first.
pub fn tips(inputs: &[ScoreInput]) -> Vec<ScoreTip> {
    let have: f64 = inputs
        .iter()
        .filter(|i| i.score.is_some())
        .map(|i| f64::from(i.weight))
        .sum();
    if have <= 0.0 {
        return Vec::new();
    }
    let mut out = Vec::new();
    for i in inputs {
        let Some(now) = i.score else { continue };
        for (n, p) in i.parts.iter().enumerate() {
            if p.score >= 100.0 || p.kind == PartKind::Other {
                continue;
            }
            // The input with this part at full marks: the worst of the others, or 100.
            let after = i
                .parts
                .iter()
                .enumerate()
                .filter(|(m, _)| *m != n)
                .map(|(_, q)| q.score)
                .fold(100.0f64, f64::min);
            let points = ((after - now).max(0.0) * f64::from(i.weight) / have).max(0.0);
            out.push(ScoreTip {
                input: i.id,
                kind: p.kind,
                label: p.label.clone(),
                value: p.value,
                unit: p.unit.clone(),
                difference: p.difference,
                score: p.score,
                target: full_marks(p.kind),
                points,
            });
        }
    }
    out.sort_by(|a, b| {
        b.points
            .total_cmp(&a.points)
            .then(a.score.total_cmp(&b.score))
    });
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::score::{interp, ScorePart};

    fn part(kind: PartKind, label: &str, value: f64, unit: &str, score: f64) -> ScorePart {
        ScorePart {
            label: label.into(),
            value,
            unit: unit.into(),
            difference: unit == "°C",
            score,
            kind,
        }
    }

    fn input(id: ScoreInputId, parts: Vec<ScorePart>) -> ScoreInput {
        ScoreInput {
            id,
            weight: id.weight(),
            score: parts.iter().map(|p| p.score).reduce(f64::min),
            basis: id.basis(),
            parts,
            missing: None,
        }
    }

    /// The owner's Insights (2026-12-20): free space on C: at 4.7 % gives 57, CPU clock sag at
    /// 7.7 % gives 56, lost replies at 1 % give 81, memory has no data; the rest score 100.
    fn owners() -> Vec<ScoreInput> {
        use crate::score::curves::*;
        vec![
            input(
                ScoreInputId::Thermals,
                vec![part(
                    PartKind::Headroom,
                    "CPU headroom under load",
                    29.0,
                    "°C",
                    100.0,
                )],
            ),
            input(
                ScoreInputId::SustainedClocks,
                vec![
                    part(
                        PartKind::Sag,
                        "CPU clock sag over long full load",
                        7.7,
                        "%",
                        interp(&SAG, 7.7),
                    ),
                    part(
                        PartKind::Sag,
                        "GPU #0 clock sag over long full load",
                        0.1,
                        "%",
                        100.0,
                    ),
                ],
            ),
            input(
                ScoreInputId::Throttling,
                vec![part(
                    PartKind::Throttle,
                    "Loaded time limited",
                    0.0,
                    "%",
                    100.0,
                )],
            ),
            input(
                ScoreInputId::Cooling,
                vec![part(PartKind::Hotter, "CPU hotter", 0.0, "°C", 100.0)],
            ),
            input(
                ScoreInputId::Storage,
                vec![
                    part(
                        PartKind::DriveHealth,
                        "Worst drive health",
                        0.0,
                        "health",
                        100.0,
                    ),
                    part(PartKind::SsdLife, "SSD life left", 93.0, "%", 100.0),
                    part(
                        PartKind::FreeSpace,
                        "Free on the system drive",
                        4.7,
                        "%",
                        interp(&FREE, 4.7),
                    ),
                ],
            ),
            ScoreInput {
                score: None,
                missing: Some("No memory readings in the past week.".into()),
                ..input(ScoreInputId::Memory, Vec::new())
            },
            input(
                ScoreInputId::Network,
                vec![
                    part(PartKind::Ping, "Ping (95th percentile)", 14.0, "ms", 100.0),
                    part(PartKind::Loss, "Lost replies", 1.0, "%", interp(&LOSS, 1.0)),
                ],
            ),
            input(
                ScoreInputId::Stability,
                vec![part(
                    PartKind::Shutdowns,
                    "Unexpected shutdowns",
                    0.0,
                    "",
                    100.0,
                )],
            ),
            input(
                ScoreInputId::Deviation,
                vec![part(
                    PartKind::Warnings,
                    "Insights warnings now",
                    0.0,
                    "",
                    100.0,
                )],
            ),
        ]
    }

    #[test]
    fn the_owners_score_gains_about_five_five_and_one() {
        let t = tips(&owners());
        let got: Vec<(PartKind, i64)> = t
            .iter()
            .map(|t| (t.kind, t.points.round() as i64))
            .collect();
        // Sustained clocks (56 → 100, weight 10 of the 90 with data) and free space (57 → 100),
        // then lost replies (80 → 100, weight 5).
        assert_eq!(
            got,
            [
                (PartKind::Sag, 5),
                (PartKind::FreeSpace, 5),
                (PartKind::Loss, 1)
            ]
        );
        let free = t.iter().find(|t| t.kind == PartKind::FreeSpace).unwrap();
        assert_eq!(free.target, Some(15.0));
        assert!((free.points - (100.0 - interp(&curves::FREE, 4.7)) * 10.0 / 90.0).abs() < 1e-9);
        assert_eq!(t[0].target, Some(2.0));
    }

    #[test]
    fn a_part_gains_only_up_to_the_next_worst_part_of_its_input() {
        let both = vec![input(
            ScoreInputId::Thermals,
            vec![
                part(PartKind::Headroom, "CPU", 5.0, "°C", 50.0),
                part(PartKind::Headroom, "GPU", 10.0, "°C", 70.0),
            ],
        )];
        let t = tips(&both);
        // Only this input has data (weight 15 of 15): the CPU part lifts it from 50 to 70; the
        // GPU part alone lifts nothing (the CPU's 50 stays the worst).
        assert_eq!(t.len(), 2);
        assert_eq!((t[0].label.as_str(), t[0].points), ("CPU", 20.0));
        assert_eq!((t[1].label.as_str(), t[1].points), ("GPU", 0.0));
    }

    #[test]
    fn full_marks_come_from_the_formula_s_breakpoints() {
        assert_eq!(full_marks(PartKind::Headroom), Some(25.0));
        assert_eq!(full_marks(PartKind::Sag), Some(2.0));
        assert_eq!(full_marks(PartKind::Throttle), Some(0.0));
        assert_eq!(full_marks(PartKind::Hotter), Some(2.0));
        assert_eq!(full_marks(PartKind::Fan), Some(90.0));
        assert_eq!(full_marks(PartKind::SsdLife), Some(30.0));
        assert_eq!(full_marks(PartKind::FreeSpace), Some(15.0));
        assert_eq!(full_marks(PartKind::Memory), Some(75.0));
        assert_eq!(full_marks(PartKind::Ping), Some(40.0));
        assert_eq!(full_marks(PartKind::Loss), Some(0.0));
        assert_eq!(full_marks(PartKind::Shutdowns), Some(0.0));
        assert_eq!(full_marks(PartKind::DriveHealth), None);
        // Each is where its curve reaches 100.
        for (kind, curve) in [
            (PartKind::Headroom, &curves::HEADROOM[..]),
            (PartKind::Sag, &curves::SAG[..]),
            (PartKind::FreeSpace, &curves::FREE[..]),
            (PartKind::Ping, &curves::PING[..]),
        ] {
            assert_eq!(interp(curve, full_marks(kind).unwrap()), 100.0, "{kind:?}");
        }
    }

    #[test]
    fn nothing_to_suggest_at_full_marks_or_without_data() {
        let full = vec![input(
            ScoreInputId::Throttling,
            vec![part(PartKind::Throttle, "x", 0.0, "%", 100.0)],
        )];
        assert!(tips(&full).is_empty());
        assert!(tips(&[]).is_empty());
        // A result kept before 3.0 says no kinds: no suggestions from it.
        let old = vec![input(
            ScoreInputId::Storage,
            vec![part(PartKind::Other, "Free", 4.0, "%", 50.0)],
        )];
        assert!(tips(&old).is_empty());
    }
}
