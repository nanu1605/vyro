// The checkout's emails' logo (2026-12-17; the owner: "make it center-aligned and add clokrix
// animation in it"): the logo for dark backgrounds (assets/brand/clokrix-logo.svg, the owner's),
// moving, as a GIF, the one moving picture every email app shows. Drawn by Chromium, frame by
// frame, and put together by ffmpeg:
//
//     node scripts/mail-logo.mjs
//
// (with CHROMIUM=<path> for a Chromium of its own, when Playwright's is not installed; ffmpeg on
// the PATH). It writes licence/src/mail-logo.gif, 640 x 200, which the emails show at 320 x 100
// (sharp on a phone's screen). The first frame is the logo at rest, held: an app that shows only
// the first frame (Outlook on Windows) shows the logo whole. Then a glitch: the magenta and cyan
// strokes split apart, the letters jolt, the pixels flicker; then they spring back, a ripple runs
// from the X to the last letter, and the logo is at rest again. It loops.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const SVG = readFileSync('assets/brand/clokrix-logo.svg', 'utf8');
const OUT = 'licence/src/mail-logo.gif';
/** The logo at rest, before it moves: seconds. */
const HOLD = 2.6;
/** One frame of the moving part: seconds (GIF counts in hundredths). */
const STEP = 0.04;
/** The moving part: the glitch, the spring back and the ripple. */
const MOVE = 1.6;

const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 640, height: 200 }, deviceScaleFactor: 1 });
await page.setContent(`<!doctype html><html><body style="margin:0;background:#0A0A14">${SVG}</body></html>`);
await page.evaluate(() => {
  const svg = document.querySelector('svg');
  svg.setAttribute('width', '640');
  svg.setAttribute('height', '200');
  svg.style.display = 'block';
  const [mark, word] = [...svg.children].filter((e) => e.tagName === 'g');
  const [mMag, mCyan] = [...mark.children].filter((e) => e.tagName === 'g');
  const [wMag, wCyan, wWhite, wPixels] = [...word.children];
  const letters = (layer) => [...layer.querySelector('g').children];
  const pixels = [...mark.querySelectorAll(':scope > rect'), ...wPixels.querySelectorAll('rect')];
  // Each part's centre across the logo, for the ripple; and each thing's own transform, kept.
  const across = (e) => {
    const r = e.getBoundingClientRect();
    return r.left + r.width / 2;
  };
  const keep = (e) => ({ e, base: e.getAttribute('transform') || '', opacity: e.getAttribute('opacity') });
  const parts = {
    mMag: keep(mMag),
    mCyan: keep(mCyan),
    markX: across(mark.querySelector(':scope > path')),
    mag: letters(wMag).map(keep),
    cyan: letters(wCyan).map(keep),
    white: letters(wWhite).map(keep),
    letterX: letters(wWhite).map(across),
    pixels: pixels.map((e) => ({ ...keep(e), x: across(e) })),
  };
  // The same glitch each time the script runs: a seeded random (mulberry32).
  let seed = 0x0c10c41;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const move = (p, dx, dy) => p.e.setAttribute('transform', `${p.base} translate(${dx.toFixed(2)},${dy.toFixed(2)})`.trim());
  const fade = (p, o) => p.e.setAttribute('opacity', o.toFixed(3));
  /** The logo at `t` seconds into the moving part (0 and MOVE: at rest). */
  window.pose = (t, MOVE) => {
    const glitch = t > 0 && t < 0.36;
    // The colour strokes' spread, 1 at rest: jolting in the glitch, then a spring back.
    let spread = 1;
    let flip = 1;
    if (glitch) {
      spread = 1.6 + rand() * 2.4;
      flip = rand() < 0.35 ? -1 : 1;
    } else if (t >= 0.36 && t < 0.8) {
      const s = t - 0.36;
      spread = 1 + 1.8 * Math.exp(-s / 0.11) * Math.cos(s * 26);
    }
    // The ripple, from the X to the last letter: where it is, and how far each part is from it.
    const wave = t >= 0.8 && t < MOVE ? 40 + ((t - 0.8) / (MOVE - 0.8)) * 600 : null;
    const bump = (x) => (wave === null ? 0 : Math.exp(-(((x - wave) / 46) ** 2)));
    const k = (x) => spread * flip + 1.7 * bump(x);
    // The X's colour strokes: their own (-7,-5) and (7,5), spread.
    const km = k(parts.markX) - 1;
    move(parts.mMag, -7 * km, -5 * km);
    move(parts.mCyan, 7 * km, 5 * km);
    // Each letter: its colour strokes spread (the word's own -5,-3 and 5,3), jolted in the glitch,
    // and in a tear, its white strokes too.
    const tear = glitch && rand() < 0.45;
    parts.white.forEach((w, i) => {
      const kl = k(parts.letterX[i]) - 1;
      const jolt = glitch ? (rand() - 0.5) * 18 : 0;
      move(parts.mag[i], -5 * kl + jolt, -3 * kl);
      move(parts.cyan[i], 5 * kl - jolt, 3 * kl);
      move(w, tear && rand() < 0.5 ? (rand() - 0.5) * 14 : 0, 0);
    });
    // The pixels: flickering in the glitch, brighter as the ripple passes.
    for (const p of parts.pixels) {
      const o = Number(p.opacity ?? 1);
      fade(p, glitch ? (rand() < 0.4 ? 0 : o * (0.5 + rand())) : Math.min(1, o + 0.6 * bump(p.x)));
    }
  };
});

const dir = mkdtempSync(join(tmpdir(), 'mail-logo-'));
try {
  const frames = [];
  const shot = async (t, duration) => {
    await page.evaluate(([t, m]) => window.pose(t, m), [t, MOVE]);
    const file = join(dir, `f${String(frames.length).padStart(3, '0')}.png`);
    await page.screenshot({ path: file, clip: { x: 0, y: 0, width: 640, height: 200 } });
    frames.push({ file, duration });
  };
  await shot(0, HOLD);
  const n = Math.round(MOVE / STEP);
  for (let i = 1; i <= n; i++) await shot(i * STEP, STEP);
  // ffmpeg's concat list: each frame for its own time (the last named twice, as ffmpeg asks).
  const list = frames.map((f) => `file '${f.file}'\nduration ${f.duration}`).join('\n') + `\nfile '${frames.at(-1).file}'\n`;
  writeFileSync(join(dir, 'frames.txt'), list);
  execFileSync('ffmpeg', [
    '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(dir, 'frames.txt'),
    '-vf', 'split[a][b];[a]palettegen=max_colors=256:stats_mode=full:reserve_transparent=0[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
    '-fps_mode', 'vfr', '-loop', '0', OUT,
  ]);
} finally {
  rmSync(dir, { recursive: true, force: true });
  await browser.close();
}
console.log(`${OUT}: ${readFileSync(OUT).length} bytes`);
