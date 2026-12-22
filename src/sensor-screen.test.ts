import { describe, expect, it } from 'vitest';
import { displayLabel, drift, gridFor, likely, tilesOf } from './sensor-screen';

const at = (name: string, width: number, height: number, main = false) => ({ name, width, height, main });

describe('the sensor screen', () => {
  it('shares each shape of display among its tiles', () => {
    // A case's wide strip: one row; upright: one column.
    expect(gridFor(4, 1920, 480)).toEqual({ cols: 4, rows: 1 });
    expect(gridFor(4, 480, 1920)).toEqual({ cols: 1, rows: 4 });
    expect(gridFor(8, 1920, 480)).toEqual({ cols: 4, rows: 2 });
    expect(gridFor(6, 1024, 600)).toEqual({ cols: 3, rows: 2 });
    expect(gridFor(6, 1920, 1080)).toEqual({ cols: 3, rows: 2 });
    expect(gridFor(4, 800, 800)).toEqual({ cols: 2, rows: 2 });
    for (const n of [0, 1, 5, 7, 10]) {
      const g = gridFor(n, 1280, 720);
      expect(g.cols * g.rows).toBeGreaterThanOrEqual(n);
    }
  });

  it('shows the frame rate only while a game is measured', () => {
    const s = { clock: true, game: true, readings: ['cpu.temp'] };
    const reading = { kind: 'reading', id: 'cpu.temp' };
    expect(tilesOf(s, false)).toEqual([{ kind: 'words', clock: true, game: false }, reading]);
    expect(tilesOf(s, true)).toEqual([{ kind: 'words', clock: true, game: true }, reading]);
    expect(tilesOf({ ...s, clock: false }, true)).toEqual([{ kind: 'words', clock: false, game: true }, reading]);
    expect(tilesOf({ ...s, clock: false }, false)).toEqual([reading]);
    expect(tilesOf({ ...s, game: false, clock: false }, true)).toEqual([reading]);
  });

  it('moves by a few pixels and back', () => {
    const all = Array.from({ length: 9 }, (_, m) => drift(m));
    expect(all.every((d) => Math.abs(d.x) <= 2 && Math.abs(d.y) <= 2)).toBe(true);
    expect(new Set(all.map((d) => `${d.x},${d.y}`)).size).toBe(9);
    expect(drift(9)).toEqual(drift(0));
  });

  it('names a display, and offers the small one first', () => {
    const main = at('\\\\.\\DISPLAY1', 2560, 1440, true);
    const strip = at('\\\\.\\DISPLAY3', 1920, 480);
    const second = at('\\\\.\\DISPLAY2', 1920, 1080);
    expect(displayLabel(main, 0)).toBe('Display 1 · 2560 × 1440 · your main display');
    expect(displayLabel(strip, 2)).toBe('Display 3 · 1920 × 480');
    expect(displayLabel(at('Studio Display', 5120, 2880), 1)).toBe('Display 2 · 5120 × 2880');
    expect(likely([main, second, strip])).toBe(strip);
    expect(likely([main])).toBeNull();
  });
});
