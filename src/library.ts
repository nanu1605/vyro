// The games installed on this PC (3.4; the owner, 2026-12-22, chose "Game library with Tune and
// play"): the app's list from the stores' own records (`clokrix_core::gaming::library`,
// src-tauri/src/library.rs) beside the games Clokrix has seen played.

import { call } from './controls';
import { newRule, type GameRow, type GameStats } from './games';
import type { ControlError, GameStore, InstalledGame } from './types';

export interface ListedGame extends InstalledGame {
  /** A tuning of Clokrix's is in force for it. */
  tuned: boolean;
}

export interface PlayedGame {
  name: string;
  /** What was tuned first, in words. */
  did: string[];
  errors: ControlError[];
}

export const installedGames = (): Promise<ListedGame[]> => call('installed_games');
export const playGame = (id: string, tune: boolean): Promise<PlayedGame> => call('play_game', { id, tune });

const covers = new Map<string, Promise<string | null>>();
/** A Steam game's cover from Steam's own pictures, asked for once; the other stores keep none. */
export function gameCover(game: ListedGame): Promise<string | null> {
  if (game.store !== 'steam') return Promise.resolve(null);
  let c = covers.get(game.id);
  if (!c) {
    c = call<string | null>('game_cover', { id: game.id }).catch(() => null);
    covers.set(game.id, c);
  }
  return c;
}

export const STORES: Record<GameStore, string> = { steam: 'Steam', epic: 'Epic Games', gog: 'GOG', ubisoft: 'Ubisoft Connect' };

/** A game on Gaming's list: played with Clokrix, installed by a store, or both. */
export interface GameEntry {
  key: string;
  name: string;
  /** Its settings and window; none where its program could not be told. */
  row: GameRow | null;
  stats: GameStats | null;
  game: ListedGame | null;
}

/** The games Clokrix knows, in their order, each with its store's name; then the installed ones it
 * has not seen played, the last played in its store first. */
export function withLibrary(known: ReadonlyArray<{ row: GameRow; stats: GameStats | null }>, installed: readonly ListedGame[]): GameEntry[] {
  const left = new Map(installed.map((g) => [g.id, g]));
  const out: GameEntry[] = known.map(({ row, stats }) => {
    const game = installed.find((g) => g.exe === row.exe && left.has(g.id)) ?? null;
    if (game) left.delete(game.id);
    // A name the owner gave stays; a bare file name gives way to the store's.
    const name = game && /\.exe$/i.test(row.name) ? game.name : row.name;
    return { key: row.exe, name, row: { ...row, name }, stats, game };
  });
  const seen = new Set(out.map((e) => e.key));
  const rest = [...left.values()].sort((a, b) => (b.played ?? 0) - (a.played ?? 0) || a.name.localeCompare(b.name));
  for (const g of rest) {
    // Two games can have one program name: only the first has the sessions and settings by it.
    const own = g.exe !== null && !seen.has(g.exe);
    if (own) seen.add(g.exe!);
    const row: GameRow | null = own ? { exe: g.exe!, name: g.name, rule: newRule(g.exe!, g.name), saved: false } : null;
    out.push({ key: g.id, name: g.name, row, stats: null, game: g });
  }
  return out;
}

/** The entries whose name has every word of `find`. */
export function findGames(entries: readonly GameEntry[], find: string): GameEntry[] {
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter((e) => words.every((w) => e.name.toLowerCase().includes(w)));
}

/** What starting a game did, in a line. */
export function playedWords(p: PlayedGame): string {
  const n = p.did.length;
  return n ? `Tuned ${p.name}, ${n} ${n === 1 ? 'change' : 'changes'}. Starting it now.` : `Starting ${p.name}.`;
}

/** The letters on a game without a cover: "Hades II" is HI, "Trackmania" T. */
export function initials(name: string): string {
  const words = name.replace(/\.exe$/i, '').split(/[\s:_-]+/).filter((w) => /^[\p{L}\p{N}]/u.test(w));
  return words.slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';
}

/** A hue of its own for a game's drawn cover, the same each time. */
export function hue(name: string): number {
  let h = 0;
  for (const c of name.toLowerCase()) h = (h * 31 + c.codePointAt(0)!) % 360;
  return h;
}
