import { describe, expect, it } from 'vitest';
import { coverageText, fmtPart, freeToReach, INPUTS, tipPoints, tipWords, trendPath, trendText } from './score';
import { simScore, simScoreHistory } from './sim-score';
import type { DriveInfo, ScorePart, ScoreTip } from './types';

const part = (value: number, unit: string, difference = false): ScorePart => ({ label: '', value, unit, difference, score: 0, kind: 'other' });

describe('Performance Score text', () => {
  it('writes parts in the chosen unit', () => {
    expect(fmtPart(part(17, '°C', true), 'c')).toBe('17 °C');
    expect(fmtPart(part(17, '°C', true), 'f')).toBe('31 °F');
    expect(fmtPart(part(78, '°C'), 'f')).toBe('172 °F');
    expect(fmtPart(part(0.1, '%'), 'c')).toBe('0.1%');
    expect(fmtPart(part(61, '%'), 'c')).toBe('61%');
    expect(fmtPart(part(18, 'ms'), 'c')).toBe('18 ms');
    expect(fmtPart(part(2, ''), 'c')).toBe('2');
    expect(fmtPart(part(1, 'health'), 'c')).toBe('caution');
  });

  it('says how much of the weight it rests on', () => {
    const s = simScore().latest;
    expect(coverageText(s)).toBe('Based on all 9 inputs');
    const fewer = { ...s, coverage: 0.85, inputs: s.inputs.map((i) => (i.id === 'network' || i.id === 'sustainedClocks' ? { ...i, score: null } : i)) };
    expect(coverageText(fewer)).toBe('Based on 7 of 9 inputs (85% of the weight)');
  });

  it('describes the trend over about a month', () => {
    const now = 400 * 86_400;
    const h = [
      { ts: now - 40 * 86_400, score: 80, formula: 1 },
      { ts: now - 30 * 86_400, score: 84, formula: 1 },
      { ts: now, score: 95, formula: 1 },
    ];
    expect(trendText(h, now)).toBe('Up 11 over 30 days');
    expect(trendText(h.slice(-1), now)).toBeNull();
    // A new formula version is not compared with the old one.
    expect(trendText([...h.slice(0, 2), { ts: now, score: 95, formula: 2 }], now)).toBeNull();
    expect(trendPath(h, 100, 50).startsWith('M0.0 10.0')).toBe(true);
  });

  it('previews the worked example of the formula', () => {
    const r = simScore();
    const s = r.latest;
    expect(s.inputs.map((i) => i.id)).toEqual(Object.keys(INPUTS));
    expect(s.inputs.reduce((n, i) => n + i.weight, 0)).toBe(100);
    const avg = s.inputs.reduce((n, i) => n + i.weight * (i.score ?? 0), 0) / 100;
    expect(Math.round(avg)).toBe(s.score);
    expect(r.history).toHaveLength(365);
    expect(simScoreHistory(1000 * 86_400).some((p) => p.score < 85)).toBe(true);
  });
});

describe('how to raise the score (3.0)', () => {
  const tip = (kind: ScoreTip['kind'], value: number, unit: string, target: number | null, points: number, label = 'CPU clock sag over long full load'): ScoreTip => ({
    input: 'storage',
    kind,
    label,
    value,
    unit,
    difference: unit === '°C',
    score: 50,
    target,
    points,
  });

  it('shows the points the core worked out, rounded, and less than one as such', () => {
    expect(tipPoints(4.78)).toBe('+5');
    expect(tipPoints(1.06)).toBe('+1');
    expect(tipPoints(0.2)).toBe('+<1');
  });

  it('says how many GB to free on the system drive, from its largest volume', () => {
    const drives = [
      { system: false, volumes: [{ letter: 'D:', totalMB: 2_000_000, freeMB: 10 }] },
      {
        system: true,
        volumes: [
          { letter: '', totalMB: 500, freeMB: 100 },
          { letter: 'C:', totalMB: 953_000, freeMB: 44_791 },
        ],
      },
    ] as unknown as DriveInfo[];
    // 15 % of 953,000 MB is 142,950 MB; 98,159 MB more than the 44,791 free: 96 GB.
    expect(freeToReach(drives, 15)).toEqual({ letter: 'C:', gb: 96 });
    expect(freeToReach(drives, 4)).toBeNull();
    expect(freeToReach([], 15)).toBeNull();
  });

  it('words each suggestion from its numbers alone', () => {
    const free = tipWords(tip('freeSpace', 4.7, '%', 15, 4.8, 'Free on the system drive'), 'c', { letter: 'C:', gb: 96 });
    expect(free.title).toBe('Free 96 GB on C:');
    expect(free.text).toContain('4.7% free');
    expect(free.text).toContain('15% or more scores full marks');
    expect(free.go?.view).toBe('storage');
    const sag = tipWords(tip('sag', 7.7, '%', 2, 4.9), 'c');
    expect(sag.title).toBe('Keep the CPU’s clock up under long load'.replace('’', "'"));
    expect(sag.text).toContain('drops 7.7%');
    const hot = tipWords(tip('headroom', 4, '°C', 25, 3, 'GPU #0 headroom under load'), 'f');
    // A difference in °F: no 32° offset.
    expect(hot.text).toContain('7 °F below');
    expect(hot.text).toContain('45 °F or more');
    expect(tipWords(tip('driveHealth', 1, 'health', null, 2), 'c').go?.view).toBe('storage');
  });
});
