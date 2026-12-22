//! A clip as an MP4 file (3.6): one H.264 picture track and one AAC sound track, with everything a
//! player needs at the front of the file. The boxes are those of ISO 14496-12, 14 and 15. Also how
//! long an MP4 file is, for the list of clips.

use std::io::{self, Read, Seek, SeekFrom, Write};

use super::ring::{Picture, SECOND};

/// Ticks a second of the picture track.
const TICKS: i64 = 90_000;
/// Samples in one AAC frame.
const AAC_FRAME: u32 = 1024;
/// Milliseconds: the whole file's clock.
const MOVIE: u32 = 1000;

/// The pictures of a clip, in the order they were encoded.
pub struct Video<'a> {
    pub width: u32,
    pub height: u32,
    pub fps: u32,
    pub pictures: &'a [Picture],
    /// BT.709 colours (a graphics card's conversion); BT.601 otherwise.
    pub bt709: bool,
}

/// The sound of a clip: AAC-LC frames without headers.
pub struct Audio {
    pub rate: u32,
    pub channels: u16,
    pub frames: Vec<Vec<u8>>,
}

/// The NAL units of `data` (Annex B), without their start codes.
pub fn units(data: &[u8]) -> Vec<&[u8]> {
    let mut starts = Vec::new();
    let mut i = 0;
    while i + 3 <= data.len() {
        if data[i] == 0 && data[i + 1] == 0 && data[i + 2] == 1 {
            starts.push((i, i + 3));
            i += 3;
        } else {
            i += 1;
        }
    }
    let mut out = Vec::with_capacity(starts.len());
    for (n, &(_, from)) in starts.iter().enumerate() {
        let mut to = starts.get(n + 1).map_or(data.len(), |&(at, _)| at);
        // Zeros at a unit's end belong to the next start code, never to the unit.
        while to > from && data[to - 1] == 0 {
            to -= 1;
        }
        if to > from {
            out.push(&data[from..to]);
        }
    }
    out
}

/// A picture's units as MP4 keeps them: the parameter sets are in the file's header instead, and
/// delimiters are not needed.
fn kept(data: &[u8]) -> impl Iterator<Item = &[u8]> {
    units(data)
        .into_iter()
        .filter(|u| !matches!(u[0] & 0x1f, 7..=9))
}

/// Builds nested boxes: each `open` leaves room for a length that `close` fills in.
struct Boxes(Vec<u8>);

impl Boxes {
    fn within(&mut self, name: &[u8; 4], fill: impl FnOnce(&mut Self)) {
        let at = self.0.len();
        self.u32(0);
        self.0.extend_from_slice(name);
        fill(self);
        let len = (self.0.len() - at) as u32;
        self.0[at..at + 4].copy_from_slice(&len.to_be_bytes());
    }
    /// A box with a version and flags.
    fn full(&mut self, name: &[u8; 4], version: u8, flags: u32, fill: impl FnOnce(&mut Self)) {
        self.within(name, |b| {
            b.u32(u32::from(version) << 24 | flags);
            fill(b);
        });
    }
    fn u8(&mut self, v: u8) {
        self.0.push(v);
    }
    fn u16(&mut self, v: u16) {
        self.0.extend_from_slice(&v.to_be_bytes());
    }
    fn u32(&mut self, v: u32) {
        self.0.extend_from_slice(&v.to_be_bytes());
    }
    fn zeros(&mut self, n: usize) {
        self.0.resize(self.0.len() + n, 0);
    }
    fn raw(&mut self, v: &[u8]) {
        self.0.extend_from_slice(v);
    }
    /// The matrix every box here has: no turning, no scaling.
    fn matrix(&mut self) {
        for v in [0x1_0000, 0, 0, 0, 0x1_0000, 0, 0, 0, 0x4000_0000] {
            self.u32(v);
        }
    }
}

/// A length in ticks of `scale` a second.
fn ticks(at: i64, scale: i64) -> i64 {
    (at * scale + SECOND / 2) / SECOND
}

/// The same value several times over, as the tables of durations and offsets are kept.
fn runs<T: PartialEq + Copy>(values: impl Iterator<Item = T>) -> Vec<(u32, T)> {
    let mut out: Vec<(u32, T)> = Vec::new();
    for v in values {
        match out.last_mut() {
            Some((n, last)) if *last == v => *n += 1,
            _ => out.push((1, v)),
        }
    }
    out
}

/// One track's samples, cut into chunks of about a second.
struct Table {
    sizes: Vec<u32>,
    /// How many samples each chunk holds, and where in the file it begins.
    chunks: Vec<(u32, u32)>,
}

impl Table {
    fn write(&self, b: &mut Boxes) {
        b.full(b"stsc", 0, 0, |b| {
            // Chunk numbers begin at 1; a line stands until the next one.
            let mut first = 1u32;
            let lines = runs(self.chunks.iter().map(|c| c.0));
            b.u32(lines.len() as u32);
            for (n, per) in lines {
                b.u32(first);
                b.u32(per);
                b.u32(1);
                first += n;
            }
        });
        b.full(b"stsz", 0, 0, |b| {
            b.u32(0);
            b.u32(self.sizes.len() as u32);
            for s in &self.sizes {
                b.u32(*s);
            }
        });
        b.full(b"stco", 0, 0, |b| {
            b.u32(self.chunks.len() as u32);
            for c in &self.chunks {
                b.u32(c.1);
            }
        });
    }
}

/// What a track's header needs.
struct Head<'a> {
    id: u32,
    kind: &'a [u8; 4],
    name: &'a [u8],
    /// Its own clock, and its length on it.
    scale: u32,
    length: u32,
    size: (u32, u32),
    /// Its length on the file's clock, and where on its own clock it begins.
    shown: u32,
    begins: u32,
}

fn track(b: &mut Boxes, h: &Head, media: impl FnOnce(&mut Boxes), table: impl FnOnce(&mut Boxes)) {
    b.within(b"trak", |b| {
        b.full(b"tkhd", 0, 3, |b| {
            b.zeros(8);
            b.u32(h.id);
            b.u32(0);
            b.u32(h.shown);
            b.zeros(8);
            // Layer, group, volume.
            b.u16(0);
            b.u16(0);
            b.u16(if h.kind == b"soun" { 0x100 } else { 0 });
            b.u16(0);
            b.matrix();
            b.u32(h.size.0 << 16);
            b.u32(h.size.1 << 16);
        });
        if h.begins > 0 {
            b.within(b"edts", |b| {
                b.full(b"elst", 0, 0, |b| {
                    b.u32(1);
                    b.u32(h.shown);
                    b.u32(h.begins);
                    b.u32(0x1_0000);
                });
            });
        }
        b.within(b"mdia", |b| {
            b.full(b"mdhd", 0, 0, |b| {
                b.zeros(8);
                b.u32(h.scale);
                b.u32(h.length);
                // Language: undetermined.
                b.u16(0x55c4);
                b.u16(0);
            });
            b.full(b"hdlr", 0, 0, |b| {
                b.u32(0);
                b.raw(h.kind);
                b.zeros(12);
                b.raw(h.name);
                b.u8(0);
            });
            b.within(b"minf", |b| {
                media(b);
                b.within(b"dinf", |b| {
                    b.full(b"dref", 0, 0, |b| {
                        b.u32(1);
                        // The samples are in this file.
                        b.full(b"url ", 0, 1, |_| {});
                    });
                });
                b.within(b"stbl", table);
            });
        });
    });
}

/// The decoder's description of the pictures.
fn avc1(b: &mut Boxes, v: &Video, sps: &[u8], pps: &[u8]) {
    b.within(b"avc1", |b| {
        b.zeros(6);
        b.u16(1);
        b.zeros(16);
        b.u16(v.width as u16);
        b.u16(v.height as u16);
        // 72 dots an inch.
        b.u32(0x48_0000);
        b.u32(0x48_0000);
        b.u32(0);
        b.u16(1);
        b.zeros(32);
        b.u16(24);
        b.u16(0xffff);
        b.within(b"avcC", |b| {
            b.u8(1);
            b.raw(&sps[1..4]);
            // Lengths of 4 bytes; one set of each kind.
            b.u8(0xff);
            b.u8(0xe1);
            b.u16(sps.len() as u16);
            b.raw(sps);
            b.u8(1);
            b.u16(pps.len() as u16);
            b.raw(pps);
            if matches!(sps[1], 100 | 110 | 122 | 144) {
                // High profile: 4:2:0, 8 bits, no more sets.
                b.raw(&[0xfd, 0xf8, 0xf8, 0]);
            }
        });
        b.within(b"colr", |b| {
            b.raw(b"nclx");
            let c = if v.bt709 { 1 } else { 6 };
            // Primaries, transfer (what a PC's screen shows is BT.709 either way), matrix.
            b.u16(1);
            b.u16(1);
            b.u16(c);
            b.u8(0);
        });
        b.within(b"pasp", |b| {
            b.u32(1);
            b.u32(1);
        });
    });
}

/// The decoder's description of the sound.
fn mp4a(b: &mut Boxes, a: &Audio) {
    const RATES: [u32; 13] = [
        96_000, 88_200, 64_000, 48_000, 44_100, 32_000, 24_000, 22_050, 16_000, 12_000, 11_025,
        8_000, 7_350,
    ];
    let index = RATES.iter().position(|r| *r == a.rate).unwrap_or(3) as u16;
    // AAC-LC, the rate, the channels, frames of 1,024 samples.
    let config = (2u16 << 11 | index << 7 | (a.channels & 0xf) << 3).to_be_bytes();
    let bytes: usize = a.frames.iter().map(Vec::len).sum();
    let rate = bytes as u64 * 8 * u64::from(a.rate)
        / (a.frames.len().max(1) as u64 * u64::from(AAC_FRAME));
    b.within(b"mp4a", |b| {
        b.zeros(6);
        b.u16(1);
        b.zeros(8);
        b.u16(a.channels);
        b.u16(16);
        b.u32(0);
        b.u32(a.rate << 16);
        b.full(b"esds", 0, 0, |b| {
            // Descriptors: the stream, its decoder, the decoder's own bytes, the sync layer.
            b.raw(&[3, 25, 0, 0, 0]);
            b.raw(&[4, 17, 0x40, 0x15, 0, 0, 0]);
            b.u32(rate as u32);
            b.u32(rate as u32);
            b.raw(&[5, 2]);
            b.raw(&config);
            b.raw(&[6, 1, 2]);
        });
    });
}

/// Writes the clip; returns how many bytes it took. The first picture is a keyframe with its
/// parameter sets, as the encoder gives one.
pub fn write(out: &mut impl Write, v: &Video, audio: Option<&Audio>) -> io::Result<u64> {
    let bad = |what: &str| io::Error::new(io::ErrorKind::InvalidData, what.to_owned());
    let first = v.pictures.first().ok_or_else(|| bad("no pictures"))?;
    let head = units(&first.data);
    let set = |kind: u8| head.iter().find(|u| u[0] & 0x1f == kind).copied();
    let (Some(sps), Some(pps)) = (set(7).filter(|s| s.len() >= 4), set(8)) else {
        return Err(bad("the first picture has no parameter sets"));
    };
    let audio = audio.filter(|a| !a.frames.is_empty());
    let a_length = audio.map_or(0, |a| a.frames.len() as u32 * AAC_FRAME);
    let a_shown = audio.map_or(0, |a| {
        (u64::from(a_length) * u64::from(MOVIE) / u64::from(a.rate.max(1))) as u32
    });

    // Decoded in the order given, at the times shown in order: a picture shown later than it is
    // decoded (one that others are drawn from) gets the difference.
    let mut shown: Vec<i64> = v.pictures.iter().map(|p| p.at).collect();
    shown.sort_unstable();
    let base = shown[0];
    let decoded: Vec<i64> = shown.iter().map(|t| ticks(t - base, TICKS)).collect();
    let late: Vec<i64> = v
        .pictures
        .iter()
        .zip(&decoded)
        .map(|(p, d)| ticks(p.at - base, TICKS) - d)
        .collect();
    let shift = late.iter().min().map_or(0, |m| (-m).max(0));
    let frame = TICKS / i64::from(v.fps.max(1));
    let steps: Vec<u32> = decoded
        .windows(2)
        .map(|w| w[1] - w[0])
        .chain([frame])
        .map(|d| d.max(0) as u32)
        .collect();
    let v_length: u32 = steps.iter().sum();
    let v_shown = (u64::from(v_length) * u64::from(MOVIE) / TICKS as u64) as u32;

    // Each unit goes behind its length.
    let size = |p: &Picture| kept(&p.data).map(|u| u.len() as u32 + 4).sum();
    let mut pictures = Table {
        sizes: v.pictures.iter().map(size).collect(),
        chunks: Vec::new(),
    };
    let mut sound = Table {
        sizes: audio.map_or_else(Vec::new, |a| {
            a.frames.iter().map(|f| f.len() as u32).collect()
        }),
        chunks: Vec::new(),
    };
    // A second of pictures, a second of sound, and so on: a player reads both without seeking.
    // `order` holds the ranges in the order they are written.
    let mut order: Vec<(bool, std::ops::Range<usize>)> = Vec::new();
    let (mut vi, mut ai) = (0usize, 0usize);
    let mut second = 1i64;
    while vi < pictures.sizes.len() || ai < sound.sizes.len() {
        let last = vi >= pictures.sizes.len();
        let to = decoded.partition_point(|d| *d < second * TICKS);
        if to > vi {
            order.push((true, vi..to));
            vi = to;
        }
        if let Some(a) = audio {
            let to = if last {
                a.frames.len()
            } else {
                let n = second as u64 * u64::from(a.rate) / u64::from(AAC_FRAME);
                (n as usize).min(a.frames.len())
            };
            if to > ai {
                order.push((false, ai..to));
                ai = to;
            }
        }
        second += 1;
    }
    let total: u64 = pictures
        .sizes
        .iter()
        .chain(&sound.sizes)
        .map(|s| u64::from(*s))
        .sum();
    for (video, r) in &order {
        let t = if *video { &mut pictures } else { &mut sound };
        t.chunks.push((r.len() as u32, 0));
    }

    let front = |pictures: &Table, sound: &Table| {
        let mut b = Boxes(Vec::new());
        b.within(b"ftyp", |b| {
            b.raw(b"isom");
            b.u32(0x200);
            b.raw(b"isomiso2avc1mp41");
        });
        b.within(b"moov", |b| {
            b.full(b"mvhd", 0, 0, |b| {
                b.zeros(8);
                b.u32(MOVIE);
                b.u32(v_shown.max(a_shown));
                b.u32(0x1_0000);
                b.u16(0x100);
                b.zeros(10);
                b.matrix();
                b.zeros(24);
                b.u32(3);
            });
            let h = Head {
                id: 1,
                kind: b"vide",
                name: b"Pictures",
                scale: TICKS as u32,
                length: v_length,
                size: (v.width, v.height),
                shown: v_shown,
                begins: shift as u32,
            };
            track(
                b,
                &h,
                |b| b.full(b"vmhd", 0, 1, |b| b.zeros(8)),
                |b| {
                    b.full(b"stsd", 0, 0, |b| {
                        b.u32(1);
                        avc1(b, v, sps, pps);
                    });
                    b.full(b"stts", 0, 0, |b| {
                        let lines = runs(steps.iter().copied());
                        b.u32(lines.len() as u32);
                        for (n, d) in lines {
                            b.u32(n);
                            b.u32(d);
                        }
                    });
                    if late.iter().any(|l| *l != 0) {
                        b.full(b"ctts", 0, 0, |b| {
                            let lines = runs(late.iter().map(|l| (l + shift) as u32));
                            b.u32(lines.len() as u32);
                            for (n, l) in lines {
                                b.u32(n);
                                b.u32(l);
                            }
                        });
                    }
                    b.full(b"stss", 0, 0, |b| {
                        let keys: Vec<u32> = v
                            .pictures
                            .iter()
                            .enumerate()
                            .filter(|(_, p)| p.key)
                            .map(|(i, _)| i as u32 + 1)
                            .collect();
                        b.u32(keys.len() as u32);
                        for k in keys {
                            b.u32(k);
                        }
                    });
                    pictures.write(b);
                },
            );
            if let Some(a) = audio {
                let h = Head {
                    id: 2,
                    kind: b"soun",
                    name: b"Sound",
                    scale: a.rate,
                    length: a_length,
                    size: (0, 0),
                    shown: a_shown,
                    begins: 0,
                };
                track(
                    b,
                    &h,
                    |b| b.full(b"smhd", 0, 0, |b| b.zeros(4)),
                    |b| {
                        b.full(b"stsd", 0, 0, |b| {
                            b.u32(1);
                            mp4a(b, a);
                        });
                        b.full(b"stts", 0, 0, |b| {
                            b.u32(1);
                            b.u32(a.frames.len() as u32);
                            b.u32(AAC_FRAME);
                        });
                        sound.write(b);
                    },
                );
            }
        });
        let len = u32::try_from(total + 8).unwrap_or(u32::MAX);
        b.u32(len);
        b.raw(b"mdat");
        b.0
    };
    // The places depend on how long the front is, and its length does not depend on them.
    let mut at = front(&pictures, &sound).len() as u64;
    if at + total > u64::from(u32::MAX) {
        return Err(bad("the clip is over 4 GB"));
    }
    let (mut vc, mut ac) = (0usize, 0usize);
    for (video, r) in &order {
        let (t, c) = if *video {
            (&mut pictures, &mut vc)
        } else {
            (&mut sound, &mut ac)
        };
        t.chunks[*c].1 = at as u32;
        *c += 1;
        at += t.sizes[r.clone()]
            .iter()
            .map(|s| u64::from(*s))
            .sum::<u64>();
    }
    out.write_all(&front(&pictures, &sound))?;
    for (video, r) in order {
        if video {
            for u in v.pictures[r].iter().flat_map(|p| kept(&p.data)) {
                out.write_all(&(u.len() as u32).to_be_bytes())?;
                out.write_all(u)?;
            }
        } else if let Some(a) = audio {
            for f in &a.frames[r] {
                out.write_all(f)?;
            }
        }
    }
    Ok(at)
}

/// How long an MP4 file is, in seconds, from its header; `None` when it says nothing sensible.
pub fn length(file: &mut (impl Read + Seek)) -> Option<f64> {
    /// The next box's name, and its body's place and length.
    fn next(file: &mut (impl Read + Seek), at: u64, end: u64) -> Option<([u8; 4], u64, u64)> {
        if at + 8 > end {
            return None;
        }
        file.seek(SeekFrom::Start(at)).ok()?;
        let mut h = [0u8; 8];
        file.read_exact(&mut h).ok()?;
        let name = [h[4], h[5], h[6], h[7]];
        let (head, len) = match u32::from_be_bytes([h[0], h[1], h[2], h[3]]) {
            0 => (8, end - at),
            1 => {
                let mut l = [0u8; 8];
                file.read_exact(&mut l).ok()?;
                (16, u64::from_be_bytes(l))
            }
            n => (8, u64::from(n)),
        };
        (len >= head && at.checked_add(len)? <= end).then(|| (name, at + head, len - head))
    }
    let end = file.seek(SeekFrom::End(0)).ok()?;
    let find = |file: &mut _, want: &[u8; 4], mut at: u64, end: u64| {
        // A real file has a handful of boxes at each level.
        for _ in 0..64 {
            let (name, body, len) = next(file, at, end)?;
            if name == *want {
                return Some((body, len));
            }
            at = body + len;
        }
        None
    };
    let (moov, len) = find(file, b"moov", 0, end)?;
    let (mvhd, len) = find(file, b"mvhd", moov, moov + len)?;
    file.seek(SeekFrom::Start(mvhd)).ok()?;
    let mut h = vec![0u8; len.min(32) as usize];
    file.read_exact(&mut h).ok()?;
    let u32_at = |i: usize| Some(u32::from_be_bytes(h.get(i..i + 4)?.try_into().ok()?));
    let (scale, length) = if h.first()? == &1 {
        let hi = u64::from(u32_at(24)?) << 32;
        (u32_at(20)?, hi | u64::from(u32_at(28)?))
    } else {
        (u32_at(12)?, u64::from(u32_at(16)?))
    };
    (scale > 0).then(|| length as f64 / f64::from(scale))
}
