// The website's look (3.2; the owner, 2026-12-21: "The website should be fully animated, so the
// gamers should be attracted from the website"). It is the logo's: near-black, white, and the
// magenta and cyan its shapes are split into. Headings come in split and lock into place, as the
// logo is drawn; motion.ts moves the rest. Everything is there without a script, and nothing
// moves for a visitor whose system asks for less motion, unless they press Play.

import { fontUrl } from './fonts';

/** The logo's shapes (src/components/Logo.svelte, assets/brand/clokrix-logo.svg). */
const X = 'M-58,-58 L58,58 M58,-58 L-58,58';
const WORD =
  'M48,4 L16,4 L4,16 L4,50 L16,62 L48,62 M68,4 L68,62 L108,62 M124,16 L136,4 L160,4 L172,16 L172,50 L160,62 L136,62 L124,50 Z M192,4 L192,62 M234,4 L194,34 M208,27 L236,62 M258,62 L258,4 L290,4 L298,12 L298,28 L290,36 L258,36 M278,36 L300,62 M314,4 L330,4 M322,4 L322,62 M314,62 L330,62 M350,4 L390,62 M390,4 L350,62';

/** The logo, each colour a group of its own so it can come apart. `alt` names it, or it is
 * decoration beside its own name. */
export function logo(cls: string, alt = ''): string {
  const layer = (name: string, stroke: string, dx: number, dy: number, wx: number, wy: number) =>
    `<g class="${name}" fill="none" stroke="${stroke}"><g transform="translate(104,95) scale(0.72)" stroke-width="30"><path d="${X}"${dx ? ` transform="translate(${dx},${dy})"` : ''}/></g><g transform="translate(215,67) scale(0.9)" stroke-width="11" stroke-miterlimit="6"><path d="${WORD}" transform="translate(${wx},${wy}) skewX(-10)"/></g></g>`;
  return `<svg class="${cls}" viewBox="48 40 528 110" ${alt ? `role="img" aria-label="${alt}"` : 'aria-hidden="true"'} focusable="false">${layer('m', '#ff2e93', -7, -5, -5, -3)}${layer('c', '#22d3ee', 7, 5, 5, 3)}${layer('w', '#fff', 0, 0, 0, 0)}</svg>`;
}

/** A heading that comes in split and locks (its halves are drawn from `data-t`, and not read). A
 * new line in `text` is one on the page. */
export function lock(tag: 'h1' | 'h2', text: string, attrs = ''): string {
  return `<${tag} class="lock"${attrs ? ` ${attrs}` : ''} data-t="${text.replace(/\n/g, '&#10;')}">${text}</${tag}>`;
}

/** The logo alone at the top of the checkout's pages, back to the home page. */
export function siteMark(): string {
  return `<a class="mark" href="/">${logo('', 'Clokrix')}</a>`;
}

/** The bar at the top of every website page. */
export function siteNav(current: string): string {
  const links: Array<[string, string]> = [
    ['/features', 'Features'],
    ['/whats-new', 'What’s new'],
    ['/mac', 'Mac'],
    ['/download', 'Download'],
    ['/buy', 'Buy Pro'],
  ];
  return `<nav class="site" aria-label="Clokrix">
<a class="brand" href="/"${current === '/' ? ' aria-current="page"' : ''}>${logo('', 'Clokrix')}</a>
<span class="links">${links.map(([h, t]) => `<a href="${h}"${h === current ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</span>
</nav>`;
}

export const SITE_STYLE = `
  @font-face { font-family: 'Chakra Petch'; font-style: italic; font-weight: 700; font-display: swap; src: url(${fontUrl('display')}) format('woff2'); }
  @font-face { font-family: 'Chakra Petch'; font-style: normal; font-weight: 600; font-display: swap; src: url(${fontUrl('figures')}) format('woff2'); }
  @view-transition { navigation: auto; }
  :root { color-scheme: dark; --bg: #07080c; --card: #0e1118; --text: #f3f6fb; --muted: #a7b0c2; --line: #252b3a; --accent: #22d3ee; --on-accent: #07080c;
    --edge: #252b3a; --rim: transparent; --magenta: #ff2e93; --cyan: #22d3ee; --hot: #ffb02e; --gut: max(5vw, 16px);
    --show: 'Chakra Petch', 'Bahnschrift', 'Segoe UI', system-ui, sans-serif; --out: cubic-bezier(0.16, 1, 0.3, 1); }
  body { display: block; place-items: normal; align-content: normal; padding: 0; background: var(--bg); overflow-x: clip; }
  main { width: min(31rem, 100% - 32px); margin: 0 auto 40px; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none;
    -webkit-backdrop-filter: none; backdrop-filter: none; }
  main.wide { width: min(52rem, 100% - 32px); }
  main.bleed { width: 100%; margin: 0; }
  ::selection { background: var(--magenta); color: #07080c; }
  a:focus-visible, button:focus-visible, summary:focus-visible, input:focus-visible { outline: 3px solid var(--text); outline-offset: 3px; border-radius: 2px; }

  /* Headings: the logo's split, locking. */
  h1, h2 { margin: 0 0 14px; font: italic 700 clamp(2rem, 5vw, 3.4rem)/1.02 var(--show); letter-spacing: -0.01em; text-wrap: balance; }
  h2 { font-size: clamp(1.7rem, 3.6vw, 2.7rem); }
  h3 { margin: 0 0 6px; font: 600 1.25rem/1.2 var(--show); }
  .lock { position: relative; isolation: isolate; width: fit-content; max-width: 100%; white-space: pre-line; }
  .lock::before, .lock::after { content: attr(data-t); content: attr(data-t) / ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; }
  .lock::before { color: var(--magenta); transform: translate(-0.045em, -0.03em); }
  .lock::after { color: var(--cyan); transform: translate(0.045em, 0.03em); }
  h1.lock, .js .lock.in { animation: lock-w 0.9s var(--out) both; }
  h1.lock::before, .js .lock.in::before { animation: lock-m 0.9s var(--out) both; }
  h1.lock::after, .js .lock.in::after { animation: lock-c 0.9s var(--out) both; }
  .js h2.lock:not(.in) { opacity: 0; }
  @keyframes lock-w { from { opacity: 0; } 35% { opacity: 0.25; } }
  @keyframes lock-m { from { transform: translate(-1.6em, -0.12em) skewX(-14deg); opacity: 0; } 40% { opacity: 1; } }
  @keyframes lock-c { from { transform: translate(1.6em, 0.12em) skewX(14deg); opacity: 0; } 40% { opacity: 1; } }
  .lead { max-width: 42rem; margin: 0 0 18px; color: var(--muted); font-size: 1.12rem; }

  /* The bar at the top. */
  nav.site { position: relative; z-index: 3; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 22px; padding: 16px 0 22px; }
  main.bleed > nav.site { padding: 16px var(--gut); }
  nav.site .brand { display: block; line-height: 0; }
  nav.site .brand svg { width: 148px; height: auto; }
  nav.site .links { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 22px; margin-left: auto; }
  nav.site .links a, nav.site button { position: relative; width: auto; padding: 8px 0; border: 0; border-radius: 0; background: none; color: var(--text); font: 600 1rem/1.2 var(--show); text-decoration: none; }
  nav.site .links a::after { content: ''; position: absolute; left: 0; right: 0; bottom: 3px; height: 2px; background: linear-gradient(90deg, var(--magenta) 50%, var(--cyan) 50%); transform: scaleX(0); transform-origin: 0 50%; transition: transform 0.35s var(--out); }
  nav.site .links a:hover::after, nav.site .links a[aria-current='page']::after { transform: scaleX(1); }
  nav.site button { color: var(--muted); }
  nav.site button:hover { color: var(--text); }

  /* Buttons with the logo's cut corners; their halves come apart under the pointer. */
  .actions { gap: 14px; margin: 22px 0 14px; }
  .button { position: relative; isolation: isolate; padding: 14px 26px; border: 0; border-radius: 0; background: none; color: #07080c; font: 600 1.08rem/1.2 var(--show); text-align: center; }
  .button::before, .button::after { content: ''; position: absolute; inset: 0; z-index: -1; background: #fff; clip-path: polygon(12px 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%, 0 12px); }
  .button::after { z-index: -2; background: linear-gradient(90deg, var(--magenta) 50%, var(--cyan) 50%); transition: transform 0.35s var(--out); transform: scale(1); }
  .button:hover::after { transform: scale(1.045, 1.2); }
  .button.quiet { color: var(--text); }
  .button.quiet::before { background: #161b26; }
  .button.quiet::after { background: #3a4358; transform: scale(1.012, 1.05); }
  .button.quiet:hover::after { background: linear-gradient(90deg, var(--magenta) 50%, var(--cyan) 50%); transform: scale(1.012, 1.05); }

  .band { position: relative; padding: clamp(40px, 6vw, 84px) var(--gut); }
  .band > .in-band { width: min(78rem, 100%); margin: 0 auto; }
  .muted { font-size: 0.95rem; }
  .muted.lone { margin-top: 1rem; }
  img { display: block; max-width: 100%; height: auto; border: 1px solid var(--line); }
  .js [data-rise]:not(.in) { opacity: 0; transform: translateY(36px); }
  .js [data-rise] { transition: opacity 0.7s var(--out), transform 0.7s var(--out); transition-delay: calc(var(--i, 0) * 70ms); }

  /* The first screen: the road, the words, the dashboard. */
  .hero { position: relative; isolation: isolate; display: grid; grid-template-rows: auto 1fr; align-content: space-between; gap: 6px; min-height: min(100svh, 62rem); margin-top: -76px; padding: 92px var(--gut) 24px; overflow: clip; }
  .hero > canvas { position: absolute; inset: 0; z-index: -1; width: 100%; height: 100%; }
  .hero h1 { font-size: clamp(2.7rem, min(7.4vw, 9.8vh), 6.4rem); line-height: 0.94; text-wrap: wrap; }
  .hero .lead { max-width: 37rem; margin-bottom: 14px; color: #cbd2df; font-size: clamp(1rem, 2.1vh, 1.12rem); }
  .hero .actions { margin: 14px 0 10px; }
  .hero .muted { margin: 0; }
  .cluster { align-self: end; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr) minmax(0, 1fr); align-items: end; gap: 0 clamp(10px, 3vw, 48px); width: min(70rem, 100%); margin: 0 auto; }
  .gauge { width: 100%; max-width: min(330px, 27vh); height: auto; }
  .gauge:first-child { justify-self: start; }
  .gauge:last-child { justify-self: end; }
  .gauge .face { fill: #090b11; fill-opacity: 0.86; stroke: #2b3244; }
  .gauge .arc { fill: none; stroke: #232938; stroke-width: 9; }
  .gauge .val { fill: none; stroke: var(--c); stroke-width: 9; }
  .gauge.hot .val { stroke: var(--hot); }
  .gauge .tick { stroke: #7c869b; stroke-width: 1.6; }
  .gauge .needle { stroke: #fff; stroke-width: 3.4; stroke-linecap: round; }
  .gauge text { fill: var(--text); font: 600 14px var(--show); text-anchor: middle; }
  .gauge .big { font-size: 34px; }
  .gauge .sub { fill: var(--muted); }
  .fps { text-align: center; }
  .fps b { display: block; font: italic 700 clamp(5rem, min(14vw, 18vh), 11.5rem)/0.82 var(--show); font-variant-numeric: tabular-nums; text-shadow: -0.03em -0.02em 0 var(--magenta), 0.03em 0.02em 0 var(--cyan); }
  .fps span { display: block; margin: 12px 0 2px; color: #cbd2df; font: 600 1.1rem var(--show); }
  .fps canvas { display: block; width: min(100%, 340px); height: 46px; margin: 0 auto; }
  .hold { grid-column: 1 / -1; display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 8px 18px; margin-top: 12px; }
  .hold .button { width: auto; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .hold .button.down::before { background: var(--hot); }

  /* The strip of readings. */
  .strip { overflow: clip; background: var(--cyan); color: #07080c; transform: skewY(-1.2deg); margin: -14px 0; position: relative; z-index: 1; }
  .strip div { display: flex; width: max-content; }
  .js .strip div { animation: strip 46s linear infinite; }
  .strip span { flex: none; padding: 13px 26px; font: 600 1.12rem/1.2 var(--show); font-variant-numeric: tabular-nums; }
  .strip b { display: inline-block; min-width: 4.2em; margin-left: 8px; }
  @keyframes strip { to { transform: translateX(-50%); } }

  /* Two lanes at the same average. */
  .lanes { display: grid; gap: 26px; margin: 34px 0 0; }
  .lane { display: grid; grid-template-columns: minmax(0, 1fr) 15rem; gap: 6px 32px; align-items: center; }
  .lane canvas { display: block; width: 100%; height: 118px; background: #0c0f16; }
  .lane dl { display: grid; grid-template-columns: 1fr 1fr; gap: 0 18px; margin: 0; }
  .lane dt { color: var(--muted); font-size: 0.95rem; }
  .lane dd { margin: 0; grid-row: 1; font: italic 700 3.3rem/1 var(--show); }
  .lane.bad .low { color: var(--hot); }
  .lane h3 { grid-column: 1 / -1; margin: 0; }

  /* The app in a window that turns as you go down. */
  .show { display: grid; grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.5fr); gap: 0 clamp(24px, 5vw, 80px); }
  .show .steps { display: grid; gap: 40px; margin: 0; padding: 0; list-style: none; color: var(--text); }
  .show .steps li { margin: 0; }
  .show .steps p { margin: 0; color: var(--muted); font-size: 1.05rem; }
  .show .steps h3 { font-size: clamp(1.4rem, 2.4vw, 2rem); }
  .show .steps img { margin-top: 16px; }
  .show .stage { display: none; }
  .js .staged .steps { gap: 0; }
  .js .staged .steps li { display: flex; flex-direction: column; justify-content: center; min-height: 62vh; transition: transform 0.5s var(--out); }
  .js .staged .steps h3 { color: #98a2b5; transition: color 0.4s; }
  .js .staged .steps li.on { transform: translateX(18px); }
  .js .staged .steps li.on h3 { color: var(--text); text-shadow: -0.05em -0.035em 0 var(--magenta), 0.05em 0.035em 0 var(--cyan); }
  .js .staged .steps img { display: none; }
  .js .staged .stage { display: block; position: sticky; top: calc(50vh - 17vw); height: fit-content; perspective: 1500px; }
  .stage .win { position: relative; aspect-ratio: 1280 / 800; transform-style: preserve-3d; background: #0c0f16; box-shadow: -10px -8px 0 -1px var(--magenta), 10px 8px 0 -1px var(--cyan); will-change: transform; }
  .stage img { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; clip-path: polygon(0 0, 0 0, 0 100%, 0 100%); }
  .stage img.was { clip-path: none; z-index: 0; }
  .stage img.on { z-index: 1; clip-path: polygon(-20% 0, 130% 0, 110% 100%, -40% 100%); transition: clip-path 0.75s var(--out); }

  /* Four things to play with. */
  .toys { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 22px; margin: 30px 0 0; padding: 0; list-style: none; color: var(--text); }
  .toys li { display: flex; flex-direction: column; margin: 0; background: var(--card); clip-path: polygon(24px 0, 100% 0, 100% calc(100% - 24px), calc(100% - 24px) 100%, 0 100%, 0 24px); }
  .toys .scene { position: relative; flex: 1 0 270px; overflow: clip; background: #0a0c12; }
  .toys .scene > canvas, .toys .scene > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .toys .words { display: grid; gap: 4px; padding: 20px 26px 24px; }
  .toys p { margin: 0; color: var(--muted); }
  .toys label, .corners { display: flex; align-items: center; gap: 14px; margin: 10px 0 0; font: 600 1rem var(--show); }
  .toys input { flex: 1; min-width: 0; margin: 0; padding: 0; height: 28px; border: 0; accent-color: var(--cyan); }
  .toys output { min-width: 5.6em; text-align: right; font-variant-numeric: tabular-nums; }
  .corners { flex-wrap: wrap; gap: 8px; }
  .corners button { flex: 1 1 7rem; padding: 10px 8px; border-radius: 0; background: #1b2130; color: var(--text); font: 600 0.98rem var(--show); }
  .corners button[aria-pressed='true'] { background: #fff; color: #07080c; }
  .osd { position: absolute; display: grid; grid-template-columns: auto auto; gap: 0 14px; padding: 8px 12px; background: rgb(5 6 9 / 78%); font: 600 0.98rem/1.45 var(--show); font-variant-numeric: tabular-nums; transition: left 0.5s var(--out), top 0.5s var(--out), transform 0.5s var(--out); left: 12px; top: 12px; }
  .osd b:nth-of-type(odd) { color: var(--cyan); }
  .osd span { text-align: right; min-width: 3.6em; }
  .osd[data-at='tr'], .osd[data-at='br'] { left: calc(100% - 12px); transform: translateX(-100%); }
  .osd[data-at='bl'], .osd[data-at='br'] { top: calc(100% - 12px); }
  .osd[data-at='bl'] { transform: translateY(-100%); }
  .osd[data-at='br'] { transform: translate(-100%, -100%); }

  /* Free and Pro. */
  .plan-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.7fr); gap: 22px; margin-top: 26px; }
  .plan { padding: 28px 30px 30px; background: var(--card); clip-path: polygon(24px 0, 100% 0, 100% calc(100% - 24px), calc(100% - 24px) 100%, 0 100%, 0 24px); }
  .plan .price { margin: 2px 0 10px; font: 700 clamp(2.2rem, 5vw, 3.6rem)/1.05 'Segoe UI', system-ui, sans-serif; }
  .plan.pro { background: #fff; color: #07080c; }
  .plan.pro .muted { color: #4a5262; }
  .plan .price small { font-size: 0.42em; font-weight: 600; }
  .plan .actions { margin-top: 18px; }
  .plan.pro .button { color: #fff; }
  nav.plans { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 0 0 18px; }
  nav.plans a { display: grid; gap: 2px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; color: var(--text); text-decoration: none; }
  nav.plans a span { color: var(--muted); font-size: 0.86rem; }
  nav.plans a[aria-current] { border-color: var(--cyan); box-shadow: inset 0 0 0 1px var(--cyan); }
  .plan.pro .button::before { background: #07080c; }
  .plan.pro a:focus-visible { outline-color: #07080c; }

  details { margin: 0; border-top: 1px solid var(--line); }
  summary { margin: 0; padding: 16px 0; color: var(--text); font: 600 1.14rem/1.3 var(--show); }
  summary:hover { color: var(--cyan); }
  details p { margin: 0 0 18px; max-width: 46rem; color: var(--muted); }
  details::details-content { height: 0; overflow: clip; transition: height 0.4s var(--out), content-visibility 0.4s allow-discrete; }
  details[open]::details-content { height: auto; }
  :root { interpolate-size: allow-keywords; }

  .last { background: var(--magenta); color: #07080c; overflow: clip; }
  .last .in-band { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 24px clamp(24px, 5vw, 80px); align-items: center; }
  .last h2.lock::before { color: #fff; }
  .last p { margin: 0; font-size: 1.05rem; }
  .last a:not(.button) { color: inherit; }
  .last .button { color: #fff; }
  .last .button::before { background: #07080c; }
  .last .button::after { background: #fff; }
  .last a:focus-visible { outline-color: #07080c; }
  .last svg { display: block; width: 100%; height: auto; overflow: visible; }
  .last .m { stroke: #07080c; }

  /* The other pages: a shorter road, then their parts coming in as you go. */
  .top { position: relative; isolation: isolate; margin-top: -76px; padding: clamp(120px, 16vw, 190px) var(--gut) clamp(40px, 6vw, 76px); overflow: clip; }
  .top > canvas { position: absolute; inset: 0; z-index: -1; width: 100%; height: 100%; }
  .top h1 { font-size: clamp(2.6rem, 7vw, 5.6rem); line-height: 0.96; }
  .top .in-band { width: min(78rem, 100%); margin: 0 auto; }
  .feature { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr); gap: 24px clamp(24px, 5vw, 80px); align-items: center; padding: clamp(34px, 5vw, 70px) 0; }
  .feature:nth-child(even) { grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); }
  .feature:nth-child(even) > :first-child { order: 2; }
  .feature ul, .ticks { margin: 0; padding: 0; list-style: none; color: var(--muted); font-size: 1.05rem; }
  .feature li, .ticks li { position: relative; margin: 0 0 14px; padding-left: 28px; }
  .feature li::before, .ticks li::before { content: ''; position: absolute; left: 0; top: 0.42em; width: 14px; height: 11px; background: linear-gradient(90deg, var(--magenta) 50%, var(--cyan) 50%); clip-path: polygon(35% 0, 100% 0, 65% 100%, 0 100%); }
  .ticks.no li::before { background: #58627a; }
  .tilt { perspective: 1200px; }
  .tilt img { transform: rotateY(var(--ry, 0deg)) rotateX(var(--rx, 0deg)); box-shadow: -8px -6px 0 -1px var(--magenta), 8px 6px 0 -1px var(--cyan); will-change: transform; }
  .two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 30px clamp(24px, 5vw, 80px); }
  .steps3 { margin: 0; padding-left: 1.3rem; color: var(--muted); font-size: 1.05rem; }
  .steps3 li { margin-bottom: 12px; padding-left: 6px; }
  .notes { margin: 0; padding: 0; list-style: none; color: var(--text); }
  .notes li { margin: 0 0 20px; max-width: 52rem; color: var(--muted); }
  .notes b { display: block; margin-bottom: 2px; color: var(--text); font: 600 1.16rem/1.3 var(--show); }

  footer { width: auto; padding: 34px var(--gut) 40px; border-top: 1px solid var(--line); font-size: 0.95rem; }
  footer nav { gap: 8px 22px; margin-bottom: 10px; }
  .mark { display: block; width: fit-content; margin: 26px 0 34px; line-height: 0; }
  .mark svg { width: 148px; height: auto; }
  main:not(.bleed) button { border-radius: 0; background: #fff; color: #07080c; font: 600 1.08rem/1.2 var(--show); }
  main:not(.bleed) button.quiet { background: transparent; color: var(--text); }
  main:not(.bleed) :is(input, select, textarea) { border-radius: 0; border-color: #4a546b; background: var(--card); }
  main:not(.bleed) .price { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 2.6rem; line-height: 1.1; color: var(--text); }
  main:not(.bleed) .price .muted { font-weight: 400; }
  main:not(.bleed) h2 { margin-top: 34px; font-size: 1.5rem; }
  main:not(.bleed) h1 { margin-bottom: 18px; text-shadow: -0.045em -0.03em 0 var(--magenta), 0.045em 0.03em 0 var(--cyan); animation: lock-t 0.9s var(--out) both; }
  @keyframes lock-t { from { opacity: 0; text-shadow: -1.4em -0.1em 0 var(--magenta), 1.4em 0.1em 0 var(--cyan); } 40% { opacity: 1; } }
  main:not(.bleed) p, main:not(.bleed) li { color: #cbd2df; }
  /* What is wrong, told apart from the words around it. */
  main:not(.bleed) p.err { color: #ff8a80; }
  main:not(.bleed) :is(input, select, textarea)[aria-invalid='true'] { margin-bottom: 8px; border-color: #ff8a80; }

  @media (max-width: 860px) {
    .show, .last .in-band, .feature, .feature:nth-child(even), .two, .plan-grid { grid-template-columns: minmax(0, 1fr); }
    .feature:nth-child(even) > :first-child { order: 0; }
    .toys { grid-template-columns: minmax(0, 1fr); }
    .lane { grid-template-columns: minmax(0, 1fr); }
    .lane canvas { height: 92px; }
    .lane dd { font-size: 2.6rem; }
  }
  @media (max-width: 620px) {
    nav.site .links { order: 3; flex-basis: 100%; justify-content: space-between; gap: 2px 10px; margin: 0; }
    nav.site .links a { font-size: 0.95rem; }
    .hero, .top { margin-top: -112px; }
    .hero { padding-top: 132px; min-height: 0; }
    .top { padding-top: 150px; }
    .gauge { max-width: none; }
    .cluster { grid-template-columns: repeat(2, minmax(0, 1fr)); margin-top: 90px; }
    .fps { grid-row: 1; grid-column: 1 / -1; margin-bottom: 14px; }
    .toys .words { padding: 18px 20px 24px; }
  }

  /* Without a script: no empty pictures, and no controls that do nothing. */
  :root:not(.js) :is(.lane canvas, .fps canvas, .hold button, .toys label, .corners) { display: none; }
  :root:not(.js) .lane { grid-template-columns: minmax(0, 1fr); }
  #keys { background: linear-gradient(90deg, #1b8fa8, #8a2a8f, #ff2e93, #7a2f8f); }

  /* Still: paused here, or asked for by the system and not played here. */
  :root[data-motion='off'] *, :root[data-motion='off'] *::before, :root[data-motion='off'] *::after { animation: none !important; transition: none !important; }
  :root[data-motion='off'] .lock, :root[data-motion='off'] [data-rise] { opacity: 1 !important; transform: none !important; }
  @media (prefers-reduced-motion: reduce) {
    :root:not([data-motion='on']) *, :root:not([data-motion='on']) *::before, :root:not([data-motion='on']) *::after { animation: none !important; transition: none !important; }
    @view-transition { navigation: none; }
  }
`;
