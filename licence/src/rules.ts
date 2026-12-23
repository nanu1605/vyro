// What Clokrix Pro costs, what its keys and codes look like, and how an activation is signed
// (2.5). Pure functions, tested on their own.

/** What Clokrix Pro costs, once, in the currency's smallest unit as Razorpay counts it: ₹10,000 in
 * India (including all taxes) and $100 elsewhere (the owner, 2026-11-16: "for India keep the pro
 * for 10,000 rupees (INR) and for rest of the countries keep it as 100$"). */
export const PRICES = {
  INR: { amount: 1_000_000, currency: 'INR' },
  USD: { amount: 10_000, currency: 'USD' },
} as const;
export type Currency = keyof typeof PRICES;

/** The price shown first to a buyer in `country` (ISO 3166, as Cloudflare names the connection's
 * country): rupees in India, dollars elsewhere. The buyer can pay the other instead. */
export function currencyFor(country: string | null | undefined): Currency {
  return country?.toUpperCase() === 'IN' ? 'INR' : 'USD';
}

/** `cur` as a buyer's choice of currency (`inr` or `usd`, any case), or null. */
export function chosenCurrency(cur: unknown): Currency | null {
  const c = typeof cur === 'string' ? cur.toUpperCase() : '';
  return c === 'INR' || c === 'USD' ? c : null;
}

/** What is sold (3.1): Clokrix Pro for Windows, and Clokrix Pro for Mac, a purchase of its own at
 * its own price (the owner, 2026-12-21: "15000", then "$180 elsewhere": ₹15,000 in India,
 * including all taxes, and $180 elsewhere). A key works on its own product's computers only. */
export type Product = 'windows' | 'mac';

export const PRODUCTS: Record<Product, { name: string; line: string; computer: string; prices: Record<Currency, number>; shown: Record<Currency, string> }> = {
  windows: {
    name: 'Clokrix Pro',
    line: 'Clokrix Pro: lifetime licence for one PC',
    computer: 'PC',
    prices: { INR: PRICES.INR.amount, USD: PRICES.USD.amount },
    shown: { INR: '₹10,000', USD: '$100' },
  },
  mac: {
    name: 'Clokrix Pro for Mac',
    line: 'Clokrix Pro for Mac: lifetime licence for one Mac',
    computer: 'Mac',
    prices: { INR: 1_500_000, USD: 18_000 },
    shown: { INR: '₹15,000', USD: '$180' },
  },
};

/** How Pro is paid for: once, for life, or month by month until cancelled (the owner, 2026-12-22:
 * "the monthly user has to pay Rs 199 in India and for lifetime they have to pay 10,000 rupees";
 * abroad "$5.99 a month (Recommended)"; for a Mac "₹299 and $8.99 (Recommended)"). */
export type Plan = 'lifetime' | 'monthly';

export const MONTHLY: Record<Product, { line: string; prices: Record<Currency, number>; shown: Record<Currency, string> }> = {
  windows: { line: 'Clokrix Pro: one month for one PC', prices: { INR: 19_900, USD: 599 }, shown: { INR: '₹199', USD: '$5.99' } },
  mac: { line: 'Clokrix Pro for Mac: one month for one Mac', prices: { INR: 29_900, USD: 899 }, shown: { INR: '₹299', USD: '$8.99' } },
};

/** The most months one subscription runs: ten years. Razorpay asks for a number. */
export const MOST_MONTHS = 120;
/** Pro stays on this many days past a month that was paid for, while Razorpay tries a failed
 * charge again (once a day for three days). */
export const GRACE_DAYS = 5;

/** `x` as a plan: `monthly`, else lifetime. */
export function chosenPlan(x: unknown): Plan {
  return x === 'monthly' ? 'monthly' : 'lifetime';
}

/** `x` as a product: `mac`, else Windows'. */
export function chosenProduct(x: unknown): Product {
  return x === 'mac' ? 'mac' : 'windows';
}

/** A product's price in `currency`, as Razorpay counts it: once, or each month. */
export function priceOf(p: Product, currency: Currency, plan: Plan = 'lifetime'): { amount: number; currency: Currency } {
  return { amount: (plan === 'monthly' ? MONTHLY : PRODUCTS)[p].prices[currency], currency };
}

/** "₹10,000" or "$100" (Windows'), "₹15,000" or "$180" (the Mac's); or the month's. */
export function shownPrice(c: Currency, p: Product = 'windows', plan: Plan = 'lifetime'): string {
  return (plan === 'monthly' ? MONTHLY : PRODUCTS)[p].shown[c];
}

/** The product `amount` in `currency` buys; null if it is no product's price. */
export function productOf(amount: number, currency: string): Product | null {
  for (const p of Object.keys(PRODUCTS) as Product[]) {
    if ((Object.entries(PRODUCTS[p].prices) as [Currency, number][]).some(([c, a]) => a === amount && c === currency)) return p;
  }
  return null;
}

/** `amount` in `currency` is a product's price in it. */
export function isPrice(amount: number, currency: string): boolean {
  return productOf(amount, currency) !== null;
}
/** A key moves to another PC at most once in this long. */
export const MOVE_DAYS = 30;
/** A purchase is refunded in full if asked for within this long (the owner, 2026-12-22). */
export const REFUND_DAYS = 3;
/** A buyer in the EU or the UK has this long instead (the owner, 2026-12-22). */
export const REFUND_DAYS_EU = 14;
/** The EU's 27 countries and the UK (ISO 3166-1). */
const EU_UK = new Set('AT BE BG CY CZ DE DK EE ES FI FR GB GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'.split(' '));
/** One made before the policy pages said so, on 23 December 2026 (IST), keeps the 14 days it was
 * made under: the terms on the day of a purchase apply to it. */
const REFUND_DAYS_SINCE = Date.UTC(2026, 11, 22, 18, 30) / 1000;
/** A country (ISO 3166-1) of the EU, or the UK. */
export function inEuOrUk(country: string): boolean {
  return EU_UK.has(country);
}
/** How many days a purchase paid at `at` (seconds) by a buyer in `country` has. */
export function refundDays(at: number, country: string): number {
  if (at < REFUND_DAYS_SINCE) return 14;
  return inEuOrUk(country) ? REFUND_DAYS_EU : REFUND_DAYS;
}
/** Requests one address may make in a minute, beyond which it waits. */
export const RATE_PER_MIN = 40;
/** The key page's passphrase is at least this long (2.5.5): it is all that stands between the
 * page and a key. */
export const MIN_PASSPHRASE = 20;
/** Wrong passphrases the key page's setup takes in an hour, from anyone; then it takes none, the
 * right one too, until the oldest of them is an hour old. */
export const WRONG_PER_HOUR = 20;
/** Devices the key page gives keys to, at most: the first, set up with the passphrase, and
 * those added from it (a phone, a password manager, a security key), as backups. */
export const MAX_DEVICES = 5;
/** A passkey ceremony's challenge is good once, for this long. */
export const CHALLENGE_SECONDS = 300;
/** The dashboard (2.6) stays signed in this long after its sign-in, each action within
 * CHALLENGE_SECONDS of the one before. */
export const DASH_SECONDS = 1800;
/** A key counts as in use while its PC checked in within this long: the app checks weekly. */
export const IN_USE_DAYS = 8;

/** `s` without control characters, trimmed, at most `max` characters; null if nothing is left or
 * it is not a string. */
function clean(s: unknown, max: number): string | null {
  if (typeof s !== 'string') return null;
  const t = s.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim();
  return t ? [...t].slice(0, max).join('') : null;
}

/** A buyer's name at checkout (2.6), or the name a given key was given to: 1 to 80 characters. */
export function cleanName(s: unknown): string | null {
  return clean(s, 80);
}

/** What the app (2.6) says of the PC a key is on, as the dashboard shows it. */
export interface AboutPc {
  name?: string;
  cpu?: string;
  gpu?: string;
  windows?: string;
  app?: string;
}

/** `v` as what the app says of its PC: these fields only, each cleaned and at most 100
 * characters; null if none is given. */
export function aboutPc(v: unknown): AboutPc | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const about: AboutPc = {};
  for (const k of ['name', 'cpu', 'gpu', 'windows', 'app'] as const) {
    const s = clean(o[k], 100);
    if (s) about[k] = s;
  }
  return Object.keys(about).length > 0 ? about : null;
}

/** Crockford's base32: no I, L, O or U, so a key read aloud or typed is not misread. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** A new key: CLKX- and 20 random characters in fours of five (100 bits). */
export function newKey(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const bytes = random(20);
  const chars = [...bytes].map((b) => ALPHABET[b & 31]).join('');
  return `CLKX-${chars.slice(0, 5)}-${chars.slice(5, 10)}-${chars.slice(10, 15)}-${chars.slice(15, 20)}`;
}

/** A code for adding a device to the key page (2.5.5): 10 random characters in two fives (50
 * bits), shown on a device set up and typed on the other. Good once, for CHALLENGE_SECONDS. */
export function newCode(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const chars = [...random(10)].map((b) => ALPHABET[b & 31]).join('');
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

/** A code as typed (any case, spaces or none, O for 0 and so on), or null if it is not one. */
export function normalCode(typed: unknown): string | null {
  if (typeof typed !== 'string' || typed.length > 40) return null;
  const c = typed.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (!/^[0-9A-HJKMNP-TV-Z]{10}$/.test(c)) return null;
  return `${c.slice(0, 5)}-${c.slice(5)}`;
}

const SYSTEMS: Array<[RegExp, string]> = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/CrOS/, 'ChromeOS'],
  [/Windows/, 'Windows'],
  [/Macintosh|Mac OS X/, 'Mac'],
  [/Linux/, 'Linux'],
];
const BROWSERS: Array<[RegExp, string]> = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\/|OPiOS\//, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];

/** A name for a device on the key page (2.5.5), so the owner tells them apart when removing one:
 * the kind of system and browser its User-Agent names ("Windows, Edge"), from these fixed words
 * only; nothing else of it is kept. A passkey made on another device from the browser's window
 * (`attachment` "cross-platform") is that device: a phone by its QR code, or a security key.
 * Null if none is known. */
export function deviceName(ua: unknown, attachment?: unknown, transports?: unknown): string | null {
  if (attachment === 'cross-platform') {
    const t = Array.isArray(transports) ? transports : [];
    return t.includes('hybrid') ? 'A phone, by its QR code' : t.length > 0 ? 'A security key' : null;
  }
  if (typeof ua !== 'string') return null;
  const named = [SYSTEMS, BROWSERS].map((words) => words.find(([w]) => w.test(ua))?.[1]).filter((w) => w);
  return named.length > 0 ? named.join(', ') : null;
}

/** A key as typed (any case, spaces or none, O for 0 and so on), or null if it is not one. */
export function normalKey(typed: string): string | null {
  const s = typed.toUpperCase().replace(/[\s-]/g, '');
  if (!s.startsWith('CLKX')) return null;
  const c = s.slice(4).replace(/O/g, '0').replace(/[IL]/g, '1');
  if (!/^[0-9A-HJKMNP-TV-Z]{20}$/.test(c)) return null;
  return `CLKX-${c.slice(0, 5)}-${c.slice(5, 10)}-${c.slice(10, 15)}-${c.slice(15, 20)}`;
}

/** The code the app makes for a purchase it waits for: 32 hex digits. */
export function isClaim(s: string | null | undefined): s is string {
  return !!s && /^[0-9a-f]{32}$/.test(s);
}

/** A PC as the app names it: SHA-256 of its Windows id with Clokrix's salt, 64 hex digits. */
export function isPc(s: unknown): s is string {
  return typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
}

export function hex(b: Uint8Array): string {
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function b64url(b: Uint8Array): string {
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function unb64(s: string): Uint8Array {
  const t = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(t, (c) => c.charCodeAt(0));
}

/** HMAC-SHA256 of `text` with `secret`, as hex: how Razorpay signs a payment and a webhook. */
export async function hmacHex(secret: string, text: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text))));
}

/** Two strings compared in the same time whatever they hold. */
export function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** The passphrase typed is the one set: compared in the same time whatever either holds, their
 * lengths too. */
export async function samePassphrase(typed: string, set: string): Promise<boolean> {
  return same(await hmacHex('clokrix-key-page', typed), await hmacHex('clokrix-key-page', set));
}

/** What the key page's passkeys are let in under: the setup passphrase's hash, so that a new
 * passphrase starts the setup again. */
export async function setupId(passphrase: string): Promise<string> {
  return hmacHex('clokrix-key-page-setup', passphrase);
}

/** What an activation says: this licence is Pro on this PC. */
export interface Activation {
  v: 1;
  /** The licence's id (not its key). */
  lic: string;
  pc: string;
  edition: 'pro';
  /** When it was signed, Unix seconds. */
  issued: number;
  /** A Mac's key (3.1); none on Windows' activations, which stay as they were signed before. */
  platform?: 'mac';
  /** A monthly key's: when the app stops being Pro unless told again (Unix seconds), GRACE_DAYS
   * past the month that was paid for. None on a lifetime key's. */
  until?: number;
  /** When that month ends, and the next is charged. */
  renews?: number;
  /** Cancelled: nothing is charged at `renews`, and Pro ends then. */
  ending?: true;
}

/** The app's private key (PKCS #8, base64), as set on the Worker. */
export async function signingKey(pkcs8: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('pkcs8', unb64(pkcs8.trim()), { name: 'Ed25519' }, false, ['sign']);
}

/** `<payload>.<signature>`, both base64url: the payload's exact bytes are what is signed. */
export async function signActivation(key: CryptoKey, a: Activation): Promise<string> {
  const payload = new TextEncoder().encode(JSON.stringify(a));
  const sig = new Uint8Array(await crypto.subtle.sign('Ed25519', key, payload));
  return `${b64url(payload)}.${b64url(sig)}`;
}
