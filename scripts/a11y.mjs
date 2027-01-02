// Accessibility sweep (P27): axe-core on every tab of the app in both themes at two desktop
// widths and phone width, the main dialogs, the desktop widgets and the phone companion, plus keyboard focus
// rings and reduced motion. Since 1.2 also: text stays inside every desktop widget (with the longest
// names two GPUs give), and the Dashboard's cards pack without blank stretches or overlaps, their
// text inside them in whole words even at their narrowest. Since 1.3 also: custom accents that are
// hard to read as picked (navy on Midnight, pale yellow on Daylight), and Settings with the colour
// wheel open. Since 1.4 also: Settings → Remote's reach from anywhere (the relay's confirmation,
// a phone's pairing code, the options). Since 1.5 also: What's new after an update. Since 1.6 also: GPU
// tuning's confirmation, and the view with tuning on and a stability test running. Since 1.7 also: the
// screen-shared banner. Since 2.0.2 also: the views' cards pack without overlaps or gaps, also as
// the window narrows and widens again (and the Dashboard's widgets stay inside their grid); they
// move by dragging their grip, by its arrow keys, back on Escape, and stay moved after a reload and
// at the window size they were moved at; and nothing scrolls sideways, not even an area inside a
// view, from the narrowest window up. Since 2.0.3 also: Ctrl K to a Settings or Health section
// lands on it from a fresh start; since 2.0.4, so do the update chip and "Change profile", and a
// view shows where it was left. Since 2.5 also: everything with glass on (the default); the
// see-through window over the lightest and darkest Windows' Acrylic gets; and the glass off when
// the system asks for less transparency (3.0: the only way it goes off). Since 3.0 also: Dark and
// Light, Frosted and Clear glass at the default and most transparent over the darkest and
// lightest behind, and Appearance's slider, glass and theme choices. And
// Settings as tiles (2.5): each tile's window, its "More" and "Advanced", Remote's tabs, and the
// search finding every setting in the index (src/settings-map.ts) and opening its window on it.
// Since 3.1 also: the page as a Mac (`?mac`), each of a Mac's views in both themes at each width
// with none of Windows' only, Settings' windows, and its search finding a Mac's settings by a
// Mac's names and none a Mac leaves out. Since 3.2 also: a Mac's own settings, each card clean,
// a change listed with its Undo, the login items and the Trash asked for only on a click, and the
// updates Software Update offers. Since 3.2 also: the highlight in a row sits on what is chosen, in
// a window growing open too; every view with long real names stays inside the window; and the page
// is the whole window wide, scroll bar or not. Since 3.2.1 also: with a game running, and cards the
// Gaming profile hides, the Dashboard's rows still reach its right edge; and what was drawn is
// there again after the graphics process restarts (the dials, the graphs, My PC's model).
// The phone app itself is swept by scripts/relay-e2e.mjs.
// Runs against the browser preview
// (sample data, two GPUs as on the owner's PC) of a finished build:
//
//   pnpm build && pnpm a11y
//
// Exits 1 on any violation, page error, sideways scroll or missing focus ring. CI runs it as its
// own job; locally it uses the Playwright browser already installed (PLAYWRIGHT_BROWSERS_PATH).

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const PORT = 4180;
const BASE = `http://localhost:${PORT}`;

const THEMES = ['dark', 'light'];
const WIDTHS = [1920, 1440, 390];
const TABS = [
  'Dashboard', 'Cooling', 'GPU tuning', 'History', 'Health', 'Insights', 'Gaming', 'Benchmark', 'Bloatware', 'Processes',
  'Hardware', 'My PC', 'Storage', 'Network', 'Displays', 'Devices', 'Lighting', 'System', 'Sensors', 'Widgets',
  'Settings',
];

// Desktop widgets (P30), one of each kind and style, as the browser preview keeps them.
const DESK = (id, kind, sources, style) => ({
  id, kind, sources, x: 0, y: 0, placed: false, scale: 100, opacity: 85, style, layer: 'desktop', locked: false, clickThrough: false,
});
const WIDGETS = {
  version: 1,
  shown: true,
  widgets: [
    DESK('gauge1', 'gauge', ['cpu.usage'], 'app'),
    DESK('reading1', 'reading', ['cpu.temp'], 'solid'),
    DESK('graph1', 'graph', ['gpu.0.usage'], 'app'),
    DESK('stack1', 'stack', ['cpu.usage', 'cpu.temp', 'gpu.0.usage', 'gpu.0.temp', 'mem.load', 'cpu.power'], 'glass'),
    DESK('clock1', 'clock', ['cpu.temp', 'gpu.0.temp'], 'app'),
    DESK('network1', 'network', [], 'glass'),
    DESK('game1', 'game', [], 'solid'),
    { ...DESK('top1', 'top', ['proc.ram'], 'app'), locked: true, clickThrough: true },
  ],
};
const SEED_WIDGETS = `localStorage.setItem('clokrix.widgets', ${JSON.stringify(JSON.stringify(WIDGETS))})`;
// The longest texts each kind shows: the second GPU's readings ("GPU hotspot (GPU 2)"), a dial
// on a rate in the hundreds, a clock with two GPU readings (1.2's finding: past the edge).
const LONG = {
  version: 1,
  shown: true,
  widgets: [
    DESK('clock2', 'clock', ['gpu.1.temp', 'gpu.0.hotspot'], 'app'),
    DESK('gauge2', 'gauge', ['net.down'], 'app'),
    DESK('reading2', 'reading', ['gpu.1.vram'], 'app'),
    DESK('stack2', 'stack', ['gpu.1.usage', 'gpu.1.temp', 'gpu.0.hotspot', 'gpu.1.clock', 'gpu.0.vram', 'cpu.power'], 'app'),
    DESK('graph2', 'graph', ['gpu.1.clock'], 'app'),
    DESK('clock3', 'clock', ['gpu.0.hotspot'], 'glass'),
  ],
};
const SEED_LONG = `localStorage.setItem('clokrix.widgets', ${JSON.stringify(JSON.stringify(LONG))})`;

/** A widget window's size, logical px: `widgetSize` in src/widgets.ts at 100 %. */
function deskSize(w) {
  const n = Math.max(1, w.sources.length);
  return {
    gauge: [200, 200],
    graph: [300, 150],
    stack: [250, 52 + 36 * n],
    clock: [260, 100 + 20 * w.sources.length],
    network: [280, 150],
    game: [260, 150],
    top: [260, 200],
  }[w.kind] ?? [220, 104];
}

// The owner's Dashboard (1.2's finding): the thread bars across the top, then six cards of very
// different heights side by side.
const r3 = (source) => ['reading', 3, 1, source];
const OWNER = [
  ['gauge', 6, 3, 'cpu'], ['gauge', 6, 3, 'gpu.0'],
  r3('cpu.temp'), r3('cpu.power'), r3('gpu.0.temp'), r3('gpu.0.hotspot'), r3('gpu.0.vram'), r3('mem.used'), r3('power.system'), r3('fan.cpu'),
  ['card', 12, 2, 'cores'], ['card', 4, 2, 'cpuSensors'], ['card', 4, 2, 'gpus'], ['card', 4, 2, 'memory'],
  ['card', 4, 2, 'power'], ['card', 4, 2, 'board'], ['card', 4, 2, 'self'],
];
// Every card at its narrowest, 3 of 12 (1.2's second finding): in a window about half a screen
// wide, each value in their lists broke a letter or two a line.
const NARROW = [
  ['card', 3, 2, 'cpuSensors'], ['card', 3, 2, 'self'], ['card', 3, 2, 'power'], ['card', 3, 2, 'board'],
  ['card', 3, 2, 'gpus'], ['card', 3, 2, 'memory'], ['card', 3, 2, 'cores'], ['gauge', 3, 3, 'gpu.0'],
  r3('gpu.0.hotspot'), r3('gpu.0.vram'), r3('power.system'), r3('fan.cpu'),
];
const layout = (id, name, widgets) => ({ id, name, preset: null, locked: false, widgets: widgets.map(([kind, w, h, source], i) => ({ id: `w${i + 1}`, kind, w, h, source })) });
const seedDash = (active) =>
  `localStorage.setItem('clokrix.dashboard', ${JSON.stringify(JSON.stringify({ version: 1, active, layouts: [layout('owner', 'Owner', OWNER), layout('narrow', 'Narrow', NARROW)] }))})`;

const problems = [];
const problem = (where, what) => problems.push(`${where}: ${what}`);
let checks = 0;

// Views and dialogs come in, and the sidebar's highlight slides, with short animations; axe must
// see where they end, not a frame on the way. On CI's software GPU, leaving My PC delayed them past
// a fixed wait, and axe caught a label fading to muted over the moving highlight (4.2:1 for a few
// frames in Midnight). Readouts easing to a new value (transitions outside the sidebar) restart
// every second and are not waited for. In a later run axe caught Hardware's label muted with the
// highlight still under it, on My PC, so the highlight must also sit on the selected view. On CI,
// My PC can go over 5 s without drawing a frame (likely its 3-D view), every animation frozen part
// way, so the wait is 15 s. After that axe checks the page as it is, and what still moved is
// logged. A contrast violation is checked again a second later, and only one seen both times counts.
async function settle(page, where) {
  const limit = 15000;
  const until = Date.now() + limit;
  for (;;) {
    const left = await page.evaluate(moving);
    const off = await page.evaluate(markOff);
    if (off > 1) left.push(`the highlight ${Math.round(off)} px off the selected view`);
    if (!left.length) return;
    if (Date.now() >= until) {
      console.warn(`${where}: still moving after ${limit / 1000} s, checked as it is: ${left.join('; ')}`);
      return;
    }
    await page.waitForTimeout(100);
  }
}

/** The finite animations still running, less transitions outside the sidebar: "type name on target at now/end ms". */
function moving() {
  return document
    .getAnimations()
    .filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity)
    .filter((a) => !(a instanceof CSSTransition) || a.effect?.target?.closest?.('.sidebar'))
    .map((a) => {
      const t = a.effect?.target;
      const on = t ? `${t.tagName.toLowerCase()}${t.id ? `#${t.id}` : ''}${[...t.classList].map((c) => `.${c}`).join('')}` : 'no element';
      const name = a.transitionProperty ?? a.animationName ?? a.id;
      const end = a.effect?.getComputedTiming().endTime ?? 0;
      return `${a.constructor.name}${name ? ` ${name}` : ''} on ${on} at ${Math.round(a.currentTime)}/${Math.round(end)} ms`;
    });
}

/** How far the sidebar's highlight is off the selected view, px; null where either is missing. */
function markOff() {
  // The highlight is the lens of glass (3.0, lens-action.ts), at rest on the view.
  const m = document.querySelector('.sidebar [role="tablist"] > .lens')?.getBoundingClientRect();
  const b = document.querySelector('.sidebar [role="tab"][aria-selected="true"]')?.getBoundingClientRect();
  return m && b ? Math.max(Math.abs(m.top - b.top), Math.abs(m.height - b.height)) : null;
}

async function axe(page, where) {
  await settle(page, where);
  if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ content: AXE });
  const run = () =>
    page.evaluate(async () =>
      (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.map((n) => n.target.join(' ')),
      })),
    );
  const found = await run();
  const contrast = found.find((v) => v.id === 'color-contrast');
  if (contrast) {
    await page.waitForTimeout(1000);
    await settle(page, where);
    const again = (await run()).find((v) => v.id === 'color-contrast')?.nodes ?? [];
    const gone = contrast.nodes.filter((n) => !again.includes(n));
    if (gone.length) console.warn(`${where}: color-contrast gone a second later, not counted: ${gone.join(' | ')}`);
    contrast.nodes = contrast.nodes.filter((n) => again.includes(n));
  }
  checks++;
  for (const v of found) if (v.nodes.length) problem(where, `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).join(' | ')}`);
}

/**
 * The lens sits on the chosen button, as big as it, in every row that has one (3.2: opened in a
 * window growing from half its size, it stayed half as big, the owner's report). A lens still
 * moving is given time to land.
 */
async function lensOnChosen(page, where) {
  const off = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.has-lens')].flatMap((row) => {
        const lens = row.querySelector(':scope > .lens');
        const chosen = row.querySelector('[aria-pressed="true"],[aria-selected="true"],[aria-checked="true"]');
        if (!lens || !chosen || !row.getClientRects().length || !chosen.getClientRects().length) return [];
        const [l, c] = [lens.getBoundingClientRect(), chosen.getBoundingClientRect()];
        const d = [l.left - c.left, l.top - c.top, l.width - c.width, l.height - c.height].map(Math.round);
        return d.some((x) => Math.abs(x) > 1) ? [`the highlight on "${chosen.textContent.trim().slice(0, 30)}" is off by ${d.join(', ')} px`] : [];
      }),
    );
  let found = await off();
  for (let i = 0; i < 15 && found.length; i++) {
    await page.waitForTimeout(100);
    found = await off();
  }
  checks++;
  for (const f of found) problem(where, f);
}

/**
 * Nothing scrolls sideways (2.0.2: the owner asked for no horizontal scrolling anywhere): not the window,
 * measured with the frame's clip lifted so what it hides still counts, and no area in it (a table
 * in a card, a dialog's list) from 480 px, the narrowest the window gets (tauri.conf.json), or at
 * any width with `inner`. An area that only scrolls down (3.2) counts what its side hides, too.
 * The rows' lenses are checked with it.
 */
async function noSidewaysScroll(page, where, inner = (page.viewportSize()?.width ?? 0) >= 480) {
  const found = await page.evaluate((inner) => {
    const main = document.querySelector('.main');
    const clip = main?.style.overflowX ?? '';
    if (main) main.style.overflowX = 'visible';
    // The page clips its sides (App.svelte), so what a view does wide shows on the frame itself.
    const extra = Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, main ? main.scrollWidth - main.clientWidth : 0);
    if (main) main.style.overflowX = clip;
    const out = extra > 1 ? [`scrolls sideways by ${extra} px`] : [];
    if (inner)
      for (const el of document.querySelectorAll('body *')) {
        if (!el.clientWidth || el.scrollWidth - el.clientWidth <= 1) continue;
        const css = getComputedStyle(el);
        if (!/auto|scroll/.test(css.overflowX + css.overflowY) && !el.matches('.table-wrap, .scroll')) continue;
        const name = el.getAttribute('aria-label') ?? [...el.classList].filter((c) => !c.startsWith('svelte-')).join('.');
        out.push(`${el.tagName.toLowerCase()} "${name}" scrolls sideways by ${el.scrollWidth - el.clientWidth} px`);
      }
    return out;
  }, inner);
  checks++;
  for (const f of found) problem(where, f);
  await lensOnChosen(page, where);
}

async function open(browser, url, { width, theme, motion = 'no-preference', init, accent = 'theme', glassKind = 'frosted', transparency = 50, locale } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: motion, ...(locale ? { locale } : {}) });
  await ctx.addInitScript(
    ([t, a, k, tr, extra]) => {
      try {
        localStorage.setItem('clokrix.look', JSON.stringify({ theme: t, accent: a, openOn: 'dashboard', glassKind: k, backgroundTransparency: tr }));
      } catch {
        /* the page works without it */
      }
      // Card grids as drawn (2.5.2): the Dashboard's and the views' grids place their cards from a
      // ResizeObserver, which runs in each frame before it is drawn. A reading that changed a
      // card's height in the task just before a check was not placed yet there, and is never
      // drawn so (CI run 44036215535: Power grew a line onto the GPU card under it). The checks
      // measure once the next frame's observers have run, this one after the grids' own (each
      // made earlier), which an overlap that stays drawn still fails.
      window.__a11yDrawn = () =>
        new Promise((done) => {
          const ro = new ResizeObserver(() => {
            ro.disconnect();
            done();
          });
          ro.observe(document.documentElement);
        });
      if (extra) Function(extra)();
    },
    [theme, accent, glassKind, transparency, init ?? ''],
  );
  const page = await ctx.newPage();
  const where = `${url.replace(BASE, '') || '/'} ${theme} ${width}px`;
  page.on('pageerror', (e) => problem(where, `page error: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/status of 40[13]/.test(m.text())) problem(where, `console: ${m.text()}`);
  });
  return { ctx, page };
}

/**
 * A view's card grid (2.0.2): no card on another, none past the grid's sides, no column empty, and
 * no gap: down each column a card reaches to the gutter above the next, the last to the grid's last
 * line (the owner's report: "lot of empty spaces in between").
 */
async function cardsPacked(page, where) {
  const found = await page.evaluate(async () => {
    await window.__a11yDrawn();
    const bad = [];
    for (const g of document.querySelectorAll('[role="tabpanel"]:not([hidden]) .card-grid')) {
      const gr = g.getBoundingClientRect();
      // The card itself, as far as it reaches down; its cell keeps its own height.
      const boxes = [...g.querySelectorAll(':scope > .card-cell')].map((c) => ({ id: c.dataset.card, r: (c.querySelector(':scope > .card') ?? c).getBoundingClientRect() }));
      if (!boxes.length) continue;
      const gap = parseFloat(getComputedStyle(g).columnGap) || 16;
      const last = Math.max(...boxes.map((b) => b.r.bottom));
      for (let i = 0; i < boxes.length; i++) {
        const a = boxes[i].r;
        if (a.left < gr.left - 1 || a.right > gr.right + 1) bad.push(`"${boxes[i].id}" past the grid's side`);
        for (let j = i + 1; j < boxes.length; j++) {
          const b = boxes[j].r;
          if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push(`"${boxes[i].id}" and "${boxes[j].id}" overlap`);
        }
        const below = boxes.filter((b) => b.r.left < a.right - 1 && a.left < b.r.right - 1 && b.r.top >= a.bottom - 1).map((b) => b.r.top);
        const room = below.length ? Math.min(...below) - a.bottom - gap : last - a.bottom;
        if (Math.abs(room) > 2) bad.push(`${Math.round(room)} px of room under "${boxes[i].id}"`);
      }
      const cols = getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).length;
      const colW = (gr.width - (cols - 1) * gap) / cols;
      for (let c = 0; c < cols; c++) {
        const x = gr.left + c * (colW + gap) + colW / 2;
        if (!boxes.some((b) => b.r.left <= x && x <= b.r.right)) bad.push(`column ${c + 1} of ${cols} has no card`);
      }
    }
    return bad;
  });
  checks++;
  for (const f of found) problem(where, f);
}

/** The Dashboard's widgets: inside their grid, none on another (2.0.2: after the window resized). */
async function widgetsPacked(page, where) {
  const found = await page.evaluate(async () => {
    await window.__a11yDrawn();
    const bad = [];
    for (const g of document.querySelectorAll('[role="tabpanel"]:not([hidden]) .dash-grid')) {
      const gr = g.getBoundingClientRect();
      const boxes = [...g.querySelectorAll(':scope > .dash-cell')].map((c) => ({ name: c.querySelector('h2')?.textContent ?? '?', r: c.getBoundingClientRect() }));
      for (let i = 0; i < boxes.length; i++) {
        const a = boxes[i].r;
        if (a.left < gr.left - 1 || a.right > gr.right + 1 || a.width < 40) bad.push(`"${boxes[i].name}" ${a.width < 40 ? `squeezed to ${Math.round(a.width)} px` : "past the grid's side"}`);
        for (let j = i + 1; j < boxes.length; j++) {
          const b = boxes[j].r;
          if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push(`"${boxes[i].name}" and "${boxes[j].name}" overlap`);
        }
      }
    }
    return bad;
  });
  checks++;
  for (const f of found) problem(where, f);
}

async function tab(page, name) {
  await page.getByRole('tab', { name: new RegExp(`^${name}`) }).click();
  await page.waitForTimeout(600);
}

/** Opens a Settings group's window by its tile (2.5), Settings being shown; returns the window. */
async function openGroup(page, id) {
  await page.locator(`#panel-settings [data-group="${id}"]`).click();
  const win = page.locator('dialog.section[open]');
  await win.waitFor();
  await page.waitForTimeout(400);
  return win;
}

/** Closes the Settings window open, and waits for it to have gone. */
async function closeGroup(page) {
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.section[open]'));
}

/** Every setting in Settings' index (src/settings-map.ts): its row's id, name (and a Mac's, where
 * it differs, 3.1), and Remote's tab. */
const SETTINGS_INDEX = [
  ...readFileSync(new URL('../src/settings-map.ts', import.meta.url), 'utf8').matchAll(
    /\{ id: '(set-[^']+)', label: (?:isMac \? '([^']+)' : )?'([^']+)', part: '([^']+)'(?:, tab: '([^']+)')?/g,
  ),
].map(([, id, mac, label, part, tab]) => ({ id, label, macLabel: mac ?? label, part, tab }));

// --- The app: every tab, every theme, both widths. -------------------------------------------

async function sweepApp(browser, theme, width) {
  const { ctx, page } = await open(browser, BASE, { width, theme, init: SEED_WIDGETS });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  for (const t of TABS) {
    await tab(page, t);
    if (t === 'Sensors') {
      // A dimmed row (hidden, or no reading) must keep its contrast: make sure one is on screen.
      await page.getByRole('button', { name: /^Hide / }).first().click();
      await page.getByRole('checkbox', { name: /^Show hidden/ }).check();
    }
    const where = `${t} · ${theme} ${width}px`;
    await axe(page, where);
    await noSidewaysScroll(page, where);
    await cardsPacked(page, where);
  }
  await ctx.close();
}

// --- Custom accents (1.3): colours text cannot take as picked. ----------------------------------

async function sweepCustomAccent(browser, theme, accent, width) {
  const { ctx, page } = await open(browser, BASE, { width, theme, accent });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  for (const t of ['Dashboard', 'Hardware', 'Devices', 'Settings']) {
    await tab(page, t);
    const where = `${t} · ${theme} with accent ${accent} ${width}px`;
    if (t === 'Settings') {
      // The colour wheel shows with a custom accent, in Appearance's window.
      await openGroup(page, 'appearance');
      const wheel = page.getByRole('slider', { name: /hue and saturation/ });
      await wheel.scrollIntoViewIfNeeded();
      if ((await wheel.count()) === 0) problem(where, 'no colour wheel for a custom accent');
    }
    await axe(page, where);
    await noSidewaysScroll(page, where);
    if (t === 'Settings') await closeGroup(page);
  }
  await ctx.close();
}

// --- Lighting (2.6.1): OpenRGB not on the PC, then set up from the view. ------------------------

async function sweepLighting(browser, theme, width) {
  const { ctx, page } = await open(browser, BASE, { width, theme });
  await page.goto(`${BASE}/?openrgb=missing`);
  await page.waitForTimeout(1200);
  const at = (what) => `${what} · ${theme} ${width}px`;
  await tab(page, 'Lighting');
  await page.getByRole('switch', { name: "Light my devices with the screen's colour" }).check();
  const button = page.getByRole('button', { name: 'Set up OpenRGB' });
  checks++;
  await button.waitFor({ timeout: 5000 }).catch(() => problem(at('Lighting'), 'no Set up OpenRGB while OpenRGB is missing'));
  await axe(page, at('Lighting, OpenRGB missing'));
  await noSidewaysScroll(page, at('Lighting, OpenRGB missing'));
  await button.click();
  checks++;
  await page.getByText('Downloading OpenRGB…').waitFor({ timeout: 3000 }).catch(() => problem(at('Set up OpenRGB'), 'no download shown'));
  await axe(page, at('Lighting, setting OpenRGB up'));
  checks++;
  await page.getByText('Constructed RGB Keyboard').waitFor({ timeout: 8000 }).catch(() => problem(at('Set up OpenRGB'), 'no devices after it'));
  await axe(page, at('Lighting, OpenRGB set up'));
  await noSidewaysScroll(page, at('Lighting, OpenRGB set up'));

  // 2.6.2: MSI's lighting program runs, and a board's header has no LEDs set.
  await page.goto(`${BASE}/?others=msi`);
  await page.waitForTimeout(1200);
  await tab(page, 'Lighting');
  await page.getByRole('switch', { name: "Light my devices with the screen's colour" }).check();
  checks++;
  await page
    .getByText("MSI Center's Mystic Light is running")
    .waitFor({ timeout: 5000 })
    .catch(() => problem(at('Lighting, MSI'), 'MSI Center is not named'));
  checks++;
  await page
    .getByText('no LEDs set, so its fans or strip stay dark')
    .waitFor({ timeout: 5000 })
    .catch(() => problem(at('Lighting, MSI'), 'the empty header is not named'));
  await axe(page, at('Lighting, another lighting program'));
  await noSidewaysScroll(page, at('Lighting, another lighting program'));

  // 2.6.3: the header's LED count set here.
  await page.getByLabel('LEDs on JRAINBOW1').fill('36');
  await page.getByRole('button', { name: "Set JRAINBOW1's LEDs" }).click();
  checks++;
  await page
    .getByText('36 LEDs', { exact: true })
    .waitFor({ timeout: 5000 })
    .catch(() => problem(at('Lighting, header set'), 'the header does not show its 36 LEDs'));
  await axe(page, at('Lighting, header set'));
  await noSidewaysScroll(page, at('Lighting, header set'));

  // 2.6.4: MSI Center runs, and Clokrix lights through it once MSI's kit is set up, in numbered
  // steps (the owner: "mention clearly the steps in clokrix").
  await page.goto(`${BASE}/?mystic`);
  await page.waitForTimeout(1200);
  await tab(page, 'Lighting');
  await page.getByRole('switch', { name: "Light my devices with the screen's colour" }).check();
  const msiButton = page.getByRole('button', { name: 'Set up MSI lighting' });
  checks++;
  await msiButton.waitFor({ timeout: 5000 }).catch(() => problem(at('Lighting, MSI Center'), 'no Set up MSI lighting while MSI Center runs'));
  checks++;
  if ((await page.getByText('Light your MSI lights through MSI Center').count()) === 0) {
    problem(at('Lighting, MSI Center'), 'the numbered steps are not shown');
  }
  await axe(page, at('Lighting, MSI Center offered'));
  await noSidewaysScroll(page, at('Lighting, MSI Center offered'));
  await msiButton.click();
  checks++;
  await page
    .getByText(/^With 5 lights/)
    .waitFor({ timeout: 6000 })
    .catch(() => problem(at('Set up MSI lighting'), 'MSI Center does not answer after it'));
  await axe(page, at('Lighting, MSI Center answers'));
  // The owner's fan header, whose one-colour style MSI names "NoAnimation": it ticks.
  const area = page.getByRole('checkbox', { name: /^JARGB_V2_1/ });
  await area.check();
  checks++;
  if (!(await area.isChecked())) problem(at('Lighting, through MSI Center'), 'JARGB_V2_1 does not stay ticked');
  checks++;
  if (!(await page.getByRole('checkbox', { name: /^JCORSAIR1.*it offers: Rainbow, Meteor/ }).isDisabled())) {
    problem(at('Lighting, through MSI Center'), 'a light with no single-colour style can be ticked, or does not say what it offers');
  }
  checks++;
  await page
    .getByText('Your MSI lights follow the screen')
    .waitFor({ timeout: 3000 })
    .catch(() => problem(at('Lighting, through MSI Center'), 'the steps do not end in "follow the screen"'));
  // 2.6.5: how fast MSI Center takes the colours, as the service measures it.
  checks++;
  await page
    .getByText('MSI Center takes up to 30 colours a second')
    .waitFor({ timeout: 3000 })
    .catch(() => problem(at('Lighting, through MSI Center'), 'MSI Center’s pace is not shown'));
  await axe(page, at('Lighting, through MSI Center'));
  await noSidewaysScroll(page, at('Lighting, through MSI Center'));
  // 2.6.5: a light's colour balance, opened and set (the owner: "white look different on those
  // two fans").
  const row = page.locator('li', { has: area });
  await row.getByText('Colour balance').click();
  const blue = row.getByRole('slider', { name: 'Blue on JARGB_V2_1' });
  checks++;
  await blue.waitFor({ timeout: 3000 }).catch(() => problem(at('Lighting, colour balance'), 'no Blue slider for JARGB_V2_1'));
  await blue.evaluate((el) => {
    el.value = '70';
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  checks++;
  await row
    .getByText('Colour balance: red 100%, green 100%, blue 70%')
    .waitFor({ timeout: 3000 })
    .catch(() => problem(at('Lighting, colour balance'), 'the balance set is not kept'));
  await axe(page, at('Lighting, colour balance'));
  await noSidewaysScroll(page, at('Lighting, colour balance'));

  // 2.6.5: the owner's Royal Kludge RK61, lit by Clokrix itself, and the keyboards and mice
  // nothing lights, named with their USB ids.
  await page.goto(`${BASE}/?royal`);
  await page.waitForTimeout(1200);
  await tab(page, 'Lighting');
  await page.getByRole('switch', { name: "Light my devices with the screen's colour" }).check();
  const rk = page.getByRole('checkbox', { name: /^Royal Kludge RK61.*settles on a new one, which the keyboard fades to itself/ });
  checks++;
  await rk.waitFor({ timeout: 5000 }).catch(() => problem(at('Lighting, Royal Kludge'), 'the RK61 is not listed with its pace'));
  await rk.check();
  checks++;
  if (!(await rk.isChecked())) problem(at('Lighting, Royal Kludge'), 'the RK61 does not stay ticked');
  checks++;
  if ((await page.getByText('By Clokrix itself').count()) === 0) problem(at('Lighting, Royal Kludge'), 'its group is not named');
  checks++;
  await page
    .getByText('USB ID 1A2C:0042', { exact: false })
    .waitFor({ timeout: 3000 })
    .catch(() => problem(at('Lighting, not lit yet'), 'a mouse nothing lights is not named with its USB ID'));
  await axe(page, at('Lighting, Royal Kludge'));
  await noSidewaysScroll(page, at('Lighting, Royal Kludge'));

  // 2.6.5: Clokrix's own dropdown, in place of Windows' list (the owner: "The dropdown in the
  // monitor select does not work, can't select second monitor"): named by its label, open,
  // picked with the keys, closed.
  const monitor = page.getByRole('combobox', { name: 'Monitor', exact: true });
  checks++;
  await monitor.click();
  const monitors = page.getByRole('listbox', { name: 'Monitor', exact: true });
  await monitors.waitFor({ timeout: 2000 }).catch(() => problem(at('Lighting, Monitor'), 'its list does not open'));
  await axe(page, at('Lighting, Monitor list open'));
  await noSidewaysScroll(page, at('Lighting, Monitor list open'));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  checks++;
  if ((await monitor.textContent())?.trim() !== 'Monitor 2' || (await monitors.count()) > 0) problem(at('Lighting, Monitor'), 'Monitor 2 is not picked with the keys');
  await ctx.close();
}

// --- Dialogs and editors, in a dark and the light theme. ---------------------------------------

async function sweepDialogs(browser, theme, width) {
  const { ctx, page } = await open(browser, BASE, { width, theme });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  const at = (what) => `${what} · ${theme} ${width}px`;

  // What's new (1.5), as after an update from 1.4.1: once, and gone after Got it. From before
  // 3.0, the tour of the new look comes first (3.0): three cards, then What's new.
  await page.goto(`${BASE}/?whatsnew=1.4.1`);
  const tourDialog = page.locator('dialog.tour[open]');
  checks++;
  if (!(await tourDialog.waitFor({ timeout: 5000 }).then(() => true, () => false))) problem(at('Tour'), 'does not show after an update from before 3.0');
  else {
    for (let i = 0; i < 3; i++) {
      await page.waitForTimeout(300);
      await axe(page, at(`Tour, card ${i + 1}`));
      await noSidewaysScroll(page, at(`Tour, card ${i + 1}`));
      await tourDialog.getByRole('button', { name: i < 2 ? 'Next' : 'Done' }).click();
    }
  }
  const news = page.getByRole('dialog', { name: /^What’s new in Clokrix/ });
  await news.waitFor({ timeout: 5000 }).catch(() => problem(at("What's new"), 'does not show after an update'));
  await page.waitForTimeout(500);
  await axe(page, at("What's new"));
  await noSidewaysScroll(page, at("What's new"));
  checks++;
  if (!(await news.getByRole('button', { name: 'Take the tour' }).count())) problem(at("What's new"), 'no way back to the tour');
  await news.getByRole('button', { name: 'Got it' }).click();
  if (await news.isVisible()) problem(at("What's new"), 'still shows after Got it');
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);

  // Dashboard edit mode with a widget's options open.
  await tab(page, 'Dashboard');
  await page.getByRole('button', { name: 'Edit layout' }).click();
  await page.getByRole('button', { name: 'Add widget' }).click();
  await page.waitForTimeout(300);
  await axe(page, at('Dashboard editor'));
  await noSidewaysScroll(page, at('Dashboard editor'));
  await page.keyboard.press('Escape');
  await page.reload();
  await page.waitForTimeout(1200);

  // An alert rule open for editing: Health's Alerts part (3.0).
  await tab(page, 'Health');
  await page.getByRole('tablist', { name: 'Health' }).getByRole('tab', { name: 'Alerts' }).click();
  const alerts = page.locator('section.alerts');
  await alerts.getByRole('button', { name: 'Edit' }).first().click();
  await page.waitForTimeout(300);
  await axe(page, at('Alert rule editor'));
  await noSidewaysScroll(page, at('Alert rule editor'));

  // Fan control's confirmation.
  await tab(page, 'Cooling');
  await page.getByRole('button', { name: /Turn on fan control/ }).click();
  await page.waitForTimeout(300);
  await axe(page, at('Fan control confirmation'));
  await page.getByRole('dialog').getByRole('button', { name: /Cancel|Not now/ }).first().click();

  // GPU tuning (1.6): its confirmation, then the view with tuning on, a preset applied and a
  // stability test running.
  await tab(page, 'GPU tuning');
  await page.getByRole('button', { name: 'Turn on GPU tuning…' }).click();
  await page.waitForTimeout(300);
  await axe(page, at('GPU tuning confirmation'));
  await page.getByRole('dialog').getByRole('button', { name: 'Turn on', exact: true }).click();
  await page.getByRole('button', { name: 'Apply Performance' }).click();
  await page.getByRole('button', { name: 'Test Efficient' }).click();
  await page.getByRole('progressbar', { name: 'Test progress' }).waitFor();
  await page.waitForTimeout(300);
  await axe(page, at('GPU tuning on, testing'));
  await noSidewaysScroll(page, at('GPU tuning on, testing'));
  await page.getByRole('button', { name: 'Stop', exact: true }).click();

  // The share card (from Hardware).
  await tab(page, 'Hardware');
  await page.getByRole('button', { name: 'Make a share card' }).click();
  await page.waitForTimeout(500);
  await axe(page, at('Share card'));
  await noSidewaysScroll(page, at('Share card'));
  await page.keyboard.press('Escape');

  // The remote companion: confirmation, then pairing with its QR code (Phone and remote's window,
  // its This network tab).
  await tab(page, 'Settings');
  const remote = await openGroup(page, 'remote');
  await remote.getByRole('tab', { name: 'This network' }).click();
  await remote.getByRole('button', { name: 'Turn on…' }).click();
  await axe(page, at('Remote confirmation'));
  await remote.getByRole('button', { name: 'Turn on', exact: true }).click();
  await remote.getByRole('button', { name: 'Pair a device' }).click();
  await page.waitForTimeout(300);
  await axe(page, at('Remote pairing'));
  await noSidewaysScroll(page, at('Remote pairing'));
  // Reach from anywhere (1.4): its confirmation, then pairing a phone (the Phones tab), and the
  // other tabs it brings: Screen and Wake; and Options.
  await remote.getByRole('tab', { name: 'Phones' }).click();
  await remote.getByRole('button', { name: 'Turn on reach from anywhere…' }).click();
  await axe(page, at('Relay confirmation'));
  await remote.getByRole('button', { name: 'Turn on reach from anywhere', exact: true }).click();
  await remote.getByRole('button', { name: 'Pair a phone' }).click();
  await remote.getByRole('img', { name: /pairs a phone/ }).waitFor();
  await axe(page, at('Relay pairing'));
  await noSidewaysScroll(page, at('Relay pairing'));
  for (const name of ['Screen', 'Wake', 'Options']) {
    await remote.getByRole('tab', { name }).click();
    await page.waitForTimeout(300);
    await axe(page, at(`Remote's ${name} tab`));
    await noSidewaysScroll(page, at(`Remote's ${name} tab`));
  }
  await closeGroup(page);
  // 2.6.5: a dropdown in a Settings window, which keeps the rest of the page out of reach: its
  // list opens inside it, and a click picks.
  const gaming = await openGroup(page, 'gaming');
  await gaming.getByRole('tab', { name: 'Games', exact: true }).click();
  const games = gaming.getByRole('combobox', { name: 'Games without their own settings' });
  await games.click();
  const leave = gaming.getByRole('option', { name: 'Leave the profile as it is' });
  checks++;
  await leave.waitFor({ timeout: 2000 }).catch(() => problem(at('Settings, Gaming'), "a dropdown's list does not open in a Settings window"));
  await axe(page, at('Settings, Gaming, a list open'));
  await leave.click({ timeout: 2000 }).catch(() => problem(at('Settings, Gaming'), "a dropdown's option can't be clicked in a Settings window"));
  await page.waitForTimeout(300);
  checks++;
  if ((await games.textContent())?.trim() !== 'Leave the profile as it is') problem(at('Settings, Gaming'), 'the option clicked is not picked');
  await closeGroup(page);
  // The screen shared with a phone (1.7): the banner on every view (with the phone's
  // microphone on), and Stop.
  await page.goto(`${BASE}/?screen=mic`);
  await page.getByText('Your screen is shared').waitFor();
  await page.getByText('this PC hears the phone').waitFor();
  await axe(page, at('Screen shared banner'));
  await noSidewaysScroll(page, at('Screen shared banner'));
  await page.getByRole('button', { name: 'Stop sharing' }).click();
  await page.getByText('Your screen is shared').waitFor({ state: 'detached' });
  await ctx.close();
}

// --- The app's frame (P28): the command palette and the sidebar folded to icons. ------------

async function sweepShell(browser, theme) {
  const { ctx, page } = await open(browser, BASE, { width: 1440, theme });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  const at = (what) => `${what} · ${theme}`;
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: /^Search/ }).waitFor();
  await page.waitForTimeout(300);
  await axe(page, at('Command palette'));
  await page.keyboard.type('temp');
  await page.waitForTimeout(400);
  await axe(page, at('Command palette, results'));
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Collapse the sidebar' }).click();
  await page.waitForTimeout(400);
  await axe(page, at('Sidebar folded'));
  await noSidewaysScroll(page, at('Sidebar folded'));
  // The highlight ends on the selected view once the sidebar unfolds: by its button, and when a
  // narrow window (the rail) is widened. Widgets sits below the "This PC" label, which wrapped
  // mid-unfold in the first 1.1 build.
  await tab(page, 'Widgets');
  await page.getByRole('button', { name: 'Expand the sidebar' }).click();
  await page.waitForTimeout(600);
  await markOnSelected(page, at('Sidebar expanded'));
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.waitForTimeout(600);
  await markOnSelected(page, at('Sidebar narrow'));
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.waitForTimeout(600);
  await markOnSelected(page, at('Sidebar widened'));
  await ctx.close();
}

async function markOnSelected(page, where) {
  const off = (await page.evaluate(markOff)) ?? Infinity;
  checks++;
  if (off > 1) problem(where, `the sidebar's highlight is ${Math.round(off)} px off the selected view`);
}

// --- Desktop widget windows (P30, 1.2): each kind at its window's size, and a widget's menu. --

async function sweepWidgets(browser, theme) {
  for (const [set, seed] of [
    [WIDGETS, SEED_WIDGETS],
    [LONG, SEED_LONG],
  ]) {
    for (const w of set.widgets) {
      const [width, height] = deskSize(w);
      const { ctx, page } = await open(browser, `${BASE}/#widget=${w.id}`, { width, theme, init: seed });
      await page.setViewportSize({ width, height });
      await page.goto(`${BASE}/#widget=${w.id}`);
      await page.waitForTimeout(1200);
      const at = (what) => `Widget ${w.kind} ${w.id} (${w.style})${what} · ${theme}`;
      // Glass shows the desktop through, which no check can see: its text is drawn with a shadow
      // for any wallpaper, so contrast is left to the field check.
      if (w.style === 'glass') await page.addStyleTag({ content: ':root.widget body { background: #1b2433 }' });
      await axe(page, at(''));
      await textInside(page, at(''));
      if (w.id === 'gauge1') {
        await page.mouse.click(width / 2, height / 2, { button: 'right' });
        await page.getByRole('menu').waitFor();
        await axe(page, at(', menu'));
      }
      await ctx.close();
    }
  }
}

/** Every text in the widget's face lies inside its card; text cut short with "…" counts by its box. */
async function textInside(page, where, sel = '.desk', what = 'the widget') {
  const out = await page.evaluate((sel) => {
    const faces = [...document.querySelectorAll(sel)];
    if (!faces.length) return [`nothing at ${sel}`];
    const bad = [];
    for (const desk of faces) {
      const b = desk.getBoundingClientRect();
      const box = { left: b.left + 1, right: b.right - 1, top: b.top + 1, bottom: b.bottom - 1 };
      const name = faces.length > 1 ? `in "${desk.querySelector('h2')?.textContent ?? desk.textContent.trim().slice(0, 20)}" ` : '';
      const cutBy = (el) => {
        for (let e = el; e && e !== desk; e = e.parentElement) {
          const s = getComputedStyle(e);
          if (s.textOverflow === 'ellipsis' && s.overflowX !== 'visible') return e;
        }
        return null;
      };
      const walk = document.createTreeWalker(desk, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const text = n.textContent.trim();
        const el = n.parentElement;
        if (!text || !el || el.closest('.sr-only') || !el.checkVisibility()) continue;
        const clip = cutBy(el);
        let rects;
        if (clip) rects = [clip.getBoundingClientRect()];
        else if (el instanceof SVGElement) rects = [el.getBoundingClientRect()];
        else {
          const r = document.createRange();
          r.selectNodeContents(n);
          rects = [...r.getClientRects()];
        }
        for (const r of rects) {
          const past = Math.max(r.right - box.right, box.left - r.left, r.bottom - box.bottom, box.top - r.top);
          if (r.width > 0 && past > 0.5) {
            bad.push(`${name}"${text.slice(0, 32)}" is ${Math.ceil(past)} px past the edge`);
            break;
          }
        }
      }
    }
    return bad;
  }, sel);
  checks++;
  for (const b of out) problem(where, `text outside ${what}: ${b}`);
}

/** No word in a Dashboard widget is split across two lines (1.2: in narrow cards values broke a
 * letter or two a line), unless the word alone is wider than its card. Breaks after "-" and "/"
 * are the browser's own; a no-break space holds a word together like a letter. */
async function wordsWhole(page, where) {
  const out = await page.evaluate(() => {
    const bad = [];
    const r = document.createRange();
    for (const cell of document.querySelectorAll('.dash-grid .dash-cell')) {
      const name = cell.querySelector('h2')?.textContent ?? cell.textContent.trim().slice(0, 20);
      // Its widget's own width, not the box the word is in: a box squeezed narrow is the fault.
      const face = cell.querySelector(':scope > .card, :scope > .panel') ?? cell;
      const fs = getComputedStyle(face);
      const room = face.clientWidth - parseFloat(fs.paddingLeft) - parseFloat(fs.paddingRight);
      const walk = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const el = n.parentElement;
        if (!el || !n.data.trim() || el.closest('.sr-only') || !el.checkVisibility()) continue;
        const s = n.data;
        for (const m of s.matchAll(/[^ \t\n\r]+/g)) {
          let prev = null;
          let split = false;
          for (let i = m.index; i < m.index + m[0].length; i++) {
            r.setStart(n, i);
            r.setEnd(n, i + 1);
            const c = r.getBoundingClientRect();
            if (!c.width) continue;
            if (prev && c.top > prev.top + prev.height / 2 && !'-/–—'.includes(s[i - 1])) split = true;
            prev = c;
          }
          if (!split) continue;
          r.setStart(n, m.index);
          r.setEnd(n, m.index + m[0].length);
          const wide = [...r.getClientRects()].reduce((a, b) => a + b.width, 0);
          if (wide <= room + 1) bad.push(`"${m[0].slice(0, 32)}" in "${name}" is split across lines`);
        }
      }
    }
    return bad;
  });
  checks++;
  for (const b of out) problem(where, b);
}

// --- The Dashboard's packing (1.2): the owner's layout at each width. ------------------------------

async function sweepDashboard(browser, theme, width, shows = 'owner') {
  const { ctx, page } = await open(browser, BASE, { width, theme, init: seedDash(shows) });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  // The preview always runs a game, and its profile hides the detail cards: keep yours.
  await tab(page, 'Settings');
  const gaming = await openGroup(page, 'gaming');
  await gaming.getByRole('tab', { name: 'Games', exact: true }).click();
  await page.getByRole('switch', { name: /^Switch profiles for games/ }).uncheck();
  await closeGroup(page);
  await tab(page, 'Dashboard');
  await page.waitForTimeout(800);
  const where = `Dashboard (${shows}) · ${theme} ${width}px`;
  const found = await page.evaluate(async () => {
    await window.__a11yDrawn();
    const bad = [];
    const cells = [...document.querySelectorAll('.dash-grid .dash-cell')];
    if (cells.length < 10) bad.push(`only ${cells.length} widgets shown`);
    const boxes = cells.map((c) => ({ c, r: c.getBoundingClientRect(), name: c.querySelector('h2')?.textContent ?? c.textContent.trim().slice(0, 20) }));
    // No two widgets on top of each other.
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const [a, b] = [boxes[i].r, boxes[j].r];
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push(`"${boxes[i].name}" and "${boxes[j].name}" overlap`);
      }
    // A card taller than its layout size is so for its content: no blank stretch under it.
    for (const { c, name } of boxes) {
      const card = c.querySelector(':scope > .card, :scope > .panel');
      if (!card || !card.lastElementChild) continue;
      const min = parseFloat(getComputedStyle(c).minHeight) || 0;
      if (c.offsetHeight <= min + 1) continue;
      const cs = getComputedStyle(card);
      const blank = card.getBoundingClientRect().bottom - parseFloat(cs.paddingBottom) - parseFloat(cs.borderBottomWidth) - card.lastElementChild.getBoundingClientRect().bottom;
      if (blank > 2) bad.push(`"${name}" has ${Math.round(blank)} px of blank under its content`);
    }
    // The thread bars span their card (or are at their widest).
    const ul = document.querySelector('.dash-grid .cores');
    const lis = ul ? [...ul.children] : [];
    if (lis.length) {
      const u = ul.getBoundingClientRect();
      const span = Math.max(...lis.map((l) => l.getBoundingClientRect().right)) - Math.min(...lis.map((l) => l.getBoundingClientRect().left));
      const widest = lis[0].getBoundingClientRect().width >= 7 * parseFloat(getComputedStyle(document.documentElement).fontSize) - 1;
      if (span < u.width * 0.9 && !widest) bad.push(`the thread bars fill ${Math.round((span / u.width) * 100)} % of their card`);
    } else bad.push('no thread bars');
    return bad;
  });
  checks++;
  for (const f of found) problem(where, f);
  await textInside(page, where, '.dash-grid .dash-cell', 'its card');
  await wordsWhole(page, where);
  await noSidewaysScroll(page, where);
  await ctx.close();
}

// --- The phone companion, served the API's answers. --------------------------------------------

const VIEW = {
  ts: 1760000000,
  cpu: { usage: 37.5, temp: 71.2, mhz: 5210, powerW: 88.1 },
  gpus: [
    { name: 'NVIDIA GeForce RTX 5060 Ti', integrated: false, usage: 96, temp: 66, hotspot: 79, mhz: 2805, powerW: 171, vramUsedMb: 6120, vramTotalMb: 16311 },
    { name: 'AMD Radeon(TM) Graphics', integrated: true, usage: 2, temp: 48, hotspot: null, mhz: 600, powerW: null, vramUsedMb: 210, vramTotalMb: 2048 },
  ],
  memory: { usedMb: 14800, totalMb: 31900 },
  drives: [
    { model: 'Samsung SSD 990 PRO 2TB', kind: 'nvme', temp: 52, usedPct: 61, health: 'ok' },
    { model: 'WDC WD40EZAZ', kind: 'sata', temp: 58, usedPct: 88, health: 'warn' },
  ],
  fans: [
    { name: 'CPU Fan', rpm: 1240, pct: 48, pump: false },
    { name: 'Pump Fan', rpm: 2950, pct: 100, pump: true },
  ],
  temps: [{ name: 'Motherboard', value: 41 }, { name: 'DIMM 1', value: 45.5 }],
  power: { totalW: 312, cpuW: 88.1, gpuW: 171 },
  game: { app: 'Cyberpunk2077', fps: 88.4, low1Fps: 62.1, frameMs: 11.3 },
  network: { downMbps: 182.4, upMbps: 9.6, pingMs: 14, lossPct: 0 },
  health: { overall: 'warn', issues: [{ part: 'Storage', status: 'warn', message: 'WDC WD40EZAZ at 58 °C' }] },
  alerts: [{ name: 'GPU hot under load', since: 1759999900 }],
  recent: [{ ts: 1759999950, title: 'GPU hot under load', message: 'GPU hotspot 79 °C for 30 s' }],
};

async function sweepCompanion(browser, theme, width, paired) {
  const { ctx, page } = await open(browser, `${BASE}/remote.html`, { width, theme });
  const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
  const info = { pc: 'DESKTOP-7E24', version: '1.0.0', theme, accent: 'theme', unit: 'c', device: 'Android phone · Chrome', expires: 1762592000 };
  await page.route('**/api/info', (r) => r.fulfill(paired ? json(info) : json({ error: 'not paired' }, 401)));
  await page.route('**/api/view', (r) => r.fulfill(json({ ...VIEW, ts: Math.floor(Date.now() / 1000) })));
  await page.route('**/api/stream', (r) =>
    r.fulfill({ status: 200, contentType: 'text/event-stream', body: `data: ${JSON.stringify({ ...VIEW, ts: Math.floor(Date.now() / 1000) })}\n\n` }),
  );
  await page.goto(`${BASE}/remote.html`);
  await page.waitForTimeout(800);
  const where = `Companion ${paired ? 'live' : 'pairing'} · ${theme} ${width}px`;
  await axe(page, where);
  // A phone's page: nothing in it scrolls sideways at a phone's width either.
  await noSidewaysScroll(page, where, true);
  await ctx.close();
}

// --- Keyboard: every control in reach shows the focus ring. -----------------------------------

async function sweepKeyboard(browser) {
  for (const t of ['Dashboard', 'Cooling', 'Health', 'Settings']) {
    const { ctx, page } = await open(browser, BASE, { width: 1440, theme: 'dark' });
    await page.goto(`${BASE}/`);
    await page.waitForTimeout(1200);
    await tab(page, t);
    // Start from the selected tab, then walk forward through the page.
    await page.getByRole('tab', { name: new RegExp(`^${t}`) }).focus();
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      const f = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const stuck = el === window.__a11yLast;
        window.__a11yLast = el;
        const s = getComputedStyle(el);
        const ring = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none';
        const label = el.getAttribute('aria-label') || el.labels?.[0]?.textContent || el.textContent || el.getAttribute('name') || '';
        return { what: `${el.tagName.toLowerCase()} "${label.trim().replace(/\s+/g, ' ').slice(0, 40)}"`, ring, stuck };
      });
      if (!f) break;
      checks++;
      if (!f.ring) problem(`Keyboard · ${t}`, `${f.what} shows no focus ring`);
      if (f.stuck) {
        problem(`Keyboard · ${t}`, `focus stuck on ${f.what}`);
        break;
      }
    }
    await ctx.close();
  }
}

// --- Moving cards (2.0.2): by the grip, by its keys, back on Escape, kept after a reload. --------
// On System's cards (Settings' were moved until its tiles, 2.5).

async function sweepCards(browser) {
  const { ctx, page } = await open(browser, BASE, { width: 1440, theme: 'dark' });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  await tab(page, 'System');
  await page.waitForTimeout(600);
  const order = () => page.evaluate(() => [...document.querySelectorAll('#panel-system .card-cell')].map((c) => c.dataset.card));
  const said = () => page.locator('#panel-system [aria-live]').last().textContent();
  const drag = async (name, onto, { drop = true } = {}) => {
    await page.locator(`#${onto}`).scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: `Move ${name}` }).scrollIntoViewIfNeeded();
    const g = await page.getByRole('button', { name: `Move ${name}` }).boundingBox();
    const t = await page.locator(`#${onto}`).boundingBox();
    if (!g || !t || t.y < 0 || t.y > 900) return problem('Cards', `"${onto}" and ${name}'s grip not both on screen`);
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) {
      await page.mouse.move(g.x + ((t.x + 40 - g.x) * i) / 12, g.y + ((t.y + 40 - g.y) * i) / 12);
      await page.waitForTimeout(30);
    }
    await page.waitForTimeout(300);
    if (drop) await page.mouse.up();
  };
  const first = await order();
  checks++;
  // Dragged by its grip onto the first card, it takes its place.
  await drag('Security', 'sys-os');
  await page.waitForTimeout(400);
  let now = await order();
  if (now[0] !== 'sys-security') problem('Cards', `dragged onto Operating system, Security is at ${now.indexOf('sys-security') + 1}: ${now.join(', ')}`);
  if (!/Security: 1 of/.test((await said()) ?? '')) problem('Cards', `after the drag the screen reader hears "${await said()}"`);
  // Its arrow keys move it, and it keeps the focus.
  await page.getByRole('button', { name: 'Move Security' }).focus();
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(400);
  now = await order();
  if (now[1] !== 'sys-security') problem('Cards', `ArrowDown on its grip left Security at ${now.indexOf('sys-security') + 1}`);
  const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  if (focused !== 'Move Security') problem('Cards', `after ArrowDown the focus is on ${focused ?? 'nothing'}`);
  // Escape while dragging puts it back.
  const before = await order();
  await drag('Uptime', 'sys-security', { drop: false });
  const mid = await order();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await page.waitForTimeout(400);
  if (mid.join() === before.join()) problem('Cards', 'dragging Uptime over Security moved nothing');
  if ((await order()).join() !== before.join()) problem('Cards', `Escape left ${(await order()).join(', ')}`);
  if (await page.locator('.card-ghost').count()) problem('Cards', 'the dragged card stayed on screen after Escape');
  // Kept after a reload, each card where it was.
  const places = () => page.evaluate(() => [...document.querySelectorAll('#panel-system .card-cell')].map((c) => `${c.dataset.card} ${c.style.gridColumn} ${c.style.gridRowStart}`).join('; '));
  const left = await places();
  await page.reload();
  await page.waitForTimeout(1200);
  await tab(page, 'System');
  await page.waitForTimeout(600);
  now = await order();
  if (now.join() !== before.join()) problem('Cards', `after a reload: ${now.join(', ')}`);
  if ((await places()) !== left) problem('Cards', `after a reload the cards moved: ${await places()}`);
  // A wider window fits them anew from the owner's order; back at this size they are as left.
  await page.setViewportSize({ width: 2560, height: 900 });
  await page.waitForTimeout(600);
  await cardsPacked(page, 'Cards at 2560 px');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(600);
  if ((await places()) !== left) problem('Cards', `back at 1440 px the cards moved: ${await places()}`);
  // "Put cards back" is in Settings → Appearance → Advanced.
  await tab(page, 'Settings');
  const win = await openGroup(page, 'appearance');
  await win.locator('details.adv > summary').click();
  await win.getByRole('button', { name: 'Put cards back' }).click();
  await closeGroup(page);
  await tab(page, 'System');
  await page.waitForTimeout(400);
  if ((await order()).join() !== first.join()) problem('Cards', `put back: ${(await order()).join(', ')}`);
  await ctx.close();
}

// --- The narrowest windows (2.0.2): every view, nothing in it scrolls sideways. -----------------
// Processes' table did at 481 to 540 px, its PID column hidden only from 480 down.

async function sweepNarrow(browser) {
  for (const width of [480, 540]) {
    const { ctx, page } = await open(browser, BASE, { width, theme: 'dark', init: SEED_WIDGETS });
    await page.goto(`${BASE}/`);
    await page.waitForTimeout(1200);
    for (const t of TABS) {
      await tab(page, t);
      await noSidewaysScroll(page, `${t} · narrow ${width}px`);
    }
    await ctx.close();
  }
}

// --- Real names (3.2): every view with a long name in it. ---------------------------------------
// The preview's own names are short, so tables and cards that a real PC's drives, adapters,
// devices and programs made wider passed here. Each view with a long name (constructed) after
// every name and value in it, not after the fixed words of its labels and badges.

const LONG_NAME = ' Samsung_SSD_990_PRO_with_Heatsink_4TB C:\\Device\\HarddiskVolume3 fe80::1c3a:9ff:fe2b:7d41%17';
const FIXED_WORDS = 'button,label,h1,h2,h3,legend,th,svg,.top,header,summary,.state,.pill,.verdict,.basis,.health,.cat,.num,.spread,.cmp,.when,.conf,.v,.act,.charging,.sr-only,.band,.trend-word,.unit';

async function sweepLongNames(browser, width, query, tabs) {
  const { ctx, page } = await open(browser, BASE, { width, theme: 'dark', init: SEED_WIDGETS });
  await page.goto(`${BASE}/${query}`);
  await page.waitForTimeout(1200);
  for (const t of tabs) {
    await tab(page, t);
    await page.evaluate(() => document.querySelectorAll('.main details:not([open]) > summary').forEach((s) => s.click()));
    await page.waitForTimeout(200);
    // Put in, measured and taken out in one go: a new reading writes its own words again.
    const found = await page.evaluate(
      ([long, fixed]) => {
        const main = document.querySelector('.main');
        const walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
        const put = [];
        while (walk.nextNode()) {
          const n = walk.currentNode;
          if (/[A-Za-z]{4}/.test(n.data) && !n.parentElement.closest(fixed)) put.push([n, n.data]);
        }
        for (const [n, was] of put) n.data = was + long;
        const clip = main.style.overflowX;
        main.style.overflowX = 'visible';
        const out = main.scrollWidth - main.clientWidth > 1 ? [`the view is ${main.scrollWidth - main.clientWidth} px too wide`] : [];
        main.style.overflowX = clip;
        for (const el of main.querySelectorAll('*')) {
          if (!el.clientWidth || el.scrollWidth - el.clientWidth <= 1) continue;
          const css = getComputedStyle(el);
          if (/auto|scroll/.test(css.overflowX + css.overflowY) || el.matches('.table-wrap, .scroll'))
            out.push(`${el.tagName.toLowerCase()} in ${el.closest('[id]')?.id} is ${el.scrollWidth - el.clientWidth} px too wide`);
        }
        for (const [n, was] of put) n.data = was;
        return { out, put: put.length };
      },
      [LONG_NAME, FIXED_WORDS],
    );
    checks++;
    for (const f of found.out) problem(`${t} · long names ${width}px${query}`, f);
  }
  await ctx.close();
}

// --- The scroll bar (3.2): the page is the window's whole width, with and without one. ----------
// Headless browsers hide scroll bars, so the room the page kept for one never showed here: on a PC
// it was a strip down the right edge without the page's glass (the owner's screenshot).

async function sweepScrollBar(launch) {
  const browser = await launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
  try {
    const { ctx, page } = await open(browser, BASE, { width: 1440, theme: 'dark' });
    await page.goto(`${BASE}/?behind`);
    await page.waitForTimeout(1200);
    for (const [t, long] of [['Settings', false], ['System', true]]) {
      const where = `Scroll bar · ${t}`;
      await tab(page, t);
      await page.waitForTimeout(400);
      const got = await page.evaluate(() => {
        scrollTo({ left: 200, behavior: 'instant' });
        const probe = document.createElement('div');
        probe.style.cssText = 'position:absolute;width:100px;height:50px;overflow:scroll';
        document.body.append(probe);
        const bar = probe.offsetWidth - probe.clientWidth;
        probe.remove();
        return { bar, left: scrollX, shell: document.querySelector('.shell').getBoundingClientRect().width, body: document.body.getBoundingClientRect().width, window: innerWidth, down: document.documentElement.scrollHeight > innerHeight };
      });
      checks++;
      if (!got.bar) problem(where, 'no scroll bars in this browser: nothing was checked');
      if (got.down !== long) problem(where, `scrolls down: ${got.down}`);
      if (got.left) problem(where, `moved sideways by ${got.left} px`);
      if (Math.abs(got.shell - got.window) > 1) problem(where, `the page is ${got.shell} px wide in a ${got.window} px window`);
      if (!long && Math.abs(got.body - got.window) > 1) problem(where, `a strip of ${got.window - got.body} px at the right`);
    }
    await ctx.close();
  } finally {
    await browser.close();
  }
}

// --- The Dashboard while a game runs (3.2.1). ---------------------------------------------------
// The preview's game brings a ninth tile, and its Gaming profile hides five cards (the other checks
// turn that off to see them): the last row was a column short, and empty all the way down.

async function sweepGameLayout(browser, width) {
  const { ctx, page } = await open(browser, BASE, { width, theme: 'dark' });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  const where = `Dashboard with a game · ${width}px`;
  const got = await page.evaluate(async () => {
    await window.__a11yDrawn();
    const grid = document.querySelector('.dash-grid').getBoundingClientRect();
    const cells = [...document.querySelectorAll('.dash-grid .dash-cell')].map((c) => ({ name: c.textContent.trim().slice(0, 20), r: c.getBoundingClientRect() }));
    // Beside the top of every cell, something reaches the right edge.
    const short = cells.filter(({ r }) => !cells.some((o) => o.r.right > grid.right - 2 && o.r.top <= r.top + 4 && o.r.bottom > r.top + 4));
    return { game: cells.some((c) => c.name.startsWith('Game FPS')), hidden: /detail cards? hidden/.test(document.body.innerText), short: short.map((c) => c.name) };
  });
  checks++;
  if (!got.game || !got.hidden) problem(where, `the game's tile shows: ${got.game}, cards are hidden: ${got.hidden}; nothing was checked`);
  for (const n of got.short) problem(where, `the row of "${n}" stops short of the right edge`);
  await ctx.close();
}

// --- The graphics process restarting (3.2.1). ---------------------------------------------------
// A driver reset, or memory running out, empties every canvas. The dials' faces were drawn on one
// that nothing drew again (the owner's screenshot: an arc and a needle, no scale). In a browser of
// its own, with canvases on its graphics process as in the app's window.

async function sweepLostGraphics(launch) {
  const browser = await launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--force-gpu-rasterization'] });
  try {
    const { ctx, page } = await open(browser, BASE, { width: 1440, theme: 'dark' });
    const cdp = await browser.newBrowserCDPSession();
    // Ends the process, and waits until every canvas in `sel` that lost its picture is back.
    const restart = async (where, sel, back) => {
      await page.evaluate(([q, e]) => {
        const all = [...document.querySelectorAll(q)];
        window.__back = Promise.all(all.map((c) => new Promise((r) => c.addEventListener(e, r, { once: true })))).then(() => all.length);
      }, [sel, back]);
      await cdp.send('Browser.crashGpuProcess').catch(() => {});
      const n = await page.evaluate(() => Promise.race([window.__back, new Promise((r) => setTimeout(() => r(0), 15_000))]));
      checks++;
      if (!n) problem(where, 'no canvas was lost in this browser: nothing was checked');
    };
    await page.goto(`${BASE}/`);
    await page.locator('.gauge-panel canvas').first().waitFor();
    await page.waitForTimeout(1500);
    // How much of the first dial's track is drawn: its colour differs from the card beside it.
    const scale = async () => {
      const dial = page.locator('.gauge-panel .dial').first();
      const png = (await dial.screenshot()).toString('base64');
      return page.evaluate(async (data) => {
        const img = new Image();
        img.src = `data:image/png;base64,${data}`;
        await img.decode();
        const c = document.createElement('canvas');
        [c.width, c.height] = [img.width, img.height];
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0);
        const w = img.width;
        const at = (a, d) => [...g.getImageData(Math.round(w / 2 + Math.cos(a) * d * w), Math.round(w / 2 + Math.sin(a) * d * w), 1, 1).data];
        const differ = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 12;
        let on = 0;
        for (let i = 1; i < 40; i++) {
          const a = (0.75 + (1.5 * i) / 40) * Math.PI;
          if (differ(at(a, 0.38), at(a, 0.45))) on++;
        }
        return on / 39;
      }, png);
    };
    const before = await scale();
    if (before < 0.95) problem('Dashboard · graphics restart', `the dial's track is ${Math.round(before * 100)} % drawn to begin with`);
    await restart('Dashboard · graphics restart', '.gauge-panel canvas, .shell canvas.spark', 'contextrestored');
    await page.waitForTimeout(300);
    const after = await scale();
    if (after < 0.95) problem('Dashboard · graphics restart', `${Math.round(after * 100)} % of the dial's track is left`);

    await tab(page, 'My PC');
    const model = page.locator('canvas[role="img"]');
    await page.waitForFunction(() => Number(document.querySelector('canvas[role="img"]')?.dataset.frames) > 3, null, { timeout: 30_000 });
    await model.evaluate((c) => (c.dataset.old = '1'));
    await restart('My PC · graphics restart', 'canvas[role="img"]', 'webglcontextrestored');
    checks++;
    const again = await page
      .waitForFunction(() => {
        const c = document.querySelector('canvas[role="img"]');
        return c && !c.dataset.old && Number(c.dataset.frames) > 3;
      }, null, { timeout: 30_000 })
      .then(() => true, () => false);
    if (!again) problem('My PC · graphics restart', 'the model is not made again');
    await ctx.close();
  } finally {
    await browser.close();
  }
}

// --- The highlight in a window that grows open (3.2). -------------------------------------------
// The preview's game turns the animation down, and windows fade in instead; with it all on, as on
// the Desktop profile, they grow from half their size. Opened twice: the second time nothing loads.

async function sweepHighlight(browser) {
  const { ctx, page } = await open(browser, BASE, { width: 1440, theme: 'dark' });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  await tab(page, 'Settings');
  for (const name of ['Gaming and overlay', 'Appearance', 'Phone and remote', 'Gaming and overlay', 'Appearance']) {
    await page.evaluate(() => (document.documentElement.dataset.motion = 'full'));
    await page.getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
    await page.locator('dialog.sheet[open] .has-lens').first().waitFor();
    await page.waitForTimeout(600);
    const where = `Settings · ${name}, growing open`;
    await lensOnChosen(page, where);
    checks++;
    const lit = await page.locator('dialog.sheet[open] .has-lens').first().evaluate((row) => {
      const css = (q) => getComputedStyle(row.querySelector(q)).color;
      return css('[aria-pressed="true"],[aria-selected="true"]') !== css('[aria-pressed="false"],[aria-selected="false"]');
    });
    if (!lit) problem(where, 'the chosen one reads like the others');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('dialog.sheet[open]'));
    await page.waitForTimeout(200);
  }
  await ctx.close();
}

// --- Resizing (2.0.2): the window narrowed and widened again. -----------------------------------
// A view planned for a wide window kept a card on a column a narrower one no longer had, and the
// window scrolled sideways (the owner's report, on a 2000 px screen); the Dashboard's widgets kept
// twelve columns past 900 px. Each view with cards, from 2560 px down to the narrowest window and
// back: nothing scrolls sideways, the cards pack without a gap, the widgets stay inside their grid.
// And the sidebar folded and unfolded, which changes the width without the window.

async function sweepResize(browser) {
  const { ctx, page } = await open(browser, BASE, { width: 2560, theme: 'dark', init: SEED_WIDGETS });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  for (const t of ['Dashboard', 'Settings', 'Hardware', 'System', 'Storage', 'Network', 'Displays', 'Devices', 'Cooling', 'Gaming']) {
    await page.setViewportSize({ width: 2560, height: 900 });
    await tab(page, t);
    for (const w of [1920, 1600, 1280, 1000, 760, 480, 1100, 1920, 2560]) {
      await page.setViewportSize({ width: w, height: 900 });
      // 150 ms for the plan once the window stops, 180 ms for the cards to glide.
      await page.waitForTimeout(500);
      const where = `Resized · ${t} ${w}px`;
      await noSidewaysScroll(page, where);
      await cardsPacked(page, where);
      await widgetsPacked(page, where);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await tab(page, 'Settings');
  for (const name of ['Collapse the sidebar', 'Expand the sidebar']) {
    await page.getByRole('button', { name }).click();
    await page.waitForTimeout(700);
    const where = `Resized · Settings, ${name.toLowerCase()}`;
    await noSidewaysScroll(page, where);
    await cardsPacked(page, where);
  }
  await ctx.close();
}

// --- Ctrl K to a card (2.0.3): the card in view once its view has settled. ----------------------
// On a view's first showing its cards are placed again as their data arrives (Remote's, Updates'),
// and the card scrolled to once, 150 ms after the view opened, was elsewhere a moment later: Units
// 555 px down the window rather than under the top bar, Updates below it. Health's Alerts and
// Diagnostics had no id to scroll to at all. Each from a fresh start: the card's top under the top
// bar, or the page at its end with the card on screen.

/** After a jump to the card `id`: its top under the top bar, or the page at its end with it on screen. */
async function landed(page, where, id) {
  checks++;
  const at = await page.evaluate((id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const end = document.documentElement.scrollHeight - innerHeight;
    const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
    return { top: el.getBoundingClientRect().top, margin, end: scrollY >= end - 1 };
  }, id);
  if (!at) problem(where, `no element #${id} to scroll to`);
  else if (Math.abs(at.top - at.margin) > 2 && !(at.end && at.top > at.margin && at.top < 900 - 40)) {
    const more = at.end ? '' : ', and the page could scroll further';
    problem(where, `its top is ${Math.round(at.top)} px down the window, not ${Math.round(at.margin)}${more}`);
  }
}

/** After opening the Settings group, section or setting `id` (2.5): its window open, holding it
 * where it can be seen (unfolded, its tab shown, scrolled to), on screen, with the focus. */
async function inWindow(page, where, id) {
  checks++;
  const got = await page.evaluate((id) => {
    const d = document.querySelector('dialog.section[open]');
    if (!d) return null;
    const r = d.getBoundingClientRect();
    const el = d.querySelector(`#${CSS.escape(id)}`);
    const body = d.querySelector('.body')?.getBoundingClientRect();
    const e = el?.getBoundingClientRect();
    return {
      has: !!el,
      seen: !!e && !!body && e.height > 0 && e.top < body.bottom - 8 && e.bottom > body.top + 8,
      inside: r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1,
      focus: d.contains(document.activeElement),
    };
  }, id);
  if (!got) problem(where, 'no Settings window open');
  else if (!got.has) problem(where, `the window open does not hold #${id}`);
  else {
    if (!got.seen) problem(where, `#${id} is not in sight in its window`);
    if (!got.inside) problem(where, 'the window reaches past the edge of the app');
    if (!got.focus) problem(where, 'the focus is not in the window');
  }
}

async function sweepSections(browser) {
  // Settings' groups (2.5) open at their top, its settings at the setting: found by a word they
  // go by, folded away under Advanced, or on one of Remote's tabs.
  const SECTIONS = [
    ['Startup and units', 'general', 'Settings', 'units'],
    ['Temperature unit', 'set-units', 'Settings', 'fahrenheit'],
    ['Updates', 'updates', 'Settings'],
    ['Hidden sensors', 'set-hidden', 'Settings'],
    ['Phone and remote', 'remote', 'Settings'],
    ['Port on this network', 'set-remote-port', 'Settings', 'port on this'],
    // The Gaming view comes first for "gaming and overlay" alone.
    ['Gaming and overlay', 'profile', 'Settings', 'gaming and overlay settings'],
    ['Switch profiles for games', 'set-game-profiles', 'Settings', 'switch profiles'],
    ['Overlay size', 'set-overlay-size', 'Settings'],
    ['Alerts', 'alerts', 'Health'],
    ['Diagnostics', 'diagnostics', 'Health'],
  ];
  for (const [label, id, kind, query = label] of SECTIONS) {
    const { ctx, page } = await open(browser, BASE, { width: 1440, theme: 'dark' });
    await page.goto(`${BASE}/`);
    await page.waitForTimeout(1200);
    const where = `Ctrl K · ${label}`;
    await page.keyboard.press('Control+k');
    // The palette loads on first use, and takes the focus once open.
    await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'combobox');
    await page.keyboard.type(query);
    await page.waitForTimeout(200);
    const first = await page.locator('#cmdk-0').innerText();
    if (!first.startsWith(label) || !first.includes(kind)) {
      problem(where, `the first result is "${first.replace(/\n/g, ' · ')}"`);
      await ctx.close();
      continue;
    }
    await page.keyboard.press('Enter');
    await page.waitForTimeout(2500);
    if (kind === 'Settings') await inWindow(page, where, id);
    else await landed(page, where, id);
    await ctx.close();
  }
}

// --- Links to a card (2.0.4). ------------------------------------------------------------------
// The top bar's "Clokrix … is available" (titled "Open Settings → Updates") and the Dashboard's
// "Change profile" opened Settings at its top, wherever the card was. Gaming's "Turn it on in
// Settings" and an alert's toast, which do not show in the preview (its game never stops, and no
// alert fires in it), go the same way to the Gaming and Alerts cards checked above.

async function sweepLinks(browser) {
  {
    const { ctx, page } = await open(browser, BASE, { width: 1440, theme: 'dark' });
    await page.goto(`${BASE}/`);
    await page.waitForTimeout(1200);
    // The preview's check finds a version, and the chip shows from every view.
    await tab(page, 'Settings');
    await openGroup(page, 'updates');
    await page.getByRole('button', { name: 'Check now' }).click();
    const chip = page.getByRole('button', { name: /is available/ });
    await chip.waitFor();
    await closeGroup(page);
    await tab(page, 'Dashboard');
    await chip.click();
    await page.waitForTimeout(2500);
    await inWindow(page, 'Update chip', 'updates');
    await ctx.close();
  }
  {
    const { ctx, page } = await open(browser, BASE, { width: 1440, theme: 'dark' });
    await page.goto(`${BASE}/`);
    await page.waitForTimeout(1200);
    // Gaming's compact Dashboard leaves the detail cards out, and says so.
    await tab(page, 'Settings');
    await openGroup(page, 'gaming');
    await page.getByRole('radio', { name: /^Gaming/ }).check();
    await closeGroup(page);
    await tab(page, 'Dashboard');
    const link = page.getByRole('button', { name: 'Change profile' });
    checks++;
    if (!(await link.count())) problem('Change profile', 'not shown under the Gaming profile');
    else {
      await link.click();
      await page.waitForTimeout(2500);
      await inWindow(page, 'Change profile', 'profile');
    }
    await ctx.close();
  }
}

// --- Settings as tiles (2.5): each group in its own window. -------------------------------------
// Each tile opens its group over the page: axe there, the focus inside, and back on the tile once
// it has closed again, by Escape, its × or a click beside it. "More" and "Advanced" open, and
// Remote's tabs each show, and move with the arrow keys.

/** The part a group's window starts with (src/settings-map.ts). */
const FIRST_PART = { appearance: 'appearance', gaming: 'profile', remote: 'remote', general: 'general', updates: 'updates', pro: 'pro' };

async function sweepSettingsWindow(browser, theme) {
  const { ctx, page } = await open(browser, BASE, { width: 1440, theme });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  await tab(page, 'Settings');
  await axe(page, `Settings' tiles · ${theme}`);
  const groups = await page.locator('#panel-settings [data-group]').evaluateAll((ts) => ts.map((t) => [t.querySelector('.name')?.textContent.trim(), t.dataset.group]));
  checks++;
  if (groups.length !== 6) problem(`Settings window · ${theme}`, `${groups.length} tiles, not 6`);
  const ways = ['Escape', 'close', 'beside'];
  for (const [i, [name, id]] of groups.entries()) {
    const where = `Settings window · ${name} · ${theme}`;
    await page.locator(`#panel-settings [data-group="${id}"]`).click();
    await page.waitForTimeout(400);
    await inWindow(page, where, FIRST_PART[id]);
    await axe(page, where);
    await noSidewaysScroll(page, where);
    const win = page.locator('dialog.section[open]');
    // "More" opens the rest of what a setting does; "Advanced" the less used ones.
    const more = win.locator('.more-toggle').first();
    if (await more.count()) {
      await more.click();
      checks++;
      const shown = await win
        .locator('.more-text:popover-open')
        .waitFor({ timeout: 1500 })
        .then(() => true, () => false);
      const said = await page
        .waitForFunction((b) => b.getAttribute('aria-expanded') === 'true', await more.elementHandle(), { timeout: 1500 })
        .then(() => true, () => false);
      if (!said || !shown) {
        // What it saw, for a failure only CI shows (2026-12-20: Updates, twice, never here).
        const seen = await page.evaluate(() => ({
          toggles: [...document.querySelectorAll('dialog.section[open] .more-toggle')].map((b) => `${b.getAttribute('aria-label')}=${b.getAttribute('aria-expanded')}`),
          open: [...document.querySelectorAll('.more-text:popover-open')].map((p) => p.closest('dialog')?.className ?? 'outside a window'),
          windows: document.querySelectorAll('dialog[open]').length,
        }));
        problem(where, `"More" did not open (${JSON.stringify(seen)})`);
      }
      await axe(page, `${where}, More`);
      // Escape closes the bubble first, and leaves the window open.
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      checks++;
      if (await win.locator('.more-text:popover-open').count()) problem(where, 'Escape did not close "More"');
      else if (!(await page.locator('dialog.section[open]').count())) problem(where, 'Escape closed the window along with "More"');
    }
    for (const adv of await win.locator('details.adv > summary').all()) await adv.click();
    if (await win.locator('details.adv[open]').count()) await axe(page, `${where}, Advanced`);
    const way = ways[i % ways.length];
    if (way === 'Escape') await page.keyboard.press('Escape');
    else if (way === 'close') await page.getByRole('button', { name: `Close ${name}` }).click();
    // The dimmed page beside the window, near the app's left edge.
    else await page.mouse.click(8, 300);
    await page.waitForTimeout(500);
    const after = await page.evaluate((id) => ({
      open: !!document.querySelector('dialog.section[open]'),
      back: document.activeElement?.closest('[data-group]')?.getAttribute('data-group') === id,
    }), id);
    checks++;
    if (after.open) problem(where, `still open after ${way}`);
    else if (!after.back && way !== 'beside') problem(where, `the focus is not back on its tile after ${way}`);
  }
  // Remote's tabs: each shown alone; the arrow keys move along them, the focus with them.
  const win = await openGroup(page, 'remote');
  const tabs = win.getByRole('tab');
  const names = await tabs.allTextContents();
  checks++;
  if (names.length < 3) problem(`Remote's tabs · ${theme}`, `only ${names.join(', ')}`);
  for (const name of names) {
    await win.getByRole('tab', { name }).click();
    await page.waitForTimeout(200);
    checks++;
    if ((await win.getByRole('tab', { name }).getAttribute('aria-selected')) !== 'true') problem(`Remote's tabs · ${theme}`, `${name} not selected once clicked`);
    await axe(page, `Remote's ${name} tab · ${theme}`);
  }
  await win.getByRole('tab', { name: names[0] }).click();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(200);
  const moved = await page.evaluate(() => ({ focus: document.activeElement?.textContent?.trim(), selected: document.activeElement?.getAttribute('aria-selected') }));
  checks++;
  if (moved.focus !== names[1] || moved.selected !== 'true') problem(`Remote's tabs · ${theme}`, `ArrowRight left the focus on ${moved.focus}`);
  await closeGroup(page);
  await ctx.close();
}

// --- Settings' search (2.5): every setting found by its name, its window opened on it. ----------

// --- The 3.0 windows and tabs. -----------------------------------------------------------------
// A game's window (its settings and sessions), all sessions, a past benchmark run, Health's parts
// and the parts inside a Settings window. Each window: axe, no sideways scroll, closed by Escape
// with the focus back on what opened it.

/** Opens the window `opener` opens, checks it, and closes it with Escape. Returns the window. */
async function sheetChecks(page, where, opener, more = async () => {}) {
  await opener.click();
  const win = page.locator('dialog.sheet[open]');
  await win.waitFor();
  await page.waitForTimeout(500);
  checks++;
  const inside = await win.evaluate((d) => {
    const r = d.getBoundingClientRect();
    return r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1;
  });
  if (!inside) problem(where, 'the window reaches past the edge of the app');
  await axe(page, where);
  await noSidewaysScroll(page, where);
  await more(win);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.sheet[open]'));
  await page.waitForTimeout(300);
  checks++;
  if (!(await opener.evaluate((b) => b === document.activeElement))) problem(where, 'the focus is not back on what opened it');
}

/** The tabs `tabs` (a role=tablist): each shows its panel once clicked; the arrows move along. */
async function tabChecks(page, where, list) {
  const tabs = list.getByRole('tab');
  const names = (await tabs.allTextContents()).map((n) => n.trim());
  checks++;
  if (names.length < 2) problem(where, `only ${names.join(', ')}`);
  for (const name of names) {
    const t = list.getByRole('tab', { name, exact: true });
    await t.click();
    await page.waitForTimeout(400);
    checks++;
    if ((await t.getAttribute('aria-selected')) !== 'true') problem(where, `${name} not selected once clicked`);
    await axe(page, `${where} · ${name}`);
  }
  await list.getByRole('tab', { name: names[0], exact: true }).click();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(300);
  checks++;
  const now = await page.evaluate(() => document.activeElement?.textContent?.trim());
  if (now !== names[1]) problem(where, `ArrowRight moved the focus to "${now}", not ${names[1]}`);
}

async function sweepSheets(browser, theme, width) {
  const { ctx, page } = await open(browser, BASE, { width, theme });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  const at = `${theme} ${width}px`;
  await tab(page, 'Gaming');
  const game = page.locator('#game-library button.game').first();
  checks++;
  if (!(await game.count())) problem(`Gaming · ${at}`, 'no game cards');
  else {
    await sheetChecks(page, `A game's window · ${at}`, game, async (win) => {
      // Its sessions page along, 20 at a time.
      const next = win.getByRole('button', { name: /^Next/ });
      if ((await next.count()) && (await next.isEnabled())) {
        await next.click();
        await page.waitForTimeout(200);
        await axe(page, `A game's window, its next sessions · ${at}`);
      }
    });
  }
  const all = page.getByRole('button', { name: /^All sessions/ });
  checks++;
  if (!(await all.count())) problem(`Gaming · ${at}`, 'no "All sessions" button');
  else {
    await sheetChecks(page, `All sessions · ${at}`, all, async (win) => {
      for (const order of await win.locator('[role=radiogroup] [role=radio], .segmented button').all()) {
        await order.click();
        await page.waitForTimeout(150);
      }
      await axe(page, `All sessions, ordered · ${at}`);
    });
  }
  await tab(page, 'Benchmark');
  const run = page.locator('table.runs button.link').first();
  checks++;
  if (!(await run.count())) problem(`Benchmark · ${at}`, 'no past runs to open');
  else await sheetChecks(page, `A benchmark run · ${at}`, run);
  await tab(page, 'Health');
  await tabChecks(page, `Health's parts · ${at}`, page.getByRole('tablist', { name: 'Health' }));
  await noSidewaysScroll(page, `Health · ${at}`);
  // The windows with parts: each part shown alone.
  await tab(page, 'Settings');
  for (const id of ['gaming', 'general']) {
    const win = await openGroup(page, id);
    const list = win.locator('.part-tabs');
    checks++;
    if (!(await list.count())) problem(`Settings window · ${id} · ${at}`, 'no part tabs');
    else await tabChecks(page, `Settings window · ${id}'s parts · ${at}`, list);
    await closeGroup(page);
  }
  await ctx.close();
}

// --- Windows settings from Clokrix (3.0). ---------------------------------------------------
// As a laptop (`?battery=1`): System's Power card with the lid and on-battery times, Devices'
// battery health. A change shows in "Changes Clokrix made" and Undo puts it back; a new display
// mode asks to be kept, and goes back unless it is; emptying the Recycle Bin asks first.

async function sweepWindows(browser, theme, width) {
  const { ctx, page } = await open(browser, BASE, { width, theme });
  await page.goto(`${BASE}/?battery=1`);
  await page.waitForTimeout(1200);
  const at = (what) => `${what} · ${theme} ${width}px`;
  for (const t of ['System', 'Devices']) {
    await tab(page, t);
    await page.waitForTimeout(400);
    await axe(page, at(`${t}, as a laptop`));
    await noSidewaysScroll(page, at(`${t}, as a laptop`));
  }
  checks++;
  if (!(await page.locator('#dev-battery').count())) problem(at('Devices, as a laptop'), 'no battery health');
  // A change, then its Undo.
  await tab(page, 'System');
  const power = page.locator('#sys-power-settings');
  await power.getByRole('button', { name: 'Best performance' }).click();
  await page.waitForTimeout(400);
  checks++;
  if ((await power.getByRole('button', { name: 'Best performance' }).getAttribute('aria-pressed')) !== 'true') problem(at('Power mode'), 'not shown as changed');
  const changes = page.locator('#sys-changes');
  const undo = changes.getByRole('button', { name: /^Undo: Power mode/ });
  checks++;
  if (!(await undo.count())) problem(at('Changes Clokrix made'), 'the change is not listed with its Undo');
  else {
    await undo.click();
    await page.waitForTimeout(400);
    checks++;
    if (!(await changes.getByText(/^Undone: Power mode/).count())) problem(at('Changes Clokrix made'), 'Undo did not say it was done');
    await axe(page, at('Changes Clokrix made, after Undo'));
  }
  // A display mode on trial.
  await tab(page, 'Displays');
  const ds = page.locator('#disp-settings');
  await ds.getByRole('combobox', { name: /^Resolution and refresh rate/ }).first().click();
  await ds.getByRole('option', { name: /1920 × 1080, 60 Hz/ }).first().click();
  await ds.getByRole('button', { name: 'Apply' }).click();
  const keep = page.getByRole('dialog', { name: 'Keep this display mode?' });
  checks++;
  if (!(await keep.waitFor({ timeout: 2000 }).then(() => true, () => false))) problem(at('Display mode'), 'no window asks to keep it');
  else {
    await axe(page, at('Keep this display mode?'));
    await keep.getByRole('button', { name: 'Go back' }).click();
    await page.waitForTimeout(500);
    checks++;
    const shown = await ds.getByRole('combobox', { name: /^Resolution and refresh rate/ }).first().textContent();
    if (!shown?.includes('2560 × 1440, 144 Hz')) problem(at('Display mode'), `after Go back it shows ${shown?.trim()}`);
  }
  // The Recycle Bin asks first.
  await tab(page, 'Storage');
  const clean = page.locator('#stor-cleanup');
  await clean.getByRole('button', { name: 'Empty…' }).click();
  checks++;
  if (!(await clean.getByRole('group', { name: 'Empty the Recycle Bin' }).count())) problem(at('Recycle Bin'), 'emptied without asking');
  await axe(page, at('Empty the Recycle Bin?'));
  await clean.getByRole('button', { name: 'Cancel' }).click();
  await clean.getByRole('button', { name: /^Look through/ }).click();
  await clean.locator('.folders').waitFor({ timeout: 3000 }).catch(() => problem(at('Biggest folders'), 'none listed'));
  await axe(page, at('Biggest folders'));
  await noSidewaysScroll(page, at('Biggest folders'));
  await ctx.close();
}

/** Bloatware (3.3): the count, choosing, the question before each, what happened, and the Undo of
 * a service turned off. */
async function sweepBloat(browser, theme, width) {
  const at = (what) => `Bloatware ${width}px, ${theme}, ${what}`;
  const { ctx, page } = await open(browser, BASE, { width, theme });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  const expect = (ok, what, why) => {
    checks++;
    if (!ok) problem(at(what), why);
  };
  await tab(page, 'Health');
  expect(await page.getByText('Bloatware: 5 of the extras that came with the PC are running.').count(), 'Health', 'does not say how many run');
  await page.getByRole('button', { name: 'Open Bloatware' }).click();
  await page.getByText('5 bloatware programs are running now').waitFor({ timeout: 3000 }).catch(() => problem(at('count'), 'does not say how many run'));
  expect((await page.locator('#panel-bloat input[type=checkbox]:checked').count()) === 0, 'at first', 'something is chosen beforehand');
  const stop = page.locator('#panel-bloat .bar').getByRole('button', { name: /^Stop/ });
  const remove = page.locator('#panel-bloat .bar').getByRole('button', { name: /^Remove/ });
  expect((await stop.isDisabled()) && (await remove.isDisabled()), 'at first', 'Stop or Remove is on with nothing chosen');
  await page.getByRole('checkbox', { name: /^Windows telemetry/ }).check();
  await stop.click();
  expect(await page.getByRole('group', { name: 'Stop the ones chosen' }).count(), 'Stop', 'stopped without asking');
  await axe(page, at('Stop?'));
  await page.getByRole('button', { name: 'Stop them' }).click();
  await page.getByText(/DiagTrack service off/).waitFor({ timeout: 3000 }).catch(() => problem(at('Stop'), 'does not say what was done'));
  expect(await page.getByText('4 bloatware programs are running now').count(), 'Stop', 'still counted as running');
  await page.getByRole('checkbox', { name: /^MSN Weather/ }).check();
  await remove.click();
  expect(await page.getByRole('group', { name: 'Remove the ones chosen' }).count(), 'Remove', 'removed without asking');
  await axe(page, at('Remove?'));
  await noSidewaysScroll(page, at('Remove?'));
  await page.getByRole('button', { name: 'Remove them' }).click();
  await page.locator('#panel-bloat .done').getByText('Removed.').waitFor({ timeout: 3000 }).catch(() => problem(at('Remove'), 'does not say it was removed'));
  expect((await page.getByRole('checkbox', { name: /^MSN Weather/ }).count()) === 0, 'Remove', 'still listed');
  await axe(page, at('after both'));
  await page.getByRole('button', { name: 'See Changes Clokrix made' }).click();
  const changes = page.locator('#sys-changes');
  // Two services, one line (3.6.3): two of them would stop the click.
  await changes.getByRole('button', { name: 'Undo: Windows telemetry service: off' }).click();
  await tab(page, 'Bloatware');
  await page.getByRole('checkbox', { name: /^Windows telemetry/ }).waitFor({ timeout: 3000 }).catch(() => problem(at('Undo'), 'the service is not back'));
  await ctx.close();
}

/** Tuning a game (3.3): the low one marked, its goal, the button, what it did and its Undo; and
 * the hidden slowdowns. */
async function sweepTuning(browser, theme, width) {
  const at = (what) => `Tuning ${width}px, ${theme}, ${what}`;
  const { ctx, page } = await open(browser, BASE, { width, theme });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  const expect = (ok, what, why) => {
    checks++;
    if (!ok) problem(at(what), why);
  };
  await tab(page, 'Gaming');
  const slow = page.locator('#game-slowdowns');
  await slow.getByText(/driver is \d+ months old/).waitFor({ timeout: 3000 }).catch(() => problem(at('Hidden slowdowns'), 'the old driver is not found'));
  expect(await slow.getByText('A second display runs at 60 Hz, but it can do 144').count(), 'Hidden slowdowns', 'the slow display is not found');
  const card = page.locator('button.game').filter({ hasText: 'Cyberpunk' });
  expect(await card.getByText('Low FPS').count(), 'the game’s card', 'not marked as low');
  await card.click();
  const sheet = page.getByRole('dialog', { name: /Cyberpunk/ });
  await sheet.getByText(/^Runs at \d+ FPS, under your goal of 144$/).waitFor({ timeout: 3000 }).catch(() => problem(at('verdict'), 'does not say how it runs'));
  expect(await sheet.getByText('Ray tracing off').count(), 'tips', 'no settings suggested');
  await axe(page, at('before'));
  await noSidewaysScroll(page, at('before'));
  await sheet.getByRole('button', { name: 'Tune this game' }).click();
  await sheet.getByRole('button', { name: 'Undo tuning' }).waitFor({ timeout: 3000 }).catch(() => problem(at('Tune'), 'does not say it was tuned'));
  expect(await sheet.getByText(/^Tuned\. Close Cyberpunk 2077 once/).count(), 'Tune', 'does not say the game’s own settings wait');
  await axe(page, at('after'));
  await sheet.getByRole('button', { name: 'Undo tuning' }).click();
  await sheet.getByRole('button', { name: 'Tune this game' }).waitFor({ timeout: 3000 }).catch(() => problem(at('Undo'), 'the button is not back'));
  await sheet.getByRole('combobox', { name: /^FPS goal/ }).click();
  await sheet.getByRole('option', { name: 'Goal: 60 FPS' }).click();
  await sheet.getByText('at your goal of 60').waitFor({ timeout: 3000 }).catch(() => problem(at('goal'), 'a lower goal changes nothing'));
  expect((await sheet.getByText('Ray tracing off').count()) === 0, 'goal', 'still suggests settings');
  await axe(page, at('at its goal'));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  expect((await card.getByText('Low FPS').count()) === 0, 'the game’s card', 'still marked as low');
  await page.locator('button.game').filter({ hasText: 'Hades' }).click();
  await page.getByRole('dialog', { name: /Hades/ }).getByText(/82 → \d+ FPS \(\+\d+%\)/).waitFor({ timeout: 3000 }).catch(() => problem(at('what it gained'), 'before and after are not shown'));
  await ctx.close();
}

/** The games installed (3.4): each store's named, found by a word, started, and tuned first. */
async function sweepLibrary(browser, theme, width) {
  const at = (what) => `Game library · ${what} · ${theme} ${width}px`;
  const { ctx, page } = await open(browser, BASE, { width, theme });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  const expect = (ok, what, why) => {
    checks++;
    if (!ok) problem(at(what), why);
  };
  await tab(page, 'Gaming');
  const lib = page.locator('#game-library');
  const tiles = lib.locator('li.tile');
  await lib.getByRole('button', { name: 'Show all 14 games' }).waitFor({ timeout: 3000 }).catch(() => problem(at('list'), 'does not offer the rest'));
  expect((await tiles.count()) === 12, 'list', `${await tiles.count()} games shown at first, not 12`);
  // Asked for as they come near.
  await lib.scrollIntoViewIfNeeded();
  await lib.locator('.cover img').first().waitFor({ timeout: 3000 }).catch(() => {});
  expect((await lib.locator('.cover img').count()) >= 1, 'covers', "no cover from Steam's pictures");
  await axe(page, at('list'));
  await noSidewaysScroll(page, at('list'));
  await lib.getByRole('button', { name: 'Show all 14 games' }).click();
  expect((await tiles.count()) === 14, 'Show all', `${await tiles.count()} games shown, not 14`);
  // One whose program could not be told can be started, and has no window or tuning.
  const older = tiles.filter({ hasText: 'An Older Game' });
  expect((await older.getByRole('button').count()) === 1, 'no program', 'offers more than Play');
  const find = lib.getByRole('searchbox', { name: 'Find a game' });
  await find.fill('nothing like this');
  await lib.getByText('No game here has').waitFor({ timeout: 2000 }).catch(() => problem(at('Find'), 'says nothing when none is found'));
  await find.fill('baldur');
  expect((await tiles.count()) === 1, 'Find', `${await tiles.count()} found, not 1`);
  await tiles.getByRole('button', { name: 'Tune and play' }).click();
  await lib.getByText(/^Tuned Baldur's Gate 3, \d+ changes?\. Starting it now\.$/).waitFor({ timeout: 3000 }).catch(() => problem(at('Tune and play'), 'does not say what it did'));
  await tiles.getByText('Tuned', { exact: true }).waitFor({ timeout: 3000 }).catch(() => problem(at('Tune and play'), 'the game is not marked as tuned'));
  expect((await tiles.getByRole('button', { name: 'Tune and play' }).count()) === 0, 'Tune and play', 'still offered once tuned');
  // Not measured yet, so its looks were left alone.
  await tiles.locator('button.game').click();
  const sheet = page.getByRole('dialog', { name: /Baldur's Gate 3/ });
  await sheet.getByRole('button', { name: 'Undo tuning' }).waitFor({ timeout: 3000 }).catch(() => problem(at('its window'), 'no Undo'));
  expect((await sheet.getByText('Not measured yet').count()) === 1, 'its window', 'does not say it was not measured');
  await axe(page, at('its window'));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await tiles.getByRole('button', { name: "Play Baldur's Gate 3" }).click();
  await lib.getByText("Starting Baldur's Gate 3.").waitFor({ timeout: 3000 }).catch(() => problem(at('Play'), 'does not say it starts'));
  await ctx.close();
}

/** Game clips (3.6): turned on, how it goes, one saved, one deleted, and the card's other states. */
async function sweepClips(browser, theme, width) {
  const at = (what) => `Game clips · ${what} · ${theme} ${width}px`;
  const expect = (ok, what, why) => {
    checks++;
    if (!ok) problem(at(what), why);
  };
  const card = async (query) => {
    const { ctx, page } = await open(browser, BASE, { width, theme });
    await page.goto(`${BASE}/${query}`);
    await page.waitForTimeout(1200);
    await tab(page, 'Gaming');
    return { ctx, page, c: page.locator('#game-clips') };
  };
  {
    const { ctx, page, c } = await card('');
    const turn = c.getByRole('switch', { name: /^Keep the last moments/ });
    await turn.waitFor({ timeout: 4000 }).catch(() => problem(at('off'), 'no switch'));
    expect(!(await turn.isChecked()), 'off', 'it is on before it was asked for');
    expect((await c.getByRole('combobox').count()) === 0, 'off', 'offers its choices while off');
    await turn.click();
    await c.getByText(/^Recording Cyberpunk 2077: 1920 × 1080 at 60 FPS, encoded by your NVIDIA graphics card\.$/).waitFor({ timeout: 3000 }).catch(() => problem(at('on'), 'does not say how it records'));
    await c.scrollIntoViewIfNeeded();
    await c.locator('.watch img').first().waitFor({ timeout: 3000 }).catch(() => problem(at('on'), 'no clip has a picture'));
    await axe(page, at('on'));
    await noSidewaysScroll(page, at('on'));
    const clips = c.getByRole('list', { name: 'Saved clips' }).getByRole('listitem');
    expect((await clips.count()) === 6, 'clips', `${await clips.count()} shown at first, not 6`);
    await c.getByRole('combobox', { name: 'Length' }).click();
    await page.getByRole('option', { name: 'Last minute' }).click();
    await c.getByRole('button', { name: 'Save the last minute' }).click();
    await c.getByText('Clip saved.').waitFor({ timeout: 3000 }).catch(() => problem(at('save'), 'does not say it saved'));
    const first = clips.first();
    await first.getByText('Cyberpunk 2077').waitFor({ timeout: 3000 }).catch(() => problem(at('save'), 'the new clip is not first'));
    await first.getByRole('button', { name: 'Copy' }).click();
    await c.getByText(/^Copied\./).waitFor({ timeout: 3000 }).catch(() => problem(at('copy'), 'does not say it copied'));
    await first.getByRole('button', { name: /^Delete Cyberpunk 2077/ }).click();
    await axe(page, at('asked to delete'));
    await first.getByRole('button', { name: 'Delete', exact: true }).click();
    await c.getByText('Moved to the Recycle Bin.').waitFor({ timeout: 3000 }).catch(() => problem(at('delete'), 'does not say where it went'));
    await page.waitForTimeout(300);
    expect((await clips.filter({ hasText: 'Cyberpunk 2077' }).count()) === 0, 'delete', 'the clip is still listed');
    await ctx.close();
  }
  for (const [query, words] of [
    ['cpu', /takes some speed from the game/],
    ['away', /is not in front/],
    ['failed', /cannot be recorded/],
    ['key', /Another program already uses Alt \+ F8/],
    ['idle', /^Ready\./],
  ]) {
    const { ctx, page, c } = await card(`?clips=${query}`);
    await c.getByText(words).waitFor({ timeout: 4000 }).catch(() => problem(at(query), 'does not say so'));
    const can = await c.getByRole('button', { name: /^Save the last/ }).isEnabled();
    expect(can === ['cpu', 'away', 'key'].includes(query), query, can ? 'offers to save nothing' : 'does not offer to save');
    await axe(page, at(query));
    await noSidewaysScroll(page, at(query));
    await ctx.close();
  }
}

/** The sensor screen (3.5): its window on a case's strip, upright and small, and its card. */
async function sweepSensorScreen(browser, theme) {
  const at = (what) => `Sensor screen · ${what} · ${theme}`;
  const expect = (ok, what, why) => {
    checks++;
    if (!ok) problem(at(what), why);
  };
  // On the longest day there is in English, whatever day this runs (23 December 2026, a Wednesday,
  // found the date over the dial beside it), and in Portuguese, whose days are longer.
  for (const [width, height, locale] of [[1920, 480], [480, 1280], [800, 480], [480, 1280, 'pt-BR'], [800, 480, 'pt-BR']]) {
    const what = `${width} × ${height}${locale ? `, ${locale}` : ''}`;
    const { ctx, page } = await open(browser, BASE, { width, theme, locale });
    await page.clock.setFixedTime(new Date('2026-09-30T21:26:00'));
    await page.setViewportSize({ width, height });
    await page.goto(`${BASE}/#sensor-screen`);
    await page.getByRole('img', { name: /^CPU usage: \d+ %$/ }).waitFor({ timeout: 6000 }).catch(() => problem(at(what), 'no CPU usage'));
    await axe(page, at(what));
    // Every tile whole, and none over another.
    const boxes = await page.locator('.face .tile > *').evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.top, r.right, r.bottom]));
    expect(boxes.length === 6, what, `${boxes.length} tiles, not 6`);
    expect(boxes.every(([l, t, r, b]) => l >= -1 && t >= -1 && r <= width + 1 && b <= height + 1), what, 'a tile runs off the display');
    const over = boxes.some((a, i) => boxes.some((b, j) => j > i && a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1));
    expect(!over, what, 'two tiles overlap');
    const inside = await page.locator('.face .words > *').evaluateAll((l) =>
      l.map((e) => [e.getBoundingClientRect(), e.closest('.tile').getBoundingClientRect()]).map(([r, t]) => r.left >= t.left - 1 && r.right <= t.right + 1),
    );
    expect(inside.length === 4 && inside.every(Boolean), what, 'the time, the date or the frame rate is wider than its tile');
    await ctx.close();
  }
  for (const width of [1440, 390]) {
    const what = `its card, ${width}px`;
    const { ctx, page } = await open(browser, BASE, { width, theme });
    await page.goto(`${BASE}/`);
    await page.waitForTimeout(1200);
    await tab(page, 'Widgets');
    const card = page.locator('#sensor-screen');
    await card.getByRole('button', { name: 'Show it on that display' }).click();
    await card.getByRole('button', { name: 'Turn it off' }).waitFor({ timeout: 3000 }).catch(() => problem(at(what), 'did not turn on'));
    await axe(page, at(what));
    await noSidewaysScroll(page, at(what));
    await card.getByRole('button', { name: 'Remove Memory load' }).click();
    await page.waitForTimeout(300);
    const picked = card.getByRole('list', { name: 'Readings on the sensor screen' }).getByRole('listitem');
    expect((await picked.count()) === 4, what, `${await picked.count()} readings after one was removed, not 4`);
    expect((await card.getByRole('img', { name: /^Memory load/ }).count()) === 0, what, 'the preview still shows it');
    await card.getByRole('combobox', { name: 'Add a reading' }).click();
    await page.getByRole('option', { name: 'CPU power' }).click();
    await page.waitForTimeout(300);
    expect((await card.getByRole('img', { name: /^CPU power/ }).count()) === 1, what, 'the preview does not show the one added');
    await card.getByRole('button', { name: 'Turn it off' }).click();
    await card.getByRole('button', { name: 'Show it on that display' }).waitFor({ timeout: 3000 }).catch(() => problem(at(what), 'did not turn off'));
    await ctx.close();
  }
  {
    // One display: nothing is offered over the desktop.
    const { ctx, page } = await open(browser, BASE, { width: 1440, theme });
    await page.goto(`${BASE}/?displays=1`);
    await page.waitForTimeout(1200);
    await tab(page, 'Widgets');
    const card = page.locator('#sensor-screen');
    await card.getByText('Connect a second display to use it.').waitFor({ timeout: 3000 }).catch(() => problem(at('one display'), 'does not say to connect another'));
    expect(await card.getByRole('button', { name: 'Show it on that display' }).isDisabled(), 'one display', 'offers to cover the desktop');
    await ctx.close();
  }
}

async function sweepSettingsSearch(browser) {
  const { ctx, page } = await open(browser, BASE, { width: 1440, theme: 'dark' });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  await tab(page, 'Settings');
  // Reach from anywhere on, for Remote's Screen and Wake tabs.
  const remote = await openGroup(page, 'remote');
  await remote.getByRole('button', { name: 'Turn on reach from anywhere…' }).click();
  await remote.getByRole('button', { name: 'Turn on reach from anywhere', exact: true }).click();
  await remote.getByRole('tab', { name: 'Wake' }).waitFor();
  await closeGroup(page);
  const box = page.getByRole('combobox', { name: 'Search settings' });
  await box.fill('fahrenheit');
  await page.waitForTimeout(200);
  await axe(page, 'Settings search, results');
  checks++;
  const top = await page.locator('#settings-found [role="option"]').first().textContent();
  if (!top?.startsWith('Temperature unit')) problem('Settings search · fahrenheit', `the first result is "${top}"`);
  await box.fill('nothing like this');
  await page.waitForTimeout(200);
  checks++;
  if (!(await page.getByText('Nothing in Settings matches').count())) problem('Settings search · no match', 'says nothing');
  checks++;
  if (SETTINGS_INDEX.length < 30) problem('Settings search', `only ${SETTINGS_INDEX.length} settings read from settings-map.ts`);
  for (const s of SETTINGS_INDEX) {
    const where = `Settings search · ${s.label}`;
    await box.fill(s.label);
    await page.waitForTimeout(150);
    const first = await page.locator('#settings-found [role="option"]').first().getAttribute('id');
    checks++;
    if (first !== `found-${s.id}`) {
      problem(where, `the first result is ${first}`);
      continue;
    }
    await box.press('Enter');
    await page.waitForTimeout(700);
    // Clokrix Pro's is its whole window.
    await inWindow(page, where, s.id === 'set-pro' ? 'pro' : s.id);
    if (s.id !== 'set-pro') {
      checks++;
      if (!(await page.locator(`dialog.section[open] #${s.id}.ringed`).count())) problem(where, 'not ringed');
    }
    await closeGroup(page);
  }
  await ctx.close();
}

// --- Long lists shown short (2.5): Health's events and what phones did. -------------------------

async function sweepLists(browser) {
  const { ctx, page } = await open(browser, BASE, { width: 1440, theme: 'dark' });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  const count = async (rows, where, want) => {
    checks++;
    const n = await rows.count();
    if (n !== want) problem(where, `${n} listed, not ${want}`);
  };
  await tab(page, 'Health');
  const events = page.locator('ol.events > li');
  await events.first().waitFor();
  await count(events, 'Health events', 5);
  await page.getByRole('button', { name: /^Show all \d+ events$/ }).click();
  await count(events, 'Health events, all', 9);
  await axe(page, 'Health events, all');
  await page.getByRole('group', { name: 'Show events about' }).getByRole('button', { name: /^GPU/ }).click();
  await count(events, 'Health events, GPU only', 2);
  checks++;
  if (await page.getByRole('button', { name: 'Show fewer' }).count()) problem('Health events, GPU only', 'still offers Show fewer');
  await tab(page, 'Settings');
  const win = await openGroup(page, 'remote');
  await win.getByRole('tab', { name: 'Activity' }).click();
  const recent = win.locator('ul.recent > li');
  await recent.first().waitFor();
  await count(recent, 'Recent from your phones', 3);
  await win.getByRole('button', { name: /^Show all \d+ actions$/ }).click();
  await count(recent, 'Recent from your phones, all', 7);
  await ctx.close();
}

// --- Clokrix Free and Pro (2.5), in the preview's stand-in. ------------------------------------
// Free: every view but the Dashboard and Settings shows what Pro adds, with a lock in the
// sidebar; Settings' Pro sections the same, in their window; a key turns Pro on. The trial: its
// chip, leading to Settings → Clokrix Pro. Its end: said once, in a dialog. A monthly plan: when it is
// charged next, cancelled after a question, and Pro for life in its place.

async function sweepFree(browser, theme) {
  const at = (what) => `Free · ${what} · ${theme}`;
  {
    const { ctx, page } = await open(browser, BASE, { width: 1440, theme });
    await page.goto(`${BASE}/?edition=free`);
    await page.waitForTimeout(1200);
    const locks = await page.locator('.sidebar [role="tab"] .lock').count();
    checks++;
    // 18 from 2.6: Lighting; 19 from 3.3: Bloatware.
    if (locks !== 19) problem(at('Sidebar'), `${locks} views marked Pro, not 19`);
    await tab(page, 'Health');
    const panel = page.locator('#panel-health');
    checks++;
    if (!(await panel.getByRole('heading', { name: 'Health is part of Clokrix Pro' }).count())) problem(at('Health'), 'no Pro screen');
    // The two ways to pay (the owner, 2026-12-22), each with its price.
    checks++;
    for (const name of [/^Monthly \$5\.99 a month/, /^For life \$100 once/]) {
      if (!(await panel.getByRole('button', { name }).count())) problem(at('Health'), `no button ${name}`);
    }
    if (await page.locator('ol.events').count()) problem(at('Health'), "Health's own content shows");
    await axe(page, at('Health'));
    await noSidewaysScroll(page, at('Health'));
    await tab(page, 'Dashboard');
    checks++;
    if (await page.locator('#panel-dashboard').getByText('part of Clokrix Pro').count()) problem(at('Dashboard'), 'the Dashboard is locked');
    // A Pro group of Settings (its tile marked), then the Pro card, each in its window.
    await tab(page, 'Settings');
    checks++;
    if (!(await page.locator('#panel-settings [data-group="remote"]').getByText('part of Pro').count())) problem(at('Remote tile'), 'not marked Pro');
    await openGroup(page, 'remote');
    checks++;
    if (!(await page.locator('dialog.section[open]').getByText('Part of Clokrix Pro.').count())) problem(at('Remote'), 'no Pro note in its window');
    await axe(page, at('Remote section'));
    await page.locator('dialog.section[open]').getByRole('button', { name: 'Enter a key' }).click();
    await page.waitForTimeout(500);
    await inWindow(page, at('Enter a key'), 'pro');
    await axe(page, at('Clokrix Pro card'));
    const win = page.locator('dialog.section[open]');
    await win.getByLabel('Already have a key?').fill('not a key at all, sorry');
    await win.getByRole('button', { name: 'Turn Pro on' }).click();
    checks++;
    await win.getByRole('alert').waitFor({ timeout: 3000 }).catch(() => problem(at('Wrong key'), 'no error shown'));
    await win.getByLabel('Already have a key?').fill('clkx 7q4ma 2b9xk p0rtn 8c3vd');
    await win.getByRole('button', { name: 'Turn Pro on' }).click();
    checks++;
    await win.getByText('Pro is on for this PC').waitFor({ timeout: 3000 }).catch(() => problem(at('Key entered'), 'Pro did not turn on'));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    await tab(page, 'Health');
    checks++;
    if (await page.locator('.sidebar [role="tab"] .lock').count()) problem(at('Pro'), 'views still marked Pro after the key');
    if (!(await page.locator('ol.events').count())) problem(at('Pro'), 'Health did not open after the key');
    await ctx.close();
  }
  {
    // The trial: its chip, to the Pro card.
    const { ctx, page } = await open(browser, BASE, { width: 1440, theme });
    await page.goto(`${BASE}/?edition=trial`);
    await page.waitForTimeout(1200);
    const chip = page.getByRole('button', { name: /^Pro trial · \d+ days left$/ });
    checks++;
    if (!(await chip.count())) problem(at('Trial chip'), 'not in the top bar');
    else {
      await chip.click();
      await page.waitForTimeout(800);
      await inWindow(page, at('Trial chip'), 'pro');
      await axe(page, at('Trial card'));
    }
    await ctx.close();
  }
  for (const width of [1440, 390]) {
    // Pro month by month.
    const { ctx, page } = await open(browser, BASE, { width, theme });
    await page.goto(`${BASE}/?edition=monthly`);
    await page.waitForTimeout(1200);
    await tab(page, 'Settings');
    await openGroup(page, 'pro');
    await inWindow(page, at(`Monthly · ${width}px`), 'pro');
    const win = page.locator('dialog.section[open]');
    const says = (text, what) => win.getByText(text).waitFor({ timeout: 3000 }).catch(() => problem(at(`Monthly · ${width}px`), what));
    checks++;
    await says('It is charged again on', 'does not say when it is charged');
    if (await win.getByRole('button', { name: /^Monthly/ }).count()) problem(at(`Monthly · ${width}px`), 'offers a second monthly plan');
    await axe(page, at(`Monthly · ${width}px`));
    await win.getByRole('button', { name: 'Cancel the monthly plan…' }).click();
    await says('Cancel the monthly plan?', 'cancelled without asking');
    await axe(page, at(`Monthly, cancelling · ${width}px`));
    await win.getByRole('button', { name: 'Cancel the plan' }).click();
    await says('when your monthly plan ends. Nothing more is charged.', 'does not say it was cancelled');
    if (await win.getByRole('button', { name: /^Cancel the monthly/ }).count()) problem(at(`Monthly · ${width}px`), 'still offers to cancel');
    // What is left of it, counted down in the top bar on every view (3.6.1), and back to its card.
    checks++;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await tab(page, 'Dashboard');
    const chip = page.locator('header.top').getByRole('button', { name: 'Pro · 12 days left' });
    if (!(await chip.count())) {
      problem(at(`Cancelled · ${width}px`), 'what is left is not in the top bar');
      await tab(page, 'Settings');
      await openGroup(page, 'pro');
    } else {
      await axe(page, at(`Cancelled · ${width}px`));
      await noSidewaysScroll(page, at(`Cancelled · ${width}px`));
      await chip.click();
      await page.waitForTimeout(800);
      await inWindow(page, at(`Cancelled chip · ${width}px`), 'pro');
    }
    await win.getByRole('button', { name: /^For life/ }).click();
    await win.getByText('Pro is on for this PC, for life.').waitFor({ timeout: 7000 }).catch(() => problem(at(`Monthly · ${width}px`), 'not for life once paid'));
    if (await chip.count()) problem(at(`For life · ${width}px`), 'still counts down');
    await noSidewaysScroll(page, at(`Monthly · ${width}px`));
    await ctx.close();
  }
  {
    // What is left goes down by itself while Clokrix stays open: days, then hours (3.6.1).
    const { ctx, page } = await open(browser, BASE, { width: 1440, theme });
    await page.clock.install();
    await page.goto(`${BASE}/?edition=trial`);
    const left = (text) =>
      page.locator('header.top').getByRole('button', { name: text, exact: true }).waitFor({ timeout: 5000 }).catch(() => problem(at('Counting down'), `not "${text}"`));
    checks++;
    await page.clock.runFor(1500);
    await left('Pro trial · 6 days left');
    await page.clock.fastForward(2 * 86_400_000);
    await left('Pro trial · 4 days left');
    await page.clock.fastForward(3 * 86_400_000 - 3_600_000);
    await left('Pro trial · 2 hours left');
    await ctx.close();
  }
  {
    // The trial's end: said once.
    const { ctx, page } = await open(browser, BASE, { width: 1440, theme });
    await page.goto(`${BASE}/?edition=ended`);
    const ended = page.getByRole('dialog', { name: 'Your Clokrix Pro trial has ended' });
    await ended.waitFor({ timeout: 5000 }).catch(() => problem(at('Trial ended'), 'not said'));
    await page.waitForTimeout(400);
    await axe(page, at('Trial ended'));
    await ended.getByRole('button', { name: 'Not now' }).click();
    await page.waitForTimeout(300);
    checks++;
    if (await ended.isVisible()) problem(at('Trial ended'), 'still shows after Not now');
    await ctx.close();
  }
}

// --- A view shows where it was left (2.0.4). ----------------------------------------------------
// The views share the window's scroll, and each opened as far down as the one before it was: with
// the Dashboard scrolled to 800 px, Settings opened 800 px down; with Settings at 1,000, Health.
// (Settings is its tiles since 2.5, too short to scroll: Hardware, 300 px down, stands in for it.)

async function sweepViewScroll(browser) {
  const { ctx, page } = await open(browser, BASE, { width: 1440, theme: 'dark' });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  const y = () => page.evaluate(() => Math.round(scrollY));
  const scroll = (top) => page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), top);
  const at = async (where, want) => {
    checks++;
    const got = await y();
    if (Math.abs(got - want) > 2) problem(`View scroll · ${where}`, `it shows ${got} px down, not ${want}`);
  };
  await scroll(800);
  const dashboard = await y();
  await tab(page, 'Hardware');
  await page.waitForTimeout(600);
  await at('Hardware, first shown, after the Dashboard was scrolled', 0);
  await scroll(300);
  await tab(page, 'Health');
  await at('Health, first shown, after Hardware was scrolled', 0);
  await tab(page, 'Hardware');
  await at('Hardware again', 300);
  await tab(page, 'Dashboard');
  await at('the Dashboard again', dashboard);
  await ctx.close();
}

// --- Reduced motion: no CSS animation runs. ----------------------------------------------------

async function sweepMotion(browser) {
  const { ctx, page } = await open(browser, BASE, { width: 1440, theme: 'dark', motion: 'reduce' });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1200);
  const still = () =>
    page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName ?? a.constructor.name));
  for (const t of ['Dashboard', 'Cooling', 'Gaming', 'Widgets', 'Settings']) {
    await tab(page, t);
    const running = await still();
    checks++;
    if (running.length) problem(`Reduced motion · ${t}`, `still animating: ${running.join(', ')}`);
  }
  // A Settings group's window shows and goes at once.
  await page.locator('#panel-settings [data-group="general"]').click();
  const opening = await still();
  checks++;
  if (opening.length) problem('Reduced motion · Settings window', `animating as it opens: ${opening.join(', ')}`);
  await page.keyboard.press('Escape');
  checks++;
  if (await page.evaluate(() => !!document.querySelector('dialog.section[open]'))) {
    problem('Reduced motion · Settings window', 'not closed at once on Escape');
  }
  await ctx.close();
}

// --- Glass (2.5; always on from 3.0): the see-through window, Frosted and Clear at the ends of --
// the slider over the darkest and lightest behind, and only the system making it solid. -------

/** Windows' Acrylic as themes.ts models it (`acrylicUnder`): over a black and a white wallpaper. */
const ACRYLIC = { dark: ['#252525', '#4c4c4c'], light: ['#d6d6d6', '#fcfcfc'] };

async function sweepGlass(browser) {
  const glassOf = (page) =>
    page.evaluate(() => ({
      glass: document.documentElement.dataset.glass,
      blurred: [...document.querySelectorAll('body *')].filter((el) => getComputedStyle(el).backdropFilter !== 'none').length,
    }));
  // The see-through window (Windows 11): Frosted over the lightest and darkest the Acrylic gets,
  // and Clear over pure black and pure white, each at the default and at the most transparent.
  // Past where the page carries text, text placed on it sits on a plate (themes.ts).
  const cases = [];
  for (const theme of THEMES) {
    for (const transparency of [50, 80]) {
      for (const under of ACRYLIC[theme]) cases.push({ theme, transparency, glassKind: 'frosted', under });
      for (const under of ['#000000', '#ffffff']) cases.push({ theme, transparency, glassKind: 'clear', under });
    }
  }
  for (const c of cases) {
    const url = `${BASE}/?window=see-through`;
    const { ctx, page } = await open(browser, url, { width: 1440, theme: c.theme, glassKind: c.glassKind, transparency: c.transparency });
    await page.goto(url);
    await page.waitForTimeout(1200);
    await page.addStyleTag({ content: `:root[data-window='see-through'] { background: ${c.under} !important; } #sim-behind { display: none !important; }` });
    const name = `Glass · ${c.glassKind} ${c.transparency}% over ${c.under} · ${c.theme}`;
    checks++;
    const marks = await page.evaluate(() => [document.documentElement.dataset.window, document.documentElement.dataset.glassKind]);
    if (marks[0] !== 'see-through' || marks[1] !== c.glassKind) problem(name, `marked ${JSON.stringify(marks)}`);
    for (const t of ['Dashboard', 'Health', 'Gaming', 'Benchmark', 'Settings']) {
      await tab(page, t);
      await page.waitForTimeout(800);
      await axe(page, `${name} · ${t}`);
    }
    await ctx.close();
  }
  // The system asking for less transparency makes the surfaces solid.
  {
    const { ctx, page } = await open(browser, BASE, { width: 1440, theme: 'dark' });
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
    await page.goto(`${BASE}/`);
    await page.waitForTimeout(1200);
    const reduced = await glassOf(page);
    checks++;
    if (reduced.glass !== 'off' || reduced.blurred) problem('Glass · reduced transparency', `still on: ${JSON.stringify(reduced)}`);
    await ctx.close();
  }
  // Appearance: no switch turns the glass off (3.0); the slider and Frosted / Clear set it.
  {
    const { ctx, page } = await open(browser, `${BASE}/?window=see-through`, { width: 1440, theme: 'dark' });
    await page.goto(`${BASE}/?window=see-through`);
    await page.waitForTimeout(1200);
    await tab(page, 'Settings');
    await openGroup(page, 'appearance');
    checks++;
    if (await page.getByRole('switch', { name: /Glass effects/ }).count()) problem('Glass · Appearance', 'a switch still turns the glass off');
    const base = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--glass-base'));
    const slider = page.getByRole('slider', { name: /Background transparency/ });
    await slider.fill('80');
    await page.waitForTimeout(400);
    checks++;
    if (!/ \/ 20%\)$/.test(await base())) problem('Glass · transparency slider', `base at 80%: ${await base()}`);
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await page.waitForFunction(() => document.documentElement.dataset.glassKind === 'clear', null, { timeout: 3000 }).catch(() => {});
    checks++;
    if ((await page.evaluate(() => document.documentElement.dataset.glassKind)) !== 'clear') problem('Glass · Frosted / Clear', 'Clear not applied');
    await axe(page, 'Glass · Appearance with Clear at 80%');
    for (const name of ['Light', 'Auto', 'Dark']) {
      await page.getByRole('radio', { name: new RegExp(`^${name}`) }).check();
      await page.waitForTimeout(300);
    }
    checks++;
    if ((await page.evaluate(() => document.documentElement.dataset.theme)) !== 'dark') problem('Glass · Theme', 'not back on Dark');
    await ctx.close();
  }
  // Windows' Transparency effects off: solid, and Appearance says why.
  {
    const { ctx, page } = await open(browser, `${BASE}/?transparency=off`, { width: 1440, theme: 'dark' });
    await page.goto(`${BASE}/?transparency=off`);
    await page.waitForTimeout(1200);
    await tab(page, 'Settings');
    await openGroup(page, 'appearance');
    const slider = page.getByRole('slider', { name: /Background transparency/ });
    await slider.waitFor();
    const state = {
      ...(await glassOf(page)),
      disabled: await slider.isDisabled(),
      says: await page.getByText('Windows’ Transparency effects are off').count(),
    };
    checks++;
    if (state.glass !== 'off' || !state.disabled || !state.says) problem('Glass · Windows off', JSON.stringify(state));
    await ctx.close();
  }
}

// --- Run. ---------------------------------------------------------------------------------------

const server = spawn(process.execPath, [`${root}node_modules/vite/bin/vite.js`, 'preview', '--port', String(PORT), '--strictPort'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'inherit'],
});
const stop = () => server.kill();
process.on('exit', stop);

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(BASE)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('vite preview did not start');
}

// --- The page as a Mac (3.1): no Windows-only view, card or setting; the rest as clean. ----------

const MAC_TABS = TABS.filter((t) => !['Cooling', 'GPU tuning', 'Gaming', 'Lighting', 'Bloatware'].includes(t)).map((t) => (t === 'My PC' ? 'My Mac' : t));
/** What a Mac's Settings leaves out (src/settings-map.ts): the Gaming and overlay group, the sensor
 * service, and Remote's Screen and Wheel. */
const MAC_LEAVES_OUT = (s) => ['profile', 'gaming', 'overlay', 'service'].includes(s.part) || ['screen', 'wheel'].includes(s.tab);

async function sweepMac(browser, theme, width) {
  // Screen Recording off, as on a Mac that has not allowed it yet.
  const { ctx, page } = await open(browser, `${BASE}/?mac&norecording`, { width, theme });
  await page.goto(`${BASE}/?mac&norecording`);
  await page.waitForTimeout(1200);
  const at = (t) => `Mac · ${t} · ${theme} ${width}px`;
  const names = await page.getByRole('tab').evaluateAll((ts) => ts.map((t) => t.textContent?.trim() ?? ''));
  for (const t of ['Cooling', 'GPU tuning', 'Gaming', 'Lighting', 'My PC']) {
    checks++;
    if (names.some((n) => n.startsWith(t))) problem(at('views'), `shows ${t}`);
  }
  for (const t of MAC_TABS) {
    await tab(page, t);
    await axe(page, at(t));
    await noSidewaysScroll(page, at(t));
    await cardsPacked(page, at(t));
  }
  // Settings: no Gaming and overlay tile; each window clean.
  await tab(page, 'Settings');
  const groups = await page.locator('#panel-settings [data-group]').evaluateAll((ts) => ts.map((t) => t.dataset.group));
  checks++;
  if (groups.includes('gaming') || groups.length !== 5) problem(at('Settings'), `tiles ${groups.join(', ')}`);
  for (const id of groups) {
    await openGroup(page, id);
    await inWindow(page, at(`Settings · ${id}`), FIRST_PART[id]);
    await axe(page, at(`Settings · ${id}`));
    await noSidewaysScroll(page, at(`Settings · ${id}`));
    if (id === 'remote') {
      const tabs = await page.locator('dialog.section[open] [role="tab"]').evaluateAll((ts) => ts.map((t) => t.textContent?.trim() ?? ''));
      checks++;
      if (tabs.some((t) => /^(Screen|Wheel)/.test(t))) problem(at('Settings · remote'), `tabs ${tabs.join(', ')}`);
    }
    if (id === 'general') {
      checks++;
      if (await page.locator('dialog.section[open] #set-service').count()) problem(at('Settings · general'), 'shows the sensor service');
    }
    if (id === 'appearance') {
      // The accent following the window behind says Screen Recording is needed, and how.
      await page.locator('dialog.section[open]').getByRole('button', { name: 'The window behind' }).click();
      const note = page.locator('dialog.section[open] [role="status"]', { hasText: 'Screen Recording' });
      checks++;
      if (!(await note.waitFor({ timeout: 2000 }).then(() => true, () => false))) problem(at('Settings · appearance'), 'no word of Screen Recording');
      await axe(page, at('Settings · appearance, Screen Recording off'));
      await noSidewaysScroll(page, at('Settings · appearance, Screen Recording off'));
    }
    await closeGroup(page);
  }
  await ctx.close();
}

/** Settings' search as a Mac: each of its settings found by a Mac's name and opened ringed; none
 * it leaves out found. */
async function sweepMacSettings(browser) {
  const { ctx, page } = await open(browser, `${BASE}/?mac`, { width: 1440, theme: 'dark' });
  await page.goto(`${BASE}/?mac`);
  await page.waitForTimeout(1200);
  await tab(page, 'Settings');
  // Reach from anywhere on, for Remote's Wake tab.
  const remote = await openGroup(page, 'remote');
  await remote.getByRole('button', { name: 'Turn on reach from anywhere…' }).click();
  await remote.getByRole('button', { name: 'Turn on reach from anywhere', exact: true }).click();
  await remote.getByRole('tab', { name: 'Wake' }).waitFor();
  await closeGroup(page);
  const box = page.getByRole('combobox', { name: 'Search settings' });
  for (const s of SETTINGS_INDEX) {
    const where = `Mac · Settings search · ${s.macLabel}`;
    await box.fill(s.macLabel);
    await page.waitForTimeout(150);
    const option = page.locator('#settings-found [role="option"]').first();
    const first = (await option.count()) ? await option.getAttribute('id') : null;
    checks++;
    if (MAC_LEAVES_OUT(s)) {
      if (first === `found-${s.id}`) problem(where, 'found, though a Mac leaves it out');
      continue;
    }
    if (first !== `found-${s.id}`) {
      problem(where, `the first result is ${first}`);
      continue;
    }
    await box.press('Enter');
    await page.waitForTimeout(700);
    await inWindow(page, where, s.id === 'set-pro' ? 'pro' : s.id);
    await closeGroup(page);
  }
  await ctx.close();
}

/** A Mac's own settings (3.2): every card clean, a change with its Undo, and what asks macOS
 * first (System Events, Finder) asked only on a click. */
async function sweepMacControls(browser, theme, width) {
  const { ctx, page } = await open(browser, `${BASE}/?mac`, { width, theme });
  await page.goto(`${BASE}/?mac`);
  await page.waitForTimeout(1200);
  const at = (t) => `Mac settings · ${t} · ${theme} ${width}px`;
  // System: Battery, Open at Login, macOS appearance, and Low Power Mode changed and undone.
  await tab(page, 'System');
  const energy = page.locator('#sys-power-settings');
  checks++;
  if (!(await energy.getByRole('heading', { name: 'Battery' }).count())) problem(at('System'), 'no Battery card');
  await energy.getByRole('switch', { name: 'Low Power Mode, on battery' }).click();
  await page.waitForTimeout(400);
  const changes = page.locator('#sys-changes');
  const undo = changes.getByRole('button', { name: /^Undo: Low Power Mode on \(on battery\)/ });
  checks++;
  if (!(await undo.count())) problem(at('Changes Clokrix made'), 'Low Power Mode is not listed with its Undo');
  else {
    await undo.click();
    await page.waitForTimeout(400);
    checks++;
    if (await energy.getByRole('switch', { name: 'Low Power Mode, on battery' }).isChecked()) problem(at('Battery'), 'Undo left Low Power Mode on');
  }
  const login = page.locator('#sys-login');
  checks++;
  if (await login.getByRole('button', { name: /^Stop .* opening at login/ }).count()) problem(at('Open at Login'), 'read the login items before being asked');
  await login.getByRole('button', { name: 'Show them' }).click();
  await page.waitForTimeout(400);
  checks++;
  if (!(await login.getByRole('button', { name: 'Stop Rectangle opening at login' }).count())) problem(at('Open at Login'), 'no login items after Show them');
  await page.locator('#sys-look').getByRole('button', { name: 'Light' }).click();
  await page.waitForTimeout(400);
  checks++;
  if ((await page.locator('#sys-look').getByRole('button', { name: 'Light' }).getAttribute('aria-pressed')) !== 'true') problem(at('macOS appearance'), 'Light not shown as chosen');
  await axe(page, at('System'));
  await noSidewaysScroll(page, at('System'));
  // Displays: "looks like" sizes.
  await tab(page, 'Displays');
  const mode = await page.locator('#disp-settings').getByRole('combobox', { name: /^Resolution and refresh rate/ }).first().textContent();
  checks++;
  if (!mode?.includes('Looks like 1512 × 982')) problem(at('Display settings'), `shows ${mode?.trim()}`);
  await axe(page, at('Displays'));
  // Devices: another output made the default.
  await tab(page, 'Devices');
  await page.locator('#dev-volume').getByRole('button', { name: 'Make AirPods Pro the default output' }).click();
  await page.waitForTimeout(400);
  checks++;
  if (await page.locator('#dev-volume').getByRole('button', { name: 'Make AirPods Pro the default output' }).count()) problem(at('Volume'), 'AirPods Pro not the default after the click');
  await axe(page, at('Devices'));
  await noSidewaysScroll(page, at('Devices'));
  // Network: Bluetooth through System Settings, DNS.
  await tab(page, 'Network');
  const net = page.locator('#net-controls');
  checks++;
  if (!(await net.getByRole('button', { name: 'Change in System Settings…' }).count())) problem(at('Network'), 'Bluetooth has no way to System Settings');
  checks++;
  if (!(await net.getByRole('combobox', { name: 'DNS servers for Wi-Fi' }).count())) problem(at('Network'), 'no DNS for Wi-Fi');
  await axe(page, at('Network'));
  // Storage: the Trash counted on a click, emptied only after asking; the home folder's biggest.
  await tab(page, 'Storage');
  const clean = page.locator('#stor-cleanup');
  await clean.getByRole('button', { name: 'Count it' }).click();
  await page.waitForTimeout(400);
  await clean.getByRole('button', { name: 'Empty…' }).click();
  checks++;
  if (!(await clean.getByRole('group', { name: 'Empty the Trash' }).count())) problem(at('Trash'), 'emptied without asking');
  await axe(page, at('Empty the Trash?'));
  await clean.getByRole('button', { name: 'Cancel' }).click();
  await clean.getByRole('button', { name: 'Look through your home folder' }).click();
  await clean.locator('.folders').waitFor({ timeout: 3000 }).catch(() => problem(at('Biggest folders'), 'none listed'));
  await axe(page, at('Storage'));
  await noSidewaysScroll(page, at('Storage'));
  // Health: restarts, and the updates offered.
  await tab(page, 'Health');
  await page.getByRole('tab', { name: 'Restarts and updates' }).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Look for updates' }).click();
  await page.getByText('macOS Sequoia 15.3').waitFor({ timeout: 3000 }).catch(() => problem(at('Health'), 'no update listed'));
  await axe(page, at('Restarts and updates'));
  await noSidewaysScroll(page, at('Restarts and updates'));
  await ctx.close();
}

const started = Date.now();
try {
  await waitForServer();
  const browser = await chromium.launch();
  try {
    for (const theme of THEMES) {
      await Promise.all(WIDTHS.map((w) => sweepApp(browser, theme, w)));
      await Promise.all(
        WIDTHS.flatMap((w) => [sweepCompanion(browser, theme, w, false), sweepCompanion(browser, theme, w, true)]),
      );
    }
    for (const theme of THEMES) {
      await Promise.all(WIDTHS.map((w) => sweepDialogs(browser, theme, w)));
      await Promise.all(WIDTHS.map((w) => sweepLighting(browser, theme, w)));
      await Promise.all([...WIDTHS, 800].map((w) => sweepDashboard(browser, theme, w)));
      // The narrowest window that keeps 12 columns (cards 3 wide about 195 px), and a wider one.
      await Promise.all([920, 1100].map((w) => sweepDashboard(browser, theme, w, 'narrow')));
      await sweepShell(browser, theme);
      await sweepWidgets(browser, theme);
    }
    await Promise.all(
      [1440, 390].flatMap((w) => [
        sweepCustomAccent(browser, 'dark', '#1a237e', w),
        sweepCustomAccent(browser, 'light', '#fff59d', w),
      ]),
    );
    await sweepKeyboard(browser);
    await sweepCards(browser);
    await sweepNarrow(browser);
    await Promise.all([sweepLongNames(browser, 1600, '', TABS), sweepLongNames(browser, 900, '', TABS), sweepLongNames(browser, 500, '', TABS), sweepLongNames(browser, 1440, '?mac', MAC_TABS)]);
    await sweepHighlight(browser);
    await sweepScrollBar((o) => chromium.launch(o));
    await Promise.all([1920, 1440].map((w) => sweepGameLayout(browser, w)));
    await sweepLostGraphics((o) => chromium.launch(o));
    await sweepResize(browser);
    await sweepSections(browser);
    await sweepLinks(browser);
    for (const theme of THEMES) await sweepSettingsWindow(browser, theme);
    await sweepSettingsSearch(browser);
    for (const theme of THEMES) await Promise.all([1440, 390].map((w) => sweepSheets(browser, theme, w)));
    for (const theme of THEMES) await Promise.all([1440, 390].map((w) => sweepWindows(browser, theme, w)));
    for (const theme of THEMES) await Promise.all([1440, 390].map((w) => sweepBloat(browser, theme, w)));
    for (const theme of THEMES) await Promise.all([1440, 390].map((w) => sweepTuning(browser, theme, w)));
    for (const theme of THEMES) await Promise.all([1440, 390].map((w) => sweepLibrary(browser, theme, w)));
    for (const theme of THEMES) await Promise.all([1440, 390].map((w) => sweepClips(browser, theme, w)));
    await Promise.all(THEMES.map((t) => sweepSensorScreen(browser, t)));
    await sweepLists(browser);
    for (const theme of THEMES) await sweepFree(browser, theme);
    await sweepViewScroll(browser);
    await sweepMotion(browser);
    await sweepGlass(browser);
    for (const theme of THEMES) await Promise.all(WIDTHS.map((w) => sweepMac(browser, theme, w)));
    await sweepMacSettings(browser);
    for (const theme of THEMES) await Promise.all([1440, 390].map((w) => sweepMacControls(browser, theme, w)));
  } finally {
    await browser.close();
  }
} finally {
  stop();
}

const secs = Math.round((Date.now() - started) / 1000);
if (problems.length) {
  console.error(`${problems.length} accessibility problem(s) in ${checks} checks (${secs} s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`Accessibility: ${checks} checks clean (${secs} s).`);
