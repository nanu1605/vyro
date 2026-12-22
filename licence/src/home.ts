// The website's own pages for 3.0 (the owner, 2026-12-20: "A dedicated website for clokrix"):
// the home page, Features, Mac and What's new, with screenshots of the app's preview (shots.ts)
// and the app's own release notes (notes.ts). Since 3.2 they move (the owner, 2026-12-21: "The
// website should be fully animated, so the gamers should be attracted from the website"): the
// look is look.ts's, the motion motion.ts's. No script, font or picture from elsewhere. The
// policy pages keep their words (site.ts).

import { lock, logo, siteNav } from './look';
import { LANES, rates } from './motion';
import { NOTES } from './notes';
import { esc } from './page';
import { MOVE_DAYS, REFUND_DAYS, REFUND_DAYS_EU, shownPrice, type Currency, type Product } from './rules';
import { shotUrl, SHOTS, type ShotName } from './shots';

/** The newest installer, from this website (downloads.ts). */
const DOWNLOAD = '/download';
/** The newest Mac disk image (3.1). */
const DOWNLOAD_MAC = '/download/mac';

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

/** "₹199 in India and $5.99 elsewhere": the month's price, both. */
const eachMonth = (p: Product): string => `${shownPrice('INR', p, 'monthly')} in India, including all taxes, and ${shownPrice('USD', p, 'monthly')} elsewhere`;

const faq = (monthly: boolean): Array<[string, string]> => [
  ['Which Windows does it need?', 'Windows 10 or 11, 64-bit. The window you can see through needs Windows 11 22H2 or later; on Windows 10 the glass is inside the window.'],
  monthly
    ? ['Is Pro a subscription?', 'Only if you choose it. Pay once for life, or month by month and <a href="/cancel">cancel at any time</a>. Both turn on the same Pro.']
    : ['Is Pro a subscription?', 'No. Pro is one payment, for life, with every update.'],
  ['Can I move Pro to a new PC?', `Yes: Pro is on one PC at a time, and moves to another once every ${MOVE_DAYS} days.`],
  ['Can I get my money back?', `Yes: a full refund if you ask within ${REFUND_DAYS} days (${REFUND_DAYS_EU} in the EU or the UK). See <a href="/refunds">Refunds</a>.`],
  ['Does it change Windows settings by itself?', 'Never. It changes one only when you do, lists each change with what it was before and an Undo, and asks Windows for a restore point before the first change each day that needs administrator rights.'],
  ['What does it send, and where?', 'Only what <a href="/privacy">Privacy</a> lists, which says what each part sends and keeps.'],
  [
    'Is there a Mac version?',
    `Yes: <a href="/mac">Clokrix for Mac</a>, for Macs with Apple silicon on macOS 14 or later. Pro for Mac is its own licence, ${shownPrice('INR', 'mac')} in India and ${shownPrice('USD', 'mac')} elsewhere.`,
  ],
];

/** One of the dashboard's speedometers, as the script moves it; still, it shows its first reading. */
function gauge(name: string, colour: string, load: number, temp: number): string {
  const ticks = Array.from({ length: 28 }, (_, i) => {
    const a = ((-225 + i * 10) * Math.PI) / 180;
    const at = (r: number) => `${(110 + r * Math.cos(a)).toFixed(1)},${(110 + r * Math.sin(a)).toFixed(1)}`;
    return `M${at(i % 3 ? 78 : 74)} L${at(84)}`;
  }).join(' ');
  const arc = 'M42.1,177.9 A96,96 0 1 1 177.9,177.9';
  return `<svg class="gauge" style="--c: ${colour}" viewBox="0 0 220 217" aria-hidden="true" focusable="false">
<circle class="face" cx="110" cy="110" r="104"/><path class="tick" d="${ticks}"/>
<path class="arc" d="${arc}"/><path class="val" d="${arc}" pathLength="100" stroke-dasharray="${load} 200"/>
<path class="needle" d="M110,124 L110,34" transform="rotate(${-135 + 2.7 * load} 110 110)"/><circle cx="110" cy="110" r="7" fill="#fff"/>
<text class="big" x="110" y="160">${load}%</text><text class="sub" x="110" y="181">${temp} °C</text><text x="110" y="82">${name}</text></svg>`;
}

/** The strip of readings under the first screen, twice over so it runs on without a seam. */
function strip(): string {
  const items: Array<[string, string, string]> = [
    ['Frames a second', 'fps', '144'],
    ['1% low', 'low', '112'],
    ['Frame time', 'ft', '6.9 ms'],
    ['CPU', 'cpu', '55 °C'],
    ['GPU', 'gpu', '63 °C'],
    ['GPU hot spot', 'hot', '74 °C'],
    ['Fans', 'fan', '1100 rpm'],
    ['GPU power', 'w', '228 W'],
  ];
  const row = items.map(([name, v, first]) => `<span>${name}<b data-v="${v}">${first}</b></span>`).join('');
  return `<div class="strip" aria-hidden="true"><div>${row}${row}</div></div>`;
}

function lane(name: string, frames: readonly number[], bad: boolean): string {
  const r = rates(frames);
  return `<div class="lane${bad ? ' bad' : ''}" data-rise>
<h3>${name}</h3>
<canvas data-frames="[${frames.map((f) => f.toFixed(2)).join(',')}]" aria-hidden="true"></canvas>
<dl><dt>Average</dt><dd>${r.average}</dd><dt>1% low</dt><dd class="low">${r.low}</dd></dl>
</div>`;
}

function fan(x: number): string {
  const blade = 'M0,-9 C18,-26 34,-44 22,-62 C4,-66 -12,-42 -8,-10 Z';
  return `<g transform="translate(${x} 86)"><circle r="74" fill="#0d1018" stroke="#2b3244" stroke-width="5"/><g class="blades" fill="#8f9ab3">${[0, 51.4, 102.9, 154.3, 205.7, 257.1, 308.6].map((r) => `<path d="${blade}" transform="rotate(${r})"/>`).join('')}</g><circle r="13" fill="#e9edf5"/></g>`;
}

const TOYS: Array<{ title: string; text: string; scene: string; control: string }> = [
  {
    title: 'Fans that follow the heat',
    text: 'Draw a curve and the fans keep to it, on the boards Clokrix has checked so far. Drag the temperature.',
    scene: `<svg id="fans" viewBox="0 0 600 270" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">${fan(110)}${fan(300)}${fan(490)}
<path d="M40,258 L213.3,249.5 L343.3,226.3 L456,192.5 L560,184" fill="none" stroke="#22d3ee" stroke-width="3"/><circle class="dot" cx="270" cy="239" r="8" fill="#fff"/></svg>`,
    control: '<label for="heat">Heat <input id="heat" type="range" min="30" max="90" value="58"><output id="heat-out" for="heat">58 °C, 930 rpm</output></label>',
  },
  {
    title: 'Lights in your game’s colour',
    text: 'Your keyboard and case take the colour glowing most on the screen, through OpenRGB, MSI Center or an RK61. Press the keys.',
    scene: '<canvas id="keys" aria-hidden="true"></canvas>',
    control: '',
  },
  {
    title: 'Your phone is the steering wheel',
    text: 'Hold it sideways and turn. Racing games see a controller, with the pedals under your thumbs.',
    scene: `<canvas id="drive" aria-hidden="true"></canvas><svg viewBox="0 0 600 270" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false"><g id="phone" transform="translate(300 172) scale(0.86)"><rect x="-118" y="-56" width="236" height="112" rx="20" fill="#05060a" stroke="#c9d1e0" stroke-width="4"/><rect x="-106" y="-46" width="212" height="92" rx="11" fill="#141925"/><circle r="34" fill="none" stroke="#fff" stroke-width="7"/><path d="M-34,0 L34,0 M0,0 L0,34" stroke="#fff" stroke-width="6"/><rect x="-98" y="-10" width="34" height="48" rx="7" fill="#ff2e93"/><rect x="64" y="-10" width="34" height="48" rx="7" fill="#22d3ee"/></g></svg>`,
    control: '<label for="steer">Steer <input id="steer" type="range" min="-60" max="60" value="0"><output id="steer-out" for="steer">straight on</output></label>',
  },
  {
    title: 'An overlay in the corner you choose',
    text: 'Frame rate, temperatures and loads over the game. It is a window of its own: nothing is injected into the game.',
    scene: `<canvas id="game" aria-hidden="true"></canvas><div class="osd" data-at="tl" aria-hidden="true"><b>FPS</b><span data-v="fps">144</span><b>1% low</b><span data-v="low">112</span><b>GPU</b><span data-v="gpu">63 °C</span><b>CPU</b><span data-v="cpu">55 °C</span></div>`,
    control: `<div class="corners" role="group" aria-label="The overlay’s corner">${[
      ['tl', 'Top left'],
      ['tr', 'Top right'],
      ['bl', 'Bottom left'],
      ['br', 'Bottom right'],
    ]
      .map(([v, t]) => `<button type="button" value="${v}" aria-pressed="${v === 'tl'}">${t}</button>`)
      .join('')}</div>`,
  },
];

export function home(sellerName: string, c: Currency, monthly = false): string {
  const price = shownPrice(c);
  const month = shownPrice(c, 'windows', 'monthly');
  return `${siteNav('/')}
<header class="hero">
  <canvas id="road" aria-hidden="true"></canvas>
  <div>
    ${lock('h1', 'Every frame,\nevery degree, live.')}
    <p class="lead">A light hardware monitor for Windows: frame rates, every sensor, health and insights, fan control, GPU
    tuning, lights and a phone app, in one window of glass. It reads the hardware directly, with no other monitoring app.</p>
    <div class="actions">
      <a class="button" href="${DOWNLOAD}">Download for Windows</a>
      <a class="button quiet" href="/buy">Buy Pro, ${monthly ? `from ${month} a month` : price}</a>
    </div>
    <p class="muted">Free to try: every PC gets Pro for 7 days from Clokrix’s first start, no card needed. On a Mac? See
    <a href="/mac">Clokrix for Mac</a>.</p>
  </div>
  <div class="cluster">
    ${gauge('CPU', 'var(--cyan)', 41, 55)}
    <div class="fps" aria-hidden="true"><b>144</b><span>frames a second</span><canvas></canvas></div>
    ${gauge('GPU', 'var(--magenta)', 62, 63)}
    <div class="hold"><button type="button" class="button" id="load">Hold to put it under load</button>
    <span class="muted">A made-up PC’s readings, to show how they move.</span></div>
  </div>
</header>
${strip()}
<section class="band" aria-labelledby="pace"><div class="in-band">
  ${lock('h2', 'Same average. One of them stutters.', 'id="pace"')}
  <p class="lead" data-rise>Both lanes run at 60 frames a second. The lower one has three slow frames every two seconds, and
  you feel each of them. The average hides them; the 1% low does not. Clokrix keeps both for every game, shows what held
  the frames back, and replays the session.</p>
  <div class="lanes">
    ${lane('Even frames', LANES.steady, false)}
    ${lane('Three slow ones', LANES.uneven, true)}
  </div>
</div></section>
<section class="band" aria-labelledby="what"><div class="in-band">
  ${lock('h2', 'What it does', 'id="what"')}
  <div class="show">
    <ol class="steps">
      ${CARDS.map((k) => `<li><h3>${k.title}</h3><p>${k.text}</p>${shot(k.shot)}</li>`).join('\n      ')}
    </ol>
    <div class="stage" aria-hidden="true"><div class="win"></div></div>
  </div>
  <div class="actions"><a class="button quiet" href="/features">Everything it does</a></div>
</div></section>
<section class="band" aria-labelledby="play"><div class="in-band">
  ${lock('h2', 'The rest of the rig, too', 'id="play"')}
  <ul class="toys">
    ${TOYS.map((t, i) => `<li data-rise style="--i: ${i % 2}"><div class="scene">${t.scene}</div><div class="words"><h3>${t.title}</h3><p>${t.text}</p>${t.control}</div></li>`).join('\n    ')}
  </ul>
</div></section>
<section class="band" aria-labelledby="plans"><div class="in-band">
  ${lock('h2', 'Free and Pro', 'id="plans"')}
  <div class="plan-grid">
    <div class="plan" data-rise>
      <h3>Free</h3>
      <p class="price">${c === 'INR' ? '₹0' : '$0'}</p>
      <p>The Dashboard, with its layouts and editing, and Settings.</p>
    </div>
    <div class="plan pro" data-rise style="--i: 1">
      ${
        monthly
          ? `<h3>Pro: monthly, or once for life</h3>
      <p class="price">${month} <small>a month</small></p>
      <p><b>Or ${price} once, for life.</b> The same Pro either way; a monthly plan stops whenever you say.</p>
      <p class="muted">Monthly: ${eachMonth('windows')}. For life: ${shownPrice('INR')} in India, including all taxes, and
      ${shownPrice('USD')} elsewhere.</p>`
          : `<h3>Pro: ${price}, once, for life</h3>
      <p class="price">${price}</p>
      <p class="muted">${shownPrice('INR')} in India, including all taxes, and ${shownPrice('USD')} elsewhere.</p>`
      }
      <p>Everything: Health and alerts, Insights, Gaming, the Benchmark, Cooling, GPU tuning, History, My PC, every part of
      this PC with Windows’ settings beside it, desktop widgets, the game overlay, profiles and the phone app.</p>
      <div class="actions">${
        monthly
          ? `<a class="button" href="/buy?plan=monthly">${month} a month</a>
      <a class="button" href="/buy">${price} for life</a>`
          : '<a class="button" href="/buy">Buy Pro</a>'
      }</div>
    </div>
  </div>
</div></section>
<section class="band faq" aria-labelledby="faq"><div class="in-band">
  ${lock('h2', 'Questions', 'id="faq"')}
  ${faq(monthly).map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('\n  ')}
</div></section>
<section class="band last" aria-labelledby="get"><div class="in-band">
  <div>
    ${lock('h2', 'Put it on your PC', 'id="get"')}
    <p>Everything is on for the first 7 days, with no card. Sold by ${esc(sellerName)}.</p>
    <div class="actions"><a class="button" href="${DOWNLOAD}">Download for Windows</a></div>
  </div>
  ${logo('')}
</div></section>`;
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
${top('Features', 'Everything Clokrix does on Windows. The Dashboard and Settings are free; the rest is Pro.')}
<div class="band"><div class="in-band">
${FEATURES.map(
  (f) => `<section class="feature">
  <div>${lock('h2', f.title)}<ul>${f.items.map((i, n) => `<li data-rise style="--i: ${n}">${i}</li>`).join('')}</ul></div>
  ${f.shot ? `<div class="tilt" data-rise>${shot(f.shot)}</div>` : ''}
</section>`,
).join('\n')}
<div class="actions"><a class="button" href="${DOWNLOAD}">Download for Windows</a><a class="button quiet" href="/buy">Buy Pro</a></div>
</div></div>`;
}

/** The first screen of the other pages: the road behind the page's name. */
function top(title: string, lead: string, more = ''): string {
  return `<header class="top"><canvas id="road" aria-hidden="true"></canvas><div class="in-band">
${lock('h1', title)}
<p class="lead">${lead}</p>${more}
</div></header>`;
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
export function mac(c: Currency, monthly = false): string {
  const price = shownPrice(c, 'mac');
  return `${siteNav('/mac')}
${top(
  'Clokrix for Mac',
  `For Macs with Apple silicon (M1 and later) on macOS 14 Sonoma or later: Clokrix’s readings, health and
insights in the same window of glass.`,
  `
<div class="actions">
  <a class="button" href="${DOWNLOAD_MAC}">Download for Mac</a>
  <a class="button quiet" href="/buy?p=mac">Buy Pro for Mac, ${monthly ? `from ${shownPrice(c, 'mac', 'monthly')} a month` : price}</a>
</div>
<p class="muted">Free to try: every Mac gets Pro for 7 days from Clokrix’s first start, no card needed.</p>`,
)}
<div class="band"><div class="in-band two">
<section aria-labelledby="mac-has">
  ${lock('h2', 'What it does on a Mac', 'id="mac-has"')}
  <ul class="ticks">${MAC_HAS.map((i, n) => `<li data-rise style="--i: ${n}">${i}</li>`).join('')}</ul>
</section>
<section aria-labelledby="mac-not">
  ${lock('h2', 'What it can’t do on a Mac', 'id="mac-not"')}
  <ul class="ticks no">${MAC_HAS_NOT.map((i, n) => `<li data-rise style="--i: ${n}">${i}</li>`).join('')}</ul>
</section>
<section aria-labelledby="mac-open">
  ${lock('h2', 'Opening it the first time', 'id="mac-open"')}
  <p>Clokrix for Mac is not notarised by Apple, so macOS asks you to allow it once:</p>
  <ol class="steps3">
    <li>Open the downloaded disk image and drag Clokrix to Applications.</li>
    <li>Open Clokrix from Applications. macOS says it could not check it for malicious software: close that message.</li>
    <li>Open System Settings → Privacy &amp; Security. Under Security, next to the line about Clokrix, choose Open Anyway,
    then confirm with your password or Touch ID.</li>
  </ol>
  <p>From then on it opens like any other app, and updates itself. macOS asks for Screen Recording only if you choose an
  accent that follows the window behind Clokrix: it looks at that part of the screen for its colour, and keeps nothing.</p>
</section>
<section aria-labelledby="mac-pro">
  ${lock('h2', 'Pro for Mac', 'id="mac-pro"')}
  <p>${shownPrice('INR', 'mac')} in India, including all taxes, and ${shownPrice('USD', 'mac')} elsewhere: once, for life, with
  every update, on one Mac at a time.${monthly ? ` Or month by month, until you cancel: ${eachMonth('mac')}.` : ''} It is a licence of its own: a key for Windows does not turn Pro on on a Mac, nor a
  Mac’s on a PC.</p>
</section>
</div></div>`;
}

/** "3.0.0" as "3.0", "2.6.6" as it is. */
function short(v: string): string {
  return v.replace(/\.0$/, '');
}

export function whatsNew(): string {
  const [first, ...rest] = NOTES;
  const items = (r: (typeof NOTES)[number], rise = '') => `<ul class="notes">${r.items.map((i) => `<li${rise}><b>${esc(i.title)}</b> ${esc(i.text)}</li>`).join('')}</ul>`;
  return `${siteNav('/whats-new')}
${top('What’s new', 'Every version’s notes, the newest first, as Clokrix itself shows them after an update.')}
<div class="band"><div class="in-band">
${first ? `${lock('h2', `Clokrix ${esc(short(first.version))}`)}${items(first, ' data-rise')}` : ''}
${rest.map((r) => `<details><summary>Clokrix ${esc(short(r.version))}</summary>${items(r)}</details>`).join('\n')}
</div></div>`;
}
