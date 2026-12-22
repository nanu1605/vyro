import { describe, expect, it } from 'vitest';
import { FACE, GAUGE_ASPECT } from './gauge';

describe('The dial’s face', () => {
  const pairs = (d: string) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)(?=[ML]|$)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);

  it('is a whole scale: 0 to 100 clockwise, from the bottom left to the bottom right', () => {
    expect(FACE.labels.map((l) => l.text)).toEqual(['0', '20', '40', '60', '80', '100']);
    const [zero, last] = [FACE.labels[0]!, FACE.labels.at(-1)!];
    expect(zero.x).toBeLessThan(50);
    expect(last.x).toBeGreaterThan(50);
    expect(zero.y).toBeCloseTo(last.y, 3);
    expect(FACE.major.match(/M/g)).toHaveLength(11);
    expect(FACE.minor.match(/M/g)).toHaveLength(40);
    // The arc between its ends goes the long way round.
    expect(FACE.track).toMatch(/A38 38 0 1 1 /);
  });

  it('fits its picture', () => {
    expect(FACE.viewBox).toBe(`0 0 100 ${GAUGE_ASPECT * 100}`);
    for (const [x, y] of [...pairs(FACE.major), ...pairs(FACE.minor), ...FACE.labels.map((l) => [l.x, l.y] as const)]) {
      expect(x).toBeGreaterThan(4);
      expect(x).toBeLessThan(96);
      expect(y).toBeGreaterThan(2);
      expect(y).toBeLessThan(GAUGE_ASPECT * 100 - 2);
    }
  });
});
