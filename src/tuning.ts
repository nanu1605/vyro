// Tuning a game (3.3; the owner, 2026-12-22: "If any game is running low on FPS, Clokrix should
// be able to suggest the tuning … Also, there should be a button which is pressed if the user
// wants to tune. Automatically, the game should be tuned by the press of a button."): the app's
// answers (`clokrix_core::gaming::tune`, src-tauri/src/tune.rs) and the page's words for them.

import { call } from './controls';
import { fmt } from './format';
import type { ControlError, TuneFps, TuneLook, TuneStep, TuneStepId, TuneTip } from './types';

export interface TunedView {
  at: number;
  before: TuneFps | null;
  after: TuneFps | null;
  did: string[];
  /** The game's own settings change once it closes. */
  waiting: boolean;
}

export interface TuneView {
  look: TuneLook;
  tips: TuneTip[];
  steps: TuneStep[];
  tuned: TunedView | null;
  /** The game has been found on this PC, so its own settings can be looked at. */
  found: boolean;
  errors: ControlError[];
}

/** The goals offered (`clokrix_core::gaming::tune::GOALS`). */
export const GOALS = [30, 60, 90, 120, 144, 165, 240] as const;

export const gameTuning = (exe: string): Promise<TuneView> => call('game_tuning', { exe });
export const tuneGame = (exe: string, steps: TuneStepId[]): Promise<TuneView> => call('tune_game', { exe, steps });
export const untuneGame = (exe: string): Promise<TuneView> => call('untune_game', { exe });
export const setGameGoal = (exe: string, goal: number): Promise<TuneView> => call('set_game_goal', { exe, goal });
export const lowGames = (): Promise<string[]> => call('low_games');

const LIMIT: Record<TuneLook['limit'], string> = {
  gpu: 'The graphics card is what holds it back.',
  cpu: 'The processor is what holds it back.',
  capped: 'V-Sync or a frame rate limit is what holds it back.',
  unknown: '',
};

/** How the game runs against its goal, in a line and a second one. */
export function verdictWords(l: TuneLook): { title: string; text: string } {
  const f = l.fps;
  if (!f) return { title: 'Not measured yet', text: 'Play for 3 minutes or more with Clokrix open, and it says how the game runs here.' };
  const avg = `${fmt(f.avg)} FPS`;
  switch (l.verdict) {
    case 'low':
      return { title: `Runs at ${avg}, under your goal of ${l.goal}`, text: LIMIT[l.limit] };
    case 'uneven':
      return { title: `Runs at ${avg}, but unevenly`, text: `Its slowest moments drop to ${fmt(f.low1)} FPS, which you see as stutter. ${LIMIT[l.limit]}`.trim() };
    default:
      return { title: `Runs at ${avg}: at your goal of ${l.goal}`, text: 'Nothing needs tuning.' };
  }
}

/** "47 → 71 FPS (+51%)", once the game has been played since. */
export function gained(t: TunedView): string | null {
  if (!t.before || !t.after) return null;
  const pct = Math.round((t.after.avg / t.before.avg - 1) * 100);
  return `${fmt(t.before.avg)} → ${fmt(t.after.avg)} FPS (${pct > 0 ? '+' : ''}${pct}%)`;
}

export const GAIN: Record<TuneTip['gain'], string> = { big: 'Big gain', medium: 'Some gain', small: 'Small gain' };
