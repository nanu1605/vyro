import { describe, expect, it } from 'vitest';
import { gained, verdictWords } from './tuning';
import type { TuneFps, TuneLook } from './types';

/** Constructed. */
const fps = (avg: number, low1: number | null = null): TuneFps => ({ avg, low1, sessions: 1 });
const look = (p: Partial<TuneLook>): TuneLook => ({ verdict: 'low', goal: 60, fps: fps(43.4, 30), limit: 'gpu', ...p });

describe('the tuning’s words', () => {
  it('says how a game runs against its goal, and why', () => {
    expect(verdictWords(look({}))).toEqual({ title: 'Runs at 43 FPS, under your goal of 60', text: 'The graphics card is what holds it back.' });
    expect(verdictWords(look({ verdict: 'uneven', fps: fps(90, 30), limit: 'cpu' })).text).toBe(
      'Its slowest moments drop to 30 FPS, which you see as stutter. The processor is what holds it back.',
    );
    expect(verdictWords(look({ verdict: 'good', fps: fps(61) })).title).toBe('Runs at 61 FPS: at your goal of 60');
    expect(verdictWords(look({ verdict: 'unknown', fps: null })).title).toBe('Not measured yet');
  });

  it('shows what tuning did once the game was played since', () => {
    const t = { at: 1, before: fps(47), after: fps(71), did: [], waiting: false };
    expect(gained(t)).toBe('47 → 71 FPS (+51%)');
    expect(gained({ ...t, after: fps(45) })).toBe('47 → 45 FPS (-4%)');
    expect(gained({ ...t, after: null })).toBeNull();
  });
});
