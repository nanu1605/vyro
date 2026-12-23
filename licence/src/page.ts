// The checkout's pages (2.5): the one that takes the payment, through Razorpay's own checkout, and
// the one that shows the key once paid; and, since 2.5's website (site.ts), the pages around them.
// Plain HTML; since 3.2 the buyer's pages wear the website's look (look.ts), the owner's (the key
// page, the dashboard) stay in the system font, light or dark as the system is. The only script
// from elsewhere is Razorpay's.

import { PRODUCTS, priceOf, REFUND_DAYS, REFUND_DAYS_EU, shownPrice, type Currency, type Plan, type Product } from './rules';
import { STATES } from './gst';
import { SITE_STYLE, siteMark } from './look';

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const STYLE = `
  :root { color-scheme: light dark; --bg: #f6f7fb; --card: rgb(255 255 255 / 72%); --text: #141821; --muted: #5b6475; --line: #d9dde6;
    --accent: #2563eb; --on-accent: #fff; --wash-1: #d4e4fa; --wash-2: #e8def8; --wash-3: #d6f0e0; --rim: rgb(255 255 255 / 95%); --edge: rgb(23 32 43 / 11%); }
  @media (prefers-color-scheme: dark) { :root { --bg: #0b0f16; --card: rgb(18 24 34 / 70%); --text: #e8ecf3; --muted: #9aa4b5; --line: #263042;
    --accent: #5aa2ff; --on-accent: #0b1220; --wash-1: #173470; --wash-2: #461a6c; --wash-3: #0b3f50; --rim: rgb(255 255 255 / 20%); --edge: rgb(255 255 255 / 9%); } }
  * { box-sizing: border-box; }
  /* Clokrix's glass (2.5): a pane over a colour wash, lit along its top edge. */
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; align-content: center; gap: 18px; padding: 16px; color: var(--text);
    background: radial-gradient(40rem 30rem at 10% 0%, var(--wash-1), transparent 65%), radial-gradient(36rem 28rem at 95% 20%, var(--wash-2), transparent 62%),
      radial-gradient(44rem 30rem at 50% 100%, var(--wash-3), transparent 65%), var(--bg);
    font: 16px/1.5 'Segoe UI Variable Text', 'Segoe UI', system-ui, -apple-system, sans-serif; }
  main { width: min(30rem, 100%); padding: 28px; border: 1px solid var(--edge); border-radius: 20px; background: var(--card); background-clip: padding-box;
    -webkit-backdrop-filter: blur(24px) saturate(170%); backdrop-filter: blur(24px) saturate(170%);
    box-shadow: inset 0 1px 0 var(--rim), 0 24px 56px -28px rgb(0 0 0 / 45%); }
  main.wide { width: min(46rem, 100%); }
  main.full { width: min(84rem, 100%); }
  h1 { margin: 0 0 4px; font-size: 1.4rem; }
  h2 { margin: 22px 0 6px; font-size: 1.05rem; }
  .price { margin: 0 0 16px; font-size: 2rem; font-weight: 700; }
  ul { margin: 0 0 20px; padding-left: 1.2rem; color: var(--muted); }
  li { margin-bottom: 4px; }
  p { margin: 0 0 12px; }
  a { color: var(--accent); }
  a:focus-visible { outline: 3px solid var(--text); outline-offset: 2px; border-radius: 4px; }
  .muted { color: var(--muted); font-size: 0.88rem; }
  .note { margin: 8px 0 18px; padding: 10px 14px; border-left: 3px solid var(--accent); border-radius: 4px; background: var(--card); }
  button { width: 100%; padding: 12px 16px; border: 0; border-radius: 10px; background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 600; cursor: pointer; }
  button:focus-visible { outline: 3px solid var(--text); outline-offset: 2px; }
  button.quiet { margin-top: 10px; border: 1px solid var(--line); background: transparent; color: var(--text); }
  button:disabled { opacity: 0.6; cursor: default; }
  .actions { display: flex; flex-wrap: wrap; gap: 10px; margin: 16px 0 8px; }
  .button { display: inline-block; padding: 11px 18px; border: 1px solid var(--accent); border-radius: 10px; background: var(--accent); color: var(--on-accent);
    font-weight: 600; text-decoration: none; }
  .button.quiet { border-color: var(--line); background: transparent; color: var(--text); }
  .devices { margin: 0; padding: 0; list-style: none; color: var(--text); }
  .devices li { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; margin: 0; padding: 10px 0; border-top: 1px solid var(--line); }
  .devices li > span { flex: 1 1 10rem; }
  .devices li .muted { display: block; }
  .devices button.quiet { width: auto; margin: 0; padding: 8px 14px; }
  .key, .code { display: block; margin: 8px 0 12px; padding: 12px; border: 1px dashed var(--line); border-radius: 10px;
    font: 600 1.05rem/1.4 ui-monospace, 'Cascadia Mono', Consolas, monospace; text-align: center; user-select: all; overflow-wrap: anywhere; }
  .after { margin-top: 12px; }
  .err { color: #d14343; }
  label { display: block; margin: 0 0 6px; font-weight: 600; }
  input, select, textarea { width: 100%; margin: 0 0 14px; padding: 11px 12px; border: 1px solid var(--line); border-radius: 10px;
    background: transparent; color: var(--text); font: inherit; }
  textarea { resize: vertical; }
  input:focus-visible, select:focus-visible, textarea:focus-visible, summary:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
  label .muted { font-weight: 400; }
  details { margin: 0 0 14px; }
  summary { margin: 0 0 10px; color: var(--accent); cursor: pointer; border-radius: 4px; }
  address { font-style: normal; white-space: pre-line; }
  footer { width: min(46rem, 100%); text-align: center; color: var(--muted); font-size: 0.85rem; }
  footer nav { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 16px; margin-bottom: 4px; }
  footer a { color: inherit; }
`;

/** What every way to the withdrawal page (/withdraw) is called. */
export const WITHDRAW = 'Withdraw from contract here';

/** Each page's footer: the seller, and the way to every page Razorpay asks a website for, and to
 * the withdrawal page. */
function footer(seller: string): string {
  const links = [
    ['/', 'Clokrix'],
    ['/buy', 'Buy Pro'],
    ['/terms', 'Terms'],
    ['/privacy', 'Privacy'],
    ['/refunds', 'Refunds'],
    ['/delivery', 'Delivery'],
    ['/contact', 'Contact'],
    ['/withdraw', WITHDRAW],
  ];
  return `<footer>
<nav aria-label="Clokrix and its policies">${links.map(([href, text]) => `<a href="${href}">${text}</a>`).join('')}</nav>
<p>© ${new Date().getUTCFullYear()} ${esc(seller)}</p>
</footer>`;
}

export interface Page {
  title: string;
  body: string;
  nonce: string;
  /** Who sells Clokrix Pro, as the footer names them. */
  seller: string;
  /** A page to read (the website's), not the narrow card of the checkout. */
  wide?: boolean;
  /** For search engines: the website's pages, not the checkout's own. */
  index?: boolean;
  /** As wide as the screen allows (the dashboard, 2.6). */
  full?: boolean;
  /** From edge to edge (3.2: the website's own pages), its parts setting their own margins. */
  bleed?: boolean;
  /** More style, for this page only. */
  style?: string;
  /** The page's own script (3.2: motion.ts), inline under the nonce. */
  script?: string;
}

export function page(p: Page): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
${p.index ? '' : '<meta name="robots" content="noindex">\n'}<title>${esc(p.title)}</title>
<style nonce="${p.nonce}">${STYLE}${p.style ?? ''}</style>
</head>
<body>
<main${p.bleed ? ' class="bleed"' : p.full ? ' class="full"' : p.wide ? ' class="wide"' : ''}>
${p.body}
</main>
${footer(p.seller)}${p.script ? `\n<script nonce="${p.nonce}">${p.script}</script>` : ''}
</body>
</html>`;
}

/** Headers for a page: nothing cached, Razorpay's checkout and nothing else from elsewhere. */
export function pageHeaders(nonce: string): Record<string, string> {
  return {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': [
      "default-src 'none'",
      `script-src 'nonce-${nonce}' https://checkout.razorpay.com`,
      // Razorpay's checkout adds its own styles to the page.
      "style-src 'self' 'unsafe-inline'",
      'frame-src https://api.razorpay.com https://checkout.razorpay.com',
      "connect-src 'self' https://*.razorpay.com",
      // The website's own display font (3.2).
      "font-src 'self'",
      // The website's own pictures (its logo, its screenshots), and Razorpay's.
      "img-src 'self' https: data:",
      "form-action 'self'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
    ].join('; '),
  };
}

/** `/buy` in `currency`, the app's code, the product (3.1: `p=mac`) and the plan kept. */
function buyIn(currency: Currency, claim: string | null, product: Product = 'windows', plan: Plan = 'lifetime'): string {
  const q = new URLSearchParams(claim ? { c: claim } : {});
  if (product === 'mac') q.set('p', 'mac');
  if (plan === 'monthly') q.set('plan', plan);
  q.set('cur', currency.toLowerCase());
  return `/buy?${q}`;
}

/** A day as the pages say it: "21 January 2027", in India's time as on the invoices. */
export function day(at: number): string {
  return new Date(at * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

/** The key page's and the cancel page's field for a key. */
const KEY_FIELD = `<label for="key">Your key</label>
<input id="key" name="key" placeholder="CLKX-XXXXX-XXXXX-XXXXX-XXXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" required>`;

/** Cancelling a monthly plan: its key, and the email its invoices go to. */
export function cancelPage(o: { nonce: string; seller: string; wrong?: boolean }): string {
  return page({
    title: 'Cancel your monthly plan',
    seller: o.seller,
    nonce: o.nonce,
    style: SITE_STYLE,
    body: `${siteMark()}<h1>Cancel your monthly plan</h1>
<p>Nothing more is charged, and Pro stays on until the month you have paid for ends. In Clokrix you can do the
same: Settings → Clokrix Pro → Cancel the monthly plan.</p>
<form method="post" action="/cancel">
${KEY_FIELD}
<label for="email">The email your invoices go to</label>
<input id="email" name="email" type="email" autocomplete="email" maxlength="254" required>
<button type="submit">Cancel the plan</button>
</form>
${o.wrong ? '<p class="err" role="alert">No monthly plan has that key with that email. Both are in the email with your invoice.</p>' : ''}
<p class="muted lone">A lifetime key has nothing to cancel: it is paid once.</p>`,
  });
}

/** A monthly plan cancelled. */
export function cancelledPage(o: { nonce: string; seller: string; until: number }): string {
  return page({
    title: 'Your monthly plan is cancelled',
    seller: o.seller,
    nonce: o.nonce,
    style: SITE_STYLE,
    body: `${siteMark()}<h1>Cancelled</h1>
<p>Nothing more is charged. Pro stays on until <b>${esc(day(o.until))}</b>; then Clokrix goes back to Free, with your
settings and history kept.</p>
<p class="muted">Changed your mind? Buy Pro again in Clokrix at any time.</p>`,
  });
}

/** What the withdrawal page takes. */
export interface Typed {
  name?: string;
  purchase?: string;
  email?: string;
}

/** Withdrawing from a purchase (withdraw.ts): who, which purchase, and the email its confirmation
 * goes to. With `wrong`, the field to fix, what was typed still in its place; or `busy`, when no
 * more can be taken today. `email` is the seller's own. */
export function withdrawPage(o: { nonce: string; seller: string; email?: string; typed?: Typed; wrong?: keyof Typed | 'busy' }): string {
  const mail = o.email ? `email us at <a href="mailto:${esc(o.email)}">${esc(o.email)}</a>` : 'write to us (see <a href="/contact">Contact</a>)';
  const said: Record<keyof Typed, string> = {
    name: 'Type your name, without a web or email address.',
    purchase: `That is not an invoice number, a payment id or a key. They look like CLX/26-27/00001, pay_… and CLKX-…,
and the email with your invoice has them. If you have none of them, ${mail}: that counts just the same.`,
    email: 'Type the email our confirmation should go to.',
  };
  // Each field keeps what was typed; the one to fix is named, and where typing goes on.
  const field = (id: keyof Typed, label: string, hint: string, attrs: string): string => {
    const wrong = o.wrong === id;
    return `<label for="${id}">${label}${hint ? ` <span class="muted">(${hint})</span>` : ''}</label>
<input id="${id}" name="${id}" ${attrs} required value="${esc(o.typed?.[id] ?? '')}"${wrong ? ` aria-invalid="true" aria-describedby="${id}-err" autofocus` : ''}>${
      wrong ? `\n<p id="${id}-err" class="err" role="alert">${said[id]}</p>` : ''
    }`;
  };
  return page({
    title: 'Withdraw from your purchase',
    seller: o.seller,
    nonce: o.nonce,
    style: SITE_STYLE,
    body: `${siteMark()}<h1>Withdraw from your purchase</h1>
<p>Changed your mind about Clokrix Pro? Tell us here within ${REFUND_DAYS} days of buying, or ${REFUND_DAYS_EU} if you live in the EU or the
UK, and we refund the full price you paid. On a monthly plan, that is its first month, and the plan ends. You do not
need to give a reason.</p>
<form method="post" action="/withdraw">
<p class="note">I withdraw from this purchase of Clokrix Pro:</p>
${field('purchase', 'Your purchase', 'its invoice number, payment id or key', 'autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="100"')}
${field('name', 'Your name', '', 'autocomplete="name" maxlength="80"')}
${field('email', 'Your email', 'our confirmation goes here', 'type="email" autocomplete="email" maxlength="254"')}
<button type="submit">Confirm withdrawal</button>
</form>
${o.wrong === 'busy' ? `<p class="err" role="alert">This form has taken all it can for today. Please ${mail}: that counts just the same.</p>` : ''}
<p class="muted lone">The email with your invoice has its number, the payment id and your key. We confirm by email at
once, with what you typed here and the date and time. You can also ${mail}.</p>`,
  });
}

/** A withdrawal taken: what was sent, line by line, and what happens next (withdraw.ts). `mailed`
 * is where its confirmation is going; without it, this page is the one to keep. */
export function withdrawnPage(o: {
  nonce: string;
  seller: string;
  sent: Array<[string, string]>;
  next: string[];
  /** Its purchase is known here. */
  found: boolean;
  mailed: string | null;
}): string {
  return page({
    title: 'We have your withdrawal',
    seller: o.seller,
    nonce: o.nonce,
    style: `${SITE_STYLE}
  .sent { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 16px; margin: 18px 0; padding: 14px 16px; border: 1px solid var(--line); border-radius: 6px; background: var(--card); }
  .sent dt { color: var(--muted); }
  .sent dd { margin: 0; overflow-wrap: anywhere; }
  @media (max-width: 480px) { .sent { grid-template-columns: minmax(0, 1fr); gap: 0; } .sent dd { margin-bottom: 8px; } }
`,
    body: `${siteMark()}<h1>We have your withdrawal</h1>
<p>You withdrew from your purchase of Clokrix Pro. This is what you sent, and when:</p>
<dl class="sent">${o.sent.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
${o.next.map((p) => `<p${o.found ? '' : ' class="note"'}>${esc(p)}${o.found ? '' : ' <a href="/withdraw">Send it again</a>.'}</p>`).join('\n')}
<p class="muted">${
      o.mailed
        ? `This confirmation is on its way to ${esc(o.mailed)}: please keep it.`
        : 'This confirmation could not be emailed, so please keep this page: save or print it.'
    }</p>`,
  });
}

/** The page that takes the payment, at the price in `currency` (₹ for a buyer in India, $ for the
 * rest; each can pay the other instead). It asks who the tax invoice is for (gst.ts): the country
 * (`country` first, the connection's), the state in India, a business's GSTIN, and the address.
 * Pay makes the order (`/order`) and opens Razorpay's checkout; once paid, the checkout's answer
 * comes here (`/paid`) as a form, and the key shows. */
export function checkoutPage(o: {
  nonce: string;
  seller: string;
  keyId: string;
  claim: string | null;
  currency: Currency;
  country: string | null;
  countries: Array<[string, string]>;
  /** Clokrix Pro for Windows, or for Mac (3.1), at its own price. */
  product?: Product;
  /** The monthly plan is offered beside the lifetime key, and `plan` is the one chosen. */
  monthly?: boolean;
  plan?: Plan;
}): string {
  const product = o.product ?? 'windows';
  const what = PRODUCTS[product];
  const plan: Plan = o.monthly && o.plan === 'monthly' ? 'monthly' : 'lifetime';
  const each = plan === 'monthly';
  const p = priceOf(product, o.currency, plan);
  const price = shownPrice(o.currency, product, plan);
  const options = {
    key: o.keyId,
    amount: p.amount,
    currency: p.currency,
    name: o.seller,
    description: `${what.name}: ${each ? 'monthly' : 'lifetime'}, one ${what.computer}`,
  };
  const choice = (of: Plan, title: string, line: string): string =>
    `<a href="${esc(buyIn(o.currency, o.claim, product, of))}"${of === plan ? ' aria-current="true"' : ''}><b>${title}</b><span>${line}</span></a>`;
  const plans = o.monthly
    ? `<nav class="plans" aria-label="How to pay">
${choice('monthly', `${shownPrice(o.currency, product, 'monthly')} a month`, 'Cancel at any time')}
${choice('lifetime', `${shownPrice(o.currency, product)} once`, 'Pro for life')}
</nav>`
    : '';
  const other =
    o.currency === 'INR'
      ? `<a href="${esc(buyIn('USD', o.claim, product, plan))}">Not in India? Pay ${shownPrice('USD', product, plan)}${each ? ' a month' : ''} instead.</a>`
      : `<a href="${esc(buyIn('INR', o.claim, product, plan))}">In India? Pay ${shownPrice('INR', product, plan)}${each ? ' a month' : ''} instead.</a>`;
  // The connection's country first; in rupees, India if it is not known.
  const here = o.country ?? (o.currency === 'INR' ? 'IN' : '');
  const countryOptions = [`<option value=""${here ? '' : ' selected'}>Choose your country</option>`]
    .concat(o.countries.map(([c, name]) => `<option value="${c}"${c === here ? ' selected' : ''}>${esc(name)}</option>`))
    .join('');
  const stateOptions = ['<option value="">Choose your state</option>']
    .concat(
      Object.entries(STATES)
        .sort((a, b) => a[1].localeCompare(b[1], 'en'))
        .map(([code, name]) => `<option value="${code}">${esc(name)}</option>`),
    )
    .join('');
  return page({
    title: what.name,
    seller: o.seller,
    nonce: o.nonce,
    style: SITE_STYLE,
    body: `${siteMark()}<h1>${esc(what.name)}</h1>
${plans}
<p class="price">${price} <span class="muted">${each ? 'a month' : 'once, for life'}${o.currency === 'INR' ? ', including all taxes' : ''}</span></p>
<ul>
  <li>Every part of Clokrix, not only the Dashboard</li>
  <li>On one ${what.computer}; you can move it to another${product === 'mac' ? ' Mac' : ''}</li>
  <li>${each ? 'Every update, while the plan runs' : 'Every update, for good'}</li>${
      each ? `
  <li>${price} is charged today, then every month until you cancel; ${
    o.currency === 'INR' ? 'your bank or payment app tells you before each charge' : 'each month’s invoice comes by email'
  }</li>` : ''
    }
</ul>
<form id="paid" method="post" action="/paid">
  <input type="hidden" name="razorpay_payment_id">
  <input type="hidden" name="${each ? 'razorpay_subscription_id' : 'razorpay_order_id'}">
  <input type="hidden" name="razorpay_signature">
</form>
<label for="name">Your name</label>
<input id="name" name="name" autocomplete="name" maxlength="80" required>
<label for="email">Email <span class="muted">(your invoice and key come here)</span></label>
<input id="email" name="email" type="email" autocomplete="email" maxlength="254" required>
<label for="country">Country</label>
<select id="country" name="country" autocomplete="country" required>${countryOptions}</select>
<div id="india">
<label for="state">State</label>
<select id="state" name="state">${stateOptions}</select>
</div>
<label for="address">Billing address <span id="optional" class="muted">(optional)</span></label>
<textarea id="address" name="address" autocomplete="street-address" rows="3" maxlength="300"></textarea>
<details id="business-box">
<summary>Buying for a business registered for GST?</summary>
<label for="gstin">GSTIN</label>
<input id="gstin" name="gstin" maxlength="15" autocapitalize="characters" spellcheck="false" autocomplete="off">
<label for="business">The business's legal name</label>
<input id="business" name="business" autocomplete="organization" maxlength="120">
</details>
<p id="rupees" class="muted" hidden>In India, ${esc(what.name)} is ${shownPrice('INR', product, plan)}${each ? ' a month' : ''}, GST included:
<a href="${esc(buyIn('INR', o.claim, product, plan))}">pay in rupees</a>.</p>
<p id="dollars" class="muted" hidden>Outside India, ${esc(what.name)} is ${shownPrice('USD', product, plan)}${each ? ' a month' : ''}:
<a href="${esc(buyIn('USD', o.claim, product, plan))}">pay in dollars</a>.</p>
<button id="pay" type="button">Pay ${price}${each ? ' a month' : ''}</button>
<p class="muted after">${o.claim ? 'Clokrix turns Pro on by itself once you have paid. ' : ''}Sold by ${esc(o.seller)}; Razorpay
takes the payment. <a href="/refunds">${each ? 'The first month is refundable' : 'Refundable'} within ${REFUND_DAYS} days${o.currency === 'INR' ? '' : ` (${REFUND_DAYS_EU} in the EU or the UK)`}.</a>${
      each ? ' <a href="/cancel">Cancel at any time.</a>' : ''
    }</p>
<p class="muted">${other}</p>
<p id="err" class="err" role="alert"></p>
<script nonce="${o.nonce}" src="https://checkout.razorpay.com/v1/checkout.js"></script>
<script nonce="${o.nonce}">
// Its names its own, apart from those of Razorpay's script.
(() => {
  const options = ${JSON.stringify(options).replace(/</g, '\\u003c')};
  const claim = ${JSON.stringify(o.claim)};
  const cur = ${JSON.stringify(o.currency)};
  const pay = document.getElementById('pay');
  const err = document.getElementById('err');
  const $ = (id) => document.getElementById(id);
  // In India: the state, a business's GSTIN, and only in rupees. Elsewhere: the address, which an
  // export invoice must show.
  function sync() {
    const india = $('country').value === 'IN';
    $('india').hidden = !india;
    $('business-box').hidden = !india;
    $('state').required = india && !$('gstin').value.trim();
    $('address').required = !india || !!$('gstin').value.trim();
    $('optional').hidden = $('address').required;
    $('rupees').hidden = !(india && cur !== 'INR');
    // The month's price in rupees is India's: anywhere else it is paid in dollars.
    const abroad = ${JSON.stringify(each)} && cur === 'INR' && !!$('country').value && !india;
    $('dollars').hidden = !abroad;
    pay.disabled = (india && cur !== 'INR') || abroad;
  }
  $('country').addEventListener('change', sync);
  $('gstin').addEventListener('input', sync);
  sync();
  const said = {
    name: 'Type your name first.',
    email: 'Type the email your invoice and key should go to.',
    country: 'Choose your country.',
    state: 'Choose your state.',
    gstin: 'That GSTIN is not right: check it, or leave it empty.',
    business: 'Type the legal name of the business, as its GSTIN has it.',
    address: 'Type your billing address: the invoice shows it.',
    currency: 'In India, pay in rupees; elsewhere, in dollars.',
  };
  const field = { name: 'name', email: 'email', country: 'country', state: 'state', gstin: 'gstin', business: 'business', address: 'address' };
  function wrong(code) {
    err.textContent = said[code] || 'The payment could not start. Try again in a moment.';
    if (field[code]) {
      if (code === 'gstin' || code === 'business') $('business-box').open = true;
      $(field[code]).focus();
    }
  }
  options.handler = (r) => {
    const f = document.getElementById('paid');
    for (const k of ['razorpay_payment_id', '${each ? 'razorpay_subscription_id' : 'razorpay_order_id'}', 'razorpay_signature']) f.elements[k].value = r[k];
    f.submit();
  };
  options.modal = { confirm_close: true, ondismiss: () => (pay.disabled = false) };
  pay.addEventListener('click', async () => {
    err.textContent = '';
    // Whose key it is, for the seller: Razorpay keeps it with the order (2.6). And who the
    // invoice is for.
    const name = $('name').value.trim();
    const india = $('country').value === 'IN';
    const bill = {
      email: $('email').value.trim(),
      country: $('country').value,
      state: india ? $('state').value : '',
      gstin: india ? $('gstin').value.trim() : '',
      business: india ? $('business').value.trim() : '',
      address: $('address').value.trim(),
    };
    const missing = !name
      ? 'name'
      : !bill.email || !$('email').checkValidity()
        ? 'email'
        : !bill.country
          ? 'country'
          : india && !bill.gstin && !bill.state
            ? 'state'
            : bill.gstin && !bill.business
              ? 'business'
              : $('address').required && !bill.address
                ? 'address'
                : null;
    if (missing) {
      wrong(missing);
      return;
    }
    if (typeof Razorpay === 'undefined') {
      err.textContent = 'The payment window could not load. Check your connection and try again.';
      return;
    }
    pay.disabled = true;
    try {
      const res = await fetch('/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ c: claim, cur, name, product: ${JSON.stringify(product)}${each ? ", plan: 'monthly'" : ''} }, bill)),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(String(res.status)), { code: j.error });
      ${each ? '// Razorpay takes the price from the subscription.\n      delete options.amount;\n      delete options.currency;\n      options.subscription_id = j.subscription_id;' : 'options.order_id = j.order_id;'}
      options.prefill = { name, email: bill.email };
      options.notes = { name };
    } catch (x) {
      wrong(x && x.code);
      pay.disabled = false;
      return;
    }
    const rzp = new Razorpay(options);
    rzp.on('payment.failed', (e) => {
      err.textContent = 'The payment did not go through: ' + ((e.error && e.error.description) || 'try again.');
    });
    rzp.open();
  });
})();
</script>`,
  });
}

/** The key, once paid; and where its tax invoice is emailed, when it is (mail.ts). */
export function paidPage(o: { nonce: string; seller: string; key: string; fromApp: boolean; mailedTo?: string | null; renews?: number }): string {
  return page({
    title: 'Clokrix Pro: your key',
    seller: o.seller,
    nonce: o.nonce,
    style: SITE_STYLE,
    body: `${siteMark()}<h1>Thank you</h1>
<p>${o.fromApp ? 'Clokrix turns Pro on by itself in a moment. ' : ''}Your key:</p>
<code class="key">${esc(o.key)}</code>
<p class="muted">Keep it: you need it to set Pro up again after reinstalling Windows, or to move Pro to
another PC. In Clokrix: Settings → Clokrix Pro → Enter key. ${
      o.mailedTo
        ? `Your tax invoice, with this key, is on its way to ${esc(o.mailedTo)}; Razorpay emails a receipt too.`
        : 'Razorpay emails you a receipt.'
    }</p>${
      o.renews
        ? `
<p class="muted">Your plan is charged again on ${esc(day(o.renews))}, and each month after. Cancel at any time in Clokrix
(Settings → Clokrix Pro) or at <a href="/cancel">the cancel page</a>: Pro then stays on until the month ends.</p>`
        : ''
    }`,
  });
}

/** What the key page and the dashboard (2.6) share in their scripts: base64url both ways, `api`
 * (a POST, its error said in the page's own `said` words), and `signature()`, a sign-in with a
 * device set up, as the checkout takes it. Inside a page's template: no backticks here, and every
 * backslash doubled. */
export const PASSKEY_SCRIPT = `
  const enc = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
  const dec = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  async function api(path, body) {
    const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(said[j.error] || 'That did not work. Try again.'), { code: j.error, body: j });
    return j;
  }
  async function signature() {
    const o = await api('/give/start', {});
    const c = await navigator.credentials.get({
      publicKey: {
        challenge: dec(o.challenge),
        rpId: o.rpId,
        allowCredentials: o.ids.map((id) => ({ type: 'public-key', id: dec(id) })),
        userVerification: 'required',
        timeout: 120000,
      },
    });
    const r = c.response;
    return {
      id: enc(c.rawId),
      authenticatorData: enc(r.authenticatorData),
      clientDataJSON: enc(r.clientDataJSON),
      signature: enc(r.signature),
      attachment: c.authenticatorAttachment,
    };
  }
  // The browser's own reason, without the link Chrome adds to it.
  const why = (x) => {
    const m = String((x && x.message) || '').split(' See:')[0].trim();
    return m ? ' (The browser said: ' + m + ')' : '';
  };
`;

/** The key page (2.5.5): `setup` to set this device's passkey up with the setup passphrase, then
 * `sign-in`, where devices are added and removed. It gave a key at each sign-in until 2026-12-17;
 * keys are given from the dashboard now, each with its bill. Worded so a visitor learns nothing
 * from it: it names no keys. */
export function keyPage(o: { nonce: string; seller: string; mode: 'setup' | 'sign-in' }): string {
  const setup = o.mode === 'setup';
  const body = setup
    ? `<h1>Set up</h1>
<p>Type the setup passphrase, then set up this device's passkey. From then on, only this device,
once it has checked you (fingerprint, face or PIN), signs in here.</p>
<form id="go">
  <label for="passphrase">Setup passphrase</label>
  <input id="passphrase" name="passphrase" type="password" autocomplete="current-password" required>
  <button type="submit">Set up this device</button>
</form>`
    : `<h1>Devices</h1>
<p>Add or remove the devices that sign in here and on <a href="/dashboard">the dashboard</a>.</p>
<button id="add" class="quiet" type="button">Add another device</button>
<p id="about" class="muted after">Another device (your phone, a password manager or a security
key) can sign in here too, as a backup. Adding one asks this device first.</p>
<div id="next" class="after" hidden>
  <p>This device has checked you. Now the other one, within 5 minutes. On it (your phone, or
  another PC), open this page, choose <b>Set up this device with a code</b> and type:</p>
  <code id="code" class="code"></code>
  <p class="muted">Or from here: choose <b>Set up the other device</b>, and in the window that
  opens pick a password manager, a security key, or your phone by its QR code (with Bluetooth on
  in both it and this PC). Not this PC's own Windows Hello: it is set up already.</p>
  <button id="other" class="quiet" type="button">Set up the other device</button>
</div>
<button id="join-open" class="quiet" type="button">Set up this device with a code</button>
<form id="join" class="after" hidden>
  <label for="code-in">The code a device set up here shows</label>
  <input id="code-in" name="code" autocomplete="one-time-code" autocapitalize="characters"
    spellcheck="false" inputmode="text" maxlength="20" required>
  <button type="submit">Set up this device</button>
</form>
<button id="list-open" class="quiet" type="button">Devices set up here</button>
<div id="devices" class="after" hidden>
  <h2>Devices set up here</h2>
  <p class="muted">Remove one that is lost, sold or in the wrong hands: it can no longer sign in
  here. Within 5 minutes of signing in. The last one cannot be removed: add another first.</p>
  <ul id="list" class="devices"></ul>
</div>`;
  return page({
    title: 'Clokrix',
    seller: o.seller,
    nonce: o.nonce,
    body: `<div id="ask">${body}</div>
<p id="done" class="after" role="status"></p>
<p id="err" class="err after" role="alert"></p>
<script nonce="${o.nonce}">
  const setup = ${JSON.stringify(setup)};
  const err = document.getElementById('err');
  const said = {
    passphrase: 'That is not the setup passphrase.',
    wait: 'Too many wrong passphrases: try again in an hour.',
    'set-up': 'A device is already set up here.',
    'not-set-up': 'No device is set up here yet.',
    passkey: 'That sign-in was refused. Try again.',
    devices: 'This page has as many devices as it takes (5): remove one first, under Devices set up here.',
    ceremony: 'That took over 5 minutes, or was done already: choose Add another device again.',
    code: 'That code is not one shown here, or is over 5 minutes old, or was used: on a device set up, choose Add another device for a new one.',
    authenticator: 'That device did not check you (fingerprint, face or PIN): pick one that does.',
    algorithm: 'That device makes a kind of passkey this page does not take: pick another.',
    pass: 'That was over 5 minutes after signing in: choose Devices set up here again.',
    last: 'That is the last device that signs in here: add another first.',
  };
${PASSKEY_SCRIPT}
  // A new passkey for the options the checkout gave, sent as it takes one, with extra.
  async function make(o, finish, extra) {
    const c = await navigator.credentials.create({
      publicKey: {
        challenge: dec(o.challenge),
        rp: o.rp,
        user: { id: dec(o.user.id), name: o.user.name, displayName: o.user.name },
        pubKeyCredParams: o.algs.map((alg) => ({ type: 'public-key', alg })),
        excludeCredentials: o.exclude.map((id) => ({ type: 'public-key', id: dec(id) })),
        authenticatorSelection: { userVerification: 'required', residentKey: 'preferred' },
        attestation: 'none',
        timeout: 120000,
      },
    });
    const r = c.response;
    const spki = r.getPublicKey && r.getPublicKey();
    if (!spki) throw new Error('This browser cannot set a passkey up here: try Edge or Chrome.');
    return api(finish, {
      ...extra,
      id: enc(c.rawId),
      spki: enc(spki),
      alg: r.getPublicKeyAlgorithm(),
      authenticatorData: enc(r.getAuthenticatorData()),
      clientDataJSON: enc(r.clientDataJSON),
      // Made on another device, from the browser's window? Then its name is that device's.
      attachment: c.authenticatorAttachment,
      transports: r.getTransports ? r.getTransports() : [],
    });
  }
  async function setUp(passphrase) {
    await make(await api('/give/setup/start', { passphrase }), '/give/setup/finish', { passphrase });
    location.reload();
  }
  // Adding a device takes two clicks: this device signs in, then the other makes its passkey. A
  // click each, so the browser's window for the second opens on a click of its own, with this
  // page in front, and the words between say what to pick in it.
  let adding = null;
  async function addDevice() {
    adding = await api('/give/add/start', await signature());
    document.getElementById('code').textContent = adding.code;
    document.getElementById('add').hidden = true;
    document.getElementById('join-open').hidden = true;
    document.getElementById('about').hidden = true;
    document.getElementById('next').hidden = false;
  }
  async function addOther() {
    const added = await make(adding, '/give/add/finish', {});
    adding = null;
    document.getElementById('next').hidden = true;
    document.getElementById('add').hidden = false;
    document.getElementById('about').hidden = false;
    document.getElementById('join-open').hidden = false;
    document.getElementById('done').textContent =
      'The other device is set up: ' + added.devices + ' devices can sign in here now.';
  }
  // This device, set up with the code a device set up showed: its own passkey, made here.
  let joining = null;
  async function join() {
    if (!joining) joining = await api('/give/add/code', { code: document.getElementById('code-in').value });
    const added = await make(joining, '/give/add/finish', {});
    joining = null;
    document.getElementById('join').hidden = true;
    document.getElementById('done').textContent =
      'This device is set up: ' + added.devices + ' devices can sign in here now, and on the dashboard.';
  }
  // The devices set up, after a sign-in, each with Remove but the last that signs in here. The
  // pass that removes them is good for 5 minutes, and only while the device signed in with is.
  let pass = null;
  const day = (t) => new Date(t * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const nameOf = (d) => (d.name || 'A device set up before names were kept') + (d.id === pass.by ? ' (signed in just now)' : '');
  async function listDevices() {
    pass = await api('/give/devices', await signature());
    showDevices(pass.devices);
    document.getElementById('devices').hidden = false;
    document.getElementById('list-open').hidden = true;
  }
  // The list closed, its pass gone: the button opens it again, after a sign-in.
  function closeDevices(again) {
    pass = null;
    document.getElementById('devices').hidden = true;
    document.getElementById('list-open').hidden = !again;
  }
  function showDevices(devices) {
    const here = devices.filter((d) => d.here).length;
    document.getElementById('list').replaceChildren(
      ...devices.map((d) => {
        const li = document.createElement('li');
        const text = document.createElement('span');
        const name = document.createElement('b');
        name.textContent = nameOf(d);
        const about = document.createElement('span');
        about.className = 'muted';
        about.textContent =
          'Set up ' + day(d.created) + (d.used ? '; last signed in ' + day(d.used) : '; not signed in since') +
          (d.here ? '' : '; for another address of this page');
        text.append(name, about);
        li.append(text);
        if (!d.here || here > 1) {
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'quiet';
          remove.textContent = 'Remove';
          remove.addEventListener('click', () => run(remove, () => removeDevice(d), 'That device was not removed.'));
          li.append(remove);
        }
        return li;
      }),
    );
  }
  async function removeDevice(d) {
    const name = d.id === pass.by ? 'this device' : '“' + nameOf(d) + '”';
    if (!confirm('Remove ' + name + '? It can no longer sign in here.')) return;
    const got = await api('/give/remove', { pass: pass.pass, by: pass.by, id: d.id }).catch((x) => {
      if (x.code === 'pass') closeDevices(true);
      throw x;
    });
    // This browser's passkeys too, where it can say so: it then stops offering that one.
    try {
      if (PublicKeyCredential.signalUnknownCredential)
        await PublicKeyCredential.signalUnknownCredential({ rpId: location.hostname, credentialId: d.id });
    } catch {}
    const left = got.devices.length + (got.devices.length === 1 ? ' device signs' : ' devices sign');
    if (d.id === pass.by) {
      closeDevices(false);
      document.getElementById('done').textContent = 'This device is removed: ' + left + ' in here now.';
    } else {
      showDevices(got.devices);
      document.getElementById('done').textContent = 'Removed ' + name + ': ' + left + ' in here now.';
    }
  }
  // The third argument says what a refused or closed browser window means at this step.
  async function run(button, work, cancelled) {
    err.textContent = '';
    document.getElementById('done').textContent = '';
    if (!window.PublicKeyCredential) {
      err.textContent = 'This browser cannot use passkeys.';
      return;
    }
    button.disabled = true;
    try {
      await work();
    } catch (x) {
      err.textContent =
        x && x.name === 'NotAllowedError'
          ? cancelled + why(x)
          : x && x.name === 'InvalidStateError'
            ? 'That device is already set up here: pick another.'
            : x && x.name && x.name !== 'Error'
              ? 'That did not work.' + why(x)
              : x.message;
    } finally {
      button.disabled = false;
    }
  }
  const signInCancelled = 'Signing in on this device did not finish: cancelled, timed out, or this device has no passkey for this page.';
  const otherCancelled = 'The other device was not set up: cancelled, timed out, or it could not be reached. A phone needs Bluetooth on, on both it and this PC; or pick a password manager or a security key. Then choose Set up the other device again.';
  // Setting up the first device; once one is, keys are given from the dashboard.
  const go = document.getElementById('go');
  if (go)
    go.addEventListener('submit', (e) => {
      e.preventDefault();
      run(e.target.querySelector('button'), () => setUp(document.getElementById('passphrase').value), 'Setting up this device did not finish: cancelled or timed out.');
    });
  const add = document.getElementById('add');
  if (add) add.addEventListener('click', () => run(add, addDevice, signInCancelled));
  const other = document.getElementById('other');
  if (other) other.addEventListener('click', () => run(other, addOther, otherCancelled));
  const listOpen = document.getElementById('list-open');
  if (listOpen) listOpen.addEventListener('click', () => run(listOpen, listDevices, signInCancelled));
  const joinOpen = document.getElementById('join-open');
  if (joinOpen)
    joinOpen.addEventListener('click', () => {
      joinOpen.hidden = true;
      document.getElementById('join').hidden = false;
      document.getElementById('code-in').focus();
    });
  const joinForm = document.getElementById('join');
  if (joinForm) {
    // A code typed again is a new one to take.
    document.getElementById('code-in').addEventListener('input', () => (joining = null));
    joinForm.addEventListener('submit', (e) => {
      e.preventDefault();
      run(joinForm.querySelector('button'), join, 'This device was not set up: cancelled or timed out. Choose Set up this device again.');
    });
  }
</script>`,
  });
}

/** Something went wrong, said plainly. */
export function errorPage(o: { nonce: string; seller: string }, title: string, text: string): string {
  return page({ title, seller: o.seller, nonce: o.nonce, style: SITE_STYLE, body: `${siteMark()}<h1>${esc(title)}</h1><p>${esc(text)}</p>` });
}
