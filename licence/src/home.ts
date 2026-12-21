// The website's own pages for 3.0 (the owner, 2026-12-20: "A dedicated website for clokrix"):
// the home page, Features and What's new, in the app's glass; screenshots of the app's preview
// (shots.ts) and the app's own release notes (notes.ts). No script, font or picture from
// elsewhere. The policy pages keep their words (site.ts); they only share the bar at the top.

import { NOTES } from './notes';
import { esc } from './page';
import { MOVE_DAYS, REFUND_DAYS, shownPrice, type Currency } from './rules';
import { shotUrl, SHOTS, type ShotName } from './shots';
import { MAIL_ART } from './mail';

/** The newest installer, from this website (downloads.ts). */
const DOWNLOAD = '/download';
/** The newest Mac disk image (3.1). */
const DOWNLOAD_MAC = '/download/mac';

/** The bar at the top of every website page. */
export function siteNav(current: string): string {
  const links: Array<[string, string]> = [
    ['/features', 'Features'],
    ['/whats-new', 'What’s new'],
    ['/mac', 'Mac'],
    [DOWNLOAD, 'Download'],
    ['/buy', 'Buy Pro'],
  ];
  return `<nav class="site" aria-label="Clokrix">
<a class="brand" href="/"${current === '/' ? ' aria-current="page"' : ''}>Clokrix</a>
<span class="links">${links.map(([h, t]) => `<a href="${h}"${h === current ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</span>
</nav>`;
}

function shot(name: ShotName, eager = false): string {
  return `<img src="${shotUrl(name)}" alt="${esc(SHOTS[name].alt)}" width="1280" height="800"${eager ? '' : ' loading="lazy"'} decoding="async">`;
}

const CARDS: Array<{ shot: ShotName; title: string; text: string }> = [
  { shot: 'dashboard', title: 'Every reading, live', text: 'CPU and GPU speedometers, temperatures, power, frame rates and every sensor, with history behind each one.' },
  { shot: 'appearance', title: 'Glass you can see through', text: 'Choose how much of what is behind the window shows, Frosted or Clear, and any accent colour, or the one playing behind it.' },
  { shot: 'insights', title: 'How to raise your score', text: 'A Performance Score from the past week, and what each fix would add to it, in points.' },
  { shot: 'gaming', title: 'Games, frame by frame', text: 'Frame rates and 1% lows for every session, a replay of each, and each game’s own profile, fans and overlay.' },
  { shot: 'windows', title: 'Windows settings, right here', text: 'Power mode, screen and sleep times, displays, startup apps, sound, Wi-Fi, DNS and clean-up, each change with an Undo.' },
  { shot: 'health', title: 'Health that explains', text: 'What needs a look, and why the PC restarted, in plain words; a weekly report on Monday mornings.' },
];

const FAQ: Array<[string, string]> = [
  ['Which Windows does it need?', 'Windows 10 or 11, 64-bit. The window you can see through needs Windows 11 22H2 or later; on Windows 10 the glass is inside the window.'],
  ['Is Pro a subscription?', 'No. Pro is one payment, for life, with every update.'],
  ['Can I move Pro to a new PC?', `Yes: Pro is on one PC at a time, and moves to another once every ${MOVE_DAYS} days.`],
  ['Can I get my money back?', `Yes: a full refund if you ask within ${REFUND_DAYS} days. See <a href="/refunds">Refunds</a>.`],
  ['Does it change Windows settings by itself?', 'Never. It changes one only when you do, lists each change with what it was before and an Undo, and asks Windows for a restore point before the first change each day that needs administrator rights.'],
  ['What does it send, and where?', 'Only what <a href="/privacy">Privacy</a> lists, which says what each part sends and keeps.'],
  [
    'Is there a Mac version?',
    `Yes: <a href="/mac">Clokrix for Mac</a>, for Macs with Apple silicon on macOS 14 or later. Pro for Mac is its own licence, ${shownPrice('INR', 'mac')} in India and ${shownPrice('USD', 'mac')} elsewhere.`,
  ],
];

export function home(sellerName: string, c: Currency): string {
  const price = shownPrice(c);
  return `${siteNav('/')}
<header class="hero">
  <img class="logo" src="${MAIL_ART}" alt="" width="640" height="200">
  <h1>Know your PC, and set it up, in one window of glass.</h1>
  <p class="lead">A light hardware monitor for Windows: every sensor, health and insights, games, fan control, GPU tuning,
  Windows’ own settings and a phone app. It reads the hardware directly, with no other monitoring app.</p>
  <div class="actions">
    <a class="button" href="${DOWNLOAD}">Download for Windows</a>
    <a class="button quiet" href="/buy">Buy Pro, ${price}</a>
  </div>
  <p class="muted">Free to try: every PC gets Pro for 7 days from Clokrix’s first start, no card needed. On a Mac? See
  <a href="/mac">Clokrix for Mac</a>.</p>
</header>
<figure class="hero-shot">${shot('dashboard', true)}</figure>
<section class="cards" aria-labelledby="what">
  <h2 id="what">What it does</h2>
  <ul>
    ${CARDS.map((k) => `<li class="card">${shot(k.shot)}<h3>${k.title}</h3><p>${k.text}</p></li>`).join('\n    ')}
  </ul>
  <p><a href="/features">Everything it does</a></p>
</section>
<section class="plans" aria-labelledby="plans">
  <h2 id="plans">Free and Pro</h2>
  <div class="plan-grid">
    <div class="plan">
      <h3>Free</h3>
      <p class="price">Free</p>
      <p>The Dashboard, with its layouts and editing, and Settings.</p>
    </div>
    <div class="plan pro">
      <h3>Pro: ${price}, once, for life</h3>
      <p class="price">${price}</p>
      <p class="muted">${shownPrice('INR')} in India, including all taxes, and ${shownPrice('USD')} elsewhere.</p>
      <p>Everything: Health and alerts, Insights, Gaming, the Benchmark, Cooling, GPU tuning, History, My PC, every part of
      this PC with Windows’ settings beside it, desktop widgets, the game overlay, profiles and the phone app.</p>
      <a class="button" href="/buy">Buy Pro</a>
    </div>
  </div>
</section>
<section class="faq" aria-labelledby="faq">
  <h2 id="faq">Questions</h2>
  ${FAQ.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('\n  ')}
</section>
<p class="muted">Sold by ${esc(sellerName)}.</p>`;
}

const FEATURES: Array<{ title: string; shot?: ShotName; items: string[] }> = [
  {
    title: 'Readings',
    shot: 'dashboard',
    items: [
      'A Dashboard of speedometers and tiles you lay out, with layouts of your own.',
      'Every sensor with its minimum, maximum and average; history of each, down to the second for the last half hour.',
      'My PC: this PC in 3-D with its temperatures, and a thermal map.',
      'Processes, storage with SMART health, network with ping, displays, devices and their batteries.',
    ],
  },
  {
    title: 'Health and insights',
    shot: 'insights',
    items: [
      'Health: what needs a look, alerts you set, diagnostics, and why the PC restarted.',
      'Insights: what is unusual and why, and the Performance Score with how to raise it.',
      'A weekly report on Monday mornings, on the PC and on your phone.',
    ],
  },
  {
    title: 'Games and performance',
    shot: 'gaming',
    items: [
      'Frame rates, 1% lows and what held them back, for every game; a replay of each session.',
      'A game overlay in a corner of the game’s screen, and a profile, fans and overlay for each game.',
      'The Benchmark, to measure this PC against itself; fan control and GPU tuning with safety checks.',
    ],
  },
  {
    title: 'Windows, from Clokrix',
    shot: 'windows',
    items: [
      'Power mode and plan, screen and sleep times, the lid and power button.',
      'Display resolution and refresh rate, HDR, brightness and the main display.',
      'Startup apps, Game Mode and each game’s graphics card, sound, Wi-Fi, Bluetooth, DNS and clean-up.',
      'Every change listed with an Undo; battery health on a laptop.',
    ],
  },
  {
    title: 'Look and reach',
    shot: 'appearance',
    items: [
      'Glass throughout: see what is behind the window, Frosted or Clear, any accent colour.',
      'Desktop widgets, and your RGB lights in the screen’s colour.',
      'The phone app: readings, alerts and controls from your phone, at home or away.',
    ],
  },
];

export function features(): string {
  return `${siteNav('/features')}
<h1>Features</h1>
<p class="lead">Everything Clokrix does on Windows. The Dashboard and Settings are free; the rest is Pro.</p>
${FEATURES.map(
  (f) => `<section class="feature">
  <div><h2>${f.title}</h2><ul>${f.items.map((i) => `<li>${i}</li>`).join('')}</ul></div>
  ${f.shot ? shot(f.shot) : ''}
</section>`,
).join('\n')}
<div class="actions"><a class="button" href="${DOWNLOAD}">Download for Windows</a><a class="button quiet" href="/buy">Buy Pro</a></div>`;
}

const MAC_HAS = [
  'The Dashboard, Health, Insights and the Performance Score with how to raise it, History, and a weekly report on Monday mornings.',
  'The chip’s load, clocks, temperatures and power, its fans’ speeds where it has fans, memory, storage, network, displays, devices and processes, as macOS gives them.',
  'Battery health on a MacBook: what the battery still holds of its first capacity, week by week.',
  'The Benchmark for the processor, graphics, memory and storage, desktop widgets, and the phone app to look and change.',
  'Glass: macOS’s own vibrancy (Frosted) or Clear, how much shows through, any accent colour, macOS’s accent, or the colour of what is behind the window.',
  'It lives in the menu bar, and starts at login if you choose.',
  'macOS’s own settings from Clokrix, each change listed with an Undo: Low Power Mode, when the display turns off and the Mac sleeps, the apps that open at login, Light or Dark, each display’s resolution, sound, Wi-Fi and DNS, the Trash, and the updates macOS offers. What only an administrator changes comes after macOS’s own password window.',
];

const MAC_HAS_NOT = [
  'GPU tuning and fan control: macOS keeps them to itself. Fan speeds are read.',
  'Game frame rates and the game overlay: macOS gives other apps no frame rate.',
  'The phone wheel and RGB lighting: their drivers and tools are Windows’ only.',
  'Brightness, Night Shift, True Tone and Bluetooth on or off: macOS keeps them to System Settings, which Clokrix opens at the right page.',
];

/** Clokrix for Mac (3.1): what it does and does not, its price, and how to open it the first time. */
export function mac(c: Currency): string {
  const price = shownPrice(c, 'mac');
  return `${siteNav('/mac')}
<h1>Clokrix for Mac</h1>
<p class="lead">For Macs with Apple silicon (M1 and later) on macOS 14 Sonoma or later: Clokrix’s readings, health and
insights in the same window of glass.</p>
<div class="actions">
  <a class="button" href="${DOWNLOAD_MAC}">Download for Mac</a>
  <a class="button quiet" href="/buy?p=mac">Buy Pro for Mac, ${price}</a>
</div>
<p class="muted">Free to try: every Mac gets Pro for 7 days from Clokrix’s first start, no card needed.</p>
<section aria-labelledby="mac-has">
  <h2 id="mac-has">What it does on a Mac</h2>
  <ul>${MAC_HAS.map((i) => `<li>${i}</li>`).join('')}</ul>
</section>
<section aria-labelledby="mac-not">
  <h2 id="mac-not">What it can’t do on a Mac</h2>
  <ul>${MAC_HAS_NOT.map((i) => `<li>${i}</li>`).join('')}</ul>
</section>
<section aria-labelledby="mac-open">
  <h2 id="mac-open">Opening it the first time</h2>
  <p>Clokrix for Mac is not notarised by Apple, so macOS asks you to allow it once:</p>
  <ol>
    <li>Open the downloaded disk image and drag Clokrix to Applications.</li>
    <li>Open Clokrix from Applications. macOS says it could not check it for malicious software: close that message.</li>
    <li>Open System Settings → Privacy &amp; Security. Under Security, next to the line about Clokrix, choose Open Anyway,
    then confirm with your password or Touch ID.</li>
  </ol>
  <p>From then on it opens like any other app, and updates itself. macOS asks for Screen Recording only if you choose an
  accent that follows the window behind Clokrix: it looks at that part of the screen for its colour, and keeps nothing.</p>
</section>
<section aria-labelledby="mac-pro">
  <h2 id="mac-pro">Pro for Mac</h2>
  <p>${shownPrice('INR', 'mac')} in India, including all taxes, and ${shownPrice('USD', 'mac')} elsewhere: once, for life, with
  every update, on one Mac at a time. It is a licence of its own: a key for Windows does not turn Pro on on a Mac, nor a
  Mac’s on a PC.</p>
</section>`;
}

/** "3.0.0" as "3.0", "2.6.6" as it is. */
function short(v: string): string {
  return v.replace(/\.0$/, '');
}

export function whatsNew(): string {
  const [first, ...rest] = NOTES;
  const items = (r: (typeof NOTES)[number]) => `<ul class="notes">${r.items.map((i) => `<li><b>${esc(i.title)}</b> ${esc(i.text)}</li>`).join('')}</ul>`;
  return `${siteNav('/whats-new')}
<h1>What’s new</h1>
${first ? `<h2>Clokrix ${esc(short(first.version))}</h2>${items(first)}` : ''}
${rest.map((r) => `<details><summary>Clokrix ${esc(short(r.version))}</summary>${items(r)}</details>`).join('\n')}`;
}

/** The website's own look, on top of the checkout's (page.ts). */
export const SITE_STYLE = `
  nav.site { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin: -8px 0 18px; }
  nav.site .brand { color: var(--text); font-weight: 700; font-size: 1.1rem; text-decoration: none; }
  nav.site .links { display: flex; flex-wrap: wrap; gap: 4px 16px; }
  nav.site a { color: var(--text); text-decoration: none; }
  nav.site a[aria-current='page'] { color: var(--accent); }
  nav.site a:hover { text-decoration: underline; }
  .hero { text-align: center; padding: 12px 0 8px; }
  .hero .logo { width: min(320px, 70%); height: auto; }
  .hero h1 { margin: 8px auto 10px; max-width: 34rem; font-size: clamp(1.5rem, 4vw, 2.3rem); line-height: 1.2; }
  .lead { max-width: 40rem; margin: 0 auto 12px; color: var(--muted); font-size: 1.05rem; }
  .hero .actions { justify-content: center; }
  img { max-width: 100%; height: auto; border-radius: 14px; border: 1px solid var(--edge); }
  .hero-shot { margin: 18px 0 8px; }
  .hero-shot img { box-shadow: 0 30px 60px -30px rgb(0 0 0 / 55%); }
  .cards ul { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); gap: 14px; margin: 0 0 10px; padding: 0; list-style: none; color: var(--text); }
  .card { margin: 0; padding: 12px; border: 1px solid var(--edge); border-radius: 16px; background: var(--card); box-shadow: inset 0 1px 0 var(--rim); }
  .card h3 { margin: 10px 0 4px; font-size: 1rem; }
  .card p { margin: 0; color: var(--muted); font-size: 0.92rem; }
  .plan-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); gap: 14px; }
  .plan { padding: 16px; border: 1px solid var(--edge); border-radius: 16px; background: var(--card); box-shadow: inset 0 1px 0 var(--rim); }
  .plan.pro { border-color: var(--accent); }
  .plan h3 { margin: 0; font-size: 1rem; }
  .plan .price { margin: 4px 0 8px; font-size: 1.6rem; }
  .faq details { margin: 0; padding: 10px 0; border-top: 1px solid var(--line); }
  .faq summary { margin: 0; color: var(--text); font-weight: 600; }
  .faq p { margin: 8px 0 0; color: var(--muted); }
  .feature { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 18px; align-items: center; margin: 18px 0; }
  .feature ul { color: var(--muted); }
  @media (max-width: 760px) { .feature { grid-template-columns: minmax(0, 1fr); } }
  .notes { color: var(--text); }
  .notes li { margin-bottom: 10px; }
  .notes b { display: block; }
`;
