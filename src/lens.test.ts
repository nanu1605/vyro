import { describe, expect, it } from 'vitest';
import { LensMotion, MAX_STRETCH, squash } from './lens';

/** Runs the lens at 60 frames a second until it rests, noting its shape each frame. */
function run(m: LensMotion, maxSeconds = 3): Array<{ start: number; length: number; cross: number }> {
  const frames = [];
  for (let i = 0; i < maxSeconds * 60; i++) {
    const moving = m.step(1 / 60);
    frames.push(m.shape);
    if (!moving) break;
  }
  return frames;
}

describe('the stretchy lens', () => {
  it('stretches over the way it travels, then settles on the new item', () => {
    // The sidebar: 40 px items, five down.
    const m = new LensMotion();
    m.jump([0, 40]);
    m.set([200, 240]);
    const frames = run(m);
    const longest = Math.max(...frames.map((f) => f.length));
    // It stretches clearly, but stays a lens, not a bar from item to item.
    expect(longest).toBeGreaterThan(70);
    expect(longest).toBeLessThan(150);
    // Thinner across while stretched.
    expect(Math.min(...frames.map((f) => f.cross))).toBeLessThan(0.9);
    // At rest exactly on the item, within half a second or so.
    const last = frames.at(-1)!;
    expect(last).toEqual({ start: 200, length: 40, cross: 1 });
    expect(frames.length).toBeLessThan(50);
  });

  it('never stretches past its most, however far it goes, and leads with the front end', () => {
    // The sidebar: from the top to the bottom, 13 items down.
    const m = new LensMotion();
    m.jump([0, 38]);
    m.set([520, 558]);
    const frames = run(m);
    expect(Math.max(...frames.map((f) => f.length))).toBeCloseTo(38 * MAX_STRETCH, 5);
    // The front end runs ahead of the middle of the way: the cap cuts the tail, not the head.
    const second = frames[2]!;
    expect(second.start + second.length).toBeGreaterThan(100);
    expect(frames.at(-1)).toEqual({ start: 520, length: 38, cross: 1 });
    // Upwards too.
    m.set([0, 38]);
    const up = run(m);
    expect(Math.max(...up.map((f) => f.length))).toBeLessThanOrEqual(38 * MAX_STRETCH + 1e-9);
    expect(up.at(-1)).toEqual({ start: 0, length: 38, cross: 1 });
  });

  it('overshoots only a little', () => {
    const m = new LensMotion();
    m.jump([0, 40]);
    m.set([200, 240]);
    const frames = run(m);
    // The front end passes the target by a few px at most, and the lens never runs backwards
    // past where it started.
    expect(Math.max(...frames.map((f) => f.start + f.length))).toBeLessThan(240 + 12);
    expect(Math.min(...frames.map((f) => f.start))).toBeGreaterThanOrEqual(-0.5);
  });

  it('leads with whichever end faces the way it moves', () => {
    const m = new LensMotion();
    m.jump([200, 240]);
    m.set([0, 40]);
    m.step(1 / 60);
    m.step(1 / 60);
    const s = m.shape;
    // Moving up: the start has moved more than the end.
    expect(200 - s.start).toBeGreaterThan(240 - (s.start + s.length));
  });

  it('turns round mid-way and still lands', () => {
    const m = new LensMotion();
    m.jump([0, 40]);
    m.set([300, 340]);
    for (let i = 0; i < 8; i++) m.step(1 / 60);
    m.set([80, 120]);
    const last = run(m).at(-1)!;
    expect(last).toEqual({ start: 80, length: 40, cross: 1 });
  });

  it('follows a drag and keeps its ends apart', () => {
    const m = new LensMotion();
    m.jump([0, 90]);
    for (let x = 0; x <= 200; x += 10) {
      m.set([x, x + 90]);
      m.step(1 / 60);
      const s = m.shape;
      expect(s.length).toBeGreaterThan(0);
    }
    expect(run(m).at(-1)).toEqual({ start: 200, length: 90, cross: 1 });
  });

  it('takes a long frame (a hidden window) without flying off', () => {
    const m = new LensMotion();
    m.jump([0, 40]);
    m.set([200, 240]);
    m.step(5);
    const s = m.shape;
    expect(s.start).toBeGreaterThanOrEqual(-1);
    expect(s.start + s.length).toBeLessThan(260);
  });

  it('jumps at once, and rests when there is nothing to do', () => {
    const m = new LensMotion();
    m.jump([10, 50]);
    expect(m.step(1 / 60)).toBe(false);
    expect(m.shape).toEqual({ start: 10, length: 40, cross: 1 });
    expect(m.target).toEqual([10, 50]);
  });

  it('thins as it stretches and swells a little when squeezed', () => {
    expect(squash(1)).toBe(1);
    expect(squash(2)).toBeLessThan(0.85);
    expect(squash(10)).toBe(0.78);
    expect(squash(0.8)).toBeGreaterThan(1);
    expect(squash(0.2)).toBe(1.06);
  });
});
