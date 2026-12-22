// The sensor screen (3.5; the owner, 2026-12-22, chose "Sensor screen"): a small or second display
// filled with readings (`clokrix_core::sensor_screen`, src-tauri/src/sensor_screen.rs). Which tiles
// it shows and how they share its shape are worked out here, for its own window and the preview.

import type { SensorDisplay, SensorDisplayNow, SensorScreen } from './types';

export interface SensorScreenView {
  screen: SensorScreen;
  displays: SensorDisplayNow[];
  /** Its display is connected: with `on`, it shows. */
  connected: boolean;
}

/** The most readings (`MOST`), and the dimmest it goes (`DIMMEST`). */
export const MOST = 8;
export const DIMMEST = 20;

export type Tile = { kind: 'words'; clock: boolean; game: boolean } | { kind: 'reading'; id: string };

/** What it shows, in order: the time and, while a game is measured, the frame rate, together in
 * one place so that the dials stay large; then the readings. */
export function tilesOf(s: Pick<SensorScreen, 'clock' | 'game' | 'readings'>, playing: boolean): Tile[] {
  const game = s.game && playing;
  return [...(s.clock || game ? [{ kind: 'words', clock: s.clock, game } as const] : []), ...s.readings.map((id) => ({ kind: 'reading', id }) as const)];
}

/** Columns and rows for `n` tiles on a `w` × `h` display: the split whose tiles come out largest,
 * as squares; of two alike, the one with fewer empty places. */
export function gridFor(n: number, w: number, h: number): { cols: number; rows: number } {
  let best = { cols: 1, rows: Math.max(1, n), side: 0, empty: 0 };
  for (let cols = 1; cols <= Math.max(1, n); cols++) {
    const rows = Math.ceil(Math.max(1, n) / cols);
    const side = Math.min(w / cols, h / rows);
    const empty = cols * rows - n;
    if (side > best.side + 0.5 || (Math.abs(side - best.side) <= 0.5 && empty < best.empty)) best = { cols, rows, side, empty };
  }
  return { cols: best.cols, rows: best.rows };
}

/** A few pixels to and fro each minute, so that nothing sits on the same ones for years. */
export function drift(minute: number): { x: number; y: number } {
  const ring = [
    [0, 0], [2, 0], [2, 2], [0, 2], [-2, 2], [-2, 0], [-2, -2], [0, -2], [2, -2],
  ] as const;
  const [x, y] = ring[((minute % ring.length) + ring.length) % ring.length]!;
  return { x, y };
}

const same = (a: SensorDisplay, b: SensorDisplay): boolean => a.name === b.name && a.width === b.width && a.height === b.height;
export const isAt = (d: SensorDisplay | null, now: SensorDisplayNow): boolean => d !== null && same(d, now);

/** "Display 2 · 1920 × 480", with which is the main one. */
export function displayLabel(d: SensorDisplay & { main?: boolean }, i: number): string {
  const n = /(\d+)$/.exec(d.name)?.[1] ?? String(i + 1);
  return `Display ${n} · ${d.width} × ${d.height}${d.main ? ' · your main display' : ''}`;
}

/** The display to offer first: the smallest that is not the main one; else none. */
export function likely(all: readonly SensorDisplayNow[]): SensorDisplayNow | null {
  const others = all.filter((d) => !d.main);
  return others.reduce<SensorDisplayNow | null>((a, b) => (a && a.width * a.height <= b.width * b.height ? a : b), null);
}
