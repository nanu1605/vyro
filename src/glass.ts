// Liquid glass's refraction (3.0): along a pane's rim, what is behind it bends, as it does at
// the edge of a thick, rounded piece of glass. Each size of pane gets an SVG filter whose
// displacement map pushes the picture outwards near the rim (most at the very edge, fading to
// nothing a bezel's width in), used through `backdrop-filter: url(#…)`. Chromium (WebView2, the
// Windows app) draws such filters behind an element; Safari's engine (the Mac app, iPhones)
// does not, so there the glass is blur alone.
//
// Maps are made once per size and kept (a lens is one size per item, a menu one per menu);
// nothing here runs per frame.

/** Chromium draws SVG filters in `backdrop-filter`. */
export const refracts: boolean =
  typeof navigator !== 'undefined' && /(Chrome|Chromium|Edg)\//.test(navigator.userAgent) && typeof document !== 'undefined';

export interface RefractOptions {
  /** The pane's corner radius, px. */
  radius: number;
  /** How far in from the rim the bending reaches, px. */
  bezel?: number;
  /** How far the picture moves at the very rim, px. */
  strength?: number;
}

/** The share of the full bend at `d` px in from the rim, of a `bezel` px wide rim: a rounded
 * edge bends most at its outside and not at all where it turns flat. */
export function bend(d: number, bezel: number): number {
  if (bezel <= 0 || d >= bezel) return 0;
  const t = 1 - Math.max(0, d) / bezel;
  return t * t;
}

/** How far in from the rim of a `w` × `h` rounded rectangle (radius `r`) the point (x, y) is,
 * and the rim's outward direction there. */
export function rim(x: number, y: number, w: number, h: number, r: number): { d: number; nx: number; ny: number } {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  const cx = Math.min(Math.max(x, rr), w - rr);
  const cy = Math.min(Math.max(y, rr), h - rr);
  const inCorner = (x < rr || x > w - rr) && (y < rr || y > h - rr);
  if (inCorner) {
    const dx = x - cx;
    const dy = y - cy;
    const len = Math.hypot(dx, dy) || 1;
    return { d: rr - len, nx: dx / len, ny: dy / len };
  }
  const sides = [
    { d: x, nx: -1, ny: 0 },
    { d: w - x, nx: 1, ny: 0 },
    { d: y, nx: 0, ny: -1 },
    { d: h - y, nx: 0, ny: 1 },
  ];
  return sides.reduce((a, b) => (b.d < a.d ? b : a));
}

/** The displacement map's pixels, RGBA, row by row: red the push across, green the push down,
 * 128 for none. */
export function displacement(w: number, h: number, radius: number, bezel: number): Uint8ClampedArray<ArrayBuffer> {
  const px = new Uint8ClampedArray(new ArrayBuffer(w * h * 4));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const { d, nx, ny } = rim(x + 0.5, y + 0.5, w, h, radius);
      const a = bend(d, bezel);
      const i = (y * w + x) * 4;
      px[i] = 128 + 127 * nx * a;
      px[i + 1] = 128 + 127 * ny * a;
      px[i + 2] = 128;
      px[i + 3] = 255;
    }
  }
  return px;
}

/** Filters made, by size, oldest first; a few dozen at most. */
const made = new Map<string, string>();
const MAX_FILTERS = 32;
let host: SVGSVGElement | null = null;
const SVG = 'http://www.w3.org/2000/svg';

/** `url(#…)` for a pane `w` × `h`, or `null` where the glass cannot bend (Safari's engine, a
 * pane too small to have a rim). */
export function refraction(w: number, h: number, o: RefractOptions): string | null {
  if (!refracts) return null;
  const W = Math.round(w);
  const H = Math.round(h);
  const bezel = Math.round(o.bezel ?? Math.min(18, H / 3, W / 3));
  if (W < 8 || H < 8 || bezel < 2) return null;
  const strength = o.strength ?? Math.min(24, bezel * 1.4);
  const key = `${W}x${H}r${Math.round(o.radius)}b${bezel}s${Math.round(strength)}`;
  const had = made.get(key);
  if (had) {
    made.delete(key);
    made.set(key, had);
    return `url(#${had})`;
  }
  const href = mapUrl(W, H, o.radius, bezel);
  if (!href) return null;
  if (!host) {
    host = document.createElementNS(SVG, 'svg');
    host.setAttribute('aria-hidden', 'true');
    host.setAttribute('width', '0');
    host.setAttribute('height', '0');
    host.style.position = 'absolute';
    document.body.append(host);
  }
  const id = `lg-${key}`;
  const f = document.createElementNS(SVG, 'filter');
  f.id = id;
  for (const [k, v] of Object.entries({ x: '0', y: '0', width: `${W}`, height: `${H}`, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }))
    f.setAttribute(k, v);
  const img = document.createElementNS(SVG, 'feImage');
  for (const [k, v] of Object.entries({ href, x: '0', y: '0', width: `${W}`, height: `${H}`, preserveAspectRatio: 'none', result: 'map' })) img.setAttribute(k, v);
  const shift = document.createElementNS(SVG, 'feDisplacementMap');
  for (const [k, v] of Object.entries({ in: 'SourceGraphic', in2: 'map', scale: `${strength * 2}`, xChannelSelector: 'R', yChannelSelector: 'G' }))
    shift.setAttribute(k, v);
  f.append(img, shift);
  host.append(f);
  made.set(key, id);
  while (made.size > MAX_FILTERS) {
    const [oldKey, oldId] = made.entries().next().value as [string, string];
    made.delete(oldKey);
    document.getElementById(oldId)?.remove();
  }
  return `url(#${id})`;
}

/** The map as a PNG data address, or `null` where there is no canvas. */
function mapUrl(w: number, h: number, radius: number, bezel: number): string | null {
  try {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.putImageData(new ImageData(displacement(w, h, radius, bezel), w, h), 0, 0);
    return c.toDataURL('image/png');
  } catch {
    return null;
  }
}

/** A Svelte action: the element's `--refract` is its refraction filter, kept to its size, for
 * CSS's `backdrop-filter: var(--refract, ) blur(…)`. */
export function refract(node: HTMLElement, o: RefractOptions): { update(o: RefractOptions): void; destroy(): void } {
  let opts = o;
  let raf = 0;
  const set = () => {
    raf = 0;
    const r = node.getBoundingClientRect();
    const url = refraction(node.offsetWidth || r.width, node.offsetHeight || r.height, opts);
    if (url) node.style.setProperty('--refract', url);
    else node.style.removeProperty('--refract');
  };
  const later = () => {
    if (!raf) raf = requestAnimationFrame(set);
  };
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(later);
  ro?.observe(node);
  later();
  return {
    update(next) {
      opts = next;
      later();
    },
    destroy() {
      ro?.disconnect();
      cancelAnimationFrame(raf);
    },
  };
}
