// The stretchy glass lens on the page (3.0): a Svelte action for any row or column of buttons
// with one chosen (a segmented control's aria-pressed, a tab list's aria-selected, a radio
// group's aria-checked). It adds one lens under the chosen button and moves it with lens.ts's
// springs when the choice changes, wherever the change came from (a click, the keyboard, a
// setting changed elsewhere). The lens can be pressed and dragged along the row; let go, it
// lands on the nearest button and chooses it, as a click would.
//
// While it rests nothing runs. While it moves, one transform a frame on its own layer: the
// buttons and the page are not laid out again. Animation off puts it straight on the button;
// reduced motion moves it without the stretch.

import { LensMotion, TRAIL } from './lens';
import { refraction } from './glass';

export interface LensOptions {
  /** The direction the buttons run in. */
  axis?: 'x' | 'y';
  /** The lens's corner radius, px (a pill by default). */
  radius?: number;
  /** Let the lens be dragged along the row. */
  drag?: boolean;
}

const CHOSEN = '[aria-pressed="true"],[aria-selected="true"],[aria-checked="true"]';
const ITEMS = 'button,[role="tab"],[role="radio"]';

type Motion = 'full' | 'reduced' | 'off';

function motionNow(): Motion {
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 'off';
  } catch {
    /* no media queries */
  }
  const m = document.documentElement.dataset.motion;
  return m === 'off' || m === 'reduced' ? m : 'full';
}

/** How large `node` shows against its layout: 1, or a transform's scale around it. The layout's
 * width comes from the computed style, which keeps fractions (offsetWidth rounds them). */
export function shownScale(shown: number, node: HTMLElement): number {
  const css = getComputedStyle(node);
  let width = parseFloat(css.width);
  if (css.boxSizing !== 'border-box')
    for (const side of [css.paddingLeft, css.paddingRight, css.borderLeftWidth, css.borderRightWidth]) width += parseFloat(side) || 0;
  const k = shown / width;
  return Number.isFinite(k) && k > 0 ? k : 1;
}

/** The same spring at both ends: the lens moves without stretching. */
const CALM = { k: TRAIL.k, c: 2 * Math.sqrt(TRAIL.k) };

export function lens(node: HTMLElement, options: LensOptions = {}): { update(o: LensOptions): void; destroy(): void } {
  let o = options;
  const el = document.createElement('span');
  el.className = 'lens';
  el.setAttribute('aria-hidden', 'true');
  node.prepend(el);
  node.classList.add('has-lens');

  let motion = new LensMotion();
  let calm = false;
  let raf = 0;
  let last = 0;
  /** The chosen button's box in the row: along the axis (start, length), across (at, size). */
  let rest = { start: 0, length: 0, at: 0, size: 0 };
  let placed = false;
  let chosen: Element | null = null;

  const along = () => (o.axis ?? 'x') === 'x';

  /** A button's box relative to the row, scrolled content included, in the row's own layout: a
   * window growing open from its tile (Sheet.svelte) shows the row at half its size for a moment,
   * and nothing measures it again once it has grown (3.2: the lens stayed half as big). */
  function box(b: Element): { start: number; length: number; at: number; size: number } {
    const r = b.getBoundingClientRect();
    const n = node.getBoundingClientRect();
    const k = shownScale(n.width, node);
    const x = (r.left - n.left) / k - node.clientLeft + node.scrollLeft;
    const y = (r.top - n.top) / k - node.clientTop + node.scrollTop;
    const w = r.width / k;
    const h = r.height / k;
    return along() ? { start: x, length: w, at: y, size: h } : { start: y, length: h, at: x, size: w };
  }

  function paint(): void {
    const s = motion.shape;
    const k = rest.length ? s.length / rest.length : 1;
    const c = s.cross;
    const across = rest.at + (rest.size * (1 - c)) / 2;
    el.style.transform = along()
      ? `translate(${s.start}px, ${across}px) scale(${k}, ${c})`
      : `translate(${across}px, ${s.start}px) scale(${c}, ${k})`;
  }

  function frame(t: number): void {
    const dt = last ? (t - last) / 1000 : 1 / 60;
    last = t;
    const moving = motion.step(dt);
    paint();
    raf = moving ? requestAnimationFrame(frame) : 0;
    if (!moving) last = 0;
  }

  function run(): void {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  /** Sizes the lens to the chosen button (its resting size; the stretch is a scale). */
  function size(b: { length: number; size: number }): void {
    const w = along() ? b.length : b.size;
    const h = along() ? b.size : b.length;
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;
    const radius = o.radius ?? Math.min(w, h) / 2;
    el.style.borderRadius = `${radius}px`;
    const url = refraction(w, h, { radius, bezel: Math.min(10, Math.min(w, h) / 3), strength: 9 });
    if (url) el.style.setProperty('--refract', url);
    else el.style.removeProperty('--refract');
  }

  /** Follows the choice: animated when it moved to another button, straight there otherwise. */
  function follow(animate: boolean): void {
    const now = node.querySelector(CHOSEN);
    if (!now) {
      el.style.opacity = '0';
      placed = false;
      chosen = null;
      return;
    }
    const b = box(now);
    const m = motionNow();
    const wantCalm = m === 'reduced';
    if (wantCalm !== calm) {
      calm = wantCalm;
      const [s, e] = motion.target;
      motion = calm ? new LensMotion(CALM, CALM) : new LensMotion();
      motion.jump([s, e]);
    }
    const moved = now !== chosen;
    chosen = now;
    el.style.opacity = '';
    if (b.length !== rest.length || b.size !== rest.size) size(b);
    rest = b;
    if (!placed || !animate || !moved || m === 'off' || dragging) {
      if (!dragging) {
        motion.jump([b.start, b.start + b.length]);
        paint();
      }
      placed = true;
      return;
    }
    motion.set([b.start, b.start + b.length]);
    run();
  }

  // --- Dragging. ---
  let pressed: { id: number; from: number; on: Element } | null = null;
  let dragging = false;
  const pos = (e: PointerEvent) => {
    const n = node.getBoundingClientRect();
    return along() ? e.clientX - n.left + node.scrollLeft : e.clientY - n.top + node.scrollTop;
  };
  function down(e: PointerEvent): void {
    if (o.drag === false || e.button !== 0 || !chosen) return;
    const on = (e.target as Element | null)?.closest(ITEMS);
    if (!on || on !== chosen) return;
    pressed = { id: e.pointerId, from: pos(e), on };
  }
  function move(e: PointerEvent): void {
    if (!pressed || e.pointerId !== pressed.id) return;
    const p = pos(e);
    if (!dragging) {
      if (Math.abs(p - pressed.from) < 5) return;
      dragging = true;
      node.setPointerCapture(e.pointerId);
      node.classList.add('lens-dragging');
    }
    const max = (along() ? node.scrollWidth : node.scrollHeight) - rest.length;
    const start = Math.min(Math.max(p - rest.length / 2, 0), Math.max(0, max));
    motion.set([start, start + rest.length]);
    run();
  }
  function up(e: PointerEvent): void {
    if (!pressed || e.pointerId !== pressed.id) return;
    const was = dragging;
    pressed = null;
    dragging = false;
    node.classList.remove('lens-dragging');
    if (!was) return;
    // Lands on the nearest button and chooses it; the click the release makes on the button it
    // began on is not passed on.
    const p = pos(e);
    const items = [...node.querySelectorAll(ITEMS)].filter((b) => !(b as HTMLButtonElement).disabled);
    let best: Element | null = null;
    let dist = Infinity;
    for (const b of items) {
      const x = box(b);
      const d = Math.abs(x.start + x.length / 2 - p);
      if (d < dist) {
        dist = d;
        best = b;
      }
    }
    const swallow = (c: Event) => {
      c.stopPropagation();
      c.preventDefault();
    };
    node.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => {
      node.removeEventListener('click', swallow, { capture: true });
      if (best && best !== chosen) {
        (best as HTMLElement).click();
        (best as HTMLElement).focus?.();
      } else follow(true);
    }, 0);
  }

  node.addEventListener('pointerdown', down);
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerup', up);
  node.addEventListener('pointercancel', up);

  const mo = new MutationObserver(() => follow(true));
  mo.observe(node, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-selected', 'aria-checked'] });
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => follow(false));
  ro?.observe(node);
  for (const b of node.querySelectorAll(ITEMS)) ro?.observe(b);
  follow(false);

  return {
    update(next) {
      o = next;
      follow(false);
    },
    destroy() {
      mo.disconnect();
      ro?.disconnect();
      cancelAnimationFrame(raf);
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', up);
      node.classList.remove('has-lens', 'lens-dragging');
      el.remove();
    },
  };
}
