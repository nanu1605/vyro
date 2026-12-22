//! Every session, file and PC here is constructed; the files are laid out as each game lays out
//! its own.

use super::files::*;
use super::*;
use crate::control::{GpuChoice, PowerMode};

const EXE: &str = "Game-Win64-Shipping.exe";

fn session(started: i64, secs: i64, avg: f64, low1: f64, bound: Option<Bound>) -> GameSession {
    GameSession {
        id: started,
        app: EXE.into(),
        runtime: None,
        started,
        secs,
        frames: 1,
        avg_fps: Some(avg),
        low1_fps: Some(low1),
        low01_fps: None,
        max_frame_ms: None,
        bound,
        cpu_temp_max: None,
        gpu_temp_max: None,
        cpu_usage_avg: None,
        gpu_usage_avg: None,
        profile: None,
        ended: Some(started + secs),
        has_timeline: false,
        power_avg: None,
    }
}

#[test]
fn a_game_under_its_goal_is_low_and_says_what_limits_it() {
    let s = [
        session(1_000, 1_800, 40.0, 30.0, Some(Bound::Gpu)),
        session(9_000, 600, 48.0, 36.0, Some(Bound::Cpu)),
        // Too short to say anything.
        session(20_000, 60, 200.0, 150.0, Some(Bound::Capped)),
    ];
    let l = look(&s, "GAME-win64-shipping.exe", 60, None);
    assert_eq!(l.verdict, Verdict::Low);
    // The latest long session says what limits it.
    assert_eq!(l.limit, Limit::Cpu);
    let f = l.fps.unwrap();
    // Each by how long it was.
    assert!((f.avg - 42.0).abs() < 1e-9 && f.sessions == 2);
    assert!((f.low1.unwrap() - 31.5).abs() < 1e-9);
    assert_eq!(level(&l), Level::Strong);
    assert_eq!(look(&s, EXE, 30, None).verdict, Verdict::Good);
    assert_eq!(look(&s, "other.exe", 60, None).verdict, Verdict::Unknown);
}

#[test]
fn verdicts_allow_a_little_under_the_goal_and_notice_stutter() {
    let f = |avg, low1| {
        Some(Fps {
            avg,
            low1: Some(low1),
            sessions: 1,
        })
    };
    assert_eq!(verdict(f(58.0, 45.0), 60), Verdict::Good);
    assert_eq!(verdict(f(56.0, 45.0), 60), Verdict::Low);
    assert_eq!(verdict(f(90.0, 30.0), 60), Verdict::Uneven);
    assert_eq!(verdict(None, 60), Verdict::Unknown);
}

#[test]
fn after_tuning_only_the_sessions_since_count() {
    let s = [
        session(1_000, 1_800, 40.0, 30.0, Some(Bound::Gpu)),
        session(50_000, 1_800, 70.0, 55.0, Some(Bound::Capped)),
    ];
    let l = look(&s, EXE, 60, Some(40_000));
    assert_eq!(l.verdict, Verdict::Good);
    assert_eq!(l.limit, Limit::Capped);
    assert!((before(&s, EXE, 40_000).unwrap().avg - 40.0).abs() < 1e-9);
    assert!((since(&s, EXE, 40_000).unwrap().avg - 70.0).abs() < 1e-9);
    // Not played since: as it was.
    let l = look(&s[..1], EXE, 60, Some(40_000));
    assert_eq!(l.verdict, Verdict::Low);
}

#[test]
fn tips_fit_what_limits_the_game_and_the_card() {
    let l = |limit, avg| Look {
        verdict: Verdict::Low,
        goal: 60,
        fps: Some(Fps {
            avg,
            low1: None,
            sessions: 1,
        }),
        limit,
    };
    let first = |l: &Look, g| tips(l, g)[0].what.clone();
    assert_eq!(
        first(&l(Limit::Gpu, 50.0), Some("NVIDIA GeForce RTX 4070")),
        "DLSS to Quality"
    );
    assert_eq!(
        first(&l(Limit::Gpu, 30.0), Some("NVIDIA GeForce GTX 1660")),
        "FSR to Balanced"
    );
    assert_eq!(
        first(&l(Limit::Gpu, 50.0), Some("AMD Radeon RX 7800 XT")),
        "FSR to Quality"
    );
    assert_eq!(
        first(&l(Limit::Gpu, 50.0), Some("Intel(R) Arc(TM) A770")),
        "XeSS to Quality"
    );
    assert!(first(&l(Limit::Cpu, 50.0), None).starts_with("Crowd density"));
    assert!(first(&l(Limit::Capped, 50.0), None).starts_with("V-Sync off"));
    let shadows = tips(&l(Limit::Gpu, 30.0), None);
    assert!(shadows.iter().any(|t| t.what == "Shadows to Low"));
}

const UNREAL: &str = "[/Script/Engine.GameUserSettings]\r\nbUseVSync=False\r\nsg.ShadowQuality=9\r\n\r\n[ScalabilityGroups]\r\nsg.ResolutionQuality=100\r\nsg.ViewDistanceQuality=3\r\nsg.AntiAliasingQuality=3\r\nsg.ShadowQuality=3\r\nsg.PostProcessQuality=1\r\nsg.TextureQuality=3\r\nsg.EffectsQuality=4\r\nsg.FoliageQuality=7\r\n";

#[test]
fn unreals_file_is_lowered_only_in_its_section_and_only_downwards() {
    let p = plan(Format::Unreal, UNREAL, Limit::Gpu, Level::Gentle);
    let words: Vec<String> = p
        .iter()
        .map(|c| format!("{} {}>{}", c.label, c.from_word, c.to_word))
        .collect();
    // Post-processing is at Medium already; Foliage has a value the menu does not write.
    assert_eq!(
        words,
        [
            "Shadows Epic>Medium",
            "Effects Cinematic>Medium",
            "View distance Epic>High",
            "Anti-aliasing Epic>High"
        ]
    );
    let (out, made) = change(Format::Unreal, UNREAL, &p);
    assert_eq!(made, 4);
    assert!(out.contains(
        "[/Script/Engine.GameUserSettings]\r\nbUseVSync=False\r\nsg.ShadowQuality=9\r\n"
    ));
    assert!(out.contains("sg.TextureQuality=3\r\n") && out.contains("sg.FoliageQuality=7\r\n"));
    // Nothing but the four values differs, and Undo gives the file back byte for byte.
    assert_eq!(out.len(), UNREAL.len());
    let (again, made) = change(Format::Unreal, &out, &back(&p));
    assert_eq!((again.as_str(), made), (UNREAL, 4));
    // Tuning the tuned file changes nothing.
    assert!(plan(Format::Unreal, &out, Limit::Gpu, Level::Gentle).is_empty());
}

#[test]
fn a_busy_processor_leaves_the_graphics_cards_settings_alone() {
    let p = plan(Format::Unreal, UNREAL, Limit::Cpu, Level::Strong);
    let keys: Vec<&str> = p.iter().map(|c| c.key.as_str()).collect();
    assert_eq!(
        keys,
        [
            "sg.ShadowQuality",
            "sg.EffectsQuality",
            "sg.ViewDistanceQuality"
        ]
    );
}

#[test]
fn undo_leaves_what_the_player_changed_since() {
    let p = plan(Format::Unreal, UNREAL, Limit::Gpu, Level::Strong);
    let (out, _) = change(Format::Unreal, UNREAL, &p);
    let theirs = out.replace("sg.EffectsQuality=0", "sg.EffectsQuality=2");
    let (undone, made) = change(Format::Unreal, &theirs, &back(&p));
    assert_eq!(made, p.len() - 1);
    assert!(
        undone.contains("sg.EffectsQuality=2\r\n") && undone.contains("sg.ShadowQuality=3\r\n")
    );
}

const CS2: &str = "\"video.cfg\"\n{\n\t\"Version\"\t\t\"13\"\n\t\"setting.defaultres\"\t\t\"1920\"\n\t\"setting.msaa_samples\"\t\t\"8\"\n\t\"setting.videocfg_shadow_quality\"\t\t\"3\"\n\t\"setting.shaderquality\"\t\t\"1\"\n\t\"setting.videocfg_ao_detail\"\t\t\"3\"\n}\n";

#[test]
fn counter_strikes_file() {
    let p = plan(Format::Cs2, CS2, Limit::Gpu, Level::Gentle);
    let (out, made) = change(Format::Cs2, CS2, &p);
    assert_eq!(made, 4);
    assert!(out.contains("\"setting.msaa_samples\"\t\t\"4\""));
    assert!(out.contains("\"setting.videocfg_shadow_quality\"\t\t\"1\""));
    assert!(out.contains("\"setting.shaderquality\"\t\t\"0\""));
    assert!(out.contains("\"setting.videocfg_ao_detail\"\t\t\"2\""));
    assert!(out.contains("\"setting.defaultres\"\t\t\"1920\""));
    assert_eq!(change(Format::Cs2, &out, &back(&p)).0, CS2);
}

#[test]
fn rockstars_files() {
    let gta = "<Settings>\r\n  <graphics>\r\n    <ShadowQuality value=\"3\" />\r\n    <GrassQuality value=\"3\" />\r\n    <MSAA value=\"4\" />\r\n    <Tessellation value=\"0\" />\r\n    <UltraShadows_Enabled value=\"true\" />\r\n  </graphics>\r\n</Settings>\r\n";
    let p = plan(Format::GtaV, gta, Limit::Gpu, Level::Gentle);
    let (out, made) = change(Format::GtaV, gta, &p);
    assert_eq!(made, 3);
    assert!(out.contains("<ShadowQuality value=\"2\" />") && out.contains("<MSAA value=\"0\" />"));
    assert!(out.contains("<UltraShadows_Enabled value=\"true\" />"));

    let rdr = "<graphics>\n<shadowQuality>kSettingLevel_Ultra</shadowQuality>\n<farShadowQuality>kSettingLevel_Low</farShadowQuality>\n<waterQuality>kSettingLevel_Custom</waterQuality>\n</graphics>\n";
    let p = plan(Format::Rdr2, rdr, Limit::Gpu, Level::Gentle);
    assert_eq!(p.len(), 1);
    let (out, _) = change(Format::Rdr2, rdr, &p);
    assert_eq!(
        out,
        rdr.replace("kSettingLevel_Ultra", "kSettingLevel_Medium")
    );
}

#[test]
fn only_listed_settings_and_values_are_written() {
    let bad = |key: &str, from: &str, to: &str| FileChange {
        key: key.into(),
        label: String::new(),
        from: from.into(),
        to: to.into(),
        from_word: String::new(),
        to_word: String::new(),
    };
    for c in [
        bad("sg.ResolutionQuality", "100", "50"),
        bad("sg.ShadowQuality", "3", "0\r\nbCheat=True"),
        bad("sg.ShadowQuality", "3", "9"),
    ] {
        assert_eq!(change(Format::Unreal, UNREAL, &[c]), (UNREAL.to_owned(), 0));
    }
}

#[test]
fn a_utf_16_file_stays_one() {
    let (text, wide) = decode(&encode(UNREAL, true)).unwrap();
    assert_eq!((text.as_str(), wide), (UNREAL, true));
    let (text, wide) = decode(UNREAL.as_bytes()).unwrap();
    assert_eq!((text.as_str(), wide), (UNREAL, false));
    assert!(decode(&[0xFF, 0xFE, 1]).is_none());
    assert!(decode(&[0x80, 0x81]).is_none());
}

#[test]
fn unreals_project_comes_from_the_programs_folder() {
    assert_eq!(
        unreal_project(r"D:\Games\Thing\Proj\Binaries\Win64\Proj-Win64-Shipping.exe"),
        Some("Proj")
    );
    assert_eq!(
        unreal_project(r"D:\Games\Engine\Binaries\Win64\Crash.exe"),
        None
    );
    assert_eq!(unreal_project(r"D:\Games\Thing\bin\x64\thing.exe"), None);
    assert_eq!(unreal_project("thing.exe"), None);
    assert!(hands_off("VALORANT-Win64-Shipping.exe") && !hands_off("cs2.exe"));
}

fn now() -> Now {
    Now {
        game_mode: Some(false),
        path: Some(r"D:\Games\Thing\Proj\Binaries\Win64\Proj-Win64-Shipping.exe".into()),
        cards: 2,
        power_mode: Some(PowerMode::Balanced),
        file: Some(plan(Format::Unreal, UNREAL, Limit::Gpu, Level::Gentle)),
        ..Now::default()
    }
}

#[test]
fn the_button_does_what_would_change_something() {
    let s = steps(&now());
    let ids: Vec<StepId> = s.iter().map(|x| x.id).collect();
    assert_eq!(
        ids,
        [
            StepId::File,
            StepId::Graphics,
            StepId::GameMode,
            StepId::Boost
        ]
    );
    assert!(s.iter().all(|x| x.on && x.caution.is_none()));
    assert!(s[0].detail.starts_with("Shadows: Epic → Medium · "));
    for x in &s {
        for d in &x.does {
            if let Does::Setting(set) = d {
                set.check().unwrap();
            }
        }
    }

    // Everything already right: nothing to do.
    let done = Now {
        game_mode: Some(true),
        gpu: GpuChoice::Performance,
        windowed: Some(true),
        power_mode: Some(PowerMode::Performance),
        file: Some(Vec::new()),
        ..now()
    };
    assert!(steps(&done).is_empty());
    // A single card is not chosen between; one not found yet has no settings of its own.
    let one = Now {
        cards: 1,
        windowed_default: true,
        ..now()
    };
    assert!(steps(&one).iter().all(|x| x.id != StepId::Graphics));
    let unknown = Now {
        path: None,
        ..now()
    };
    assert!(steps(&unknown).iter().all(|x| x.id != StepId::Graphics));
}

#[test]
fn a_game_with_anti_cheat_has_its_file_left_unless_asked_for() {
    let s = steps(&Now {
        anti_cheat: true,
        ..now()
    });
    assert_eq!(s[0].id, StepId::File);
    assert!(!s[0].on && s[0].caution.is_some());
}

#[test]
fn a_low_game_is_told_of_once_a_day() {
    let mut b = Book::default();
    assert_eq!(b.goal(EXE), GOAL);
    b.goals.insert(EXE.to_lowercase(), 144);
    assert_eq!(b.goal(EXE), 144);
    assert!(b.may_tell(EXE, 1_000_000));
    b.told.insert(EXE.to_lowercase(), 1_000_000);
    assert!(!b.may_tell(EXE, 1_050_000));
    assert!(b.may_tell(EXE, 1_086_400));
    b.tuned.insert(
        EXE.to_lowercase(),
        Tuned {
            at: 1_086_000,
            ..Tuned::default()
        },
    );
    assert!(!b.may_tell(EXE, 1_086_400));
    let text = serde_json::to_string(&b).unwrap();
    assert_eq!(serde_json::from_str::<Book>(&text).unwrap(), b);
    assert_eq!(serde_json::from_str::<Book>("{}").unwrap(), Book::default());
}

/// Pressed again for another step while the game's own settings still wait for it to close.
#[test]
fn tuning_again_does_not_forget_what_waits_for_the_game_to_close() {
    let change = change_of_shadows();
    let waits = Tuned {
        file: vec![change.clone()],
        waiting: true,
        ..Tuned::default()
    };
    let boost = Tuned {
        boost: true,
        ..Tuned::default()
    };
    let both = waits.clone().again(boost);
    assert!(both.waiting && both.boost && both.file == vec![change.clone()]);
    let written = Tuned {
        file: vec![change],
        ..Tuned::default()
    };
    assert!(!waits.again(written).waiting);
}

/// Tune and play (3.4) leaves a game's looks alone unless it was seen to run slowly.
#[test]
fn at_play_a_games_own_settings_change_only_once_it_ran_slowly() {
    let all = steps(&Now {
        file: Some(vec![change_of_shadows()]),
        ..now()
    });
    assert!(all.iter().any(|s| s.id == StepId::File && s.on));
    let quiet = at_play(&all, Verdict::Unknown);
    assert!(!quiet.is_empty() && !quiet.contains(&StepId::File));
    assert_eq!(at_play(&all, Verdict::Good), quiet);
    assert!(at_play(&all, Verdict::Low).contains(&StepId::File));
    // Off by itself, for its anti-cheat: off here too.
    let guarded = steps(&Now {
        file: Some(vec![change_of_shadows()]),
        anti_cheat: true,
        ..now()
    });
    assert!(!at_play(&guarded, Verdict::Low).contains(&StepId::File));
}

fn change_of_shadows() -> FileChange {
    plan(Format::Unreal, UNREAL, Limit::Gpu, Level::Gentle)
        .into_iter()
        .next()
        .unwrap()
}

#[test]
fn tuning_again_still_goes_back_to_the_start() {
    let c = |from: &str, to: &str| FileChange {
        key: "sg.ShadowQuality".into(),
        label: "Shadows".into(),
        from: from.into(),
        to: to.into(),
        from_word: from.into(),
        to_word: to.into(),
    };
    let fps = |avg| {
        Some(Fps {
            avg,
            low1: None,
            sessions: 1,
        })
    };
    let first = Tuned {
        at: 10,
        before: fps(40.0),
        file: vec![c("3", "1")],
        put: vec![Put {
            was: Setting::GameMode { on: false },
            now: Setting::GameMode { on: true },
        }],
        did: vec!["Game Mode on".into()],
        ..Tuned::default()
    };
    let both = first.again(Tuned {
        at: 20,
        before: fps(50.0),
        file: vec![c("1", "0")],
        boost: true,
        did: vec!["Game Mode on".into(), "Shadows down".into()],
        ..Tuned::default()
    });
    assert_eq!((both.at, both.before, both.boost), (20, fps(40.0), true));
    assert_eq!(both.file, [c("3", "0")]);
    assert_eq!(back(&both.file), [c("0", "3")]);
    assert_eq!((both.put.len(), both.did.len()), (1, 2));
}
