//! The last moments of a game in memory (3.6): its encoded pictures ([`Ring`]) and its sound
//! ([`Sound`]) on one clock ([`Clock`]) that stands still while the game is not in front, so a
//! clip has no hole where its player looked at something else. Times are in 100 ns, as Windows
//! gives them.

use std::collections::VecDeque;
use std::sync::Arc;

/// 100 ns in a second.
pub const SECOND: i64 = 10_000_000;
/// The sound's rate, two channels of 16 bits.
pub const RATE: i64 = 48_000;
/// Sound that comes this close to where the last ended follows it without a gap or a cut (40 ms).
const SLACK: i64 = RATE / 25;

/// The clips' own time: how long the game has been in front.
#[derive(Debug, Default)]
pub struct Clock {
    ran: i64,
    since: Option<i64>,
}

impl Clock {
    /// The game is in front from `now`.
    pub fn run(&mut self, now: i64) {
        self.since.get_or_insert(now);
    }

    /// It is not, from `now`.
    pub fn hold(&mut self, now: i64) {
        if let Some(since) = self.since.take() {
            self.ran += (now - since).max(0);
        }
    }

    /// The clips' time at `now`; `None` for a moment before the game came (back) in front, or while
    /// it is not.
    pub fn at(&self, now: i64) -> Option<i64> {
        let since = self.since?;
        (now >= since).then(|| self.ran + now - since)
    }
}

/// One encoded picture (H.264, Annex B).
#[derive(Debug, Clone)]
pub struct Picture {
    pub data: Arc<[u8]>,
    /// When it is shown, on the clips' clock.
    pub at: i64,
    pub key: bool,
}

/// The pictures of the last seconds, in the order they were encoded.
#[derive(Debug)]
pub struct Ring {
    pictures: VecDeque<Picture>,
    keep: i64,
    bytes: usize,
}

impl Ring {
    /// Keeps `secs` seconds, and up to a keyframe more in front of them.
    pub fn new(secs: u32) -> Self {
        Self {
            pictures: VecDeque::new(),
            keep: i64::from(secs) * SECOND,
            bytes: 0,
        }
    }

    pub fn push(&mut self, p: Picture) {
        // Nothing can be shown before the first keyframe.
        if self.pictures.is_empty() && !p.key {
            return;
        }
        self.bytes += p.data.len();
        self.pictures.push_back(p);
        let newest = self.pictures.iter().rev().take(4).map(|p| p.at).max();
        let from = newest.unwrap_or(0) - self.keep;
        // Whole groups go: the first keyframe stays until the next one is old enough to begin.
        while let Some(next) = self
            .pictures
            .iter()
            .skip(1)
            .position(|p| p.key)
            .map(|i| i + 1)
            .filter(|&i| self.pictures[i].at <= from)
        {
            for p in self.pictures.drain(..next) {
                self.bytes -= p.data.len();
            }
        }
    }

    pub fn clear(&mut self) {
        self.pictures.clear();
        self.bytes = 0;
    }

    /// What the pictures take in memory.
    pub fn bytes(&self) -> usize {
        self.bytes
    }

    /// Every picture from the keyframe the last `secs` seconds begin with; `None` before there is
    /// anything to save. The pictures are shared, not copied.
    pub fn last(&self, secs: u32) -> Option<Vec<Picture>> {
        let newest = self.pictures.iter().map(|p| p.at).max()?;
        let from = newest - i64::from(secs) * SECOND;
        let first = self
            .pictures
            .iter()
            .rposition(|p| p.key && p.at <= from)
            .unwrap_or(0);
        let cut: Vec<Picture> = self.pictures.iter().skip(first).cloned().collect();
        (cut.len() > 1).then_some(cut)
    }
}

/// The sound of the last seconds: 48 kHz, left and right.
#[derive(Debug)]
pub struct Sound {
    pcm: VecDeque<[i16; 2]>,
    /// The clips' time of the first one kept, in samples.
    start: i64,
    keep: usize,
}

/// A time as a count of samples.
fn samples(at: i64) -> i64 {
    // 48,000 in 10,000,000.
    at * 3 / 625
}

impl Sound {
    /// Keeps `secs` seconds.
    pub fn new(secs: u32) -> Self {
        Self {
            pcm: VecDeque::new(),
            start: 0,
            keep: secs as usize * RATE as usize,
        }
    }

    fn end(&self) -> i64 {
        self.start + self.pcm.len() as i64
    }

    /// Sound that began at `at`. Windows gives none while nothing plays: a gap before it is filled
    /// with silence, and what overlaps the sound already there is left out.
    pub fn put(&mut self, at: i64, pcm: &[[i16; 2]]) {
        let from = samples(at);
        if self.pcm.is_empty() {
            self.start = from;
        }
        let off = from - self.end();
        let skip = if off > SLACK {
            self.silence(off);
            0
        } else if off < -SLACK {
            usize::try_from(-off).unwrap_or(usize::MAX)
        } else {
            0
        };
        self.pcm.extend(pcm.iter().skip(skip));
        self.trim();
    }

    /// Silence up to `at`, where nothing has played.
    pub fn quiet_until(&mut self, at: i64) {
        if self.pcm.is_empty() {
            self.start = samples(at);
            return;
        }
        let off = samples(at) - self.end();
        if off > 0 {
            self.silence(off);
            self.trim();
        }
    }

    fn silence(&mut self, n: i64) {
        // Never more than is kept: the rest would be dropped again.
        let kept = n.min(self.keep as i64);
        if kept < n {
            self.start = self.end() + n - kept;
            self.pcm.clear();
        }
        self.pcm
            .extend(std::iter::repeat_n([0i16; 2], kept as usize));
    }

    fn trim(&mut self) {
        let over = self.pcm.len().saturating_sub(self.keep);
        self.pcm.drain(..over);
        self.start += over as i64;
    }

    pub fn clear(&mut self) {
        self.pcm.clear();
    }

    /// The sound from `from` to `to`, silent where there is none.
    pub fn between(&self, from: i64, to: i64) -> Vec<[i16; 2]> {
        (samples(from)..samples(to))
            .map(|i| {
                usize::try_from(i - self.start)
                    .ok()
                    .and_then(|i| self.pcm.get(i).copied())
                    .unwrap_or_default()
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn picture(n: i64, key: bool) -> Picture {
        Picture {
            data: vec![0u8; 10].into(),
            at: n * SECOND / 10,
            key,
        }
    }

    #[test]
    fn the_clock_stands_still_while_the_game_is_away() {
        let mut c = Clock::default();
        assert_eq!(c.at(50), None);
        c.run(100);
        c.run(130);
        assert_eq!(c.at(150), Some(50), "a second run changes nothing");
        assert_eq!(c.at(90), None, "before it came in front");
        c.hold(200);
        c.hold(260);
        assert_eq!(c.at(300), None);
        c.run(1000);
        assert_eq!(c.at(1000), Some(100));
        assert_eq!(c.at(1010), Some(110));
    }

    #[test]
    fn the_ring_begins_at_a_keyframe_and_drops_whole_groups() {
        let mut r = Ring::new(3);
        r.push(picture(0, false));
        assert_eq!(r.bytes(), 0, "nothing before the first keyframe");
        assert!(r.last(3).is_none());
        // A keyframe every second, ten pictures a second, for ten seconds.
        for n in 0..=100 {
            r.push(picture(n, n % 10 == 0));
        }
        let all = r.last(3).unwrap();
        assert!(all[0].key);
        assert_eq!(all[0].at, 7 * SECOND);
        assert_eq!(all.last().unwrap().at, 10 * SECOND);
        assert_eq!(r.bytes(), all.len() * 10, "older groups are gone");
        // Shorter than what is kept, and between keyframes.
        assert_eq!(r.last(2).unwrap()[0].at, 8 * SECOND);
        for n in 101..105 {
            r.push(picture(n, false));
        }
        assert_eq!(r.last(3).unwrap()[0].at, 7 * SECOND);
        assert_eq!(r.last(60).unwrap()[0].at, 7 * SECOND, "all there is");
        r.clear();
        assert!(r.last(3).is_none());
        assert_eq!(r.bytes(), 0);
    }

    #[test]
    fn sound_keeps_the_clock_through_gaps_overlaps_and_silence() {
        let mut s = Sound::new(2);
        s.put(0, &[[1, 1]; 480]);
        // 10 ms on, a little late: it follows without a gap.
        s.put(105_000, &[[2, 2]; 480]);
        assert_eq!(s.end(), 960);
        // Half a second later: silence between.
        s.put(5_000_000, &[[3, 3]; 480]);
        assert_eq!(s.end(), 24_480);
        let heard = s.between(0, 5_100_000);
        assert_eq!(heard.len(), 24_480);
        assert_eq!(
            (heard[479], heard[480], heard[959]),
            ([1; 2], [2; 2], [2; 2])
        );
        assert_eq!((heard[960], heard[23_999]), ([0; 2], [0; 2]));
        assert_eq!(heard[24_000], [3; 2]);
        // Sound given again is not played twice.
        s.put(0, &[[9, 9]; 480]);
        assert_eq!(s.end(), 24_480);
        // Two seconds are kept.
        s.quiet_until(4 * SECOND);
        assert_eq!(s.end(), 4 * RATE);
        assert_eq!(s.pcm.len(), 2 * RATE as usize);
        assert_eq!(s.between(3 * SECOND, 4 * SECOND).len(), RATE as usize);
        // A long quiet: only what is kept is made.
        s.quiet_until(4000 * SECOND);
        assert_eq!((s.pcm.len() as i64, s.end()), (2 * RATE, 4000 * RATE));
        // Asked for outside what there is: silence.
        assert_eq!(s.between(0, SECOND)[0], [0; 2]);
    }

    #[test]
    fn sound_starts_where_it_starts() {
        let mut s = Sound::new(2);
        s.quiet_until(SECOND);
        s.put(SECOND, &[[7, 7]; 10]);
        assert_eq!(s.between(SECOND, SECOND + 2 * SECOND / RATE)[0], [7; 2]);
        assert_eq!(s.between(0, SECOND).len(), RATE as usize);
    }
}
