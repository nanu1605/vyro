// The website's screenshots (3.0): the app's browser preview, its constructed example PC, at
// 1280 × 800 in Dark over the preview's constructed picture behind the window, as WebP in
// licence/src/shots/. Run with the preview served (pnpm build, then vite preview --port 4183).
//   node scripts/site-shots.mjs [base]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const require = createRequire(new URL('../package.json', import.meta.url));
const { chromium } = require('playwright');
const BASE = process.argv[2] ?? 'http://localhost:4183';
const OUT = new URL('../licence/src/shots/', import.meta.url);

const SHOTS = [
  { name: 'dashboard', tab: 'Dashboard' },
  { name: 'insights', tab: 'Insights' },
  { name: 'gaming', tab: 'Gaming' },
  { name: 'windows', tab: 'System', then: async (p) => p.locator('#sys-power-settings').scrollIntoViewIfNeeded() },
  { name: 'health', tab: 'Health', then: async (p) => p.getByRole('tablist', { name: 'Health' }).getByRole('tab', { name: 'Restarts and updates' }).click() },
  { name: 'appearance', tab: 'Settings', then: async (p) => p.locator('#panel-settings [data-group="appearance"]').click() },
];

const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
await ctx.addInitScript(() =>
  localStorage.setItem('clokrix.look', JSON.stringify({ theme: 'dark', accent: 'theme', openOn: 'dashboard', glassKind: 'frosted', backgroundTransparency: 50 })),
);
const page = await ctx.newPage();
await page.goto(`${BASE}/?behind=video`);
await page.waitForTimeout(1500);
for (const s of SHOTS) {
  await page.getByRole('tab', { name: new RegExp(`^${s.tab}`) }).first().click();
  await page.waitForTimeout(1000);
  if (s.then) await s.then(page);
  await page.waitForTimeout(900);
  const png = await page.screenshot({ type: 'png' });
  // Chromium encodes WebP: the PNG drawn on a canvas, then toDataURL.
  const webp = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/webp', 0.8).split(',')[1];
  }, png.toString('base64'));
  writeFileSync(new URL(`${s.name}.webp`, OUT), Buffer.from(webp, 'base64'));
  if (s.tab === 'Settings') await page.keyboard.press('Escape');
  console.log(s.name, Math.round(Buffer.from(webp, 'base64').length / 1024), 'kB');
}
await browser.close();
