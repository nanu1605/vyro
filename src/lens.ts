// The stretchy glass lens (3.0; the owner, 2026-12-20: "The smooth and stretchy glass-like
// structure should be there, just like it is on iPhone when we switch the sections"). The lens
// is a segment along one axis, its two ends on springs of their own. When the selection moves,
// the end in front springs fast and the end behind follows on a softer spring, so the lens
// stretches over the way it travels, pulls in at the far end and settles with a small overshoot.
// Across the axis it thins as it stretches and swells a little as it pulls in, as a drop does.
//
// Pure maths: lens-action.ts puts it on the page, one transform a frame while it moves and
// nothing while it rests.

export interface Spring {
  /** Stiffness and damping, per second squared and per second. */
  k: number;
  c: number;
}

/** The end in front: quick, a little under-damped (about 4% past the target). */
export const LEAD: Spring = { k: 620, c: 2 * Math.sqrt(620) * 0.68 };
/** The end behind: slower and close to critically damped, so the lens stretches. */
export const TRAIL: Spring = { k: 230, c: 2 * Math.sqrt(230) * 0.86 };

/** The most the lens stretches, as times its resting length: over a long way the end behind
 * falls further back, but the lens shows only this much of the way behind the end in front. */
export const MAX_STRETCH = 2.4;
/** Close enough to the target, in px and px per second, to stop. */
const REST_X = 0.25;
const REST_V = 6;
/** The longest step taken at once, in seconds: frames longer than this are split. */
const MAX_DT = 1 / 240;
/** A frame longer than this (a tab in the background) is taken as this much. */
const LONGEST_FRAME = 1 / 20;

interface End {
  x: number;
  v: number;
}

export class LensMotion {
  private a: End = { x: 0, v: 0 };
  private b: End = { x: 0, v: 0 };
  private to: [number, number] = [0, 0];
  /** The end at `b` (the far one along the axis) leads: the lens is moving forwards. */
  private bLeads = true;

  constructor(
    private lead: Spring = LEAD,
    private trail: Spring = TRAIL,
  ) {}

  /** Puts the lens at `to` at once (first paint, reduced motion, a resize). */
  jump(to: [number, number]): void {
    this.to = [to[0], to[1]];
    this.a = { x: to[0], v: 0 };
    this.b = { x: to[1], v: 0 };
  }

  /** Sends the lens towards `to`, the start and end along the axis. */
  set(to: [number, number]): void {
    const move = to[0] + to[1] - (this.a.x + this.b.x);
    // Only a real move picks the leading end: a lens dragged back and forth by a pixel keeps it.
    if (Math.abs(move) > 0.5) this.bLeads = move > 0;
    this.to = [to[0], to[1]];
  }

  /** Moves on by `dt` seconds. True while still moving. */
  step(dt: number): boolean {
    let left = Math.min(Math.max(dt, 0), LONGEST_FRAME);
    while (left > 1e-9) {
      const h = Math.min(left, MAX_DT);
      pull(this.a, this.to[0], this.bLeads ? this.trail : this.lead, h);
      pull(this.b, this.to[1], this.bLeads ? this.lead : this.trail, h);
      left -= h;
    }
    const still = (e: End, x: number) => Math.abs(e.x - x) < REST_X && Math.abs(e.v) < REST_V;
    if (still(this.a, this.to[0]) && still(this.b, this.to[1])) {
      this.jump(this.to);
      return false;
    }
    return true;
  }

  /** Where the lens is: its start, its length along the axis, and how thick it is across the
   * axis as a share of its resting thickness. The ends never cross, and it is never longer than
   * [`MAX_STRETCH`] times its resting length, measured back from the end in front. */
  get shape(): { start: number; length: number; cross: number } {
    let start = Math.min(this.a.x, this.b.x);
    let length = Math.max(1, Math.abs(this.b.x - this.a.x));
    const rest = Math.max(1, this.to[1] - this.to[0]);
    const most = rest * MAX_STRETCH;
    if (length > most) {
      if (this.bLeads) start = Math.max(this.a.x, this.b.x) - most;
      length = most;
    }
    return { start, length, cross: squash(length / rest) };
  }

  /** Where it is heading. */
  get target(): [number, number] {
    return [this.to[0], this.to[1]];
  }
}

/** Semi-implicit Euler: steady for these stiffnesses at 240 steps a second. */
function pull(e: End, to: number, s: Spring, h: number): void {
  const acc = -s.k * (e.x - to) - s.c * e.v;
  e.v += acc * h;
  e.x += e.v * h;
}

/** How thick the lens is across the axis when `stretch` times its resting length: thinner as
 * it stretches, a little thicker when squeezed, within limits that keep it a lens. */
export function squash(stretch: number): number {
  return Math.min(1.06, Math.max(0.78, stretch ** -0.3));
}
