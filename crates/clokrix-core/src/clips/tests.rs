//! Tests of the parts that need no Windows. The pictures and sounds here are constructed.

use std::io::Cursor;

use super::ring::{Picture, SECOND};
use super::*;
use crate::gaming::foreground::Rect;

#[test]
fn settings_are_held_to_what_is_on_offer() {
    let s: Settings = serde_json::from_str(r#"{"on":true,"secs":7,"fps":144,"key":"Q"}"#).unwrap();
    let t = s.tidy();
    assert_eq!((t.on, t.secs, t.height, t.fps), (true, 30, 1080, 60));
    assert_eq!(t.key, "Alt+F8");
    let none = Settings {
        key: String::new(),
        secs: 120,
        ..Settings::default()
    };
    assert_eq!(none.clone().tidy(), none, "no key is a choice");
    assert!(
        !Settings::default().on,
        "nothing is recorded until asked for"
    );
}

#[test]
fn every_key_on_offer_is_one_windows_takes() {
    for k in KEYS {
        assert!(shortcut(k).is_some(), "{k}");
    }
    let k = shortcut("Ctrl+Shift+F9").unwrap();
    assert_eq!((k.ctrl, k.alt, k.shift, k.code), (true, false, true, 0x78));
    assert_eq!(shortcut("Alt+F8").unwrap().code, 0x77);
    for bad in ["", "F12", "F0", "Win+F8", "Alt+", "Q"] {
        assert_eq!(shortcut(bad), None, "{bad}");
    }
}

#[test]
fn a_clip_takes_the_memory_it_says() {
    assert_eq!(Settings::bitrate(1920, 1080, 60), 16_174_080);
    assert!(Settings::bitrate(1920, 1080, 30) < 11_000_000);
    assert_eq!(Settings::bitrate(320, 180, 60), 3_000_000);
    assert_eq!(Settings::bitrate(7680, 4320, 60), 50_000_000);
    let s = Settings::default();
    assert!((60..=75).contains(&s.memory()), "{}", s.memory());
}

#[test]
fn clips_are_named_for_the_game_and_found_again() {
    let dir = tempfile::tempdir().unwrap();
    let now = "2026-12-22 18-30-05";
    let first = new_path(dir.path(), "Baldur's Gate 3: Dawn?", now);
    assert_eq!(
        first.file_name().unwrap(),
        "Baldur's Gate 3 Dawn 2026-12-22 18-30-05.mp4"
    );
    std::fs::write(&first, b"x").unwrap();
    let second = new_path(dir.path(), "Baldur's Gate 3: Dawn?", now);
    assert!(second.to_str().unwrap().ends_with("18-30-05 (2).mp4"));
    std::fs::write(&second, b"xy").unwrap();
    std::fs::write(dir.path().join("my best (final).mp4"), b"x").unwrap();
    std::fs::write(dir.path().join("half.mp4.part"), b"x").unwrap();
    std::fs::create_dir(dir.path().join("folder.mp4")).unwrap();
    let clips = list(dir.path());
    let games: Vec<&str> = clips.iter().map(|c| c.game.as_str()).collect();
    assert_eq!(clips.len(), 3, "{games:?}");
    assert_eq!(
        games
            .iter()
            .filter(|g| **g == "Baldur's Gate 3 Dawn")
            .count(),
        2
    );
    assert!(games.contains(&"my best (final)"));
    assert!(clips.iter().all(|c| c.secs.is_none()), "not videos at all");
    assert!(list(&dir.path().join("none")).is_empty());

    assert_eq!(
        find(dir.path(), "my best (final).mp4"),
        Some(dir.path().join("my best (final).mp4"))
    );
    for bad in [
        "../x.mp4",
        "a/b.mp4",
        "C:x.mp4",
        r"..\x.mp4",
        "none.mp4",
        "half.mp4.part",
        "folder.mp4",
        "",
    ] {
        assert_eq!(find(dir.path(), bad), None, "{bad}");
    }
    assert_eq!(plain("..."), "Game");
    assert_eq!(plain("hades2.exe"), "hades2");
    assert_eq!(game_of(" 2026-12-22 18-30-05.mp4"), " 2026-12-22 18-30-05");
}

#[test]
fn only_the_games_window_is_kept() {
    let r = |left, top, right, bottom| Rect {
        left,
        top,
        right,
        bottom,
    };
    let display = r(2560, 0, 4480, 1080);
    let at = |w, p| crop(w, display, p);
    assert_eq!(at(display, (1920, 1080)), Some((0, 0, 1920, 1080)));
    // A full-screen window may reach past its display.
    assert_eq!(
        at(r(2552, -8, 4488, 1088), (1920, 1080)),
        Some((0, 0, 1920, 1080))
    );
    assert_eq!(
        at(r(2661, 101, 3941, 821), (1920, 1080)),
        Some((100, 100, 1280, 720))
    );
    // An exclusive full-screen game at a lower resolution: the picture is smaller than the desktop.
    assert_eq!(at(display, (1280, 720)), Some((0, 0, 1280, 720)));
    // Minimised, or on another display.
    assert_eq!(at(r(-32000, -32000, -31840, -31972), (1920, 1080)), None);
    assert_eq!(crop(display, r(0, 0, 0, 0), (1920, 1080)), None);
}

#[test]
fn another_shape_is_centred_on_black() {
    assert_eq!(place(1920, 1080, (1920, 1080)), (0, 0, 1920, 1080));
    assert_eq!(place(2560, 1440, (1920, 1080)), (0, 0, 1920, 1080));
    assert_eq!(place(1024, 768, (1920, 1080)), (240, 0, 1440, 1080));
    assert_eq!(place(3440, 1440, (1920, 1080)), (0, 138, 1920, 804));
    assert_eq!(place(1366, 768, (1366, 768)), (0, 0, 1366, 768));
}

#[test]
fn a_smaller_picture_sits_on_black() {
    let small: Vec<u8> = [vec![200u8; 4 * 2], vec![90u8; 4]].concat();
    let out = boxed(small, (2, 2, 4, 2), (8, 6));
    assert_eq!(out.len(), 8 * 6 * 3 / 2);
    assert_eq!(out[2 * 8..3 * 8], [16, 16, 200, 200, 200, 200, 16, 16]);
    assert_eq!(out[8..16], [16; 8]);
    let colour = &out[48..];
    assert_eq!(colour[8..16], [128, 128, 90, 90, 90, 90, 128, 128]);
    assert_eq!(colour[..8], [128; 8]);
    assert_eq!(boxed(vec![1; 6], (0, 0, 2, 2), (2, 2)), [1; 6], "as it is");
}

#[test]
fn orders_and_events_are_a_line_each() {
    let job = Job {
        pid: 7,
        game: "Hades II".into(),
        folder: "/v/Clokrix".into(),
        settings: Settings::default(),
    };
    let line = serde_json::to_string(&job).unwrap();
    assert!(!line.contains('\n'));
    assert_eq!(serde_json::from_str::<Job>(&line).unwrap(), job);
    assert_eq!(
        serde_json::from_str::<Order>("\"save\"").unwrap(),
        Order::Save
    );
    for e in [
        Event::Away,
        Event::Recording {
            width: 1920,
            height: 1080,
            fps: 60,
            encoder: None,
        },
        Event::Failed {
            why: "two\nlines".into(),
        },
    ] {
        let line = serde_json::to_string(&e).unwrap();
        assert!(!line.contains('\n'), "{line}");
        assert_eq!(serde_json::from_str::<Event>(&line).unwrap(), e);
    }
}

/// A picture made of these NAL units.
fn annex_b(units: &[&[u8]]) -> std::sync::Arc<[u8]> {
    units
        .iter()
        .flat_map(|u| [&[0, 0, 0, 1], *u].concat())
        .collect::<Vec<u8>>()
        .into()
}

#[test]
fn an_mp4_says_how_long_it_is_and_where_everything_is() {
    let sps: &[u8] = &[0x67, 100, 0, 40, 1];
    let pps: &[u8] = &[0x68, 2];
    let pictures: Vec<Picture> = (0..90)
        .map(|n| {
            let key = n % 60 == 0;
            let body = [if key { 0x65 } else { 0x41 }, n as u8, 0xaa];
            Picture {
                data: if key {
                    annex_b(&[&[9, 0xf0], sps, pps, &body])
                } else {
                    annex_b(&[&body])
                },
                at: 5 * SECOND + n * SECOND / 30,
                key,
            }
        })
        .collect();
    let audio = mp4::Audio {
        rate: 48_000,
        channels: 2,
        frames: vec![vec![0x5a; 7]; 140],
    };
    let video = mp4::Video {
        width: 1280,
        height: 720,
        fps: 30,
        pictures: &pictures,
        bt709: true,
    };
    let mut out = Vec::new();
    let n = mp4::write(&mut out, &video, Some(&audio)).unwrap();
    assert_eq!(n, out.len() as u64);
    let secs = mp4::length(&mut Cursor::new(&out)).unwrap();
    assert!((secs - 3.0).abs() < 0.01, "{secs}");
    // The first picture is where the table says: its unit behind its length, the sets left out.
    let at = out.windows(4).position(|w| w == b"stco").unwrap();
    let u32_at = |i: usize| u32::from_be_bytes(out[i..i + 4].try_into().unwrap()) as usize;
    assert_eq!(u32_at(at + 8), 3, "three seconds, three chunks");
    let first = u32_at(at + 12);
    assert_eq!(out[first..first + 7], [0, 0, 0, 3, 0x65, 0, 0xaa]);
    assert_eq!(out.windows(4).filter(|w| w == b"ctts").count(), 0);
    // Without sound there is one track.
    let mut quiet = Vec::new();
    mp4::write(&mut quiet, &video, None).unwrap();
    assert_eq!(quiet.windows(4).filter(|w| w == b"trak").count(), 1);
    // Not begun with a keyframe and its sets: refused, never a file that does not play.
    let cut = mp4::Video {
        pictures: &pictures[1..],
        ..video
    };
    assert!(mp4::write(&mut Vec::new(), &cut, None).is_err());
    let none = mp4::Video {
        pictures: &[],
        ..cut
    };
    assert!(mp4::write(&mut Vec::new(), &none, None).is_err());
}

#[test]
fn a_broken_mp4_has_no_length() {
    for bad in [
        &b""[..],
        b"\0\0\0\x08moov",
        b"\0\0\0\x04moov",
        b"\xff\xff\xff\xffmoov",
        b"\0\0\0\x10moov\0\0\0\x08mvhd",
        b"not a video at all, only words",
    ] {
        assert_eq!(mp4::length(&mut Cursor::new(bad)), None);
    }
}

#[test]
fn units_end_where_the_next_begins() {
    let data = [
        0, 0, 0, 1, 0x67, 1, 2, 0, 0, 1, 0x68, 3, 0, 0, 0, 1, 0x65, 9, 0, 3, 0,
    ];
    assert_eq!(
        mp4::units(&data),
        [&[0x67, 1, 2][..], &[0x68, 3], &[0x65, 9, 0, 3]]
    );
    assert!(mp4::units(&[]).is_empty());
    assert!(mp4::units(&[0, 0, 1]).is_empty());
}
