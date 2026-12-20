// Themes and accents (P25). Each theme is a set of CSS variables put on the page root, so every
// view and canvas reads the same tokens; OK / warning / problem keep their meaning in every
// theme and only change shade to keep contrast (themes.test.ts checks WCAG AA for each pair).
//
// 3.0: two themes, Dark and Light, and Auto, which follows the system's dark or light. The glass
// is always on (only the system's own "less transparency" makes surfaces solid). Behind a
// see-through window it is frosted (Windows' Acrylic) or clear, with the page's own colour at
// 100 minus the background transparency the owner sets.

import { contrast, isHex, readableOn, toLch, fromLch, over, parseColor } from './color';
import type { SensorSnapshot } from './types';

export type ThemeId = 'dark' | 'light';
/** A theme as chosen: Auto follows the system's dark or light. */
export type ThemeChoice = ThemeId | 'auto';
/** The glass behind a see-through window: Windows' Acrylic, or nothing (the apps behind sharp). */
export type GlassKind = 'frosted' | 'clear';
/** Where the accent comes from: the colour picked, the system's accent colour, or the window
 * behind Clokrix. The picked colour stays the fallback of the other two. */
export type AccentFrom = 'pick' | 'windows' | 'behind';
/** How see-through the window's background is, in %: at most, and by default (the apps behind
 * show as moving colour, and text stays readable). The same as src-tauri/src/look.rs. */
export const TRANSPARENCY_MAX = 80;
export const TRANSPARENCY_DEFAULT = 50;
/** `theme`: the theme's own accent. */
export type AccentId = 'theme' | 'cyan' | 'blue' | 'violet' | 'magenta' | 'green';
/** Any colour (1.3), as `#rrggbb`: fills show it as picked, text a shade that stays readable. */
export type CustomAccent = `#${string}`;
export type AccentChoice = AccentId | CustomAccent;
/** Which tab the window opens on, at launch and when opened from the tray. */
export type OpenOn = 'dashboard' | 'last';
/** The page's state, shown by the header rail and the background wash. */
export type UiState = 'idle' | 'gaming' | 'warning' | 'critical';

export interface Palette {
  bg: string;
  /** Opaque surfaces: dialogs, toasts, sticky table heads, inner boxes. */
  panel: string;
  panelEdge: string;
  /** Card surfaces (`.panel`), top and body; translucent on Glass. */
  card: string;
  cardTop: string;
  line: string;
  text: string;
  muted: string;
  ok: string;
  warn: string;
  hot: string;
  gaugeTrack: string;
  gaugeTick: string;
  /** History series 3–6 (1 and 2 are the accents). */
  series: [string, string, string, string];
  /** The background wash, top left and top right; `transparent` for none. */
  glow: [string, string];
  radius: string;
  shadow: string;
  /** The glass (2.5; always on from 3.0). */
  glass: Glass;
}

/** The glass (2.5): see-through surfaces over a colourful wash, in `rgb(r g b / a%)`. Only
 * layers that float over content (dialogs, menus, toasts, the top bar) blur what is under them;
 * cards sit on the soft wash, where a blur would look the same and cost frames. */
export interface Glass {
  /** The wash: top left, top right and lower middle; `transparent` for none. */
  aurora: [string, string, string];
  /** Cards (`.panel`), body and top. */
  card: string;
  cardTop: string;
  /** The sidebar, which nothing passes under. */
  bar: string;
  /** Layers over content, blurred: dialogs, Ctrl K, menus, toasts, the top bar. */
  float: string;
  /** Muted text and the problem colour a shade lighter (darker on a light theme) where the wash
   * is brighter than the theme's own page; the theme's own when absent. */
  muted?: string;
  hot?: string;
}

export interface Theme {
  id: ThemeId;
  name: string;
  description: string;
  light: boolean;
  palette: Palette;
  /** The theme's own accent: main (CPU, links, focus) and second (GPU). */
  accent: [string, string];
}

export interface Accent {
  id: Exclude<AccentId, 'theme'>;
  name: string;
  dark: [string, string];
  light: [string, string];
}

/** Dark (from 2.x's Midnight): a deep blue instrument panel under the glass. */
const DARK: Palette = {
  bg: '#0a0d12',
  panel: '#10161e',
  panelEdge: '#1a2330',
  card: '#10161e',
  cardTop: '#1a2330',
  line: '#243040',
  text: '#e6edf3',
  muted: '#8593a5',
  ok: '#57d68d',
  warn: '#f5b942',
  hot: '#ff5d5d',
  gaugeTrack: '#18212c',
  gaugeTick: '#334155',
  series: ['#c792ea', '#ffb86b', '#ff79c6', '#f1fa8c'],
  glow: ['#122033', '#0f2419'],
  radius: '14px',
  shadow: '0 8px 24px rgb(0 0 0 / 45%)',
  glass: {
    aurora: ['#18355f', '#10402d', '#38256e'],
    card: 'rgb(14 20 28 / 60%)',
    cardTop: 'rgb(20 28 42 / 62%)',
    bar: 'rgb(14 20 28 / 66%)',
    float: 'rgb(14 20 28 / 80%)',
    muted: '#a1aec0',
    hot: '#ff7f7f',
  },
};

/** Light (from 2.x's Daylight), for bright rooms. */
const LIGHT: Palette = {
  bg: '#eef1f5',
  panel: '#ffffff',
  panelEdge: '#e8edf3',
  card: '#ffffff',
  cardTop: '#f4f7fa',
  line: '#d0d7e0',
  text: '#17202b',
  muted: '#535f70',
  ok: '#15722f',
  warn: '#8a5a00',
  hot: '#c4232f',
  gaugeTrack: '#e2e8f0',
  gaugeTick: '#b4bfcc',
  series: ['#8250df', '#bc4c00', '#bf3989', '#6f6300'],
  glow: ['#dbe7f7', '#dff1e5'],
  radius: '14px',
  shadow: '0 8px 24px rgb(23 32 43 / 18%)',
  // White frosted glass.
  glass: {
    aurora: ['#d4e4fa', '#d6f0e0', '#e8def8'],
    card: 'rgb(255 255 255 / 66%)',
    cardTop: 'rgb(255 255 255 / 74%)',
    bar: 'rgb(255 255 255 / 55%)',
    float: 'rgb(250 251 253 / 88%)',
    muted: '#4a5566',
    hot: '#b81f2b',
  },
};

/** 3.0's two themes. Auto picks one of them by the system's dark or light ([`resolveTheme`]). */
export const THEMES: readonly Theme[] = [
  {
    id: 'dark',
    name: 'Dark',
    description: 'Deep blue glass.',
    light: false,
    palette: DARK,
    accent: ['#4cc9f0', '#7ee787'],
  },
  {
    id: 'light',
    name: 'Light',
    description: 'White frosted glass, for bright rooms.',
    light: true,
    palette: LIGHT,
    accent: ['#0b62c4', '#15722f'],
  },
];

/** The choices Appearance offers, Auto last. */
export const THEME_CHOICES: ReadonlyArray<{ id: ThemeChoice; name: string; description: string }> = [
  { id: 'dark', name: 'Dark', description: 'Deep blue glass.' },
  { id: 'light', name: 'Light', description: 'White frosted glass, for bright rooms.' },
  { id: 'auto', name: 'Auto', description: 'Dark or Light, as Windows is set.' },
];

export const ACCENTS: readonly Accent[] = [
  { id: 'cyan', name: 'Cyan', dark: ['#4cc9f0', '#7ee787'], light: ['#0a6c8c', '#15722f'] },
  { id: 'blue', name: 'Blue', dark: ['#6cb6ff', '#7ee787'], light: ['#0b5fbf', '#15722f'] },
  { id: 'violet', name: 'Violet', dark: ['#b392f0', '#4cc9f0'], light: ['#6f42c1', '#0a6c8c'] },
  { id: 'magenta', name: 'Magenta', dark: ['#f47fd8', '#4cc9f0'], light: ['#a5248f', '#0a6c8c'] },
  { id: 'green', name: 'Green', dark: ['#7ee787', '#4cc9f0'], light: ['#15722f', '#0b5fbf'] },
];

export const DEFAULT_THEME: ThemeChoice = 'dark';
export const DEFAULT_ACCENT: AccentId = 'theme';

/** A theme choice as saved, 2.x's names included: Daylight is Light, every other theme of
 * before (Midnight, AMOLED, Cyber, Glass, Minimal) and anything unknown is Dark. The same as
 * src-tauri/src/look.rs. */
export function themeChoice(raw: unknown): ThemeChoice {
  if (raw === 'auto') return 'auto';
  return raw === 'light' || raw === 'daylight' ? 'light' : 'dark';
}

/** The system is in dark mode (dark when it cannot say). */
export function systemDark(): boolean {
  try {
    return !matchMedia('(prefers-color-scheme: light)').matches;
  } catch {
    return true;
  }
}

/** Dark or Light: Auto as the system is now (`dark`). */
export function resolveTheme(choice: unknown, dark = systemDark()): ThemeId {
  const c = themeChoice(choice);
  return c === 'auto' ? (dark ? 'dark' : 'light') : c;
}

/** The theme for a choice (Auto resolved, older names read as the nearest). */
export const theme = (id: unknown): Theme => THEMES.find((t) => t.id === resolveTheme(id)) ?? THEMES[0]!;

/** A background transparency as saved: 0 to [`TRANSPARENCY_MAX`], else the default. */
export function transparencyOf(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(TRANSPARENCY_MAX, Math.round(v)) : TRANSPARENCY_DEFAULT;
}

/** `#rrggbb` at `pct` % opacity, as `rgb(r g b / pct%)`. */
export const alpha = (hex: string, pct: number): string => `rgb(${parseColor(hex).slice(0, 3).join(' ')} / ${pct}%)`;

/** Every surface text sits on in a theme, made opaque (cards over the bare page and both
 * washes). With `glass`, the glass's surfaces too, for both kinds of glass at both ends of the
 * transparency range ([`glassSurfaces`]), so a colour readable on them stays readable however
 * the slider is set. */
export function textSurfaces(t: Theme, glass = false): Array<[string, string]> {
  const p = t.palette;
  const under = [p.bg, ...p.glow.filter((g) => g !== 'transparent')];
  return [
    ['bg', p.bg],
    ['panel', p.panel],
    ['panel-edge', p.panelEdge],
    ...under.flatMap((u, i): Array<[string, string]> => [
      [`card/${i}`, over(p.card, u)],
      [`card-top/${i}`, over(p.cardTop, u)],
    ]),
    ...(glass ? allGlass(t) : []),
  ];
}

/** The glass's surfaces for both kinds at both ends of the slider, once per theme. Each
 * surface's colour moves straight towards white or black as the slider moves, so its contrast
 * with a colour is least at one end or the other: the ends cover every setting between. */
function allGlass(t: Theme): Array<[string, string]> {
  let out = allOf.get(t);
  if (!out) {
    out = (['frosted', 'clear'] as const).flatMap((k) =>
      [0, TRANSPARENCY_MAX].flatMap((tr) => glassSurfaces(t, k, tr).map(([w, c]): [string, string] => [`${k}/${tr}/${w}`, c])),
    );
    allOf.set(t, out);
  }
  return out;
}
const allOf = new WeakMap<Theme, Array<[string, string]>>();

/** The pane's edge and the light it catches (2.5): a faint line all round, a lit rim along the
 * top and a dimmer one down the left, and a sheen fading down from the top. */
export function glassEdge(t: Theme): { line: string; rim: string; rimLow: string; sheen: string } {
  return t.light
    ? { line: 'rgb(23 32 43 / 11%)', rim: 'rgb(255 255 255 / 95%)', rimLow: 'rgb(255 255 255 / 55%)', sheen: 'rgb(255 255 255 / 55%)' }
    : { line: 'rgb(255 255 255 / 9%)', rim: 'rgb(255 255 255 / 20%)', rimLow: 'rgb(255 255 255 / 7%)', sheen: 'rgb(255 255 255 / 3%)' };
}

/** What the see-through window's base lies on: Windows' Acrylic over a black and over a white
 * wallpaper. WinUI's own Acrylic keeps 96 % (dark) or 85 % (light) of its tint's luminosity
 * over the wallpaper; this takes 85 % for both, so the contrast tests keep a margin. */
export function acrylicUnder(t: Theme): string[] {
  const tint = t.light ? 'rgb(252 252 252 / 85%)' : 'rgb(44 44 44 / 85%)';
  return ['#000000', '#ffffff'].map((w) => over(tint, w));
}

type Tints = { card: string; cardTop: string; bar: string; float: string; plate: string };

/** The tints the glass's surfaces take. Frosted: the theme's own. Clear (3.0), where anything
 * from black to white can be right behind: each made just opaque enough that every colour text
 * takes on it (text, muted, OK, warning, problem and every named accent) keeps AA contrast over
 * pure black and pure white. `plate` sits behind text placed on the bare page, where the page
 * is too see-through at this transparency to carry it ([`pageCarriesText`]); else it is
 * transparent. */
export function glassTints(t: Theme, kind: GlassKind, transparency = TRANSPARENCY_DEFAULT): Tints {
  const g = t.palette.glass;
  let clear = clearOf.get(t);
  if (!clear) {
    clear = { card: floored(t, g.card, false), cardTop: floored(t, g.cardTop, true), bar: floored(t, g.bar, false), float: floored(t, g.float, true) };
    clearOf.set(t, clear);
  }
  const plate = pageCarriesText(t, kind, transparency) ? 'transparent' : clear.card;
  return kind === 'frosted' ? { card: g.card, cardTop: g.cardTop, bar: g.bar, float: g.float, plate } : { ...clear, plate };
}
const clearOf = new WeakMap<Theme, Omit<Tints, 'plate'>>();

/** Every colour text takes in `t`. */
function textColours(t: Theme): string[] {
  const p = t.palette;
  return [p.text, p.glass.muted ?? p.muted, p.ok, p.warn, p.glass.hot ?? p.hot, ...t.accent, ...ACCENTS.flatMap((x) => (t.light ? x.light : x.dark))];
}

/** What can be right behind a see-through window: Acrylic over black and over white (Frosted),
 * or black and white themselves (Clear). */
const behindOf = (t: Theme, kind: GlassKind): string[] => (kind === 'frosted' ? acrylicUnder(t) : ['#000000', '#ffffff']);

/** The see-through page's own colour at this transparency keeps every colour text takes in AA
 * contrast over whatever can be behind it. Where it does not, text on the bare page sits on a
 * plate. */
export function pageCarriesText(t: Theme, kind: GlassKind, transparency: number): boolean {
  const base = alpha(t.palette.bg, 100 - transparencyOf(transparency));
  const fgs = textColours(t);
  return behindOf(t, kind).every((u) => fgs.every((f) => contrast(f, over(base, u)) >= 4.5));
}

/** `tint` made just opaque enough (in whole %) for every colour text takes in `t` to keep AA
 * contrast with a little margin over pure black and pure white, under the glass's sheen when
 * `sheen`. */
function floored(t: Theme, tint: string, sheen: boolean): string {
  const [r, g, b, a] = parseColor(tint);
  const fgs = textColours(t);
  const edge = glassEdge(t).sheen;
  for (let pct = Math.round(a * 100); pct < 100; pct++) {
    const c = `rgb(${r} ${g} ${b} / ${pct}%)`;
    const ok = ['#000000', '#ffffff'].every((u) => {
      const surface = sheen ? over(edge, over(c, u)) : over(c, u);
      return fgs.every((f) => contrast(f, surface) >= 4.6);
    });
    if (ok) return c;
  }
  return `rgb(${r} ${g} ${b})`;
}

/** The glass's surfaces (2.5) for a kind and a transparency, made opaque: the page (its base,
 * the wash's colours and, when the window is see-through, the base over Acrylic or, under
 * Clear, over black and over white), cards, the sidebar over each, and a floating layer over
 * the haze a blur makes of what is under it. Where the see-through page is too thin to carry
 * text, text on it sits on a plate. */
export function glassSurfaces(t: Theme, kind: GlassKind = 'frosted', transparency = TRANSPARENCY_DEFAULT): Array<[string, string]> {
  const key = `${kind}/${transparencyOf(transparency)}`;
  let byKey = glassOf.get(t);
  if (!byKey) glassOf.set(t, (byKey = new Map()));
  let out = byKey.get(key);
  if (!out) byKey.set(key, (out = glassOn(t, kind, transparencyOf(transparency))));
  return out;
}

const glassOf = new WeakMap<Theme, Map<string, Array<[string, string]>>>();

function glassOn(t: Theme, kind: GlassKind, transparency: number): Array<[string, string]> {
  const p = t.palette;
  const g = p.glass;
  const tint = glassTints(t, kind, transparency);
  const base = alpha(p.bg, 100 - transparency);
  const carries = pageCarriesText(t, kind, transparency);
  // The window opaque (Windows 10, or before Clokrix knows): its own colour and the wash.
  const opaque = [p.bg, ...g.aurora.filter((a) => a !== 'transparent')];
  // See-through: the base over Acrylic, or over whatever is behind under Clear.
  const behind = behindOf(t, kind).map((u) => over(base, u));
  // A card's top carries the sheen, as does a floating layer's.
  const { sheen } = glassEdge(t);
  const layers = (u: string, i: number | string): Array<[string, string]> => [
    [`glass-card/${i}`, over(tint.card, u)],
    [`glass-card-top/${i}`, over(sheen, over(tint.cardTop, u))],
    [`glass-bar/${i}`, over(tint.bar, u)],
  ];
  const out: Array<[string, string]> = [
    ...opaque.flatMap((u, i): Array<[string, string]> => [[`glass-page/${i}`, u], ...layers(u, i)]),
    ...behind.flatMap((u, j): Array<[string, string]> => {
      const i = `behind-${j}`;
      const page: [string, string] = carries ? [`glass-page/${i}`, u] : [`glass-plate/${i}`, over(tint.plate, u)];
      return [page, ...layers(u, i)];
    }),
  ];
  // A blurred layer shows a haze of what is under it: the surface nearest the text's own
  // lightness, with a fifth of text blurred into it, and under a dialog the dim as well. Under
  // Clear, what is under it can be anything: black and white.
  const near = out.map(([, c]) => c).sort((a, b) => contrast(b, p.text) - contrast(a, p.text)).at(-1)!;
  const haze = over(alpha(p.text, 20), near);
  const float = (under: string) => over(sheen, over(tint.float, under));
  out.push(['glass-float', float(haze)], ['glass-float/dimmed', float(over('rgb(0 0 0 / 55%)', haze))]);
  if (kind === 'clear') out.push(['glass-float/black', float('#000000')], ['glass-float/white', float('#ffffff')]);
  return out;
}

/** OKLCH hues that read as a warning (reds, oranges, ambers): a custom GPU colour avoids them,
 * and the picker says when the main colour is among them. */
export const nearWarning = (hex: string): boolean => {
  const { c, h } = toLch(hex);
  return c > 0.05 && (h < 100 || h > 345);
};

/** A custom accent on a theme: the colours as picked (fills) and the shades text takes. The GPU
 * colour is the main one turned round the hue circle (away from warning hues); a grey keeps
 * the theme's own second colour. */
export function customPair(t: Theme, hex: string, glass = false): { fill: [string, string]; text: [string, string] } {
  // Asked for again and again with the same colours (each theme's swatch in Settings, every
  // look applied, an accent following the window behind): worked out once each.
  const key = `${t.id}|${hex.toLowerCase()}|${glass ? 1 : 0}`;
  const had = pairs.get(key);
  if (had) return had;
  if (pairs.size >= 512) pairs.clear();
  const made = workPair(t, hex, glass);
  pairs.set(key, made);
  return made;
}
const pairs = new Map<string, { fill: [string, string]; text: [string, string] }>();

function workPair(t: Theme, hex: string, glass: boolean): { fill: [string, string]; text: [string, string] } {
  const x = toLch(hex);
  let second = t.accent[1];
  if (x.c >= 0.03) {
    const hue = [-75, 75, 150, -150].map((d) => (x.h + d + 360) % 360).find((h) => !(h < 100 || h > 345));
    second = fromLch({ ...x, h: hue ?? (x.h + 180) % 360 });
  }
  const on = textSurfaces(t, glass).map(([, c]) => c);
  return { fill: [hex, second], text: [readableOn(hex, on), readableOn(second, on)] };
}

/** The accent pair (main, second) for a theme and accent choice, as text takes it; with
 * `glass`, readable on the glass's surfaces too. */
export function accentPair(t: Theme, accent: string, glass = false): [string, string] {
  if (isHex(accent)) return customPair(t, accent, glass).text;
  const a = ACCENTS.find((x) => x.id === accent);
  return a ? (t.light ? a.light : a.dark) : t.accent;
}

/** The accent pair as fills show it: the colour picked for a custom accent, else the same as
 * [`accentPair`]. */
export function accentFills(t: Theme, accent: string, glass = false): [string, string] {
  return isHex(accent) ? customPair(t, accent, glass).fill : accentPair(t, accent, glass);
}

/** The CSS variables for a theme and accent; with `glass` (on unless the system asks for less
 * transparency), the glass's kind and the background transparency too. The `--glass-*` ones
 * are there either way and only used while the glass is on. */
export function tokens(
  themeId: unknown,
  accent: string,
  glass = false,
  kind: GlassKind = 'frosted',
  transparency = TRANSPARENCY_DEFAULT,
): Record<string, string> {
  const t = theme(themeId);
  const p = t.palette;
  const g = p.glass;
  const tint = glassTints(t, kind, transparency);
  const [main, second] = accentPair(t, accent, glass);
  const [mainFill, secondFill] = accentFills(t, accent, glass);
  const edge = glassEdge(t);
  return {
    '--bg': p.bg,
    '--panel': p.panel,
    '--panel-edge': p.panelEdge,
    '--card': p.card,
    '--card-top': p.cardTop,
    '--line': p.line,
    '--text': p.text,
    '--muted': glass ? (g.muted ?? p.muted) : p.muted,
    '--accent-cpu': main,
    '--accent-gpu': second,
    // Gauges, graphs and the 3-D view: a custom accent exactly as picked (1.3).
    '--accent-cpu-fill': mainFill,
    '--accent-gpu-fill': secondFill,
    '--ok': p.ok,
    '--warn': p.warn,
    '--hot': glass ? (g.hot ?? p.hot) : p.hot,
    '--series-3': p.series[0],
    '--series-4': p.series[1],
    '--series-5': p.series[2],
    '--series-6': p.series[3],
    '--gauge-track': p.gaugeTrack,
    '--gauge-tick': p.gaugeTick,
    '--glow-1': p.glow[0],
    '--glow-2': p.glow[1],
    '--radius': p.radius,
    '--shadow': p.shadow,
    // The cards' drop (P28): soft on a light page, deep on a dark one.
    '--shadow-color': t.light ? 'rgb(23 32 43 / 14%)' : 'rgb(0 0 0 / 70%)',
    // The logo's main strokes (2.2): its own white, or the light logo's near-black (brand.ts's
    // INK_DARK and INK_LIGHT, written here so the pages that only show the logo skip brand.ts).
    '--logo-ink': t.light ? '#15151F' : '#FFFFFF',
    // The glass (2.5), used under `:root[data-glass='on']` (glass.css).
    '--glass-aurora-1': g.aurora[0],
    '--glass-aurora-2': g.aurora[1],
    '--glass-aurora-3': g.aurora[2],
    '--glass-card': tint.card,
    '--glass-card-top': tint.cardTop,
    '--glass-bar': tint.bar,
    '--glass-float': tint.float,
    '--glass-plate': tint.plate,
    // The page's own colour under a see-through window: 100 minus the transparency (3.0).
    '--glass-base': alpha(p.bg, 100 - transparencyOf(transparency)),
    '--glass-line': edge.line,
    '--glass-rim': edge.rim,
    '--glass-rim-low': edge.rimLow,
    '--glass-sheen': edge.sheen,
  };
}

const LOOK_KEY = 'clokrix.look';

export interface Look {
  /** As chosen; older names read as the nearest ([`themeChoice`]). */
  theme: ThemeChoice;
  /** The colour picked; also the fallback while `accentFrom` is the system or the window behind. */
  accent: AccentChoice;
  openOn: OpenOn;
  accentFrom?: AccentFrom;
  glassKind?: GlassKind;
  backgroundTransparency?: number;
  /** A colour shown in place of the picked accent: the system's, or the window behind's. Not
   * remembered. */
  live?: string | null;
  /** The glass; off only while the system asks for less transparency (Windows' Transparency
   * effects off). Not remembered. */
  glass?: boolean;
}

/** The look last applied, kept in the page's storage so the first paint already has it (the
 * settings file stays the source and corrects it once loaded). */
export function savedLook(): Required<Omit<Look, 'live' | 'glass'>> {
  const fallback = {
    theme: DEFAULT_THEME,
    accent: DEFAULT_ACCENT as AccentChoice,
    openOn: 'dashboard' as OpenOn,
    accentFrom: 'pick' as AccentFrom,
    glassKind: 'frosted' as GlassKind,
    backgroundTransparency: TRANSPARENCY_DEFAULT,
  };
  try {
    const v = JSON.parse(localStorage.getItem(LOOK_KEY) ?? 'null') as Partial<Look> | null;
    if (!v || typeof v !== 'object') return fallback;
    return {
      theme: themeChoice(v.theme),
      accent:
        v.accent === 'theme' || ACCENTS.some((a) => a.id === v.accent) || isHex(String(v.accent))
          ? v.accent!
          : fallback.accent,
      openOn: v.openOn === 'last' ? 'last' : 'dashboard',
      accentFrom: v.accentFrom === 'windows' || v.accentFrom === 'behind' ? v.accentFrom : 'pick',
      glassKind: v.glassKind === 'clear' ? 'clear' : 'frosted',
      backgroundTransparency: transparencyOf(v.backgroundTransparency),
    };
  } catch {
    return fallback;
  }
}

function remember(look: Look): void {
  try {
    const { live: _live, glass: _glass, ...kept } = look;
    localStorage.setItem(LOOK_KEY, JSON.stringify(kept));
  } catch {
    /* storage unavailable: the settings file still has it */
  }
}

/** The system asks for less see-through (Windows' Transparency effects off, or a phone's
 * Reduce Transparency), where the browser says so. */
export function reducedTransparency(): boolean {
  try {
    return matchMedia('(prefers-reduced-transparency: reduce)').matches;
  } catch {
    return false;
  }
}

let applied = '';
let lastLook: Look | null = null;
let followingSystem = false;

/** Puts a look on the page and tells canvases to redraw; nothing happens when it is unchanged.
 * The glass is on unless the look or the system asks for less transparency. Auto follows the
 * system's dark or light as it changes. */
export function applyLook(look: Look, root: HTMLElement = document.documentElement): void {
  remember(look);
  lastLook = look;
  if (!followingSystem) {
    followingSystem = true;
    try {
      matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => lastLook && applyLook(lastLook, root));
    } catch {
      /* no media queries: Auto stays as it started */
    }
  }
  const glass = look.glass !== false && !reducedTransparency();
  const t = theme(look.theme);
  const kind: GlassKind = look.glassKind === 'clear' ? 'clear' : 'frosted';
  const transparency = transparencyOf(look.backgroundTransparency);
  const accent = look.live && isHex(look.live) ? look.live : look.accent;
  const key = `${t.id}/${accent}/${glass}/${kind}/${transparency}`;
  if (key === applied) return;
  applied = key;
  for (const [k, v] of Object.entries(tokens(t.id, accent, glass, kind, transparency))) root.style.setProperty(k, v);
  root.style.colorScheme = t.light ? 'light' : 'dark';
  root.dataset.theme = t.id;
  root.dataset.glass = glass ? 'on' : 'off';
  root.dataset.glassKind = kind;
  window.dispatchEvent(new Event(THEME_EVENT));
  // The accent eases to its new colour (glass.css): canvases, which read it once, draw again
  // when it has arrived.
  clearTimeout(settled);
  settled = setTimeout(() => window.dispatchEvent(new Event(THEME_EVENT)), ACCENT_EASE_MS + 60);
}

/** How long the accent takes to ease to a new colour (glass.css). */
const ACCENT_EASE_MS = 700;
let settled: ReturnType<typeof setTimeout> | undefined;

/** Marks the page as the see-through window's (Windows' Acrylic or the desktop behind it), or
 * not. */
export function applySeeThrough(on: boolean, root: HTMLElement = document.documentElement): void {
  if (on) root.dataset.window = 'see-through';
  else delete root.dataset.window;
}

const THEME_EVENT = 'clokrix-theme';

/** Calls `cb` after each theme change (canvases cache colours). */
export function onTheme(cb: () => void): () => void {
  window.addEventListener(THEME_EVENT, cb);
  return () => window.removeEventListener(THEME_EVENT, cb);
}

/** The page's state: Health first, then a measured game. */
export function uiState(snap: Pick<SensorSnapshot, 'health' | 'game'> | null): UiState {
  const overall = snap?.health.overall;
  if (overall === 'fail') return 'critical';
  if (overall === 'warn') return 'warning';
  if (snap?.game && snap.game.state !== 'unavailable') return 'gaming';
  return 'idle';
}

// WCAG 2 contrast and colour maths live in color.ts; the tests and swatches import them here too.
export { contrast, over, parseColor } from './color';
