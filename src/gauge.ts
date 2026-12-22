// The Dashboard's speedometer: utilization on a 270° dial with the current clock shown
// prominently.
//
// The face (track, ticks and labels) never changes between frames, so it is an SVG the browser
// keeps (`FACE`, drawn by GaugePanel); each frame draws only the value arc, pointer and readouts,
// on a canvas over it. The face was a second, hidden canvas until 3.2.1: when the graphics process
// restarts (a driver reset, memory running out), every canvas comes back empty, and that one was
// drawn again only when the window changed size, so the dial stayed without its face.

import { NA, fmt } from './format';

const START = 0.75 * Math.PI; // bottom-left
const SWEEP = 1.5 * Math.PI; // clockwise to bottom-right

/** Canvas height as a fraction of its width; the dial's open bottom needs no square. */
export const GAUGE_ASPECT = 0.86;

/** The dial's centre, radius and thickness for a width of `s`. */
const geometry = (s: number) => ({ cx: s / 2, cy: s / 2, r: s * 0.38, w: s * 0.045 });

/** The dial's face in an SVG 100 wide: paths for the track and the ticks, and the numbers. */
export interface Face {
  viewBox: string;
  /** The track's thickness. */
  width: number;
  track: string;
  minor: string;
  major: string;
  labels: Array<{ x: number; y: number; text: string }>;
}

function face(max: number): Face {
  const { cx, cy, r, w } = geometry(100);
  const n = (v: number) => String(Math.round(v * 1000) / 1000);
  const at = (a: number, d: number) => `${n(cx + Math.cos(a) * d)} ${n(cy + Math.sin(a) * d)}`;
  const inner = r - w * 0.95;
  const ticks = { minor: '', major: '' };
  const labels: Face['labels'] = [];
  for (let i = 0; i <= 50; i++) {
    const a = START + (i / 50) * SWEEP;
    const major = i % 5 === 0;
    ticks[major ? 'major' : 'minor'] += `M${at(a, inner)}L${at(a, inner - w * (major ? 0.75 : 0.35))}`;
    if (i % 10 === 0) {
      const d = r + w * 1.6;
      labels.push({ x: Number(n(cx + Math.cos(a) * d)), y: Number(n(cy + Math.sin(a) * d)), text: String((i / 50) * max) });
    }
  }
  return {
    viewBox: `0 0 100 ${GAUGE_ASPECT * 100}`,
    width: w,
    // The long way round (more than half a circle), clockwise.
    track: `M${at(START, r)}A${n(r)} ${n(r)} 0 1 1 ${at(START + SWEEP, r)}`,
    ...ticks,
    labels,
  };
}

const MAX = 100;
export const FACE = face(MAX);

export interface GaugeOptions {
  label: string;
}

interface Palette {
  text: string;
  muted: string;
  /** Text in the accent (the readable shade). */
  accent: string;
  /** The arc: the accent as picked (1.3). */
  fill: string;
  warn: string;
  hot: string;
  font: string;
}

function readPalette(el: Element): Palette {
  const cs = getComputedStyle(el);
  const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    text: v('--text', '#e6edf3'),
    muted: v('--muted', '#8b98a8'),
    accent: v('--accent', '#4cc9f0'),
    fill: v('--accent-fill', '') || v('--accent', '#4cc9f0'),
    warn: v('--warn', '#f5b942'),
    hot: v('--hot', '#ff5d5d'),
    font: v('--font-num', 'system-ui, sans-serif'),
  };
}

export class Gauge {
  private readonly ctx: CanvasRenderingContext2D;
  private size = 0;
  private dpr = 1;
  private palette: Palette;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly opts: GaugeOptions,
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;
    this.palette = readPalette(canvas);
    this.resize();
  }

  /** Re-reads CSS size, device pixel ratio and theme. */
  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.size = Math.max(1, rect.width);
    this.dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(this.size * this.dpr);
    this.canvas.height = Math.round(Math.max(1, rect.height) * this.dpr);
    this.palette = readPalette(this.canvas);
  }

  /** Renders one frame. `null` values render as unavailable. */
  draw(value: number | null, mhz: number | null): void {
    const ctx = this.ctx;
    const s = this.size;
    const { cx, cy, r, w } = geometry(s);
    const p = this.palette;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const frac = value == null ? 0 : Math.min(Math.max(value / MAX, 0), 1);
    if (value != null && frac > 0.002) {
      const end = START + frac * SWEEP;
      const grad = ctx.createConicGradient(START, cx, cy);
      grad.addColorStop(0, p.fill);
      grad.addColorStop(0.75 * 0.6, p.fill);
      grad.addColorStop(0.75 * 0.85, p.warn);
      grad.addColorStop(0.75, p.hot);
      // Past the sweep the gradient wraps back to START, where the round cap of a small arc
      // sits; return to the accent colour there.
      grad.addColorStop(0.8, p.hot);
      grad.addColorStop(0.9, p.fill);
      grad.addColorStop(1, p.fill);
      ctx.lineCap = 'round';
      ctx.strokeStyle = grad;
      // Soft halo, then the arc itself.
      ctx.globalAlpha = 0.18;
      ctx.lineWidth = w * 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, START, end);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(cx, cy, r, START, end);
      ctx.stroke();

      // Pointer: a blade between the readouts and the tick ring.
      const cos = Math.cos(end);
      const sin = Math.sin(end);
      const tip = r - w * 1.1;
      ctx.lineWidth = Math.max(2, s * 0.012);
      ctx.strokeStyle = p.text;
      ctx.beginPath();
      ctx.moveTo(cx + cos * r * 0.56, cy + sin * r * 0.56);
      ctx.lineTo(cx + cos * tip, cy + sin * tip);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    ctx.fillStyle = p.muted;
    ctx.font = `600 ${Math.round(s * 0.05)}px ${p.font}`;
    ctx.fillText(this.opts.label.toUpperCase(), cx, cy - r * 0.3);

    const text = value == null ? NA : fmt(value);
    const unit = value == null ? '' : '%';
    ctx.font = `600 ${Math.round(s * 0.17)}px ${p.font}`;
    const tw = ctx.measureText(text).width;
    ctx.font = `500 ${Math.round(s * 0.07)}px ${p.font}`;
    const uw = ctx.measureText(unit).width;
    const x0 = cx - (tw + uw) / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = p.text;
    ctx.font = `600 ${Math.round(s * 0.17)}px ${p.font}`;
    ctx.fillText(text, x0, cy + s * 0.06);
    ctx.fillStyle = p.muted;
    ctx.font = `500 ${Math.round(s * 0.07)}px ${p.font}`;
    ctx.fillText(unit, x0 + tw, cy + s * 0.06);

    ctx.textAlign = 'center';
    ctx.fillStyle = mhz == null ? p.muted : p.accent;
    ctx.font = `600 ${Math.round(s * 0.075)}px ${p.font}`;
    ctx.fillText(`${fmt(mhz)} MHz`, cx, cy + r * 0.62);
  }
}
