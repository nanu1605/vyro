import { describe, expect, it } from 'vitest';
import { byGame, DEFAULT_GAMES, effectiveFor, gameRows, newRule, pageOf, pickSessions, withRule } from './games';
import type { GameSession, Profile } from './types';

const POLL: Record<Profile, number> = { desktop: 1000, gaming: 2000, work: 2000, benchmark: 500, silent: 5000 };
const poll = (p: Profile) => POLL[p];

describe('effectiveFor (mirrors the Rust switcher)', () => {
  it('switches an unsaved game to Gaming and goes back without one', () => {
    const e = effectiveFor('desktop', DEFAULT_GAMES, 'game.exe', false, poll);
    expect([e.profile, e.fans, e.pollMs, e.auto]).toEqual(['gaming', 'gaming', 2000, true]);
    expect(effectiveFor('desktop', DEFAULT_GAMES, null, false, poll).profile).toBe('desktop');
  });

  it('follows a saved game, "Not a game" and a kept profile', () => {
    const auto = withRule(DEFAULT_GAMES, { ...newRule('Quiet.exe'), profile: 'silent', fans: 'benchmark', pollMs: 1000 });
    const e = effectiveFor('desktop', auto, 'quiet.exe', false, poll);
    expect([e.profile, e.fans, e.pollMs]).toEqual(['silent', 'benchmark', 1000]);
    const ignored = withRule(DEFAULT_GAMES, { ...newRule('editor.exe'), ignore: true });
    expect(effectiveFor('desktop', ignored, 'editor.exe', false, poll).game).toBeNull();
    const kept = effectiveFor('work', DEFAULT_GAMES, 'game.exe', true, poll);
    expect([kept.profile, kept.suppressed, kept.auto]).toEqual(['work', true, false]);
  });

  it('leaves the profile alone when asked to', () => {
    const auto = { ...DEFAULT_GAMES, defaultProfile: null };
    expect(effectiveFor('work', auto, 'game.exe', false, poll).profile).toBe('work');
  });
});

describe('saved games', () => {
  it('drops a rule left with nothing of its own', () => {
    const auto = withRule(DEFAULT_GAMES, { ...newRule('A.exe'), profile: 'work' });
    expect(auto.rules.map((r) => r.exe)).toEqual(['a.exe']);
    expect(withRule(auto, newRule('a.exe')).rules).toEqual([]);
  });

  it('lists the game in front, saved games, then recent ones, each once', () => {
    const auto = withRule(DEFAULT_GAMES, { ...newRule('Saved.exe'), keep: true });
    const sessions = [{ app: 'Recent.exe' }, { app: 'SAVED.EXE' }, { app: 'Recent.exe' }] as GameSession[];
    const rows = gameRows(auto, sessions, 'Front.exe');
    expect(rows.map((r) => [r.exe, r.saved])).toEqual([
      ['front.exe', false],
      ['saved.exe', true],
      ['recent.exe', false],
    ]);
    expect(rows[2]!.name).toBe('Recent.exe');
  });
});

describe('the Gaming tab’s cards and session lists (3.0)', () => {
  const session = (app: string, started: number, secs: number, avgFps: number | null): GameSession =>
    ({ id: started, app, started, secs, avgFps, frames: 0, hasTimeline: true }) as unknown as GameSession;
  const sessions = [
    session('cs2.exe', 100, 600, 150),
    session('RocketLeague.exe', 300, 60, 300),
    session('CS2.exe', 500, 1200, 170),
    session('cs2.exe', 400, 30, null),
    session('cs2.exe', 200, 100, 160),
  ];

  it('sums each game’s sessions, the most recently played first', () => {
    const games = byGame(sessions);
    expect(games.map((g) => g.exe)).toEqual(['cs2.exe', 'rocketleague.exe']);
    const cs = games[0]!;
    expect([cs.name, cs.sessions, cs.secs, cs.last]).toEqual(['CS2.exe', 4, 1930, 500]);
    // The newest measured sessions' FPS, oldest first; the unmeasured one left out.
    expect(cs.recentFps).toEqual([150, 160, 170]);
    expect(cs.avgFps).toBe(160);
    expect(byGame(sessions, 2)[0]!.recentFps).toEqual([160, 170]);
    expect(byGame([])).toEqual([]);
  });

  it('lists one game’s sessions or all, in the order asked', () => {
    expect(pickSessions(sessions, null, 'newest').map((s) => s.started)).toEqual([500, 400, 300, 200, 100]);
    expect(pickSessions(sessions, 'cs2.exe', 'longest').map((s) => s.started)).toEqual([500, 100, 200, 400]);
    // Unmeasured last.
    expect(pickSessions(sessions, null, 'fps').map((s) => s.started)).toEqual([300, 500, 200, 100, 400]);
  });

  it('pages a list, keeping the page asked within it', () => {
    const items = Array.from({ length: 52 }, (_, i) => i);
    expect(pageOf(items, 0, 25)).toEqual({ items: items.slice(0, 25), page: 0, pages: 3 });
    expect(pageOf(items, 2, 25).items).toEqual([50, 51]);
    expect(pageOf(items, 9, 25).page).toBe(2);
    expect(pageOf([], 0, 25)).toEqual({ items: [], page: 0, pages: 1 });
  });
});
