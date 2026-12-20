import { describe, expect, it } from 'vitest';
import { INK_DARK, INK_LIGHT } from './brand';
import { fromLch } from './color';
import {
  ACCENTS,
  THEMES,
  THEME_CHOICES,
  TRANSPARENCY_DEFAULT,
  TRANSPARENCY_MAX,
  accentFills,
  accentPair,
  contrast,
  customPair,
  glassSurfaces,
  glassTints,
  pageCarriesText,
  nearWarning,
  over,
  parseColor,
  resolveTheme,
  textSurfaces,
  theme,
  themeChoice,
  tokens,
  transparencyOf,
  uiState,
  type GlassKind,
} from './themes';
import type { SensorSnapshot } from './types';
import rust from '../src-tauri/src/look.rs?raw';

const AA = 4.5;
const ACCENT_IDS = ['theme', ...ACCENTS.map((a) => a.id)];
const FG = ['--text', '--muted', '--accent-cpu', '--accent-gpu', '--ok', '--warn', '--hot'];

/** Every surface text sits on, made opaque (cards over the bare page and both washes; with
 * `glass`, the glass's surfaces too, for every kind and transparency). */
const surfaces = (id: string, glass = false) => textSurfaces(THEMES.find((t) => t.id === id)!, glass);

/** The glass as it can be set (3.0): both kinds, at both ends of the slider and its default. */
const GLASS: Array<[GlassKind, number]> = (['frosted', 'clear'] as const).flatMap((k) =>
  [0, TRANSPARENCY_DEFAULT, TRANSPARENCY_MAX].map((tr): [GlassKind, number] => [k, tr]),
);

/** Custom accents (1.3): a grid round the colour space, and the hard cases by name. */
const CUSTOM = [
  ...Array.from({ length: 24 }, (_, i) => i * 15).flatMap((h) =>
    [0.04, 0.1, 0.16, 0.3].flatMap((c) => [0.15, 0.35, 0.55, 0.75, 0.95].map((l) => fromLch({ l, c, h }))),
  ),
  '#ff0000',
  '#0000ff',
  '#1a237e',
  '#000000',
  '#ffffff',
  '#fff59d',
  '#808080',
];

describe('themes', () => {
  it('give every theme and accent AA contrast for text and the colours used as text, for any glass', () => {
    const misses: string[] = [];
    for (const t of THEMES) {
      for (const accent of ACCENT_IDS) {
        // Solid (the system asks for less transparency).
        const solid = tokens(t.id, accent);
        for (const [where, bg] of surfaces(t.id)) {
          for (const name of FG) {
            const c = contrast(solid[name]!, bg);
            if (c < AA) misses.push(`${t.id}/${accent}: ${name} on ${where} ${c.toFixed(2)}`);
          }
        }
        // The glass, each kind at each end of the slider and its default.
        for (const [kind, tr] of GLASS) {
          const v = tokens(t.id, accent, true, kind, tr);
          for (const [where, bg] of [...surfaces(t.id), ...glassSurfaces(t, kind, tr)]) {
            for (const name of FG) {
              const c = contrast(v[name]!, bg);
              if (c < AA) misses.push(`${t.id}/${accent}/${kind} ${tr}%: ${name} on ${where} ${c.toFixed(2)}`);
            }
          }
        }
      }
    }
    expect(misses).toEqual([]);
  });

  it('give the glass every surface text can land on, the see-through window included', () => {
    for (const t of THEMES) {
      const wash = t.palette.glass.aurora.filter((a) => a !== 'transparent').length;
      for (const [kind, tr] of GLASS) {
        const names = glassSurfaces(t, kind, tr).map(([w]) => w);
        // Each card and the sidebar over the page and every colour of the wash, and over what is
        // behind a see-through window: Acrylic over black and white (Frosted), or black and white
        // themselves (Clear); a blurred layer over its haze, dimmed or not.
        expect(names.filter((n) => n.startsWith('glass-card/')).length, `${t.id}/${kind}`).toBe(1 + wash + 2);
        expect(names, t.id).toContain('glass-float/dimmed');
        // Where the see-through page is too thin to carry text, text on it sits on a plate.
        const behindPage = names.filter((n) => n.startsWith('glass-page/behind'));
        const plates = names.filter((n) => n.startsWith('glass-plate/'));
        expect([behindPage.length, plates.length], `${t.id}/${kind} ${tr}%`).toEqual(pageCarriesText(t, kind, tr) ? [2, 0] : [0, 2]);
        expect(glassTints(t, kind, tr).plate === 'transparent', `${t.id}/${kind} ${tr}%`).toBe(pageCarriesText(t, kind, tr));
      }
    }
  });

  it('make Clear’s tints just opaque enough, and leave Frosted’s as the theme has them', () => {
    for (const t of THEMES) {
      const frosted = glassTints(t, 'frosted');
      expect(frosted.card).toBe(t.palette.glass.card);
      expect(frosted.plate).toBe('transparent');
      const clear = glassTints(t, 'clear');
      for (const k of ['card', 'cardTop', 'bar', 'float'] as const) {
        expect(parseColor(clear[k])[3], `${t.id} ${k}`).toBeGreaterThanOrEqual(parseColor(frosted[k])[3]);
        // One per cent less would miss AA somewhere over black or white.
        const [r, g, b, a] = parseColor(clear[k]);
        if (a > parseColor(frosted[k])[3] && a < 1) {
          const less = `rgb(${r} ${g} ${b} / ${Math.round(a * 100) - 1}%)`;
          const fg = [t.palette.text, t.palette.glass.muted ?? t.palette.muted];
          const worst = Math.min(...['#000000', '#ffffff'].flatMap((u) => fg.map((f) => contrast(f, over(less, u)))));
          expect(worst, `${t.id} ${k} at ${Math.round(a * 100) - 1}%`).toBeLessThan(4.6 + 2);
        }
      }
      expect(glassTints(t, 'clear', TRANSPARENCY_MAX).plate).toBe(clear.card);
      // An opaque page carries text; Clear at the most never does, nor Frosted at the most.
      expect(pageCarriesText(t, 'clear', 0)).toBe(true);
      expect(pageCarriesText(t, 'clear', TRANSPARENCY_MAX)).toBe(false);
      expect(pageCarriesText(t, 'frosted', TRANSPARENCY_MAX)).toBe(false);
    }
  });

  it('only make custom accents more readable with the glass, and set the base by the slider', () => {
    for (const t of THEMES) {
      for (const accent of ACCENT_IDS) {
        // A named accent is the same colour with the glass or solid.
        expect(tokens(t.id, accent, true)['--accent-cpu'], `${t.id}/${accent}`).toBe(tokens(t.id, accent)['--accent-cpu']);
      }
      expect(tokens(t.id, 'theme')['--glass-base']).toMatch(/ \/ 50%\)$/);
      expect(tokens(t.id, 'theme', true, 'frosted', 0)['--glass-base']).toMatch(/ \/ 100%\)$/);
      expect(tokens(t.id, 'theme', true, 'clear', 80)['--glass-base']).toMatch(/ \/ 20%\)$/);
      expect(tokens(t.id, 'theme', true, 'clear', 300)['--glass-base']).toMatch(/ \/ 20%\)$/);
    }
  });

  it('read 2.x’s themes as Dark or Light, and Auto as the system is', () => {
    for (const old of ['midnight', 'amoled', 'cyber', 'glass', 'minimal', 'nope', undefined]) expect(themeChoice(old), String(old)).toBe('dark');
    expect(themeChoice('daylight')).toBe('light');
    expect(themeChoice('light')).toBe('light');
    expect(themeChoice('auto')).toBe('auto');
    expect(resolveTheme('auto', true)).toBe('dark');
    expect(resolveTheme('auto', false)).toBe('light');
    expect(resolveTheme('daylight', true)).toBe('light');
    // No system to ask (the tests): dark.
    expect(theme('auto').id).toBe('dark');
    expect(THEME_CHOICES.map((c) => c.id)).toEqual(['dark', 'light', 'auto']);
    expect(transparencyOf(35)).toBe(35);
    expect(transparencyOf(81)).toBe(TRANSPARENCY_MAX);
    expect(transparencyOf(-1)).toBe(TRANSPARENCY_DEFAULT);
    expect(transparencyOf('x')).toBe(TRANSPARENCY_DEFAULT);
  });

  it('keep text readable on the tinted strips and buttons', () => {
    // color-mix(in srgb, X n%, surface), as App.svelte and the cards use them.
    const mix = (x: string, n: number, s: string) => over(`rgb(${parseColor(x).slice(0, 3).join(' ')} / ${n}%)`, s);
    for (const t of THEMES) {
      for (const accent of ACCENT_IDS) {
        const v = tokens(t.id, accent);
        const tints = [
          mix(v['--accent-cpu']!, 16, v['--bg']!),
          // --accent-soft: the selected tab.
          mix(v['--accent-cpu']!, 16, v['--panel']!),
          mix(v['--warn']!, 8, v['--panel']!),
          mix(v['--hot']!, 10, v['--panel']!),
        ];
        for (const bg of tints) expect(contrast(v['--text']!, bg), `${t.id}/${accent} on ${bg}`).toBeGreaterThanOrEqual(7);
      }
    }
  });

  it('give any custom accent AA text and readable tints, and show fills as picked', () => {
    const misses: string[] = [];
    const mix = (x: string, n: number, s: string) => over(`rgb(${parseColor(x).slice(0, 3).join(' ')} / ${n}%)`, s);
    for (const t of THEMES) {
      const on = surfaces(t.id);
      const onGlass = surfaces(t.id, true);
      for (const accent of CUSTOM) {
        const v = tokens(t.id, accent);
        if (v['--accent-cpu-fill'] !== accent) misses.push(`${t.id}/${accent}: fill ${v['--accent-cpu-fill']}`);
        for (const name of ['--accent-cpu', '--accent-gpu']) {
          for (const [where, bg] of on) {
            const c = contrast(v[name]!, bg);
            if (c < AA) misses.push(`${t.id}/${accent}: ${name} on ${where} ${c.toFixed(2)}`);
          }
        }
        // With the glass, on its surfaces as well, however it is set.
        for (const [kind, tr] of GLASS) {
          const g = tokens(t.id, accent, true, kind, tr);
          for (const name of ['--accent-cpu', '--accent-gpu']) {
            for (const [where, bg] of [...onGlass, ...glassSurfaces(t, kind, tr)]) {
              const c = contrast(g[name]!, bg);
              if (c < AA) misses.push(`${t.id}/${accent}/${kind} ${tr}%: ${name} on ${where} ${c.toFixed(2)}`);
            }
          }
        }
        for (const bg of [mix(v['--accent-cpu']!, 16, v['--bg']!), mix(v['--accent-cpu']!, 16, v['--panel']!)]) {
          const c = contrast(v['--text']!, bg);
          if (c < 7) misses.push(`${t.id}/${accent}: text on tint ${c.toFixed(2)}`);
        }
      }
    }
    expect(misses.slice(0, 20)).toEqual([]);
    // Every custom colour on both themes, each kind of glass at three transparencies: slow.
  }, 60_000);

  it('give a custom accent a GPU colour away from the warning hues', () => {
    for (const t of THEMES) {
      for (const accent of CUSTOM) {
        const [, second] = customPair(t, accent).fill;
        if (second !== t.accent[1]) expect(nearWarning(second), `${t.id}/${accent} → ${second}`).toBe(false);
      }
    }
    // Greys keep the theme's own second colour.
    expect(accentFills(THEMES[0]!, '#808080')[1]).toBe(THEMES[0]!.accent[1]);
    expect(nearWarning('#ff0000')).toBe(true);
    expect(nearWarning('#4cc9f0')).toBe(false);
    expect(nearWarning('#808080')).toBe(false);
  });

  it('keep warning colours apart from the accents', () => {
    // An accent must never read as a warning: no accent hue near amber or red.
    const hue = (c: string) => {
      const [r, g, b] = parseColor(c).map((x) => x / 255) as [number, number, number];
      const max = Math.max(r, g, b);
      const d = max - Math.min(r, g, b);
      if (d === 0) return 0;
      const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return (h * 60 + 360) % 360;
    };
    for (const t of THEMES) {
      for (const accent of ACCENT_IDS) {
        for (const c of accentPair(t, accent)) {
          const h = hue(c);
          expect(h > 70 && h < 335, `${t.id}/${accent} ${c} hue ${h.toFixed(0)}`).toBe(true);
        }
      }
    }
  });

  it("give the logo its own white, or the light logo's near-black on a light theme", () => {
    for (const t of THEMES) expect(tokens(t.id, 'theme')['--logo-ink'], t.id).toBe(t.light ? INK_LIGHT : INK_DARK);
  });

  it('fall back to Dark and the theme accent for unknown names', () => {
    expect(tokens('nope', 'nope')).toEqual(tokens('dark', 'theme'));
    expect(tokens('daylight', 'violet')['--accent-cpu']).toBe(ACCENTS.find((a) => a.id === 'violet')!.light[0]);
    expect(tokens('cyber', 'theme')['--accent-cpu']).toBe(THEMES.find((t) => t.id === 'dark')!.accent[0]);
  });

  it('match the window colours in the app', () => {
    // src-tauri/src/look.rs paints the window before the page loads; same backgrounds.
    for (const t of THEMES) {
      const name = t.id[0]!.toUpperCase() + t.id.slice(1);
      const m = new RegExp(`Theme::${name}(?: \\| Theme::Auto)? => \\(0x([0-9a-f]{2}), 0x([0-9a-f]{2}), 0x([0-9a-f]{2})\\)`).exec(rust);
      expect(m, t.id).not.toBeNull();
      expect(`#${m![1]}${m![2]}${m![3]}`).toBe(t.palette.bg);
    }
  });

  it('works out the page state from Health and the game', () => {
    const snap = (overall: string, game: string | null) =>
      ({ health: { overall }, game: game ? { state: game } : null }) as unknown as SensorSnapshot;
    expect(uiState(null)).toBe('idle');
    expect(uiState(snap('ok', null))).toBe('idle');
    expect(uiState(snap('ok', 'unavailable'))).toBe('idle');
    expect(uiState(snap('ok', 'capturing'))).toBe('gaming');
    expect(uiState(snap('warn', 'capturing'))).toBe('warning');
    expect(uiState(snap('fail', null))).toBe('critical');
  });

  it('blends and measures colours', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(over('rgb(255 255 255 / 50%)', '#000000')).toBe('#808080');
    expect(parseColor('transparent')[3]).toBe(0);
    expect(() => parseColor('red')).toThrow();
  });
});
