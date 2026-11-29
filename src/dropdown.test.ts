import { describe, expect, it } from 'vitest';
import { choices, edge, place, step, typed, type DropdownOption } from './dropdown';

const MONITORS = choices([
  [0, 'The main monitor'],
  [1, 'Monitor 2'],
  [2, 'Monitor 3'],
]);

// A widget's readings: one already shown elsewhere can't be picked.
const READINGS: DropdownOption<string>[] = [
  { value: 'cpu', label: 'CPU temperature', group: 'CPU' },
  { value: 'load', label: 'CPU load', group: 'CPU', disabled: true },
  { value: 'clock', label: 'CPU clock', group: 'CPU' },
  { value: 'gpu', label: 'GPU temperature', group: 'GPU' },
  { value: 'fan', label: 'GPU fan', group: 'GPU', disabled: true },
];

describe('Clokrix’s own dropdown', () => {
  it('moves by the arrow keys past what cannot be picked, stopping at the ends', () => {
    expect(step(MONITORS, 0, 1)).toBe(1);
    expect(step(MONITORS, 2, 1)).toBe(2);
    expect(step(MONITORS, 0, -1)).toBe(0);
    expect(step(READINGS, 0, 1)).toBe(2);
    expect(step(READINGS, 3, 1)).toBe(3);
    expect(step(READINGS, 2, -1)).toBe(0);
    // Page Down: ten on, or as far as there are.
    expect(step(MONITORS, 0, 10)).toBe(2);
    // Nothing chosen yet: the first or the last.
    expect(step(READINGS, -1, 1)).toBe(0);
    expect(step(READINGS, -1, -1)).toBe(3);
    expect(edge(READINGS, 'first')).toBe(0);
    expect(edge(READINGS, 'last')).toBe(3);
    expect(edge(choices([]), 'first')).toBe(-1);
  });

  it('finds an option by the letters typed, round from the one shown', () => {
    expect(typed(MONITORS, 0, 'm')).toBe(1);
    expect(typed(MONITORS, 1, 'm')).toBe(2);
    expect(typed(MONITORS, 2, 'm')).toBe(1);
    expect(typed(MONITORS, 1, 'mmm')).toBe(2);
    expect(typed(MONITORS, 0, 'T')).toBe(0);
    // A word goes on from the option its first letters found.
    expect(typed(READINGS, 0, 'cpu c')).toBe(2);
    expect(typed(READINGS, 0, 'gpu f')).toBe(-1);
    expect(typed(READINGS, 0, 'x')).toBe(-1);
    expect(typed(READINGS, 0, '')).toBe(-1);
  });

  it('opens under its button, or over it near the window’s bottom, inside the window', () => {
    const button = { left: 100, top: 100, bottom: 130, width: 200 };
    const under = place(button, 200, 150, 1280, 800);
    expect(under).toEqual({ left: 100, width: 200, top: 134, bottom: null, maxHeight: 320 });
    // A long list is never taller than the room there.
    expect(place(button, 2000, 150, 1280, 300).maxHeight).toBe(300 - 134 - 8);
    // Little room under it: over it, from the window's bottom.
    const low = { left: 100, top: 700, bottom: 730, width: 200 };
    const over = place(low, 200, 150, 1280, 800);
    expect([over.top, over.bottom, over.maxHeight]).toEqual([null, 104, 320]);
    // Wider options widen it, never past the window; near the right edge it moves in.
    const right = place({ left: 1200, top: 100, bottom: 130, width: 60 }, 200, 300, 1280, 800);
    expect([right.left, right.width]).toEqual([1280 - 8 - 300, 300]);
    expect(place(button, 200, 2000, 390, 800).width).toBe(390 - 16);
  });
});
