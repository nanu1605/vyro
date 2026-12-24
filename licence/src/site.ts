// Clokrix's website (2.5): what Razorpay checks before it gives Live keys. A home page with
// Clokrix, Pro and its price, and the terms, privacy, refund, delivery and contact pages, all
// naming the seller. They are served by the checkout itself, so the website and the payment page
// share one address (the owner, 2026-11-16: "Company domain on Cloudflare"). The contact details
// are the Worker's vars, set at deploy from the repository's variables, never written into the
// code.
//
// Each policy page (terms, privacy, refunds, delivery) shows the date it last changed and leads to
// its earlier versions (earlier.ts): the terms on the day of a purchase apply to it.

import { EARLIER, type LegalPath } from './earlier';
import { esc, page, WITHDRAW } from './page';
import { features, home, mac, whatsNew } from './home';
import { SITE_STYLE, siteNav } from './look';
import { MOTION } from './motion';
import { GRACE_DAYS, MOST_MONTHS, MOVE_DAYS, REFUND_DAYS, REFUND_DAYS_EU, shownPrice, type Currency } from './rules';
import { REFUND_BY_DAYS } from './withdraw';

/** Who sells Clokrix Pro and how to reach them. Any detail not set is left out. */
export interface Seller {
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  /** The seller's GSTIN, which its tax invoices carry. */
  gstin?: string;
  /** The company's corporate identity number. */
  cin?: string;
  /** When the seller answers, e.g. "9:00 am to 6:00 pm IST, Monday to Saturday". */
  hours?: string;
  /** The Grievance Officer, with their title: "<name>, <title>". */
  officer?: string;
}

/** The newest installer, from this website (downloads.ts). */
const DOWNLOAD = '/download';
/** When each policy page last changed. Its earlier versions are in earlier.ts. */
export const UPDATED: Record<LegalPath, string> = {
  '/terms': '24 December 2026',
  '/privacy': '25 December 2026',
  '/refunds': '24 December 2026',
  '/delivery': '21 December 2026',
};

/** The website's paths, each with its page. */
export const SITE_PAGES = ['/', '/features', '/whats-new', '/mac', '/terms', '/privacy', '/refunds', '/delivery', '/contact'] as const;
export type SitePath = (typeof SITE_PAGES)[number];

export function isSitePage(path: string): path is SitePath {
  return (SITE_PAGES as readonly string[]).includes(path);
}

/** "email us at …", or "contact us" when no email is set. */
function writeTo(s: Seller): string {
  return s.email ? `email us at <a href="mailto:${esc(s.email)}">${esc(s.email)}</a>` : 'write to us (see <a href="/contact">Contact</a>)';
}

/** A tel: link to the seller's phone. */
function phoneLink(phone: string): string {
  return `<a href="tel:${esc(phone.replace(/[^+0-9]/g, ''))}">${esc(phone)}</a>`;
}

/** An address as typed, on one line: its lines joined with commas. */
function oneLine(address: string): string {
  return address
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/,$/, ''))
    .filter(Boolean)
    .join(', ');
}

function policy(path: LegalPath, title: string, body: string): string {
  const earlier = [...EARLIER[path]]
    .reverse()
    .map((e) => `<a href="${path}/v${e.v}">${esc(e.label)}</a>`)
    .join(' · ');
  return `<h1>${esc(title)}</h1>
<p class="muted">Last updated ${UPDATED[path]}. Earlier versions: ${earlier}.</p>
${body}`;
}

/** Who the seller is, and how to reach them. */
function company(s: Seller): string {
  const lines = [
    `<li>${esc(s.name)}${s.cin ? `, CIN ${esc(s.cin)}` : ''}</li>`,
    s.address ? `<li>Registered office: ${esc(oneLine(s.address))}</li>` : '',
    s.email ? `<li>Email: <a href="mailto:${esc(s.email)}">${esc(s.email)}</a></li>` : '',
    s.phone ? `<li>Phone: ${phoneLink(s.phone)}</li>` : '',
    s.hours ? `<li>Hours: ${esc(s.hours)}</li>` : '',
  ];
  return `<h2>Company details</h2>
<ul>
  ${lines.filter(Boolean).join('\n  ')}
</ul>`;
}

/** The Grievance Officer, and what a complaint gets. Comes after `company`, which it refers to. */
function grievance(s: Seller): string {
  const who = s.officer ? `Our Grievance Officer is ${esc(s.officer)}` : 'Write to our Grievance Officer';
  return `<h2>Complaints and our Grievance Officer</h2>
<p>${who}, at the email, phone and address above. We acknowledge a grievance within 48 hours and
resolve it within one month. If you complain about something you bought, our acknowledgement gives you
a ticket number, so you can ask about its status, and our Grievance Officer's first reply includes a
copy of your complaint as we recorded it.</p>`;
}

/** Both prices, said once: ₹10,000 in India, including all taxes, and $100 elsewhere; a Mac's
 * (3.1) ₹15,000 and $180. */
const BOTH = `${shownPrice('INR')} in India, including all taxes, and ${shownPrice('USD')} elsewhere`;
/** The month's price, both: a Windows PC's, and a Mac's. */
const EACH = `${shownPrice('INR', 'windows', 'monthly')} a month in India, including all taxes, and ${shownPrice('USD', 'windows', 'monthly')} a month elsewhere`;
const EACH_MAC = `${shownPrice('INR', 'mac', 'monthly')} a month in India, including all taxes, and ${shownPrice('USD', 'mac', 'monthly')} a month elsewhere`;
const BOTH_MAC = `${shownPrice('INR', 'mac')} in India, including all taxes, and ${shownPrice('USD', 'mac')} elsewhere`;

function terms(s: Seller): string {
  return policy(
    '/terms',
    HEADING['/terms'],
    `<p>These terms cover buying Clokrix Pro from ${esc(s.name)} ("we", "us"). By paying, you agree to them.</p>
${company(s)}
<h2>What you buy</h2>
<p>A Clokrix Pro key, for Windows or for Mac. A key for Windows turns on every part of Clokrix on one Windows PC
at a time; a key for Mac, Clokrix Pro for Mac, turns on every part of Clokrix for Mac on one Mac at a time. Paid
once, it is for life, with every update. On a monthly plan, it is for as long as the plan runs, with every update in
that time. Either way it works only on its own kind of computer, and you can move it to another computer of the same
kind once every ${MOVE_DAYS} days, in Clokrix (Settings → Clokrix Pro).</p>
<p>Clokrix for Mac needs a Mac with Apple silicon on macOS 14 or later, and does not do everything Clokrix does on
Windows: <a href="/mac">its page</a> lists what it does and what it cannot.</p>
<h2>Activation</h2>
<p>Pro checks your key with our activation service when you turn it on or move it, and about once a week while the
computer is online. If the service cannot be reached, Pro keeps working on the computer it is on. On a monthly plan
the key is checked about once a day, and has to reach the service once after each month is paid: kept offline, Pro
turns off ${GRACE_DAYS} days after the month it last heard of ends. If we ever close
the service for good, we will first release an update of Clokrix that keeps Pro working without it, and say so here
at least 90 days before.</p>
<h2>Price and payment</h2>
<p>You choose how to pay:</p>
<ul>
  <li>Once, for life: Clokrix Pro for Windows costs ${BOTH} (in US dollars); Clokrix Pro for Mac costs
  ${BOTH_MAC} (in US dollars). Nothing renews. The payment page shows the price for where you are, and
  lets you pay the other instead.</li>
  <li>Monthly: Clokrix Pro for Windows costs ${EACH} (in US dollars); Clokrix Pro for Mac costs
  ${EACH_MAC} (in US dollars). It is charged when you start, then every month until you cancel. The price
  in rupees is for buyers in India.</li>
</ul>
<p>In India the price includes GST at 18%; elsewhere it is the whole price, with no tax added to it.
Razorpay takes the payment and emails you a receipt, and we email you a tax invoice with your key.
The price is shown before you pay.</p>
<h2>Monthly plans</h2>
<ul>
  <li>When you start a plan, you authorise Razorpay to charge the same amount each month to the card, UPI or other
  method you choose. In India, your bank or payment app tells you before each charge. We email you a tax invoice for
  each month.</li>
  <li>You can cancel at any time, in Clokrix (Settings → Clokrix Pro) or at <a href="/cancel">the cancel page</a>.
  Nothing more is charged, and Pro stays on until the month you have paid for ends.</li>
  <li>If a charge fails, Razorpay tries again for three days. Pro stays on for ${GRACE_DAYS} days after the month ends. If the
  month is still not paid, the computer goes back to Clokrix Free, with your settings and history kept; once it is paid,
  the same key turns Pro on again.</li>
  <li>A plan goes on at the price it started at, for at most ${MOST_MONTHS / 12} years; then you can start a new one.</li>
</ul>
<h2>Trying it first</h2>
<p>Every PC and Mac gets Pro free for 7 days from Clokrix's first start, with no card needed, so you can check that
Clokrix works on your computer before you buy.</p>
<h2>Using your key</h2>
<p>The key is for you, on one computer at a time. Please do not share, publish or resell it. A key that is refunded
or shared is turned off, and the computer it is on goes back to Clokrix Free. If you dispute the payment with your
bank or card issuer, we may pause the key while the dispute is open: if the payment stays with us, we turn it back
on; only if the money goes back to you do we turn it off for good.</p>
<h2>The software</h2>
<p>Clokrix reads your computer's sensors and, on a Windows PC, if you ask it to, changes fan speeds and GPU
settings. It is provided as it is. Fan and GPU changes are made at your own risk; Clokrix can return both to their
defaults at any time. As far as the law allows, our liability is limited to what you paid for Clokrix Pro.</p>
<h2>Refunds</h2>
<p>See <a href="/refunds">Refunds</a>: a full refund if you ask within ${REFUND_DAYS} days of buying (${REFUND_DAYS_EU} if you live in the
EU or the UK), for any reason; on a monthly plan, of its first month. Ask with “<a href="/withdraw">${WITHDRAW}</a>”,
which is at the foot of every page here, or write to us. After that, we fix or refund, as you choose, anything defective or not as described.</p>
<h2>Changes</h2>
<p>We may update these terms. Each version is dated, and the terms on the day you bought apply to that purchase.
Earlier versions are listed at the top of this page.</p>
<h2>Law and disputes</h2>
<p>Indian law governs these terms. A dispute that may be brought in the courts at Indore, Madhya Pradesh, goes
to those courts.</p>
<p>This does not affect your right to:</p>
<ul>
  <li>go to a consumer commission where the law allows, including where you live or work</li>
  <li>file a consumer complaint through e-Jagriti (<a href="https://e-jagriti.gov.in">https://e-jagriti.gov.in</a>)</li>
  <li>call the National Consumer Helpline on 1915</li>
  <li>complain to the Data Protection Board of India</li>
</ul>
<p>If a court or consumer commission decides that part of these terms is invalid or unfair, that part does not
apply, and the rest still does.</p>
${grievance(s)}
<h2>Questions</h2>
<p>For any question about these terms, ${writeTo(s)}.</p>`,
  );
}

function privacy(s: Seller): string {
  return policy(
    '/privacy',
    HEADING['/privacy'],
    `<p>${esc(s.name)} sells Clokrix Pro. This page says what we keep, and what others keep, when you visit this
website, buy Clokrix Pro and use it; where it is kept, and for how long; and how to see, correct or delete it.</p>
<p><strong>We do not sell your personal data.</strong></p>
<h2>What we keep</h2>
<ul>
  <li>For each purchase: Razorpay's order and payment ids, the key and whether it is for Windows or for Mac, what was
  paid and when. For a monthly plan: Razorpay's id for it, each month's payment and the dates it covers, and whether the
  plan runs, has a failed charge or is cancelled.</li>
  <li>For each purchase, its tax invoice: your name and email, and the billing details you give when you buy
  (country, state in India, address, and a business's name and GSTIN). A refund adds a credit note against it.</li>
  <li>For each key we give free of charge, its bill: the same details of the person it is given to, as we take them
  down.</li>
  <li>For each key: the computer it is on, as a one-way hash of Windows' installation id or, on a Mac, of its
  hardware UUID (never the id itself), when it was turned on or moved and when it last checked in, and what the app
  says of that computer (below).</li>
  <li>For each complaint: who made it, their email, what it is about, the complaint as we recorded it, its ticket
  number, and when we acknowledged and resolved it.</li>
  <li>For each withdrawal sent with “<a href="/withdraw">${WITHDRAW}</a>”: the name, the purchase and the email
  given there, when it was sent, its reference number, and when we confirmed it and how it was settled.</li>
</ul>
<p>We keep nothing else about you here: no phone or card details. The name you give when you buy also goes to
Razorpay with your order.</p>
<h2>How long we keep it</h2>
<ul>
  <li>Invoices, credit notes, bills for keys given free, and each purchase's Razorpay ids, key, and what was paid and
  when: with our accounts,
  as long as tax and company law require, which is at least eight financial years from the end of the financial
  year they relate to.</li>
  <li>A key's computer details: while the key is on that computer, with no end date while it works, since Pro needs
  them there. Freeing the key from the computer deletes them, and so does a refund; moving it replaces them with the
  new computer's. A key we
  turn off ourselves keeps them, so that it can be turned back on there, until we remove it.</li>
  <li>Billing details given for a purchase never paid: deleted after 7 days.</li>
  <li>A monthly plan's billing details: with the plan while it runs, for each month's invoice, and deleted from it when
  it ends. The invoices keep their own.</li>
  <li>Complaints, and withdrawals: until three years after they are resolved or settled, then deleted.</li>
  <li>Backup copies of these records, so that a fault does not lose them: we save one about once a month and keep only
  the newest two, so what we delete here is gone from them too within about two months.</li>
  <li>Requests to this website: we keep no logs of them. To stop abuse, each address's requests are counted for a
  minute, then forgotten.</li>
  <li>Emails between you and us, and our copy of each invoice and credit note we email you: as long as we need them
  to help you, and those about a payment, invoice or refund as long as the accounts.</li>
</ul>
<h2>Who handles it for us</h2>
<ul>
  <li><strong>Cloudflare</strong> serves this website and runs its checkout, and holds the database with the keys,
  PC records and invoices. Every visit, and every request from the app, passes through Cloudflare, so it handles
  visitors' network addresses, browser details and everything they send, under its own privacy policy.</li>
  <li><strong>Razorpay</strong> takes the payment. Your name, and what you type into Razorpay's payment window (such
  as your email, phone and payment details), go to Razorpay, under its own privacy policy. On a monthly plan, Razorpay
  keeps what it needs to charge you each month. We see your payment in our Razorpay account, to send receipts,
  answer questions, make refunds and know whose key is whose.</li>
  <li><strong>Resend</strong> sends our emails: your invoice or bill and key, the confirmation of a withdrawal, and the
  acknowledgement of a complaint. It sees the emails it sends, under its own privacy policy.</li>
</ul>
<p>We use no error reporting, analytics or advertising service.</p>
<h2>Where it is kept</h2>
<p>Cloudflare chooses which of its data centres hold the database and its own backups, and does not promise a
country: they may be outside India. We keep our backup copies ourselves. Cloudflare serves this website from
data centres around the world, and Razorpay and Resend may also handle data in other countries.</p>
<h2>The app</h2>
<p>Clokrix's readings stay on your computer, unless you pair a phone (below). For Pro, the app sends this website the
key and the computer's hash: to turn Pro on, to move it, to cancel a monthly plan, and at most once a week to check
the key is still good. On a monthly plan it checks about once a day, and every few hours once a month is over until the
next is paid. Before you have Pro, it asks this website now and then whether the monthly plan is on offer, with nothing
about you or the computer in the request.
Since version 2.6 it also sends the PC's name as Windows shows it, its processor and graphics card, and its Windows
and Clokrix versions, so we can help with your key and see which PC it is on. Clokrix for Mac sends the same of a
Mac: its name as your network knows it, its chip and graphics, its macOS and Clokrix versions, and that it is a Mac.
Nothing else about the computer is sent.</p>
<p>If you choose an accent that follows the window behind Clokrix, it looks at the part of the screen behind its
window twice a second, only to pick a colour: the picture is never kept or sent. On a Mac this needs Screen
Recording, which macOS asks you for.</p>
<p>If you turn on Game clips, Clokrix keeps the last seconds of the game you are playing, with the sound you hear, in
the computer's memory. A clip is written to your Videos folder only when you save one, and none is ever sent. Your
microphone is not recorded.</p>
<p>Once a day, unless you turn update checks off in Settings, the app asks this website whether a newer Clokrix is
out. That question carries no key and nothing about the computer.</p>
<h2>Your phone</h2>
<p>On your own network, a paired phone talks to the computer directly. If you turn on Settings → Remote → From
anywhere, the computer and its phones connect through Clokrix's relay, which also runs on Cloudflare. The relay
passes what they send each other sealed with keys it never has, so it cannot read it; it sees their network
addresses and keeps a hash of each one's key. For the screen, Cloudflare's or Google's STUN servers see the PC's and
phone's network addresses and, where it is turned on, Cloudflare's TURN server passes the picture without being able
to read it. Notifications reach the phone through its browser's push service (such as Apple's or Google's),
encrypted.</p>
<h2>This website</h2>
<p>No cookies, no analytics and no advertising.</p>
<h2>Your rights</h2>
<p>You can ask us to:</p>
<ul>
  <li>tell you what we keep about you, and who we share it with</li>
  <li>correct it, complete it or bring it up to date</li>
  <li>delete it, except what the law has us keep, such as invoices with our accounts</li>
  <li>let someone you name act for you if you die or cannot act yourself</li>
</ul>
<p>To ask, ${writeTo(s)}. We acknowledge your request within 48 hours and answer it within one month. If our
answer does not settle it, write to our Grievance Officer (below); if that does not settle it either, you can
complain to the Data Protection Board of India.</p>
${company(s)}
${grievance(s)}`,
  );
}

function refunds(s: Seller): string {
  return policy(
    '/refunds',
    HEADING['/refunds'],
    `<h2>${REFUND_DAYS} days, no questions</h2>
<p>If you ask within ${REFUND_DAYS} days of buying Clokrix Pro, we refund the full price you paid. On a monthly plan, that is its
first month, if you ask within ${REFUND_DAYS} days of starting the plan; refunding it ends the plan. You do not need to give a
reason. If you live in the EU or the UK, you have ${REFUND_DAYS_EU} days instead of ${REFUND_DAYS}.</p>
<div class="actions"><a class="button" href="/withdraw">${WITHDRAW}</a></div>
<p>That opens a short form, which is also at the foot of every page here. We confirm by email at once what you sent and
when. You can also ${writeTo(s)} with the payment id from Razorpay's receipt (it starts with <code>pay_</code>).</p>
<p>We make the refund within ${REFUND_BY_DAYS} days of your asking. It goes back to how you paid, through Razorpay. Banks usually
show it within 5 to 7 working days. We email you a credit note for it, against your invoice.</p>
<p>Once refunded, the key stops turning Pro on, and the PC goes back to Clokrix Free at its next check.</p>
<h2>After ${REFUND_DAYS} days</h2>
<p>After that, we fix or refund, as you choose, anything defective, deficient, not genuine, not as described or
agreed, not delivered or delivered late.</p>
<p>You choose whether we fix the problem or refund you. If you choose a fix and we cannot fix it within a
reasonable time, or the fix does not work, you can still choose a refund.</p>
<p>If the refund is for a case we always put right, we get the money to you within 30 days of your request.</p>
<p>A payment taken twice, or one that never gave you a key, we refund whenever you tell us.</p>
<h2>Cancellation</h2>
<p>Paid once, Clokrix Pro has nothing to cancel, and nothing renews.</p>
<p>A monthly plan you can cancel at any time: in Clokrix (Settings → Clokrix Pro), at <a href="/cancel">the cancel
page</a>, or by writing to us. Nothing more is charged, and Pro stays on until the month you have paid for ends. Months
after the first are not refunded for a change of mind; everything under “After ${REFUND_DAYS} days” still holds for them.</p>
${company(s)}
${grievance(s)}`,
  );
}

function delivery(s: Seller): string {
  return policy(
    '/delivery',
    HEADING['/delivery'],
    `<p>Clokrix Pro is digital: nothing is shipped.</p>
<ul>
  <li>Right after you pay, the page shows your key.</li>
  <li>If you opened Buy Pro from Clokrix, the app turns Pro on by itself within a minute.</li>
  <li>We email you your key, with its tax invoice; Razorpay emails you a receipt.</li>
</ul>
<p>Clokrix itself is a free download, here: <a href="${DOWNLOAD}">Download for Windows</a>, or
<a href="/mac">for Mac</a>.</p>
<h2>If the key did not come</h2>
<p>Open Buy Pro in Clokrix again: the app collects the key of a purchase it started. Otherwise, ${writeTo(s)} with the
payment id from Razorpay's receipt, and we send the key within 2 working days.</p>`,
  );
}

function contact(s: Seller): string {
  const lines = [
    `<p><strong>${esc(s.name)}</strong>${s.cin ? `<br>CIN ${esc(s.cin)}` : ''}</p>`,
    s.address ? `<h2>Registered office</h2>\n<address>${esc(s.address)}</address>` : '',
    s.email ? `<h2>Email</h2>\n<p><a href="mailto:${esc(s.email)}">${esc(s.email)}</a></p>` : '',
    s.phone ? `<h2>Phone</h2>\n<p>${phoneLink(s.phone)}</p>` : '',
    s.hours ? `<h2>Hours</h2>\n<p>${esc(s.hours)}</p>` : '',
    s.gstin ? `<h2>GSTIN</h2>\n<p>${esc(s.gstin)}</p>` : '',
    `<h2>Grievance Officer</h2>\n<p>${s.officer ? `${esc(s.officer)}, at the email, phone and address above. ` : ''}See <a href="/terms">the terms</a> for how we handle a complaint.</p>`,
    '<p class="muted">We answer within 2 working days. For a refund or a missing key, include the payment id from Razorpay\'s receipt.</p>',
  ];
  return `<h1>Contact</h1>\n${lines.filter(Boolean).join('\n')}`;
}

const PAGES: Record<SitePath, { title: string; body: (s: Seller, c: Currency, monthly: boolean) => string }> = {
  '/': { title: 'Clokrix: a hardware monitor for Windows', body: (s, c, monthly) => home(s.name, c, monthly) },
  '/features': { title: 'Clokrix: features', body: () => features() },
  '/whats-new': { title: 'Clokrix: what’s new', body: () => whatsNew() },
  '/mac': { title: 'Clokrix for Mac', body: (_s, c, monthly) => mac(c, monthly) },
  '/terms': { title: 'Clokrix: terms of sale', body: terms },
  '/privacy': { title: 'Clokrix: privacy', body: privacy },
  '/refunds': { title: 'Clokrix: refunds and cancellation', body: refunds },
  '/delivery': { title: 'Clokrix: delivery', body: delivery },
  '/contact': { title: 'Clokrix: contact', body: contact },
};

/** One of the website's pages, with the price in `c` (the visitor's) where it names one, and the
 * monthly plan's while it is offered. */
export function sitePage(path: SitePath, s: Seller, nonce: string, c: Currency, monthly = false): string {
  const p = PAGES[path];
  // The website's own pages run from edge to edge and move (3.2, motion.ts); the policy pages are a
  // column to read. Each has the website's bar.
  const own = path === '/' || path === '/features' || path === '/whats-new' || path === '/mac';
  const body = own ? p.body(s, c, monthly) : `${siteNav(path)}\n${p.body(s, c, monthly)}`;
  return page({ title: p.title, body, nonce, seller: s.name, wide: !own, bleed: own, index: true, style: SITE_STYLE, ...(own ? { script: MOTION } : {}) });
}

/** An earlier version's text with the seller's details filled in (earlier.ts names each). */
function filled(html: string, s: Seller): string {
  const swap: Record<string, string> = {
    NAME: esc(s.name),
    WRITE: writeTo(s),
    EMAIL: esc(s.email ?? ''),
    PHONE: esc(s.phone ?? ''),
    TEL: esc((s.phone ?? '').replace(/[^+0-9]/g, '')),
    ADDRESS: esc(oneLine(s.address ?? '')),
    CIN: esc(s.cin ?? ''),
    HOURS: esc(s.hours ?? ''),
    OFFICER: esc(s.officer ?? ''),
  };
  return html.replace(/@@([A-Z]+)@@/g, (m: string, k: string) => swap[k] ?? m);
}

/** Each policy page's heading. */
const HEADING: Record<LegalPath, string> = {
  '/terms': 'Terms of sale',
  '/privacy': 'Privacy',
  '/refunds': 'Refunds and cancellation',
  '/delivery': 'Delivery',
};

const EARLIER_PATH = /^(\/terms|\/privacy|\/refunds|\/delivery)\/v([1-9][0-9]?)$/;

/** /terms/v1 and the like: an earlier version of a policy page, if there is one. */
export function isEarlierPage(path: string): boolean {
  const m = EARLIER_PATH.exec(path);
  return !!m && EARLIER[m[1] as LegalPath].some((e) => e.v === Number(m[2]));
}

/** An earlier version of a policy page, as it was, under a note saying when it applied. */
export function earlierPage(path: string, s: Seller, nonce: string): string | null {
  const m = EARLIER_PATH.exec(path);
  if (!m) return null;
  const at = m[1] as LegalPath;
  const e = EARLIER[at].find((x) => x.v === Number(m[2]));
  if (!e) return null;
  const until = e.until ?? `the version of ${UPDATED[at]}`;
  const title = PAGES[at].title;
  const body = `<h1>${HEADING[at]}: an earlier version</h1>
<p class="note">In force from ${esc(e.from)}, until ${esc(until)}. ${esc(e.said)} <a href="${at}">The current version</a>.</p>
${filled(e.html, s)}`;
  return page({ title: `${title}, an earlier version (from ${e.label})`, body, nonce, seller: s.name, wide: true, style: SITE_STYLE });
}
