// The website's screenshots (3.0): the app's browser preview with its constructed example PC
// (scripts/site-shots.mjs), bundled as bytes and kept a year by whoever fetches them. Each
// address carries a short hash of its bytes, so a new picture comes under a new address.

import appearance from './shots/appearance.webp';
import dashboard from './shots/dashboard.webp';
import gaming from './shots/gaming.webp';
import health from './shots/health.webp';
import insights from './shots/insights.webp';
import windows from './shots/windows.webp';

export interface Shot {
  bytes: ArrayBuffer;
  alt: string;
}

export const SHOTS = {
  dashboard: { bytes: dashboard, alt: 'The Dashboard: CPU and GPU speedometers and live readings, over a video behind the window' },
  insights: { bytes: insights, alt: 'Insights: the Performance Score in a ring, with how to raise it' },
  gaming: { bytes: gaming, alt: 'Gaming: a card per game with its frame rates, and the recent sessions' },
  windows: { bytes: windows, alt: 'System: the power mode, plan, screen and sleep times, and startup apps' },
  health: { bytes: health, alt: 'Health: why the PC restarted, in plain words, and the graphics driver' },
  appearance: { bytes: appearance, alt: 'Settings, Appearance: themes, the colour circle and the glass' },
} as const satisfies Record<string, Shot>;

export type ShotName = keyof typeof SHOTS;

/** FNV-1a over the bytes, as 8 hex digits. */
export function hash(b: ArrayBuffer): string {
  let h = 0x811c9dc5;
  for (const x of new Uint8Array(b)) {
    h ^= x;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

const HASHES = Object.fromEntries(Object.entries(SHOTS).map(([k, s]) => [k, hash(s.bytes)])) as Record<ShotName, string>;

/** Where a screenshot is served. */
export function shotUrl(name: ShotName): string {
  return `/shots/${name}-${HASHES[name]}.webp`;
}

/** The screenshot an address names, if it is one (its hash as now). */
export function shotAt(path: string): Shot | null {
  const m = /^\/shots\/([a-z]+)-([0-9a-f]{8})\.webp$/.exec(path);
  if (!m || !(m[1]! in SHOTS)) return null;
  const name = m[1] as ShotName;
  return HASHES[name] === m[2] ? SHOTS[name] : null;
}
