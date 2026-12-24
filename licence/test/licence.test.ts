// Clokrix Pro's checkout and keys (2.5), run as deployed (workerd), with the tests' own Razorpay:
// it makes orders, holds payments the tests set, and captures them. Its signatures are made here
// with the same secrets the Worker is given.

import { createServer, type Server } from 'node:http';
import { createHash, createHmac, webcrypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createTestHarness, type TestHarness, type TestHarnessOptions } from 'wrangler';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LANES, rates } from '../src/motion';
import { deviceName } from '../src/rules';
import { financialYear } from '../src/gst';
import { KEEP_DAYS } from '../src/complaints';
import { SAME_KEPT, UNKNOWN_KEPT, UNKNOWN_MAILED } from '../src/withdraw';
import { NOTES as SITE_NOTES } from '../src/notes';
import { BACKUP_DAYS, SKIP_OTHERS, SKIP_UNKNOWN, TABLE_NAMES, type Backup, type PutBack } from '../src/backup';
import { readFileSync } from 'node:fs';

/** The app's own notes (src/whatsnew.ts), read as text: this job installs only the checkout's
 * packages, so the app's TypeScript is not imported. Versions, titles and texts, in order. */
const APP_NOTES = (() => {
  const src = readFileSync(fileURLToPath(new URL('../../src/whatsnew.ts', import.meta.url)), 'utf8');
  const body = src.slice(src.indexOf('export const NOTES'));
  const str = (q: string) => q.replace(/\\(.)/g, '$1');
  const out: Array<{ version: string; items: Array<{ title: string; text: string }> }> = [];
  for (const m of body.matchAll(/version: '([^']+)'|title: '((?:[^'\\]|\\.)*)',\s*text: '((?:[^'\\]|\\.)*)'/g)) {
    if (m[1]) out.push({ version: m[1], items: [] });
    else out.at(-1)!.items.push({ title: str(m[2]!), text: str(m[3]!) });
  }
  return out;
})();

const KEY_ID = 'rzp_test_clokrix';
/** Razorpay's Live keys, as the checkout runs once Razorpay has checked the website. */
const LIVE_KEY_ID = 'rzp_live_clokrix';
const KEY_SECRET = 'test-key-secret';
const HOOK_SECRET = 'test-webhook-secret';
/** How the website says to reach the seller (constructed). */
/** Whom a key is given to, as Give a key sends it (constructed). */
const GIFT = { name: 'Kavya Rao', email: 'kavya@example.test', country: 'IN', state: '29' };
const CONTACT = {
  CONTACT_EMAIL: 'help@example.test',
  CONTACT_PHONE: '+91 00000 00000',
  CONTACT_ADDRESS: '1 <Test> Road\nPune, India',
  CONTACT_HOURS: '9:00 am to 6:00 pm IST, Monday to Saturday',
  CIN: 'U00000MH2000PTC000000',
  GRIEVANCE_OFFICER: 'A. Tester, Director',
};

interface Pay {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
  /** What the buyer typed into Razorpay's window, and the checkout's notes (2.6). */
  email?: string;
  contact?: string;
  notes?: Record<string, string> | unknown[];
  created_at?: number;
}

/** An email the checkout sent through the tests' own Resend. */
interface Mail {
  auth: string;
  idem: string;
  body: {
    from: string;
    to: string[];
    bcc?: string[];
    reply_to?: string;
    subject: string;
    text: string;
    html: string;
    attachments: Array<{ filename: string; content: string; content_type: string }>;
  };
}

let server: TestHarness;
let base: string;
let rzp: Server;
/** The tests' Resend: it takes every email, or refuses them all while `mailDown` is set. */
let mailServer: Server;
let mailApi = '';
const mails: Mail[] = [];
let mailDown = false;
/** Every email asked to be sent, taken or not. */
let mailTries = 0;
/** The seller's GSTIN (the owner's), and how invoices are emailed in the tests. */
const GSTIN = '23AAHCJ6800H1ZS';
const mailVars = () => ({ GSTIN, MAIL_API: mailApi, MAIL_FROM: 'Clokrix <billing@example.test>' });
const MAIL_KEY = { MAIL_API_KEY: 'test-mail-key' };
const orders: Array<{ id: string; body: { amount: number; currency: string; notes: Record<string, string> } }> = [];
const payments = new Map<string, Pay>();
let captured = 0;
/** The plans and subscriptions made, and each cancelled: at once, or at its month's end. */
const plansMade: Array<{ id: string; body: { period: string; interval: number; item: { name: string; amount: number; currency: string } } }> = [];
interface TestSub {
  id: string;
  body: { plan_id: string; total_count: number; customer_notify: number; notes: Record<string, string> };
  status: string;
  current_start: number | null;
  current_end: number | null;
  cancelled?: 'now' | 'end';
}
const subsMade = new Map<string, TestSub>();
/** The refunds Razorpay lists. */
const refundsMade: Array<{ id: string; payment_id: string; created_at?: number }> = [];
/** Razorpay's lists, failing while this is set (the dashboard still answers). */
let listsDown = false;
/** The lists asked for: path and query. */
const listed: string[] = [];
let publicKey: webcrypto.CryptoKey;
let api = '';
let pkcs8 = '';

/** The checkout as the tests run it: on `keyId`, with `vars` and `secrets` added to the usual. */
function options(keyId = KEY_ID, vars: Record<string, string> = {}, secrets: Record<string, string> = {}): TestHarnessOptions {
  return {
    workers: [
      {
        configPath: fileURLToPath(new URL('./wrangler.test.jsonc', import.meta.url)),
        vars: { RAZORPAY_API: api, ...CONTACT, ...vars },
        secrets: {
          RAZORPAY_KEY_ID: keyId,
          RAZORPAY_KEY_SECRET: KEY_SECRET,
          RAZORPAY_WEBHOOK_SECRET: HOOK_SECRET,
          LICENCE_SIGNING_KEY: pkcs8,
          ...secrets,
        },
      },
    ],
  };
}

/** The same checkout started again with other settings; its ledger is kept. */
async function restart(keyId = KEY_ID, vars: Record<string, string> = {}, secrets: Record<string, string> = {}): Promise<void> {
  await server.update(options(keyId, vars, secrets));
  base = (await server.listen()).url.toString().replace(/\/$/, '');
}

beforeAll(async () => {
  rzp = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const ok = [KEY_ID, LIVE_KEY_ID].some((id) => req.headers.authorization === `Basic ${Buffer.from(`${id}:${KEY_SECRET}`).toString('base64')}`);
      const send = (status: number, v: unknown) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(v));
      if (!ok) return send(401, { error: 'auth' });
      const url = req.url ?? '';
      if (req.method === 'POST' && url === '/v1/orders') {
        const id = `order_T${orders.length + 1}`;
        orders.push({ id, body: JSON.parse(Buffer.concat(chunks).toString()) });
        return send(200, { id });
      }
      if (req.method === 'POST' && url === '/v1/plans') {
        const id = `plan_T${plansMade.length + 1}`;
        plansMade.push({ id, body: JSON.parse(Buffer.concat(chunks).toString()) });
        return send(200, { id });
      }
      if (req.method === 'POST' && url === '/v1/subscriptions') {
        const id = `sub_T${subsMade.size + 1}`;
        subsMade.set(id, { id, body: JSON.parse(Buffer.concat(chunks).toString()), status: 'created', current_start: null, current_end: null });
        return send(200, { id });
      }
      const plan = /^\/v1\/subscriptions\/([^/]+)(\/cancel)?$/.exec(url);
      if (plan) {
        const s = subsMade.get(plan[1]!);
        if (!s) return send(404, { error: 'no-subscription' });
        if (plan[2] && req.method === 'POST') {
          if (s.cancelled) return send(400, { error: 'cancelled already' });
          const raw = Buffer.concat(chunks).toString();
          s.cancelled = raw && (JSON.parse(raw) as { cancel_at_cycle_end?: number }).cancel_at_cycle_end === 1 ? 'end' : 'now';
          if (s.cancelled === 'now') s.status = 'cancelled';
        }
        return send(200, s);
      }
      // Lists, as Razorpay gives them: the newest first, `count` (at most 100) from `skip`.
      const list = /^\/v1\/(payments|orders|refunds)\?(.*)$/.exec(url);
      if (req.method === 'GET' && list) {
        listed.push(url);
        if (listsDown) return send(500, { error: 'down' });
        const q = new URLSearchParams(list[2]);
        const count = Math.min(100, Number(q.get('count') ?? 10));
        const skip = Number(q.get('skip') ?? 0);
        const all: Array<{ created_at?: number }> =
          list[1] === 'payments' ? [...payments.values()].reverse() : list[1] === 'refunds' ? [...refundsMade].reverse() : orders.map((o) => ({ id: o.id, notes: o.body.notes })).reverse();
        // From when asked, for those that say when they were made.
        const from = Number(q.get('from') ?? 0);
        return send(200, { entity: 'collection', count, items: all.filter((x) => (x.created_at ?? from) >= from).slice(skip, skip + count) });
      }
      const pay = /^\/v1\/payments\/([^/]+)(\/capture)?$/.exec(url);
      const p = pay ? payments.get(decodeURIComponent(pay[1]!)) : undefined;
      if (!p) return send(404, { error: 'no-payment' });
      if (pay?.[2] && req.method === 'POST') {
        captured++;
        p.status = 'captured';
      }
      return send(200, p);
    });
  });
  await new Promise<void>((done) => rzp.listen(0, '127.0.0.1', done));
  const addr = rzp.address();
  api = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
  mailServer = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const send = (status: number, v: unknown) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(v));
      if (req.method !== 'POST' || req.url !== '/emails') return send(404, { error: 'not-found' });
      mailTries++;
      if (mailDown) return send(500, { error: 'down' });
      mails.push({ auth: String(req.headers.authorization), idem: String(req.headers['idempotency-key']), body: JSON.parse(Buffer.concat(chunks).toString()) });
      send(200, { id: `mail_${mails.length}` });
    });
  });
  await new Promise<void>((done) => mailServer.listen(0, '127.0.0.1', done));
  const mailAddr = mailServer.address();
  mailApi = `http://127.0.0.1:${typeof mailAddr === 'object' && mailAddr ? mailAddr.port : 0}`;
  const pair = (await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as webcrypto.CryptoKeyPair;
  publicKey = pair.publicKey;
  pkcs8 = Buffer.from(await webcrypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64');
  server = createTestHarness(options());
  base = (await server.listen()).url.toString().replace(/\/$/, '');
});

afterAll(async () => {
  await server.close();
  rzp.close();
  mailServer.close();
});

/** Until `ok()` holds, for up to 10 seconds. */
async function until(ok: () => boolean | Promise<boolean>): Promise<void> {
  for (let i = 0; i < 100; i++) {
    if (await ok()) return;
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error('waited 10 seconds');
}

/** The first email to `to` sent since `before` emails, once it comes. */
async function mailTo(to: string, before: number): Promise<Mail> {
  let m: Mail | undefined;
  await until(() => !!(m = mails.slice(before).find((x) => x.body.to.includes(to))));
  return m!;
}

/** Each test comes from its own address, so the limit on requests is its own. */
let addresses = 0;
function from(): Record<string, string> {
  return { 'CF-Connecting-IP': `10.0.0.${++addresses}` };
}

const claimCode = () => Buffer.from(webcrypto.getRandomValues(new Uint8Array(16))).toString('hex');
const pcId = () => Buffer.from(webcrypto.getRandomValues(new Uint8Array(32))).toString('hex');
const sign = (secret: string, text: string) => createHmac('sha256', secret).update(text).digest('hex');

/** The buyer's name, as the checkout page sends it (constructed). */
const BUYER = 'A Buyer';
/** Who the invoice is for, as the checkout page sends it (constructed): a buyer abroad. */
const BILL = { email: 'buyer@example.test', country: 'US', address: '1 Test Street\nSpringfield' };

async function order(claim: string | null, ip = from(), name: string = BUYER, bill: Record<string, unknown> = BILL): Promise<string> {
  const res = await fetch(`${base}/order`, {
    method: 'POST',
    headers: { ...ip, 'Content-Type': 'application/json' },
    body: JSON.stringify({ c: claim, name, ...bill }),
  });
  expect(res.status).toBe(200);
  return ((await res.json()) as { order_id: string }).order_id;
}

function payment(orderId: string, x: Partial<Pay> = {}): Pay {
  const p: Pay = { id: `pay_${orderId}`, order_id: orderId, amount: 10000, currency: 'USD', status: 'captured', ...x };
  payments.set(p.id, p);
  return p;
}

async function paid(p: Pay, signature = sign(KEY_SECRET, `${p.order_id}|${p.id}`)): Promise<Response> {
  const form = new URLSearchParams({ razorpay_payment_id: p.id, razorpay_order_id: p.order_id, razorpay_signature: signature });
  return fetch(`${base}/paid`, { method: 'POST', headers: from(), body: form });
}

async function webhook(event: unknown, secret = HOOK_SECRET): Promise<Response> {
  const raw = JSON.stringify(event);
  return fetch(`${base}/razorpay/webhook`, { method: 'POST', headers: { 'X-Razorpay-Signature': sign(secret, raw) }, body: raw });
}

const keyIn = (page: string) => /CLKX(-[0-9A-Z]{5}){4}/.exec(page)?.[0] ?? null;

async function claim(code: string): Promise<{ status: number; key?: string }> {
  const res = await fetch(`${base}/claim/${code}`, { headers: from() });
  return { status: res.status, ...((await res.json()) as { key?: string }) };
}

async function post(path: string, body: unknown, ip = from()): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${base}${path}`, { method: 'POST', headers: { ...ip, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

/** A key, bought the way the app buys one. */
async function bought(): Promise<string> {
  const c = claimCode();
  const p = payment(await order(c));
  expect((await paid(p)).status).toBe(200);
  const got = await claim(c);
  expect(got.status).toBe(200);
  return got.key!;
}

describe('the checkout page', () => {
  it('shows the price and Razorpay, and makes no order just for being looked at', async () => {
    const before = orders.length;
    const res = await fetch(`${base}/buy?c=${claimCode()}`, { headers: from() });
    expect(res.status).toBe(200);
    const page = await res.text();
    expect(page).toContain('Pay $100');
    expect(page).toContain(KEY_ID);
    expect(page).toContain('https://checkout.razorpay.com/v1/checkout.js');
    expect(page).toContain('Test Seller');
    expect(res.headers.get('Content-Security-Policy')).toContain("form-action 'self'");
    expect(orders.length).toBe(before);
    // The page's own script is whole.
    const inline = [...page.matchAll(/<script nonce="[^"]+">([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
    expect(inline.length).toBe(1);
    for (const s of inline) expect(() => new Function(s)).not.toThrow();
  });

  it('asks the buyer\'s name, and makes no order without one (2.6)', async () => {
    const page = await (await fetch(`${base}/buy`, { headers: from() })).text();
    expect(page).toContain('<input id="name" name="name" autocomplete="name" maxlength="80" required>');
    const before = orders.length;
    for (const name of [undefined, '', '   ', 42]) expect(await post('/order', { c: null, name })).toEqual({ status: 400, body: { error: 'name' } });
    expect(orders.length).toBe(before);
    // Cleaned as kept: control characters out, at most 80 characters.
    const id = await order(null, from(), ' Asha\u0007 Rao ' + 'x'.repeat(200));
    expect(orders.find((o) => o.id === id)!.body.notes.name).toBe('Asha Rao ' + 'x'.repeat(71));
  });

  it('asks who the invoice is for: the country, the connection\'s first, and in India the state or a GSTIN', async () => {
    const at = (country: string) => ({ ...from(), 'CF-IPCountry': country });
    const us = await (await fetch(`${base}/buy`, { headers: at('US') })).text();
    expect(us).toContain('<input id="email" name="email" type="email" autocomplete="email" maxlength="254" required>');
    expect(us).toContain('<option value="US" selected>United States</option>');
    expect(us).toContain('<option value="IN">India</option>');
    expect(us).toContain('<option value="23">Madhya Pradesh</option>');
    expect(us).toContain('<input id="gstin" name="gstin"');
    expect(us).toContain('<textarea id="address" name="address"');
    // A buyer in India pays in rupees: the page says so, and Pay waits.
    expect(us).toContain('In India, Clokrix Pro is ₹10,000, GST included:');
    const india = await (await fetch(`${base}/buy`, { headers: at('IN') })).text();
    expect(india).toContain('<option value="IN" selected>India</option>');
    // Not known (XX, as Cloudflare says it): chosen by the buyer, or India in rupees.
    const none = await (await fetch(`${base}/buy`, { headers: at('XX') })).text();
    expect(none).toContain('<option value="" selected>Choose your country</option>');
    expect(await (await fetch(`${base}/buy?cur=inr`, { headers: at('XX') })).text()).toContain('<option value="IN" selected>India</option>');
    const inline = [...india.matchAll(/<script nonce="[^"]+">([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
    expect(inline.length).toBe(1);
    for (const s of inline) expect(() => new Function(s)).not.toThrow();
  });

  it('refuses a code that is not one of the app\'s', async () => {
    expect((await fetch(`${base}/buy?c=not-a-code`, { headers: from() })).status).toBe(400);
    expect((await post('/order', { c: 'nope' })).status).toBe(400);
  });

  it('makes an order of $100 when Pay is pressed, with the app\'s code', async () => {
    const c = claimCode();
    const id = await order(c);
    const o = orders.find((x) => x.id === id)!;
    expect(o.body.amount).toBe(10000);
    expect(o.body.currency).toBe('USD');
    expect(o.body.notes).toEqual({ product: 'clokrix-pro', claim: c, name: BUYER });
  });
});

describe('a payment', () => {
  it('with a signature that is not Razorpay\'s gives no key', async () => {
    const c = claimCode();
    const p = payment(await order(c));
    const res = await paid(p, sign('someone-else', `${p.order_id}|${p.id}`));
    expect(res.status).toBe(400);
    expect(keyIn(await res.text())).toBeNull();
    expect((await claim(c)).status).toBe(404);
  });

  it('of less than $100, or in another currency, gives no key', async () => {
    for (const x of [{ amount: 5000 }, { currency: 'INR' }, { status: 'failed' }]) {
      const c = claimCode();
      const p = payment(await order(c), x);
      expect((await paid(p)).status).toBe(402);
      expect((await claim(c)).status).toBe(404);
    }
  });

  it('for an order this checkout did not make gives no key', async () => {
    const p = payment('order_elsewhere');
    expect((await paid(p)).status).toBe(400);
  });

  it('paid gives one key, the same on the page again and from the webhook, and to the app once', async () => {
    const c = claimCode();
    const p = payment(await order(c));
    const first = await paid(p);
    expect(first.status).toBe(200);
    const key = keyIn(await first.text());
    expect(key).toMatch(/^CLKX-/);
    expect(keyIn(await (await paid(p)).text())).toBe(key);
    expect((await webhook({ event: 'payment.captured', payload: { payment: { entity: p } } })).status).toBe(200);
    expect(await claim(c)).toEqual({ status: 200, key });
    // Given once: a code seen again gets nothing.
    expect((await claim(c)).status).toBe(410);
    // The page opened again from the app shows it.
    expect(keyIn(await (await fetch(`${base}/buy?c=${c}`, { headers: from() })).text())).toBe(key);
  });

  it('only authorised is captured, then gives a key', async () => {
    const c = claimCode();
    const was = captured;
    const p = payment(await order(c), { status: 'authorized' });
    expect((await paid(p)).status).toBe(200);
    expect(captured).toBe(was + 1);
    expect((await claim(c)).status).toBe(200);
  });

  it('heard first from the webhook (the page closed) gives the key to the app', async () => {
    const c = claimCode();
    const p = payment(await order(c));
    expect((await webhook({ event: 'order.paid', payload: { payment: { entity: p } } }, 'wrong')).status).toBe(400);
    expect((await claim(c)).status).toBe(404);
    expect((await webhook({ event: 'order.paid', payload: { payment: { entity: p } } })).status).toBe(200);
    const got = await claim(c);
    expect(got.status).toBe(200);
    expect(keyIn(await (await paid(p)).text())).toBe(got.key);
  });
});

describe('a key on one PC', () => {
  async function verified(token: string): Promise<Record<string, unknown>> {
    const [payload, sig] = token.split('.') as [string, string];
    const bytes = Buffer.from(payload, 'base64url');
    expect(await webcrypto.subtle.verify('Ed25519', publicKey, Buffer.from(sig, 'base64url'), bytes)).toBe(true);
    return JSON.parse(bytes.toString());
  }

  it('is Pro on the first PC, signed for that PC, and refused on a second', async () => {
    const key = await bought();
    const a = pcId();
    const b = pcId();
    const on = await post('/activate', { key, pc: a });
    expect(on.status).toBe(200);
    const said = await verified(on.body.activation as string);
    expect(said).toMatchObject({ v: 1, pc: a, edition: 'pro' });
    // Typed loosely: lower case, spaces, O for 0.
    const loose = key.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o');
    expect((await post('/activate', { key: loose, pc: a })).status).toBe(200);
    expect(await post('/activate', { key, pc: b })).toEqual({ status: 409, body: { error: 'in-use' } });
    expect((await post('/check', { key, pc: a })).body).toEqual({ ok: true });
    expect((await post('/check', { key, pc: b })).body).toEqual({ ok: false, reason: 'moved' });
  });

  it('moves to another PC once in 30 days, and the old one is no longer Pro', async () => {
    const key = await bought();
    const a = pcId();
    const b = pcId();
    expect((await post('/activate', { key, pc: a })).status).toBe(200);
    const moved = await post('/activate', { key, pc: b, move: true });
    expect(moved.status).toBe(200);
    expect((await verified(moved.body.activation as string)).pc).toBe(b);
    expect((await post('/check', { key, pc: a })).body).toEqual({ ok: false, reason: 'moved' });
    const back = await post('/activate', { key, pc: a, move: true });
    expect(back.status).toBe(409);
    expect(back.body.error).toBe('moved-recently');
    expect(back.body.until).toBeGreaterThan(Date.now() / 1000 + 29 * 86400);
  });

  it('freed on its PC can be taken by another without a move', async () => {
    const key = await bought();
    const a = pcId();
    const b = pcId();
    expect((await post('/activate', { key, pc: a })).status).toBe(200);
    expect((await post('/release', { key, pc: b })).status).toBe(409);
    expect((await post('/release', { key, pc: a })).status).toBe(200);
    expect((await post('/check', { key, pc: a })).body).toEqual({ ok: false, reason: 'released' });
    expect((await post('/activate', { key, pc: b })).status).toBe(200);
  });

  it('stops working once its payment is refunded', async () => {
    const c = claimCode();
    const p = payment(await order(c));
    await paid(p);
    const key = (await claim(c)).key!;
    const a = pcId();
    expect((await post('/activate', { key, pc: a })).status).toBe(200);
    const refund = { event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_1', payment_id: p.id } } } };
    expect((await webhook(refund)).status).toBe(200);
    expect((await post('/check', { key, pc: a })).body).toEqual({ ok: false, reason: 'revoked' });
    expect((await post('/activate', { key, pc: a })).status).toBe(403);
    // The refund dropped the PC's details.
    let storage = await server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
    expect(await storage.exec('SELECT pc, about FROM licences WHERE key = ?', key)).toEqual([{ pc: null, about: null }]);
    // As a key refunded before that would have them, until the ledger next starts.
    await storage.exec("UPDATE licences SET pc = ?, about = '{}', revoked_by = NULL WHERE key = ?", a, key);
    await restart();
    storage = await server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
    expect((await post('/check', { key, pc: a })).body).toEqual({ ok: false, reason: 'revoked' });
    expect(await storage.exec('SELECT pc, about FROM licences WHERE key = ?', key)).toEqual([{ pc: null, about: null }]);
  });

  it('refuses what is not a key or a PC', async () => {
    expect((await post('/activate', { key: 'CLKX-nope', pc: pcId() })).body).toEqual({ error: 'key' });
    expect((await post('/activate', { key: 'CLKX-00000-00000-00000-00000', pc: 'x' })).body).toEqual({ error: 'pc' });
    expect(await post('/activate', { key: 'CLKX-00000-00000-00000-00000', pc: pcId() })).toEqual({ status: 404, body: { error: 'no-key' } });
  });
});

describe('Clokrix Pro for Mac (3.1): its own purchase, at ₹15,000 or $180', () => {
  async function macOrder(c: string, cur?: string): Promise<string> {
    const res = await fetch(`${base}/order`, {
      method: 'POST',
      headers: { ...from(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ c, name: BUYER, product: 'mac', ...(cur ? { cur } : {}), ...BILL }),
    });
    expect(res.status).toBe(200);
    return ((await res.json()) as { order_id: string }).order_id;
  }

  async function macKey(): Promise<string> {
    const c = claimCode();
    expect((await paid(payment(await macOrder(c), { amount: 18000, currency: 'USD' }))).status).toBe(200);
    const got = await claim(c);
    expect(got.status).toBe(200);
    return got.key!;
  }

  const payload = (token: string) => JSON.parse(Buffer.from(token.split('.')[0]!, 'base64url').toString()) as Record<string, unknown>;

  it('has a page of its own, and makes its order at its price', async () => {
    const page = await (await fetch(`${base}/buy?p=mac&cur=usd`, { headers: from() })).text();
    expect(page).toContain('<h1>Clokrix Pro for Mac</h1>');
    expect(page).toContain('$180');
    expect(page).toContain('On one Mac');
    expect(page).toContain('/buy?p=mac&amp;cur=inr');
    const c = claimCode();
    const id = await macOrder(c);
    const o = orders.find((x) => x.id === id)!;
    expect([o.body.amount, o.body.currency]).toEqual([18000, 'USD']);
    expect(o.body.notes).toEqual({ product: 'clokrix-pro-mac', claim: c, name: BUYER });
    const rupees = await macOrder(claimCode(), 'inr');
    const r = orders.find((x) => x.id === rupees)!;
    expect([r.body.amount, r.body.currency]).toEqual([1500000, 'INR']);
  });

  it('turns Pro on on a Mac only, signed so, and a Windows key on Windows only', async () => {
    const mac = await macKey();
    const pc = pcId();
    const on = await post('/activate', { key: mac, pc, platform: 'mac' });
    expect(on.status).toBe(200);
    expect(payload(on.body.activation as string)).toMatchObject({ v: 1, pc, edition: 'pro', platform: 'mac' });
    // Windows' app says no platform: the Mac's key is refused, and stays on its Mac.
    expect(await post('/activate', { key: mac, pc: pcId(), move: true })).toEqual({ status: 409, body: { error: 'other-product', product: 'mac' } });
    expect((await post('/check', { key: mac, pc })).body).toEqual({ ok: true });
    const win = await bought();
    expect(await post('/activate', { key: win, pc: pcId(), platform: 'mac' })).toEqual({
      status: 409,
      body: { error: 'other-product', product: 'windows' },
    });
    const w = await post('/activate', { key: win, pc: pcId() });
    expect(w.status).toBe(200);
    expect(payload(w.body.activation as string)).not.toHaveProperty('platform');
  });

  it('paid in rupees at ₹15,000 gives a Mac key', async () => {
    const c = claimCode();
    expect((await paid(payment(await macOrder(c, 'inr'), { amount: 1500000, currency: 'INR' }))).status).toBe(200);
    const got = await claim(c);
    expect(got.status).toBe(200);
    expect((await post('/activate', { key: got.key, pc: pcId(), platform: 'mac' })).status).toBe(200);
  });
});

describe('one address asking too often', () => {
  it('waits after 40 requests in a minute', async () => {
    // The limit counts each clock minute's requests: 41 sent across the turn of a minute would be
    // counted in two. So they start well inside one.
    const into = Date.now() % 60_000;
    if (into > 50_000) await new Promise((done) => setTimeout(done, 60_100 - into));
    const ip = from();
    const code = claimCode();
    const statuses: number[] = [];
    for (let i = 0; i < 41; i++) statuses.push((await fetch(`${base}/claim/${code}`, { headers: ip })).status);
    expect(statuses.slice(0, 40).every((s) => s === 404)).toBe(true);
    expect(statuses[40]).toBe(429);
  });
});

describe('the price: ₹10,000 in India, $100 elsewhere', () => {
  /** A buyer whose connection Cloudflare places in `country`. */
  const at = (country: string) => ({ ...from(), 'CF-IPCountry': country });

  it('is in rupees for a buyer in India, including all taxes, with dollars a click away', async () => {
    const c = claimCode();
    const page = await (await fetch(`${base}/buy?c=${c}`, { headers: at('IN') })).text();
    expect(page).toContain('Pay ₹10,000');
    expect(page).toContain('including all taxes');
    expect(page).toContain(`href="/buy?c=${c}&amp;cur=usd">Not in India? Pay $100 instead.`);
    expect(page).toContain('"amount":1000000,"currency":"INR"');
    expect(page).not.toContain('Pay $100<');
  });

  it('is in dollars elsewhere, with rupees a click away, and the buyer\'s choice wins', async () => {
    const page = await (await fetch(`${base}/buy`, { headers: at('US') })).text();
    expect(page).toContain('Pay $100');
    expect(page).toContain('href="/buy?cur=inr">In India? Pay ₹10,000 instead.');
    expect(page).not.toContain('including all taxes');
    const chosen = await (await fetch(`${base}/buy?cur=INR`, { headers: at('US') })).text();
    expect(chosen).toContain('Pay ₹10,000');
    expect(await (await fetch(`${base}/buy?cur=usd`, { headers: at('IN') })).text()).toContain('Pay $100');
    // Not a currency it takes: the country decides.
    expect(await (await fetch(`${base}/buy?cur=eur`, { headers: at('IN') })).text()).toContain('Pay ₹10,000');
  });

  it('makes the order in the currency the page shows, or by the country when none is sent', async () => {
    const make = async (body: unknown, country: string) => {
      const res = await fetch(`${base}/order`, {
        method: 'POST',
        headers: { ...at(country), 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: BUYER, ...BILL, ...(body as object) }),
      });
      expect(res.status).toBe(200);
      const id = ((await res.json()) as { order_id: string }).order_id;
      return orders.find((o) => o.id === id)!.body;
    };
    expect(await make({ c: null, cur: 'INR' }, 'US')).toMatchObject({ amount: 1000000, currency: 'INR' });
    expect(await make({ c: null, cur: 'USD' }, 'IN')).toMatchObject({ amount: 10000, currency: 'USD' });
    expect(await make({ c: null }, 'IN')).toMatchObject({ amount: 1000000, currency: 'INR' });
    expect(await make({ c: null }, 'DE')).toMatchObject({ amount: 10000, currency: 'USD' });
  });

  it('paid in rupees gives a key; ₹100 or a dollar price in rupees does not', async () => {
    const c = claimCode();
    const p = payment(await order(c), { amount: 1000000, currency: 'INR' });
    expect((await paid(p)).status).toBe(200);
    expect((await claim(c)).status).toBe(200);
    for (const x of [{ amount: 10000, currency: 'INR' }, { amount: 1000000, currency: 'USD' }]) {
      const d = claimCode();
      expect((await paid(payment(await order(d), x))).status).toBe(402);
      expect((await claim(d)).status).toBe(404);
    }
  });

  it('is named on the website: the visitor\'s on the home page, both in the terms', async () => {
    const india = await (await fetch(`${base}/`, { headers: at('IN') })).text();
    expect(india).toContain('Buy Pro, ₹10,000');
    expect(india).toContain('Pro: ₹10,000, once, for life');
    expect(india).toContain('₹10,000 in India, including all taxes, and $100 elsewhere');
    expect(await (await fetch(`${base}/`, { headers: at('GB') })).text()).toContain('Buy Pro, $100');
    const terms = await (await fetch(`${base}/terms`, { headers: at('GB') })).text();
    expect(terms).toContain('₹10,000 in India, including all taxes, and $100 elsewhere');
    expect(terms).toContain('lets you pay the other instead');
    const refunds = await (await fetch(`${base}/refunds`, { headers: at('IN') })).text();
    expect(refunds).toContain('refund the full price you paid');
  });
});

describe('the website', () => {
  const PAGES = ['/', '/features', '/whats-new', '/terms', '/privacy', '/refunds', '/delivery', '/contact'];

  it('has every page Razorpay asks for, each naming the seller and leading to the others', async () => {
    const ip = from();
    for (const path of PAGES) {
      const res = await fetch(`${base}${path}`, { headers: ip });
      expect(res.status, path).toBe(200);
      const page = await res.text();
      expect(page, path).toContain('Test Seller');
      for (const to of ['/buy', ...PAGES]) expect(page, `${path} → ${to}`).toContain(`href="${to}"`);
      // And, at the foot of each, the way to withdraw from a purchase.
      expect(page.slice(page.indexOf('<footer>')), path).toContain('<a href="/withdraw">Withdraw from contract here</a>');
    }
  });

  it('shows Clokrix Pro, its price and the download, and how refunds work', async () => {
    const home = await (await fetch(`${base}/`, { headers: from() })).text();
    expect(home).toContain('$100');
    expect(home).toContain('Download for Windows');
    expect(home).toContain('7 days');
    const refunds = await (await fetch(`${base}/refunds`, { headers: from() })).text();
    expect(refunds).toContain('within 3 days');
    expect(refunds).toContain('If you live in the EU or the UK, you have 14 days instead of 3.');
    expect(refunds).toContain('<a class="button" href="/withdraw">Withdraw from contract here</a>');
    expect(refunds).toContain('We make the refund within 14 days of your asking.');
    // The payment page says so to those who pay in dollars, never in rupees.
    expect(await (await fetch(`${base}/buy?cur=usd`, { headers: from() })).text()).toContain('Refundable within 3 days (14 in the EU or the UK).');
    expect(await (await fetch(`${base}/buy?cur=inr`, { headers: from() })).text()).toContain('Refundable within 3 days.');
    expect(refunds).toContain('help@example.test');
  });

  it('shows the app in screenshots of its own, each kept a year under an address of its bytes', async () => {
    const home = await (await fetch(`${base}/`, { headers: from() })).text();
    const shots = [...new Set([...home.matchAll(/src="(\/shots\/[a-z]+-[0-9a-f]{8}\.webp)"/g)].map((m) => m[1]!))];
    expect(shots.length).toBeGreaterThanOrEqual(6);
    // Each with words for whoever cannot see it.
    expect(home).not.toMatch(/<img(?![^>]*alt=)[^>]*>/);
    for (const shot of shots) {
      const res = await fetch(`${base}${shot}`, { headers: from() });
      expect(res.status, shot).toBe(200);
      expect(res.headers.get('Content-Type')).toBe('image/webp');
      expect(res.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
      const b = new Uint8Array(await res.arrayBuffer());
      expect(Number(res.headers.get('Content-Length'))).toBe(b.length);
      expect([new TextDecoder().decode(b.slice(0, 4)), new TextDecoder().decode(b.slice(8, 12))]).toEqual(['RIFF', 'WEBP']);
    }
    // An address with another hash is not one.
    const wrong = shots[0]!.replace(/-[0-9a-f]{8}\./, '-00000000.');
    expect((await fetch(`${base}${wrong}`, { headers: from() })).status).toBe(404);
  });

  it('lists what is new, from the app’s own notes, the newest first', async () => {
    const page = await (await fetch(`${base}/whats-new`, { headers: from() })).text();
    expect(page).toContain(`>Clokrix ${APP_NOTES[0]!.version.replace(/\.0$/, '')}</h2>`);
    for (const item of APP_NOTES[0]!.items) expect(page).toContain(item.title.replace(/'/g, '&#39;'));
    // The website's copy is the app's, word for word (scripts/site-notes.mjs makes it).
    expect(APP_NOTES.length).toBeGreaterThan(30);
    expect(SITE_NOTES).toEqual(APP_NOTES);
  });

  it('keeps the same strict policy on its new pages: no script, font or picture from elsewhere', async () => {
    for (const path of ['/', '/features', '/whats-new', '/mac', '/terms', '/privacy']) {
      const res = await fetch(`${base}${path}`, { headers: from() });
      const csp = res.headers.get('Content-Security-Policy') ?? '';
      expect(csp, path).toContain("default-src 'none'");
      expect(csp, path).toContain("font-src 'self'");
      const page = await res.text();
      // The policies may link to another's page (Razorpay's policy), and load nothing from it.
      const policy = path === '/terms' || path === '/privacy';
      expect(page, path).not.toMatch(policy ? /(src="|<link[^>]*href=")https?:\/\// : /(src|href)="https?:\/\//);
      expect(page, path).not.toMatch(/url\(["']?(https?:)?\/\//);
      // The moving pages carry one script of the website's own, whole, under the page's nonce; the
      // policy pages none (3.2).
      const scripts = [...page.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
      expect(scripts.length, path).toBe(policy ? 0 : 1);
      for (const [, attrs, text] of scripts) {
        const nonce = /^ nonce="([^"]+)"$/.exec(attrs!)?.[1];
        expect(csp, path).toContain(`'nonce-${nonce}'`);
        expect(() => new Function(text!), path).not.toThrow();
        // Nothing sent, and nothing kept in the visitor's browser: the Privacy page says so.
        expect(text, path).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|document\.cookie|indexedDB/);
      }
    }
  });

  it('serves its display font itself, kept a year under an address of its bytes', async () => {
    const home = await (await fetch(`${base}/`, { headers: from() })).text();
    const fonts = [...new Set([...home.matchAll(/url\((\/fonts\/[a-z]+-[0-9a-f]{8}\.woff2)\)/g)].map((m) => m[1]!))];
    expect(fonts).toHaveLength(2);
    for (const font of fonts) {
      const res = await fetch(`${base}${font}`, { headers: from() });
      expect(res.status, font).toBe(200);
      expect(res.headers.get('Content-Type')).toBe('font/woff2');
      expect(res.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
      const b = new Uint8Array(await res.arrayBuffer());
      expect(new TextDecoder().decode(b.slice(0, 4))).toBe('wOF2');
    }
    expect((await fetch(`${base}${fonts[0]!.replace(/-[0-9a-f]{8}\./, '-00000000.')}`, { headers: from() })).status).toBe(404);
  });

  it('shows two lanes at the same average, told apart by the 1% low as Clokrix counts it', async () => {
    expect(rates(LANES.steady)).toEqual({ average: 60, low: 58 });
    expect(rates(LANES.uneven)).toEqual({ average: 60, low: 11 });
    // As many frames in as much time.
    for (const lane of [LANES.steady, LANES.uneven]) expect(lane.reduce((a, b) => a + b, 0)).toBeCloseTo(2000, 6);
    const home = await (await fetch(`${base}/`, { headers: from() })).text();
    expect(home).toContain('A made-up PC’s readings');
  });

  it('shows how to reach the seller, as set, and escaped', async () => {
    const page = await (await fetch(`${base}/contact`, { headers: from() })).text();
    expect(page).toContain('href="mailto:help@example.test"');
    expect(page).toContain('href="tel:+910000000000"');
    expect(page).toContain('1 &lt;Test&gt; Road');
    expect(page).not.toContain('<Test>');
  });

  it('serves the emails\' moving logo on any address, kept a year', async () => {
    const res = await fetch(`${base}/mail/clokrix-1.gif`, { headers: from() });
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/gif');
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    const gif = new Uint8Array(await res.arrayBuffer());
    expect(Number(res.headers.get('Content-Length'))).toBe(gif.length);
    // A GIF, 640 x 200, shown at half that; it loops.
    expect(new TextDecoder().decode(gif.slice(0, 6))).toBe('GIF89a');
    expect([gif[6]! | (gif[7]! << 8), gif[8]! | (gif[9]! << 8)]).toEqual([640, 200]);
    expect(new TextDecoder('latin1').decode(gif)).toContain('NETSCAPE2.0');
    const head = await fetch(`${base}/mail/clokrix-1.gif`, { method: 'HEAD', headers: from() });
    expect([head.status, head.headers.get('Content-Type'), (await head.arrayBuffer()).byteLength]).toEqual([200, 'image/gif', 0]);
    // The same, whole, for whoever asks next.
    const again = new Uint8Array(await (await fetch(`${base}/mail/clokrix-1.gif`, { headers: from() })).arrayBuffer());
    expect(again).toEqual(gif);
  });

  it('names the company and its Grievance Officer on the terms, refunds, privacy and contact pages', async () => {
    for (const path of ['/terms', '/refunds', '/privacy']) {
      const page = await (await fetch(`${base}${path}`, { headers: from() })).text();
      for (const text of [
        '<h2>Company details</h2>',
        'Test Seller, CIN U00000MH2000PTC000000',
        'Registered office: 1 &lt;Test&gt; Road, Pune, India',
        'Email: <a href="mailto:help@example.test">',
        'Phone: <a href="tel:+910000000000">',
        'Hours: 9:00 am to 6:00 pm IST, Monday to Saturday',
        'Our Grievance Officer is A. Tester, Director, at the email, phone and address above.',
        'We acknowledge a grievance within 48 hours and\nresolve it within one month.',
        'gives you\na ticket number',
      ]) {
        expect(page, `${path}: ${text}`).toContain(text);
      }
      // The officer's paragraph points at the details above it.
      expect(page.indexOf('Company details'), path).toBeLessThan(page.indexOf('Grievance Officer is'));
    }
    const contact = await (await fetch(`${base}/contact`, { headers: from() })).text();
    for (const text of ['CIN U00000MH2000PTC000000', '<h2>Hours</h2>', 'A. Tester, Director, at the email, phone and address above.']) {
      expect(contact).toContain(text);
    }
  });

  it('keeps the courts and consumer routes, and puts things right after 3 days', async () => {
    const terms = await (await fetch(`${base}/terms`, { headers: from() })).text();
    for (const text of [
      'Indian law governs these terms. A dispute that may be brought in the courts at Indore, Madhya Pradesh, goes\nto those courts.',
      'including where you live or work',
      'href="https://e-jagriti.gov.in"',
      'National Consumer Helpline on 1915',
      'complain to the Data Protection Board of India',
      'that part does not\napply, and the rest still does.',
    ]) {
      expect(terms).toContain(text);
    }
    expect(terms).not.toContain('arbitration');
    // Activation, and a payment disputed with the bank.
    const flat = terms.replace(/\s+/g, ' ');
    expect(flat).toContain('If the service cannot be reached, Pro keeps working on the computer it is on.');
    expect(flat).toContain('we will first release an update of Clokrix that keeps Pro working without it, and say so here at least 90 days before.');
    expect(terms).not.toContain('charged back');
    expect(terms).toContain('we may pause the key while the dispute is open');
    const refunds = await (await fetch(`${base}/refunds`, { headers: from() })).text();
    expect(refunds).not.toContain('Purchases are final');
    for (const text of [
      'we fix or refund, as you choose, anything defective, deficient, not genuine, not as described or\nagreed, not delivered or delivered late.',
      'you can still choose a refund.',
      'within 30 days of your request.',
      'A payment taken twice, or one that never gave you a key, we refund whenever you tell us.',
    ]) {
      expect(refunds).toContain(text);
    }
  });

  it('says who handles the data, where, for how long, and the buyer\'s rights', async () => {
    const privacy = await (await fetch(`${base}/privacy`, { headers: from() })).text();
    for (const text of [
      '<strong>We do not sell your personal data.</strong>',
      '<strong>Cloudflare</strong> serves this website',
      'they may be outside India',
      'at least eight financial years from the end of the financial\n  year they relate to',
      'Billing details given for a purchase never paid: deleted after 7 days.',
      'correct it, complete it or bring it up to date',
      'let someone you name act for you',
      'We acknowledge your request within 48 hours and answer it within one month.',
      'complain to the Data Protection Board of India.',
      'We use no error reporting, analytics or advertising service.',
      'For each complaint: who made it, their email, what it is about, the complaint as we recorded it, its ticket',
      'For each withdrawal sent with “<a href="/withdraw">Withdraw from contract here</a>”: the name, the purchase and the email\n  given there',
      'Complaints, and withdrawals: until three years after they are resolved or settled, then deleted.',
      'For each key we give free of charge, its bill: the same details of the person it is given to',
      'Backup copies of these records, so that a fault does not lose them: we save one about once a month and keep only',
      'the newest two, so what we delete here is gone from them too within about two months.',
      'We keep our backup copies ourselves.',
    ]) {
      expect(privacy).toContain(text);
    }
  });

  it('dates each policy and keeps its earlier versions, word for word', async () => {
    const counts: Record<string, number> = { '/terms': 6, '/privacy': 9, '/refunds': 5, '/delivery': 2 };
    for (const [path, n] of Object.entries(counts)) {
      const page = await (await fetch(`${base}${path}`, { headers: from() })).text();
      expect(page, path).toMatch(/Last updated (21|24|25) December 2026\. Earlier versions: /);
      for (let v = 1; v <= n; v++) {
        expect(page, `${path} → v${v}`).toContain(`href="${path}/v${v}"`);
        const res = await fetch(`${base}${path}/v${v}`, { headers: from() });
        expect(res.status, `${path}/v${v}`).toBe(200);
        const was = await res.text();
        expect(was, `${path}/v${v}`).toContain('<p class="note">In force from ');
        expect(was, `${path}/v${v}`).toContain(`<a href="${path}">The current version</a>`);
        expect(was, `${path}/v${v}`).toContain('<meta name="robots" content="noindex">');
        expect(was, `${path}/v${v}`).not.toContain('@@');
        expect(was, `${path}/v${v}`).toContain('href="mailto:help@example.test"');
      }
      expect((await fetch(`${base}${path}/v${n + 1}`, { headers: from() })).status, `${path}/v${n + 1}`).toBe(404);
      expect((await fetch(`${base}${path}/v0`, { headers: from() })).status, `${path}/v0`).toBe(404);
    }
    // The first terms, as served when Clokrix Pro went on sale: in dollars only, and the seller named.
    const first = await (await fetch(`${base}/terms/v1`, { headers: from() })).text();
    expect(first).toContain('In force from 16 November 2026, 2:36 pm IST, when Clokrix Pro went on sale, until 16 November 2026, 6:45 pm IST.');
    expect(first).toContain('Clokrix Pro costs $100 (US dollars), paid once.');
    expect(first).toContain('from Test Seller ("we", "us")');
    // The last before this one runs until it.
    const last = await (await fetch(`${base}/refunds/v3`, { headers: from() })).text();
    expect(last).toContain('until 16 December 2026, 7:45 pm IST.');
    expect(last).toContain('Purchases are final');
    expect((await fetch(`${base}/terms/v1`, { method: 'POST', headers: from() })).status).toBe(405);
    // The privacy page of 16 December, with the company's details filled in as they are set.
    const v4 = await (await fetch(`${base}/privacy/v4`, { headers: from() })).text();
    expect(v4).toContain('In force from 16 December 2026, 7:45 pm IST, until 17 December 2026, 12:34 am IST.');
    for (const text of [
      'Test Seller, CIN U00000MH2000PTC000000',
      'Registered office: 1 &lt;Test&gt; Road, Pune, India',
      'Phone: <a href="tel:+910000000000">+91 00000 00000</a>',
      'Hours: 9:00 am to 6:00 pm IST, Monday to Saturday',
      'Our Grievance Officer is A. Tester, Director, at the email',
    ]) {
      expect(v4).toContain(text);
    }
    expect(v4).not.toContain('For each complaint');
    // And that of 17 December, before keys given came with bills.
    const v5 = await (await fetch(`${base}/privacy/v5`, { headers: from() })).text();
    expect(v5).toContain('For each complaint');
    expect(v5).not.toContain('For each key we give free of charge');
    const v3 = await (await fetch(`${base}/privacy/v3`, { headers: from() })).text();
    expect(v3).toContain('until 16 December 2026, 7:45 pm IST.');
    // Before the Mac (3.1): the terms, privacy and delivery as they were, each until the version of
    // 21 December, and the one before each until it came.
    const terms4 = await (await fetch(`${base}/terms/v4`, { headers: from() })).text();
    expect(terms4).toContain('In force from 16 December 2026, 7:45 pm IST, until 21 December 2026, 4:22 pm IST.');
    expect(terms4).toContain('It turns on every part of Clokrix on one Windows PC at a time, for life, with every update.');
    expect(terms4).not.toContain('Mac');
    expect(await (await fetch(`${base}/terms/v3`, { headers: from() })).text()).toContain('until 16 December 2026, 7:45 pm IST.');
    const privacy6 = await (await fetch(`${base}/privacy/v6`, { headers: from() })).text();
    expect(privacy6).toContain('In force from 17 December 2026, 11:19 am IST, until 21 December 2026, 4:22 pm IST.');
    expect(privacy6).toContain('For each key we give free of charge');
    expect(privacy6).toContain('Our Grievance Officer is A. Tester, Director');
    expect(privacy6).not.toContain('hardware UUID');
    expect(v5).toContain('until 17 December 2026, 11:19 am IST.');
    const delivery2 = await (await fetch(`${base}/delivery/v2`, { headers: from() })).text();
    expect(delivery2).toContain('In force from 15 December 2026, 2:30 am IST, until the version of 21 December 2026.');
    expect(delivery2).toContain('<a href="/download">Download for Windows</a>.</p>');
    // Before the monthly plan: the terms, privacy and refunds as they were, until the version that has it.
    const terms5 = await (await fetch(`${base}/terms/v5`, { headers: from() })).text();
    expect(terms5).toContain('In force from 21 December 2026, 4:22 pm IST, until 23 December 2026, 12:02 am IST.');
    expect(terms5).toContain('There is no subscription and nothing renews.');
    expect(terms5).toContain('Phone: <a href="tel:+910000000000">+91 00000 00000</a>');
    const privacy7 = await (await fetch(`${base}/privacy/v7`, { headers: from() })).text();
    expect(privacy7).toContain('hardware UUID');
    expect(privacy7).not.toContain('monthly plan');
    const refunds4 = await (await fetch(`${base}/refunds/v4`, { headers: from() })).text();
    expect(refunds4).toContain('Clokrix Pro is one payment, not a subscription');
    // Before the page that withdraws from a purchase: the monthly plan's, until the one with it.
    for (const [path, until] of [
      ['/terms/v6', 'the version of 24 December 2026'],
      ['/privacy/v8', '24 December 2026, 4:13 pm IST'],
      ['/refunds/v5', 'the version of 24 December 2026'],
    ]) {
      const was = await (await fetch(`${base}${path}`, { headers: from() })).text();
      expect(was, path).toContain(`In force from 23 December 2026, 12:02 am IST, until ${until}.`);
      expect(was, path).toContain('monthly plan');
      expect(was.slice(0, was.indexOf('<footer>')), path).not.toContain('/withdraw');
    }
    expect(await (await fetch(`${base}/refunds/v5`, { headers: from() })).text()).toContain(
      'you have 14 days instead of 3. To ask, email us at <a href="mailto:help@example.test">help@example.test</a> with the payment id',
    );
  });

  it('names the Mac on the policies, with its price and what a Mac sends (3.1)', async () => {
    const terms = (await (await fetch(`${base}/terms`, { headers: from() })).text()).replace(/\s+/g, ' ');
    expect(terms).toContain('Last updated 24 December 2026.');
    expect(terms).toContain('Ask with “<a href="/withdraw">Withdraw from contract here</a>”, which is at the foot of every page here, or write to us.');
    expect(terms).toContain('a key for Mac, Clokrix Pro for Mac, turns on every part of Clokrix for Mac on one Mac at a time');
    expect(terms).toContain('works only on its own kind of computer');
    expect(terms).toContain('Clokrix Pro for Windows costs ₹10,000 in India, including all taxes, and $100 elsewhere (in US dollars)');
    expect(terms).toContain('Clokrix Pro for Mac costs ₹15,000 in India, including all taxes, and $180 elsewhere (in US dollars)');
    expect(terms).toContain('<a href="/mac">its page</a> lists what it does and what it cannot');
    const privacy = (await (await fetch(`${base}/privacy`, { headers: from() })).text()).replace(/\s+/g, ' ');
    expect(privacy).toContain('a one-way hash of Windows\' installation id or, on a Mac, of its hardware UUID (never the id itself)');
    expect(privacy).toContain('its chip and graphics, its macOS and Clokrix versions, and that it is a Mac.');
    expect(privacy).toContain('the picture is never kept or sent. On a Mac this needs Screen Recording');
    expect(privacy).toContain('the key and whether it is for Windows or for Mac');
    const delivery = (await (await fetch(`${base}/delivery`, { headers: from() })).text()).replace(/\s+/g, ' ');
    expect(delivery).toContain('<a href="/download">Download for Windows</a>, or <a href="/mac">for Mac</a>.');
  });

  it('has a page for the Mac: what it does and not, its price where you are, and how to open it (3.1)', async () => {
    const at = (country: string) => ({ ...from(), 'CF-IPCountry': country });
    const india = await (await fetch(`${base}/mac`, { headers: at('IN') })).text();
    expect(india).toMatch(/<h1[^>]*>Clokrix for Mac<\/h1>/);
    expect(india).toContain('href="/download/mac">Download for Mac</a>');
    expect(india).toContain('href="/buy?p=mac">Buy Pro for Mac, ₹15,000</a>');
    expect(india).toContain('choose Open Anyway');
    expect(india).toContain('GPU tuning and fan control');
    const us = await (await fetch(`${base}/mac`, { headers: at('US') })).text();
    expect(us).toContain('Buy Pro for Mac, $180');
    expect(us).toContain('₹15,000 in India, including all taxes, and $180 elsewhere');
    // Each page's bar leads to it, and the home page's question about a Mac too.
    const home = await (await fetch(`${base}/`, { headers: at('IN') })).text();
    expect(home).toContain('<a href="/mac">Mac</a>');
    expect(home).toContain('Yes: <a href="/mac">Clokrix for Mac</a>');
  });

  it('puts the policies next to the payment too', async () => {
    const page = await (await fetch(`${base}/buy`, { headers: from() })).text();
    expect(page).toContain('Pay $100');
    for (const to of ['/terms', '/privacy', '/refunds', '/delivery', '/contact']) expect(page).toContain(`href="${to}"`);
  });
});

describe('downloads and updates (2.5.2)', () => {
  const TAG = 'v9.9.9';
  const MSI = 'Clokrix_9.9.9_x64_en-US.msi';
  /** An installer's bytes (constructed), long enough to ask for a part of. */
  const bytes = new Uint8Array(4096).map((_, i) => (i * 7) % 256);
  const manifest = {
    version: '9.9.9',
    notes: 'Clokrix 9.9.9',
    pub_date: '2026-11-16T00:00:00Z',
    platforms: {
      'windows-x86_64': { signature: 'constructed', url: `https://clokrix.example.test/download/${TAG}/${MSI}` },
      'windows-x86_64-msi': { signature: 'constructed', url: `https://clokrix.example.test/download/${TAG}/${MSI}` },
    },
  };
  const bucket = async () => (await server.getWorker<{ DOWNLOADS: R2Bucket }>().getEnv()).DOWNLOADS;

  it('say there is no release yet until the first release is here', async () => {
    const res = await fetch(`${base}/download`, { headers: from(), redirect: 'manual' });
    expect(res.status).toBe(404);
    expect(res.headers.get('location')).toBeNull();
    expect(await res.text()).toBe('No release yet.');
    expect((await fetch(`${base}/updates/latest.json`, { headers: from() })).status).toBe(404);
    const home = await (await fetch(`${base}/`, { headers: from() })).text();
    expect(home).toContain('href="/download"');
  });

  it('serve the newest release: its manifest, the installer whole or in part, and its checksums', async () => {
    const b = await bucket();
    await b.put(`${TAG}/${MSI}`, bytes);
    await b.put(`${TAG}/SHA256SUMS.txt`, `abc  ${MSI}\n`);
    await b.put('latest.json', JSON.stringify(manifest));
    try {
      const m = await fetch(`${base}/updates/latest.json`, { headers: from() });
      expect(m.status).toBe(200);
      expect(m.headers.get('cache-control')).toBe('no-store');
      expect(await m.json()).toEqual(manifest);

      // The Download button: the newest installer, on the address asked.
      const latest = await fetch(`${base}/download`, { headers: from(), redirect: 'manual' });
      expect(latest.status).toBe(302);
      expect(latest.headers.get('location')).toBe(`${base}/download/${TAG}/${MSI}`);

      const whole = await fetch(`${base}/download/${TAG}/${MSI}`, { headers: from() });
      expect(whole.status).toBe(200);
      expect(whole.headers.get('content-type')).toBe('application/x-msi');
      expect(whole.headers.get('content-disposition')).toBe(`attachment; filename="${MSI}"`);
      expect(new Uint8Array(await whole.arrayBuffer())).toEqual(bytes);
      const etag = whole.headers.get('etag')!;
      expect(etag).toBeTruthy();

      // A download picked up where it stopped, and one already had.
      const part = await fetch(`${base}/download/${TAG}/${MSI}`, { headers: { ...from(), Range: 'bytes=1000-1999' } });
      expect(part.status).toBe(206);
      expect(part.headers.get('content-range')).toBe('bytes 1000-1999/4096');
      expect(new Uint8Array(await part.arrayBuffer())).toEqual(bytes.slice(1000, 2000));
      const tail = await fetch(`${base}/download/${TAG}/${MSI}`, { headers: { ...from(), Range: 'bytes=-96' } });
      expect(tail.headers.get('content-range')).toBe('bytes 4000-4095/4096');
      const had = await fetch(`${base}/download/${TAG}/${MSI}`, { headers: { ...from(), 'If-None-Match': etag } });
      expect(had.status).toBe(304);

      const head = await fetch(`${base}/download/${TAG}/${MSI}`, { method: 'HEAD', headers: from() });
      expect(head.status).toBe(200);
      expect(head.headers.get('content-length')).toBe('4096');

      const sums = await fetch(`${base}/download/${TAG}/SHA256SUMS.txt`, { headers: from() });
      expect(sums.headers.get('content-type')).toBe('text/plain; charset=utf-8');
      expect(await sums.text()).toContain(MSI);
    } finally {
      await b.delete(['latest.json', `${TAG}/${MSI}`, `${TAG}/SHA256SUMS.txt`]);
    }
  });

  it('give a Mac its disk image once a release has one (3.1)', async () => {
    const DMG = 'Clokrix_9.9.9_aarch64.dmg';
    const UPDATE = 'Clokrix_9.9.9_aarch64.app.tar.gz';
    const b = await bucket();
    await b.put('latest.json', JSON.stringify(manifest));
    try {
      // Windows' release alone: no Mac yet.
      const none = await fetch(`${base}/download/mac`, { headers: from(), redirect: 'manual' });
      expect(none.status).toBe(404);
      expect(await none.text()).toBe('No Mac release yet.');
      // Releases before it have one: the newest of those, by number and not by name, while this
      // one's Mac build is still to come. Nothing that is not a release's own disk image.
      const before = ['v9.9.10-pre.1/Clokrix_9.9.10_aarch64.dmg', 'v9.10.0/deep/Clokrix_9.10.0_aarch64.dmg', 'v9.8.2/Clokrix_9.8.2_aarch64.dmg', 'v9.8.10/Clokrix_9.8.10_aarch64.dmg'];
      for (const k of before) await b.put(k, bytes);
      const last = await fetch(`${base}/download/mac`, { headers: from(), redirect: 'manual' });
      expect(last.status).toBe(302);
      expect(last.headers.get('location')).toBe(`${base}/download/v9.8.10/Clokrix_9.8.10_aarch64.dmg`);
      await b.delete(before);
      await b.put(`${TAG}/${DMG}`, bytes);
      await b.put(`${TAG}/${UPDATE}`, bytes);
      const both = { ...manifest.platforms, 'darwin-aarch64': { signature: 'constructed', url: `https://clokrix.example.test/download/${TAG}/${UPDATE}` } };
      await b.put('latest.json', JSON.stringify({ ...manifest, platforms: both }));
      const mac = await fetch(`${base}/download/mac`, { headers: from(), redirect: 'manual' });
      expect(mac.status).toBe(302);
      expect(mac.headers.get('location')).toBe(`${base}/download/${TAG}/${DMG}`);
      // Windows' button still gives the MSI.
      const win = await fetch(`${base}/download`, { headers: from(), redirect: 'manual' });
      expect(win.headers.get('location')).toBe(`${base}/download/${TAG}/${MSI}`);
      const image = await fetch(`${base}/download/${TAG}/${DMG}`, { headers: from() });
      expect(image.headers.get('content-type')).toBe('application/x-apple-diskimage');
      expect(image.headers.get('content-disposition')).toBe(`attachment; filename="${DMG}"`);
      expect(new Uint8Array(await image.arrayBuffer())).toEqual(bytes);
      const update = await fetch(`${base}/download/${TAG}/${UPDATE}`, { headers: from() });
      expect(update.headers.get('content-type')).toBe('application/gzip');
      await update.arrayBuffer();
    } finally {
      await b.delete(['latest.json', `${TAG}/${DMG}`, `${TAG}/${UPDATE}`]);
    }
  });

  it('serve nothing else from the bucket, and only to read', async () => {
    const b = await bucket();
    await b.put('private/notes.txt', 'not a download');
    try {
      for (const path of ['/download/private/notes.txt', `/download/${TAG}`, `/download/${TAG}/`, '/download/v1.0/x.msi', `/download/${TAG}/a/b.msi`]) {
        expect((await fetch(`${base}${path}`, { headers: from() })).status, path).toBe(404);
      }
      expect((await fetch(`${base}/updates/latest.json`, { method: 'POST', headers: from() })).status).toBe(405);
      expect((await fetch(`${base}/download`, { method: 'DELETE', headers: from(), redirect: 'manual' })).status).toBe(405);
    } finally {
      await b.delete('private/notes.txt');
    }
  });

  it('are not counted against purchases: every PC behind one address checks', async () => {
    const ip = from();
    for (let i = 0; i < 60; i++) expect((await fetch(`${base}/updates/latest.json`, { headers: ip })).status).toBe(404);
    expect((await fetch(`${base}/claim/${claimCode()}`, { headers: ip })).status).toBe(404);
  });
});

describe('one address for the website', () => {
  const SITE = 'https://clokrix.example.test';

  it('sends its pages there, the app\'s code kept, and answers the app wherever it asks', async () => {
    await restart(KEY_ID, { SITE });
    try {
      const c = claimCode();
      const buy = await fetch(`${base}/buy?c=${c}`, { headers: from(), redirect: 'manual' });
      expect(buy.status).toBe(302);
      expect(buy.headers.get('location')).toBe(`${SITE}/buy?c=${c}`);
      for (const path of ['/', '/terms', '/contact']) {
        const res = await fetch(`${base}${path}`, { headers: from(), redirect: 'manual' });
        expect(res.headers.get('location'), path).toBe(`${SITE}${path}`);
      }
      // At its own address, the website is served.
      const there = await server.fetch(`${SITE}/terms`, { headers: from() });
      expect(there.status).toBe(200);
      expect(await there.text()).toContain('Terms of sale');
      // The app's side and Razorpay's webhook are not pages: they work on any address.
      expect((await claim(c)).status).toBe(404);
      expect((await post('/check', { key: 'CLKX-AAAAA-AAAAA-AAAAA-AAAAA', pc: pcId() })).body).toEqual({ error: 'not-known' });
      expect((await webhook({ event: 'payment.authorized' })).status).toBe(200);
    } finally {
      await restart();
    }
  });
});

describe('the key page (2.5.5)', () => {
  /** The setup passphrase (constructed). */
  const PASSPHRASE = 'a passphrase for the tests only';
  const open = { KEY_PAGE_PASSPHRASE: PASSPHRASE };
  /** Wrong setup passphrases sent so far: every test here counts against the same hour. */
  let wrong = 0;
  const b64u = (b: Uint8Array | ArrayBuffer) => Buffer.from(b instanceof ArrayBuffer ? new Uint8Array(b) : b).toString('base64url');
  const sha = (b: Uint8Array) => createHash('sha256').update(b).digest();

  /** A passkey as an authenticator keeps one: ES256 (DER signatures) or EdDSA; with a signature
   * counter, or, as some (Windows Hello among them) without, always 0. */
  class Device {
    id = b64u(webcrypto.getRandomValues(new Uint8Array(32)));
    count = 0;
    private constructor(
      readonly alg: number,
      private keys: webcrypto.CryptoKeyPair,
      readonly counts: boolean,
    ) {}
    static async make(alg: -7 | -8 = -7, counts = true): Promise<Device> {
      const params = alg === -7 ? { name: 'ECDSA', namedCurve: 'P-256' } : { name: 'Ed25519' };
      return new Device(alg, (await webcrypto.subtle.generateKey(params, true, ['sign', 'verify'])) as webcrypto.CryptoKeyPair, counts);
    }
    async spki(): Promise<string> {
      return b64u(await webcrypto.subtle.exportKey('spki', this.keys.publicKey));
    }
    async sign(data: Uint8Array): Promise<Buffer> {
      if (this.alg === -8) return Buffer.from(await webcrypto.subtle.sign('Ed25519', this.keys.privateKey, data));
      const raw = Buffer.from(await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, this.keys.privateKey, data));
      // As authenticators give it: DER, each half without leading zeros and positive.
      const int = (x: Buffer) => {
        let i = 0;
        while (i < x.length - 1 && x[i] === 0) i++;
        const v = x.subarray(i);
        const body = v[0]! & 0x80 ? Buffer.concat([Buffer.from([0]), v]) : v;
        return Buffer.concat([Buffer.from([2, body.length]), body]);
      };
      const seq = Buffer.concat([int(raw.subarray(0, 32)), int(raw.subarray(32))]);
      return Buffer.concat([Buffer.from([0x30, seq.length]), seq]);
    }
  }

  const rpId = () => new URL(base).hostname;
  /** The authenticator's data: the website's hash, the flags (present 1, verified 4), the
   * counter. */
  function authenticator(flags: number, count: number, rp = rpId()): Buffer {
    const c = Buffer.alloc(4);
    c.writeUInt32BE(count);
    return Buffer.concat([sha(Buffer.from(rp)), Buffer.from([flags]), c]);
  }
  const client = (type: string, challenge: string, origin = base) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));

  async function setUp(d: Device, passphrase = PASSPHRASE): Promise<{ status: number; body: Record<string, unknown> }> {
    const start = await post('/give/setup/start', { passphrase });
    if (start.status === 403) wrong++;
    if (start.status !== 200) return start;
    return post('/give/setup/finish', {
      passphrase,
      id: d.id,
      spki: await d.spki(),
      alg: d.alg,
      authenticatorData: b64u(authenticator(0x45, 0)),
      clientDataJSON: b64u(client('webauthn.create', start.body.challenge as string)),
    });
  }

  /** A sign-in by `d`, as its browser sends it; `o` changes one part of it. */
  async function signInBody(d: Device, o: { flags?: number; origin?: string; type?: string; challenge?: string; count?: number; rp?: string } = {}) {
    const start = await post('/give/start', {});
    expect(start.status).toBe(200);
    expect(start.body.ids).toContain(d.id);
    if (d.counts) d.count++;
    const cd = client(o.type ?? 'webauthn.get', o.challenge ?? (start.body.challenge as string), o.origin ?? base);
    const ad = authenticator(o.flags ?? 0x05, o.count ?? d.count, o.rp);
    const sig = await d.sign(Buffer.concat([ad, sha(cd)]));
    return { id: d.id, authenticatorData: b64u(ad), clientDataJSON: b64u(cd), signature: b64u(sig) };
  }

  async function signIn(d: Device, o: Parameters<typeof signInBody>[1] = {}) {
    return post('/give/devices', await signInBody(d, o));
  }

  /** A challenge made here as the checkout makes one (the time, random bytes, a MAC with the
   * setup passphrase), for `kind` at `at`. */
  function challengeFor(kind: string, at: number, passphrase = PASSPHRASE): string {
    const body = Buffer.alloc(20);
    body.writeUInt32BE(at);
    body.set(webcrypto.getRandomValues(new Uint8Array(16)), 4);
    const tag = createHmac('sha256', passphrase).update(Buffer.concat([Buffer.from(kind), body])).digest().subarray(0, 16);
    return b64u(Buffer.concat([body, tag]));
  }

  /** Another device's new passkey, as the page sends it, answering `challenge`. */
  async function addBody(d: Device, challenge: string): Promise<Record<string, unknown>> {
    return {
      id: d.id,
      spki: await d.spki(),
      alg: d.alg,
      authenticatorData: b64u(authenticator(0x45, 0)),
      clientDataJSON: b64u(client('webauthn.create', challenge)),
    };
  }

  /** `d` added after a sign-in by `by`. */
  async function add(by: Device, d: Device): Promise<{ status: number; body: Record<string, unknown> }> {
    const start = await post('/give/add/start', await signInBody(by));
    if (start.status !== 200) return start;
    return post('/give/add/finish', await addBody(d, start.body.challenge as string));
  }

  async function page(): Promise<{ status: number; page: string }> {
    const res = await fetch(`${base}/give`, { headers: from() });
    return { status: res.status, page: await res.text() };
  }

  let device: Device;

  it('is closed without a passphrase, or with one shorter than 20 characters', async () => {
    expect((await page()).status).toBe(503);
    expect((await post('/give/setup/start', { passphrase: PASSPHRASE })).status).toBe(503);
    expect((await post('/give/start', {})).status).toBe(503);
    await restart(KEY_ID, {}, { KEY_PAGE_PASSPHRASE: 'nineteen characters' });
    try {
      expect((await page()).status).toBe(503);
      expect((await post('/give/setup/start', { passphrase: 'nineteen characters' })).status).toBe(503);
    } finally {
      await restart();
    }
  });

  it('sets up one device, with the passphrase only, then offers only its devices', async () => {
    await restart(KEY_ID, {}, open);
    try {
      const first = await page();
      expect(first.status).toBe(200);
      expect(first.page).toContain('<meta name="robots" content="noindex">');
      expect(first.page).toContain('<input id="passphrase"');
      // Nothing on the page says what it gives.
      expect(first.page.slice(first.page.indexOf('<main'), first.page.indexOf('<script'))).not.toMatch(/\bkeys?\b/i);
      expect(await post('/give/start', {})).toEqual({ status: 409, body: { error: 'not-set-up' } });

      device = await Device.make();
      expect((await setUp(device, 'not the passphrase at all, no')).status).toBe(403);
      // The ceremony must be this page's, for this website, with the owner checked.
      const start = await post('/give/setup/start', { passphrase: PASSPHRASE });
      const finish = (o: { origin?: string; flags?: number; alg?: number }) =>
        device.spki().then((spki) =>
          post('/give/setup/finish', {
            passphrase: PASSPHRASE,
            id: device.id,
            spki,
            alg: o.alg ?? -7,
            authenticatorData: b64u(authenticator(o.flags ?? 0x45, 0)),
            clientDataJSON: b64u(client('webauthn.create', start.body.challenge as string, o.origin)),
          }),
        );
      expect((await finish({ origin: 'https://elsewhere.example' })).status).toBe(400);
      expect((await setUp(device)).body).toEqual({ ok: true });

      const after = await page();
      // Devices, and the way to the dashboard, where keys are given (2026-12-17).
      expect(after.page).toContain('<h1>Devices</h1>');
      expect(after.page).toContain('<a href="/dashboard">the dashboard</a>');
      expect(after.page).not.toContain('<input id="passphrase"');
      // Adding a device is two clicks: the second, for the other device, waits hidden.
      expect(after.page).toContain('<div id="next" class="after" hidden>');
      expect(after.page).toContain('>Set up the other device</button>');
      // Still nothing on the page says what it gives (a security key is a device to sign in with).
      const asks = after.page.slice(after.page.indexOf('<main'), after.page.indexOf('<script'));
      expect(asks.replace(/security\s+key/g, '')).not.toMatch(/\bkeys?\b/i);
      expect((await setUp(await Device.make())).body).toEqual({ error: 'set-up' });
      // The old way, the passphrase alone, gives nothing.
      expect((await fetch(`${base}/give`, { method: 'POST', headers: from(), body: new URLSearchParams({ passphrase: PASSPHRASE }) })).status).toBe(405);
      expect((await post('/give/devices', { passphrase: PASSPHRASE })).status).toBe(403);
    } finally {
      await restart();
    }
  });

  it('signs in the device set up, once it has checked the owner, once per sign-in; gives keys no more', async () => {
    await restart(KEY_ID, {}, open);
    try {
      const ok = await signIn(device);
      expect(ok.status).toBe(200);
      expect(ok.body.key).toBeUndefined();
      // Keys are given from the dashboard, each with its bill (2026-12-17).
      expect(await post('/give/key', await signInBody(device))).toEqual({ status: 410, body: { error: 'dashboard' } });

      // A sign-in sent again, by someone who saw it, gives nothing.
      const seen = await signInBody(device);
      expect((await post('/give/devices', seen)).status).toBe(200);
      expect((await post('/give/devices', seen)).status).toBe(403);
      // Signed by another device, under this one's name.
      const other = await Device.make();
      const forged = await signInBody(device);
      const cd = Buffer.from(forged.clientDataJSON, 'base64url');
      const ad = Buffer.from(forged.authenticatorData, 'base64url');
      forged.signature = b64u(await other.sign(Buffer.concat([ad, sha(cd)])));
      expect((await post('/give/devices', forged)).status).toBe(403);
      // Not checked (present only), from another page, another website, another ceremony, or an
      // unknown challenge; and a counter that did not go up (a copy of the passkey).
      expect((await signIn(device, { flags: 0x01 })).status).toBe(403);
      expect((await signIn(device, { origin: 'https://elsewhere.example' })).status).toBe(403);
      expect((await signIn(device, { rp: 'elsewhere.example' })).status).toBe(403);
      expect((await signIn(device, { type: 'webauthn.create' })).status).toBe(403);
      expect((await signIn(device, { challenge: b64u(webcrypto.getRandomValues(new Uint8Array(32))) })).status).toBe(403);
      expect((await signIn(device, { count: 1 })).status).toBe(403);
      expect((await signIn(device)).status).toBe(200);
      // Challenges are good for 5 minutes, for their own ceremony only.
      const now = Math.floor(Date.now() / 1000);
      expect((await signIn(device, { challenge: challengeFor('get', now) })).status).toBe(200);
      expect((await signIn(device, { challenge: challengeFor('get', now - 301) })).status).toBe(403);
      expect((await signIn(device, { challenge: challengeFor('create', now) })).status).toBe(403);
      expect((await signIn(device, { challenge: challengeFor('add', now) })).status).toBe(403);
    } finally {
      await restart();
    }
  });

  it('gives a key that turns Pro on as a bought one, on Live keys too, recorded as given', async () => {
    await restart(LIVE_KEY_ID, mailVars(), { ...open, ...MAIL_KEY });
    try {
      const sent = mails.length;
      const key = (await post('/dashboard/give', { ...(await signInBody(device)), ...GIFT })).body.key as string;
      // Its bill emailed, so none is left waiting for the tests after.
      await until(() => mails.slice(sent).some((m) => m.body.to[0] === GIFT.email));
      const a = pcId();
      expect((await post('/activate', { key, pc: a })).status).toBe(200);
      expect((await post('/check', { key, pc: a })).body).toEqual({ ok: true });
      expect(await post('/activate', { key, pc: pcId() })).toEqual({ status: 409, body: { error: 'in-use' } });
      const ledger = await server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
      const rows = (await ledger.exec('SELECT payment, test, product FROM licences WHERE key = ?', key)) as Array<Record<string, unknown>>;
      expect(rows).toEqual([{ payment: expect.stringMatching(/^given:/), test: 0, product: 'windows' }]);
      // A Mac's key given (3.1): Pro on a Mac only, its bill naming it.
      const before = mails.length;
      const mac = (await post('/dashboard/give', { ...(await signInBody(device)), ...GIFT, product: 'mac' })).body.key as string;
      await until(() => mails.slice(before).some((m) => m.body.to[0] === GIFT.email));
      expect(mails.slice(before).find((m) => m.body.to[0] === GIFT.email)?.body.subject).toMatch(/^Your Clokrix Pro for Mac key, given free of charge/);
      expect(await post('/activate', { key: mac, pc: pcId() })).toEqual({ status: 409, body: { error: 'other-product', product: 'mac' } });
      expect((await post('/activate', { key: mac, pc: pcId(), platform: 'mac' })).status).toBe(200);
    } finally {
      await restart();
    }
  });

  it('adds another device only after a sign-in with one set up, up to 5', async () => {
    await restart(KEY_ID, {}, open);
    try {
      const phone = await Device.make(-8, false);
      // Not without a sign-in: none, the passphrase, or another device's signature.
      expect((await post('/give/add/start', {})).status).toBe(403);
      expect((await post('/give/add/start', { passphrase: PASSPHRASE })).status).toBe(403);
      const forged = await signInBody(device);
      const cd = Buffer.from(forged.clientDataJSON, 'base64url');
      const ad = Buffer.from(forged.authenticatorData, 'base64url');
      forged.signature = b64u(await phone.sign(Buffer.concat([ad, sha(cd)])));
      expect((await post('/give/add/start', forged)).status).toBe(403);
      // Nor with a challenge not given for adding: setup's, a sign-in's, or one too old.
      const now = Math.floor(Date.now() / 1000);
      for (const ch of [challengeFor('create', now), challengeFor('get', now), challengeFor('add', now - 301)]) {
        expect((await post('/give/add/finish', await addBody(phone, ch))).status).toBe(400);
      }

      // After a sign-in: the start names the devices set up, so the browser offers another.
      const start = await post('/give/add/start', await signInBody(device));
      expect(start.status).toBe(200);
      expect(start.body.exclude).toEqual([device.id]);
      const body = await addBody(phone, start.body.challenge as string);
      expect(await post('/give/add/finish', body)).toEqual({ status: 200, body: { ok: true, devices: 2 } });
      expect((await post('/give/add/finish', body)).status).toBe(400);
      // Either device signs in now; the passphrase still sets up nothing.
      expect((await signIn(phone)).status).toBe(200);
      expect((await signIn(device)).status).toBe(200);
      expect((await setUp(await Device.make())).body).toEqual({ error: 'set-up' });
      // An added device adds too, up to 5 in all.
      for (let n = 3; n <= 5; n++) expect((await add(phone, await Device.make())).body).toEqual({ ok: true, devices: n });
      expect((await post('/give/add/start', await signInBody(device))).body).toEqual({ error: 'devices' });
    } finally {
      await restart();
    }
  });

  it('adds the other device itself, with the code a device set up shows, once', async () => {
    const pass = 'a passphrase for the code tests';
    await restart(KEY_ID, {}, { KEY_PAGE_PASSPHRASE: pass });
    try {
      const pc = await Device.make();
      expect((await setUp(pc, pass)).body).toEqual({ ok: true });
      // A sign-in's start gives a code: a short name for its challenge.
      const start = await post('/give/add/start', await signInBody(pc));
      const code = start.body.code as string;
      expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);
      // Not a code, or one not shown: refused.
      expect(await post('/give/add/code', {})).toEqual({ status: 400, body: { error: 'code' } });
      expect(await post('/give/add/code', { code: 'not a code' })).toEqual({ status: 400, body: { error: 'code' } });
      const unshown = (code[0] === '0' ? '1' : '0') + code.slice(1);
      expect(await post('/give/add/code', { code: unshown })).toEqual({ status: 403, body: { error: 'code' } });

      // On the phone, typed as people type it: the same ceremony as the PC's.
      const phone = await Device.make(-8, false);
      const got = await post('/give/add/code', { code: ` ${code.replace('-', '').toLowerCase()} ` });
      expect(got.status).toBe(200);
      expect(got.body.challenge).toBe(start.body.challenge);
      expect(got.body.rp).toEqual(start.body.rp);
      expect(got.body.exclude).toEqual([pc.id]);
      // Once: seen again, the code gives nothing.
      expect(await post('/give/add/code', { code })).toEqual({ status: 403, body: { error: 'code' } });
      const body = await addBody(phone, got.body.challenge as string);
      expect(await post('/give/add/finish', body)).toEqual({ status: 200, body: { ok: true, devices: 2 } });
      expect((await post('/give/add/finish', body)).status).toBe(400);
      expect((await signIn(phone)).status).toBe(200);

      // The PC's own button and the code share a challenge: one device each sign-in.
      const shared = await post('/give/add/start', await signInBody(pc));
      expect((await post('/give/add/finish', await addBody(await Device.make(), shared.body.challenge as string))).body).toEqual({ ok: true, devices: 3 });
      const late = await post('/give/add/code', { code: shared.body.code });
      expect(late.status).toBe(200);
      expect((await post('/give/add/finish', await addBody(await Device.make(), late.body.challenge as string))).status).toBe(400);

      // Up to 5 in all, by code too; a code shown before then gives nothing once 5 are set up.
      const codes: string[] = [];
      for (let i = 0; i < 3; i++) codes.push((await post('/give/add/start', await signInBody(phone))).body.code as string);
      for (const [i, c] of codes.slice(0, 2).entries()) {
        const o = await post('/give/add/code', { code: c });
        expect((await post('/give/add/finish', await addBody(await Device.make(), o.body.challenge as string))).body).toEqual({ ok: true, devices: 4 + i });
      }
      expect(await post('/give/add/code', { code: codes[2] })).toEqual({ status: 409, body: { error: 'devices' } });
    } finally {
      await restart();
    }
  });

  it('names a device by its system and browser, in fixed words only', () => {
    // User-Agents as browsers send them (constructed).
    const named: Array<[string, string]> = [
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0', 'Windows, Edge'],
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:145.0) Gecko/20100101 Firefox/145.0', 'Windows, Firefox'],
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 OPR/125.0.0.0', 'Windows, Opera'],
      ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36', 'Android, Chrome'],
      ['Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36', 'Android, Samsung Internet'],
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1', 'iPhone, Safari'],
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/142.0.0.0 Mobile/15E148 Safari/604.1', 'iPhone, Chrome'],
      ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15', 'Mac, Safari'],
      ['Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36', 'ChromeOS, Chrome'],
      ['Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0', 'Linux, Firefox'],
    ];
    for (const [ua, name] of named) expect(deviceName(ua)).toBe(name);
    // Nothing but the fixed words is kept.
    expect(deviceName('Windows <img src=x onerror=alert(1)>')).toBe('Windows');
    expect(deviceName('node')).toBeNull();
    expect(deviceName(undefined)).toBeNull();
    // Made on another device from the browser's window: that device, whatever the browser is.
    expect(deviceName(named[0]![0], 'cross-platform', ['hybrid', 'internal'])).toBe('A phone, by its QR code');
    expect(deviceName(named[0]![0], 'cross-platform', ['nfc', 'usb'])).toBe('A security key');
    expect(deviceName(named[0]![0], 'cross-platform')).toBeNull();
    expect(deviceName(named[0]![0], 'platform', ['hybrid'])).toBe('Windows, Edge');
  });

  it('lists the devices after a sign-in, by name, and removes one, never the last', async () => {
    const pass = 'a passphrase for the removing tests';
    await restart(KEY_ID, {}, { KEY_PAGE_PASSPHRASE: pass });
    const as = (ua: string) => ({ ...from(), 'User-Agent': ua });
    const EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0';
    const PHONE = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36';
    /** A sign-in by `d`, which is no longer offered, refused. */
    const refused = async (d: Device) => {
      const start = await post('/give/start', {});
      expect(start.body.ids).not.toContain(d.id);
      const cd = client('webauthn.get', start.body.challenge as string);
      const ad = authenticator(0x05, d.counts ? ++d.count : 0);
      const sig = await d.sign(Buffer.concat([ad, sha(cd)]));
      expect((await post('/give/devices', { id: d.id, authenticatorData: b64u(ad), clientDataJSON: b64u(cd), signature: b64u(sig) })).status).toBe(403);
    };
    try {
      // The PC with the passphrase, the phone with a code, and a security key from the PC.
      const pc = await Device.make();
      const start = await post('/give/setup/start', { passphrase: pass });
      expect((await post('/give/setup/finish', { passphrase: pass, ...(await addBody(pc, start.body.challenge as string)) }, as(EDGE))).body).toEqual({ ok: true });
      expect((await page()).page).toContain('<button id="list-open" class="quiet" type="button">Devices set up here</button>');
      const code = (await post('/give/add/start', await signInBody(pc))).body.code;
      const phone = await Device.make(-8, false);
      const o = await post('/give/add/code', { code });
      expect((await post('/give/add/finish', await addBody(phone, o.body.challenge as string), as(PHONE))).body).toEqual({ ok: true, devices: 2 });
      const usb = await Device.make();
      const fromPc = await post('/give/add/start', await signInBody(pc));
      const made = { ...(await addBody(usb, fromPc.body.challenge as string)), attachment: 'cross-platform', transports: ['nfc', 'usb'] };
      expect((await post('/give/add/finish', made, as(EDGE))).body).toEqual({ ok: true, devices: 3 });

      // Not without a sign-in; after one, each device by name, with when it was set up and used.
      expect((await post('/give/devices', {})).status).toBe(403);
      expect((await post('/give/devices', { passphrase: pass })).status).toBe(403);
      const seen = await post('/give/devices', await signInBody(phone));
      expect(seen.status).toBe(200);
      expect(seen.body.by).toBe(phone.id);
      const at = expect.any(Number);
      expect(seen.body.devices).toEqual([
        { id: pc.id, name: 'Windows, Edge', created: at, used: at, here: true },
        { id: phone.id, name: 'Android, Chrome', created: at, used: at, here: true },
        { id: usb.id, name: 'A security key', created: at, used: null, here: true },
      ]);

      // A device set up before names were kept is named at its next sign-in on it, not from
      // another device in the browser's window.
      const ledger = await server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
      await ledger.exec('UPDATE passkeys SET name = NULL WHERE id = ?', pc.id);
      const names = async () => ((await post('/give/devices', await signInBody(pc))).body.devices as Array<{ name: string | null }>).map((d) => d.name);
      expect((await post('/give/devices', { ...(await signInBody(pc)), attachment: 'cross-platform' }, as(PHONE))).status).toBe(200);
      expect(await names()).toEqual([null, 'Android, Chrome', 'A security key']);
      expect((await post('/give/devices', { ...(await signInBody(pc)), attachment: 'platform' }, as(EDGE))).status).toBe(200);
      expect(await names()).toEqual(['Windows, Edge', 'Android, Chrome', 'A security key']);
      // Kept once given: a sign-in from elsewhere does not rename it.
      expect((await post('/give/devices', await signInBody(pc), as(PHONE))).status).toBe(200);
      expect((await names())[0]).toBe('Windows, Edge');

      // Not without its pass: none, another device's name on it, a sign-in's challenge, one too
      // old, or one made under another passphrase.
      const removing = (id: string, x: Record<string, unknown> = {}) => post('/give/remove', { pass: seen.body.pass, by: phone.id, id, ...x });
      const now = Math.floor(Date.now() / 1000);
      expect((await post('/give/remove', { by: phone.id, id: usb.id })).status).toBe(403);
      expect((await removing(usb.id, { by: pc.id })).status).toBe(403);
      expect((await removing(usb.id, { pass: challengeFor('get', now, pass) })).status).toBe(403);
      expect((await removing(usb.id, { pass: challengeFor(`remove:${phone.id}`, now - 301, pass) })).status).toBe(403);
      expect((await removing(usb.id, { pass: challengeFor(`remove:${phone.id}`, now, PASSPHRASE) })).status).toBe(403);
      expect((await removing(usb.id, { pass: challengeFor(`remove:${phone.id}`, now, pass) })).status).toBe(200);
      expect((await post('/give/devices', await signInBody(pc))).body.devices).toHaveLength(2);
      await refused(usb);

      // The pass removes more than one; the device it names cannot remove the last.
      expect((await removing(usb.id)).body).toEqual({ ok: true, devices: [{ id: pc.id, name: 'Windows, Edge', created: at, used: at, here: true }, { id: phone.id, name: 'Android, Chrome', created: at, used: at, here: true }] });
      expect((await removing(pc.id)).status).toBe(200);
      await refused(pc);
      expect(await removing(phone.id)).toEqual({ status: 409, body: { error: 'last' } });
      expect((await signIn(phone)).status).toBe(200);
      // One left, the passphrase still sets up nothing.
      expect((await post('/give/setup/start', { passphrase: pass })).body).toEqual({ error: 'set-up' });

      // A device removes itself; its pass then removes nothing more.
      const laptop = await Device.make();
      expect((await add(phone, laptop)).body).toEqual({ ok: true, devices: 2 });
      const own = await post('/give/devices', await signInBody(laptop));
      const self = (id: string) => post('/give/remove', { pass: own.body.pass, by: laptop.id, id });
      expect((await self(laptop.id)).body).toEqual({ ok: true, devices: [{ id: phone.id, name: 'Android, Chrome', created: at, used: at, here: true }] });
      await refused(laptop);
      expect(await self(phone.id)).toEqual({ status: 403, body: { error: 'pass' } });
      expect((await signIn(phone)).status).toBe(200);
    } finally {
      await restart();
    }
  });

  // The owner's dashboard (2.6), signed in with these passkeys.
  const DASH = 'a passphrase for the dashboard tests';
  let owner: Device;
  /** The dashboard's data after a sign-in by `d`. */
  const signedInData = async (d: Device) => post('/dashboard/data', await signInBody(d));
  type Row = { lic: string; key: string; source: string; pc: string | null; about: Record<string, string> | null; buyer: Record<string, string | null> | null } & Record<string, unknown>;
  const rowOf = (body: Record<string, unknown>, key: string) => (body.keys as Row[]).find((k) => k.key === key)!;
  const passOf = (body: Record<string, unknown>) => ({ pass: body.pass, by: body.by, at: body.at });

  it('shows nothing before a sign-in, then every key with its buyer and its PC (2.6)', async () => {
    await restart(KEY_ID, {}, { KEY_PAGE_PASSPHRASE: DASH });
    try {
      const look = async () => (await fetch(`${base}/dashboard`, { headers: from() })).text();
      const none = await look();
      expect(none).toContain('No device is set up here yet');
      owner = await Device.make();
      const start = await post('/give/setup/start', { passphrase: DASH });
      expect((await post('/give/setup/finish', { passphrase: DASH, ...(await addBody(owner, start.body.challenge as string)) })).body).toEqual({ ok: true });
      const page = await look();
      expect(page).toContain('<form id="go"><button type="submit">Sign in</button></form>');
      expect(page).toContain('<meta name="robots" content="noindex">');
      // Nothing before the sign-in says what it shows.
      expect(page.slice(page.indexOf('<main'), page.indexOf('<div id="dash"'))).not.toMatch(/\bkeys?\b/i);
      const inline = [...page.matchAll(/<script nonce="[^"]+">([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
      expect(inline.length).toBe(1);
      for (const x of inline) expect(() => new Function(x)).not.toThrow();

      // Not without a sign-in, a pass, or with the passphrase.
      expect(await post('/dashboard/data', {})).toEqual({ status: 403, body: { error: 'passkey' } });
      expect(await post('/dashboard/data', { passphrase: DASH })).toEqual({ status: 403, body: { error: 'passkey' } });
      expect(await post('/dashboard/data', { pass: 'x', by: owner.id, at: 1 })).toEqual({ status: 403, body: { error: 'pass' } });

      // A key bought from the app, its name on the payment, and one bought on the website, its
      // name only on the order. (On Razorpay's Test keys, as these tests run: marked test.)
      const c = claimCode();
      const p1 = payment(await order(c, from(), 'Asha Rao'), { email: 'asha@example.test', contact: '+910000000001', notes: { name: 'Asha Rao' } });
      expect((await paid(p1)).status).toBe(200);
      const k1 = (await claim(c)).key!;
      const p2 = payment(await order(null, from(), 'Ravi K'), { amount: 1000000, currency: 'INR', email: 'ravi@example.test', notes: [] });
      const k2 = keyIn(await (await paid(p2)).text())!;
      // k1 on a PC, which says what it is; a control character and a long name cleaned, a field
      // it does not take dropped.
      const pc = pcId();
      const about = { name: 'DESK\u0001TOP-1', cpu: 'AMD Ryzen 7 7800X3D ' + 'x'.repeat(200), gpu: 'NVIDIA GeForce RTX 5060 Ti', windows: 'Windows 11 25H2', app: '2.6.0', serial: 'no' };
      expect((await post('/activate', { key: k1, pc, about })).status).toBe(200);

      const seen = await signedInData(owner);
      expect(seen.status).toBe(200);
      expect(seen.body).toMatchObject({ by: owner.id, razorpay: 'ok', live: false });
      const r1 = rowOf(seen.body, k1);
      expect(r1).toMatchObject({ source: 'test', amount: 10000, currency: 'USD', pc: pc.slice(0, 8).toUpperCase(), revokedBy: null });
      expect(r1.buyer).toEqual({ name: 'Asha Rao', email: 'asha@example.test', phone: '+910000000001' });
      expect(r1.about).toEqual({ name: 'DESK TOP-1', cpu: ('AMD Ryzen 7 7800X3D ' + 'x'.repeat(200)).slice(0, 100), gpu: 'NVIDIA GeForce RTX 5060 Ti', windows: 'Windows 11 25H2', app: '2.6.0' });
      expect(r1.checked).toEqual(expect.any(Number));
      const r2 = rowOf(seen.body, k2);
      expect(r2).toMatchObject({ source: 'test', amount: 1000000, currency: 'INR', pc: null, activated: null });
      expect(r2.buyer).toEqual({ name: 'Ravi K', email: 'ravi@example.test', phone: null });
      // The PC by a short code only: never its hash.
      expect(JSON.stringify(seen.body)).not.toContain(pc);
      expect(listed.some((u) => u.startsWith('/v1/payments?'))).toBe(true);

      // Another PC's word is not kept: only the PC the key is on says what it is.
      expect((await post('/check', { key: k1, pc: pcId(), about: { name: 'NOT-THIS-ONE' } })).body).toEqual({ ok: false, reason: 'moved' });
      expect((await post('/check', { key: k1, pc })).body).toEqual({ ok: true });
      const again = await post('/dashboard/data', passOf(seen.body));
      expect(again.status).toBe(200);
      expect(rowOf(again.body, k1).about!.name).toBe('DESK TOP-1');
      // A PC the key moves to starts with what it says, or nothing.
      const next = pcId();
      expect((await post('/activate', { key: k1, pc: next, move: true })).status).toBe(200);
      expect(rowOf((await post('/dashboard/data', passOf(again.body))).body, k1).about).toBeNull();
      expect((await post('/activate', { key: k1, pc: next, about: { name: 'LAPTOP' } })).status).toBe(200);
      expect(rowOf((await post('/dashboard/data', passOf(again.body))).body, k1).about).toEqual({ name: 'LAPTOP' });

      // No key given without a GSTIN: each comes with a bill (below).
      expect(await post('/dashboard/give', { ...(await signInBody(owner)), ...GIFT })).toEqual({ status: 503, body: { error: 'no-gstin' } });
    } finally {
      await restart();
    }
  });

  it('cancels, restores, frees and names a key, with a pass that runs out (2.6)', async () => {
    await restart(KEY_ID, {}, { KEY_PAGE_PASSPHRASE: DASH });
    try {
      const key = await bought();
      const pc = pcId();
      expect((await post('/activate', { key, pc })).status).toBe(200);
      const seen = await signedInData(owner);
      let pass = passOf(seen.body);
      const lic = rowOf(seen.body, key).lic;
      const act = async (what: string, x: Record<string, unknown> = {}) => {
        const r = await post(`/dashboard/${what}`, { ...pass, lic, ...x });
        if (r.body.pass) pass = passOf(r.body);
        return r;
      };

      // Cancelled: the PC hears it from the owner, and it turns on nowhere.
      const cancelled = await act('cancel');
      expect(cancelled.status).toBe(200);
      expect(cancelled.body.row).toMatchObject({ lic, revokedBy: 'owner', revoked: expect.any(Number) });
      expect((await post('/check', { key, pc })).body).toEqual({ ok: false, reason: 'revoked', by: 'owner' });
      expect(await post('/activate', { key, pc: pcId() })).toEqual({ status: 403, body: { error: 'revoked', by: 'owner' } });
      expect((await act('cancel')).body).toMatchObject({ error: 'state', row: { revokedBy: 'owner' } });
      // Restored: Pro again.
      expect((await act('restore')).body.row).toMatchObject({ revoked: null, revokedBy: null });
      expect((await post('/check', { key, pc })).body).toEqual({ ok: true });
      expect((await act('restore')).status).toBe(409);

      // A refund after a cancel keeps it off for good.
      expect((await act('cancel')).status).toBe(200);
      const p = [...payments.values()].find((x) => x.order_id && rowOf(seen.body, key).payment === x.id)!;
      expect((await webhook({ event: 'refund.processed', payload: { refund: { entity: { payment_id: p.id } } } })).status).toBe(200);
      const data = await post('/dashboard/data', pass);
      pass = passOf(data.body);
      expect(rowOf(data.body, key).revokedBy).toBe('refund');
      expect((await act('restore')).status).toBe(409);
      expect((await post('/check', { key, pc })).body).toEqual({ ok: false, reason: 'revoked' });

      // Freed from its PC: that PC hears it was released, and any PC takes it.
      const other = await bought();
      const otherPc = pcId();
      expect((await post('/activate', { key: other, pc: otherPc, about: { name: 'OLD-PC' } })).status).toBe(200);
      const otherLic = rowOf((await post('/dashboard/data', pass)).body, other).lic;
      const freed = await act('free', { lic: otherLic });
      expect(freed.body.row).toMatchObject({ pc: null, about: null });
      expect((await post('/check', { key: other, pc: otherPc })).body).toEqual({ ok: false, reason: 'released' });
      expect((await act('free', { lic: otherLic })).status).toBe(409);
      expect((await post('/activate', { key: other, pc: pcId() })).status).toBe(200);

      // Named, cleaned, and cleared.
      expect((await act('label', { lic: otherLic, label: '  For\u0000 Meera ' })).body.row).toMatchObject({ label: 'For Meera' });
      expect((await act('label', { lic: otherLic, label: '' })).body.row).toMatchObject({ label: null });
      expect((await act('label', { lic: 'ffffffffffffffff' })).status).toBe(404);
      expect((await act('label', { lic: 'not a licence' })).status).toBe(400);

      // The pass: as the checkout makes one, it works; too old, under another kind or passphrase,
      // or past 30 minutes after the sign-in, it does not.
      const now = Math.floor(Date.now() / 1000);
      const withPass = (pass: string, by: string, at: number) => post('/dashboard/data', { pass, by, at });
      expect((await withPass(challengeFor(`dash:${owner.id}:${now - 60}`, now, DASH), owner.id, now - 60)).status).toBe(200);
      expect((await withPass(challengeFor(`dash:${owner.id}:${now - 60}`, now - 301, DASH), owner.id, now - 60)).status).toBe(403);
      expect((await withPass(challengeFor(`dash:${owner.id}:${now - 1801}`, now, DASH), owner.id, now - 1801)).status).toBe(403);
      expect((await withPass(challengeFor(`dash:${owner.id}:${now - 60}`, now, DASH), owner.id, now - 61)).status).toBe(403);
      expect((await withPass(challengeFor(`remove:${owner.id}`, now, DASH), owner.id, now - 60)).status).toBe(403);
      expect((await withPass(challengeFor(`dash:${owner.id}:${now - 60}`, now, PASSPHRASE), owner.id, now - 60)).status).toBe(403);
      expect((await post('/dashboard/cancel', { lic })).status).toBe(403);

      // A device removed on the key page: its pass is good no more.
      const phone = await Device.make();
      expect((await add(owner, phone)).body).toEqual({ ok: true, devices: 2 });
      const phones = passOf((await signedInData(phone)).body);
      expect((await post('/dashboard/data', phones)).status).toBe(200);
      const list = await post('/give/devices', await signInBody(owner));
      expect((await post('/give/remove', { pass: list.body.pass, by: owner.id, id: phone.id })).status).toBe(200);
      expect(await post('/dashboard/data', phones)).toEqual({ status: 403, body: { error: 'pass' } });
      expect((await post('/dashboard/data', pass)).status).toBe(200);
    } finally {
      await restart();
    }
  });

  it('still shows the keys without Razorpay, and reads its lists past 100 (2.6)', async () => {
    await restart(KEY_ID, {}, { KEY_PAGE_PASSPHRASE: DASH });
    try {
      const key = await bought();
      // 150 newer payments for something else: the key's is past the first page.
      for (let i = 0; i < 150; i++) payment(`order_other${i}`, { id: `pay_other${i}`, email: `other${i}@example.test` });
      listed.length = 0;
      const seen = await signedInData(owner);
      expect(seen.body.razorpay).toBe('ok');
      expect(rowOf(seen.body, key).buyer).toMatchObject({ name: BUYER });
      expect(listed.some((u) => u.includes('skip=100'))).toBe(true);

      listsDown = true;
      const down = await post('/dashboard/data', passOf(seen.body));
      expect(down.status).toBe(200);
      expect(down.body.razorpay).toBe('failed');
      expect(rowOf(down.body, key)).toMatchObject({ key, buyer: null, source: 'test' });
      listsDown = false;

      // On Live keys: a key bought now is bought, the one from before a test key.
      await restart(LIVE_KEY_ID, {}, { KEY_PAGE_PASSPHRASE: DASH });
      const real = await bought();
      const now = await signedInData(owner);
      expect(now.body.live).toBe(true);
      expect(rowOf(now.body, real)).toMatchObject({ source: 'bought', amount: 10000, currency: 'USD', buyer: { name: BUYER, email: null, phone: null } });
      expect(rowOf(now.body, key).source).toBe('test');
      // A price not kept yet (a key bought before prices were kept) is kept from Razorpay's list.
      const ledger = await server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
      await ledger.exec('UPDATE licences SET amount = NULL, currency = NULL WHERE key = ?', key);
      expect(rowOf((await post('/dashboard/data', passOf(now.body))).body, key)).toMatchObject({ amount: 10000, currency: 'USD' });
      expect(await ledger.exec('SELECT amount FROM licences WHERE key = ?', key)).toEqual([{ amount: 10000 }]);
    } finally {
      listsDown = false;
      for (let i = 0; i < 150; i++) payments.delete(`pay_other${i}`);
      await restart();
    }
  });

  it('shows each sold key\'s invoice, gives its PDF, and emails it again when the first try failed', async () => {
    await restart(LIVE_KEY_ID, mailVars(), { KEY_PAGE_PASSPHRASE: DASH, ...MAIL_KEY });
    try {
      // Resend down when it is bought: the try fails, and is kept.
      mailDown = true;
      const tries = mailTries;
      const bill = { cur: 'INR', email: 'meera@example.test', country: 'IN', state: '33', address: '4 Example Street\nChennai' };
      const p = payment(await order(null, from(), 'Meera Iyer', bill), { amount: 1000000, currency: 'INR' });
      const key = keyIn(await (await paid(p)).text())!;
      await until(() => mailTries > tries);
      mailDown = false;
      let seen = await signedInData(owner);
      await until(async () => {
        if ((rowOf(seen.body, key).invoice as { tries: number }).tries > 0) return true;
        seen = await post('/dashboard/data', passOf(seen.body));
        return false;
      });
      const row = rowOf(seen.body, key);
      expect(row.invoice).toMatchObject({
        mailed: null,
        tries: 1,
        bill: { name: 'Meera Iyer', email: 'meera@example.test', country: 'IN', state: '33', address: '4 Example Street\nChennai' },
        currency: 'INR',
        total: 1000000,
        taxable: 847458,
        cgst: 0,
        sgst: 0,
        igst: 152542,
        placeOfSupply: '33',
        treatment: 'inter',
      });
      const number = (row.invoice as { number: string }).number;

      const pdf = await post('/dashboard/invoice', { ...passOf(seen.body), lic: row.lic });
      expect(pdf.status).toBe(200);
      expect(pdf.body.name).toBe(`${number.replace(/\//g, '-')}.pdf`);
      expect(Buffer.from(pdf.body.pdf as string, 'base64').toString('latin1')).toContain(`(${number}) Tj`);

      const before = mails.length;
      const again = await post('/dashboard/mail', { ...passOf(pdf.body), lic: row.lic });
      expect(again.status).toBe(200);
      expect((again.body.row as Row).invoice).toMatchObject({ number, tries: 1 });
      expect(((again.body.row as Row).invoice as { mailed: number }).mailed).toBeGreaterThan(0);
      const mail = await mailTo('meera@example.test', before);
      expect(mail.idem).toMatch(new RegExp(`^invoice/${number}/again/\\d+$`));
      expect(mail.body.text).toContain(`Your key: ${key}`);

      // Refunded: its credit note, shown, as a PDF, and emailed again.
      await webhook({ event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_dash', payment_id: p.id, amount: 1000000 } } } });
      await until(async () => {
        const r = rowOf((await post('/dashboard/data', passOf(again.body))).body, key);
        return (r.credits as unknown[]).length === 1;
      });
      const after = await post('/dashboard/data', passOf(again.body));
      const credits = rowOf(after.body, key).credits as Array<{ number: string; total: number; igst: number }>;
      expect(credits[0]).toMatchObject({ total: 1000000, igst: 152542, cgst: 0, sgst: 0, taxable: 847458 });
      const cpdf = await post('/dashboard/invoice', { ...passOf(after.body), lic: row.lic, credit: true });
      expect(cpdf.body.name).toBe(`${credits[0]!.number.replace(/\//g, '-')}.pdf`);
      expect(Buffer.from(cpdf.body.pdf as string, 'base64').toString('latin1')).toContain('(CREDIT NOTE) Tj');
      const cBefore = mails.length;
      const cAgain = await post('/dashboard/mail', { ...passOf(cpdf.body), lic: row.lic, credit: true });
      expect(cAgain.status).toBe(200);
      const cMails = mails.slice(cBefore).filter((m) => m.idem.startsWith(`credit/${credits[0]!.number}/again/`));
      expect(cMails.length).toBe(1);

      // A key sold before invoices (its order has no billing details): Make invoice, for the buyer
      // the owner names, in what it was paid (dollars, from India), saying when that was.
      const old = payment(await order(null, from(), 'Kiran Rao'), {});
      const storage = await server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
      await storage.exec('UPDATE orders SET bill = NULL WHERE id = ?', old.order_id);
      const oldKey = keyIn(await (await paid(old)).text())!;
      await storage.exec('UPDATE licences SET issued = issued - 30 * 86400 WHERE key = ?', oldKey);
      let d = await post('/dashboard/data', passOf(cAgain.body));
      const oldRow = rowOf(d.body, oldKey);
      expect(oldRow.invoice).toBeNull();
      const make = (extra: Record<string, unknown>) => post('/dashboard/invoice/make', { ...passOf(d.body), lic: oldRow.lic, ...extra });
      const kiran = { name: 'Kiran Rao', email: 'kiran@example.test', country: 'IN', state: '27' };
      d = await make({ ...kiran, gstin: '27AAHCJ6800H1ZX' });
      expect(d.status).toBe(400);
      expect(d.body.error).toBe('bill-gstin');
      d = await make({ ...kiran, country: 'US' });
      expect(d.body.error).toBe('bill-address');
      const mBefore = mails.length;
      d = await make(kiran);
      expect(d.status).toBe(200);
      expect((d.body.row as Row).invoice).toMatchObject({ currency: 'USD', total: 10000, taxable: 8475, igst: 1525, placeOfSupply: '27', treatment: 'inter' });
      const late = await mailTo('kiran@example.test', mBefore);
      expect(late.body.text).toContain(`Your key: ${oldKey}`);
      const latePdf = Buffer.from(late.body.attachments[0]!.content, 'base64').toString('latin1');
      expect(latePdf).toContain('(Paid on) Tj');
      d = await make(kiran);
      expect(d.status).toBe(409);
      expect(d.body.error).toBe('invoiced');
      const ownerPass = passOf(d.body);

      // Not without a pass, nor for a key with no invoice.
      expect((await post('/dashboard/invoice', { pass: 'x', by: owner.id, at: 1, lic: row.lic })).status).toBe(403);
      const plain = (seen.body.keys as Row[]).find((k) => !k.invoice)!;
      const none = await post('/dashboard/invoice', { ...ownerPass, lic: plain.lic });
      expect(none.status).toBe(404);
      expect(none.body.error).toBe('no-invoice');
      const noCredit = await post('/dashboard/invoice', { ...passOf(none.body), lic: plain.lic, credit: true });
      expect(noCredit.body.error).toBe('no-credit');

      // This month's GST figures for the accountant (returns.ts has them in full), and its CSV.
      expect((await post('/dashboard/gst', { ...passOf(noCredit.body), month: '2026-13' })).status).toBe(400);
      expect((await post('/dashboard/gst', { pass: 'x', by: owner.id, at: 1 })).status).toBe(403);
      const gst = await post('/dashboard/gst', passOf(noCredit.body));
      expect(gst.status).toBe(200);
      const month = gst.body.month as string;
      expect(gst.body.months).toContain(month);
      const ret = gst.body.returns as { totals: Array<{ invoices: number; credits: number }>; docs: Array<{ kind: string; from: string }> };
      expect(ret.totals.reduce((a, t) => a + t.invoices, 0)).toBeGreaterThan(1);
      expect(ret.totals.reduce((a, t) => a + t.credits, 0)).toBeGreaterThan(0);
      // Sales' series among 13's (a key given's GIV bills are their own).
      expect(ret.docs.some((x) => x.kind === 'Invoices for outward supply' && x.from.startsWith('CLX/'))).toBe(true);
      expect(gst.body.csv as string).toContain('GSTIN 23AAHCJ6800H1ZS"');
      expect(gst.body.csv as string).toContain('"GSTR-3B, 3.1(a)');
      const lastMonth = await post('/dashboard/gst', { ...passOf(gst.body), month: '2020-01' });
      expect((lastMonth.body.returns as { totals: unknown[] }).totals).toEqual([]);

      // Without Resend's key, it says so.
      await restart(LIVE_KEY_ID, mailVars(), { KEY_PAGE_PASSPHRASE: DASH });
      const off = await post('/dashboard/mail', { ...passOf(lastMonth.body), lic: row.lic });
      expect(off.status).toBe(503);
      expect(off.body.error).toBe('no-mail');
    } finally {
      mailDown = false;
      await restart();
    }
  });

  it('gives a key only with every billing detail, with a bill for ₹0 in its own series, emailed; removes it once cancelled', async () => {
    await restart(LIVE_KEY_ID, mailVars(), { KEY_PAGE_PASSPHRASE: DASH, ...MAIL_KEY });
    const textOf = (m: Mail) =>
      [...Buffer.from(m.body.attachments[0]!.content, 'base64').toString('latin1').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((x) => x[1]!.replace(/\\(.)/g, '$1'));
    type Returns = { free: number; docs: Array<{ kind: string; from: string; to: string; count: number }> } & Record<string, unknown>;
    const figures = (r: Returns) => {
      const { docs: _docs, free: _free, ...rest } = r;
      return rest;
    };
    try {
      // Every detail a purchase asks for, checked before the sign-in is spent.
      for (const [miss, error] of [
        ['name', 'bill-name'],
        ['email', 'bill-email'],
        ['country', 'bill-country'],
        ['state', 'bill-state'],
      ] as const) {
        const rest: Record<string, string> = { ...GIFT };
        delete rest[miss];
        expect(await post('/dashboard/give', { check: true, ...rest }), miss).toEqual({ status: 400, body: { error } });
      }
      // Abroad, the address; with a GSTIN, the business's name and address.
      expect((await post('/dashboard/give', { check: true, name: 'Lee Tan', email: 'lee@example.test', country: 'SG' })).body).toEqual({ error: 'bill-address' });
      expect((await post('/dashboard/give', { check: true, ...GIFT, gstin: '29AAHCJ6800H1ZG' })).body).toEqual({ error: 'bill-business' });
      expect(await post('/dashboard/give', { check: true, ...GIFT })).toEqual({ status: 200, body: { ok: true } });
      // Details alone give nothing: a sign-in too.
      expect((await post('/dashboard/give', GIFT)).status).toBe(403);

      let seen = await signedInData(owner);
      const month = (await post('/dashboard/gst', passOf(seen.body))).body;
      const before = mails.length;
      const given = await post('/dashboard/give', { ...(await signInBody(owner)), ...GIFT });
      expect(given.status).toBe(200);
      const key = given.body.key as string;
      const row = given.body.row as Row;
      expect(row).toMatchObject({ key, source: 'given', label: 'Kavya Rao', payment: null });
      const iv = row.invoice as { number: string };
      expect(iv.number).toMatch(new RegExp(`^GIV/${financialYear(Math.floor(Date.now() / 1000)).slice(2)}/\\d{5}$`));
      expect(row.invoice).toMatchObject({ free: true, total: 0, currency: 'INR', taxable: 0, cgst: 0, sgst: 0, igst: 0, bill: GIFT, placeOfSupply: '29' });

      // Emailed to them with the key, a copy to the seller, as an invoice is.
      await until(() => mails.slice(before).some((m) => m.body.to[0] === GIFT.email));
      const mail = mails.slice(before).find((m) => m.body.to[0] === GIFT.email)!;
      expect(mail.idem).toBe(`invoice/${iv.number}`);
      expect(mail.body).toMatchObject({ bcc: ['help@example.test'], subject: `Your Clokrix Pro key, given free of charge: bill ${iv.number}` });
      expect(mail.body.text).toContain(`Your key: ${key}`);
      expect(mail.body.text).toContain('You have been given Clokrix Pro, free of charge: nothing was charged, and nothing is due.');
      expect(mail.body.text).not.toContain('refund');
      expect(mail.body.attachments[0]!.filename).toBe(`${iv.number.replace(/\//g, '-')}.pdf`);
      const text = textOf(mail);
      expect(text).toEqual(
        expect.arrayContaining(['BILL: FREE OF CHARGE', 'GIVEN TO', 'Kavya Rao', 'Bill no.', iv.number, '998313', 'Total (INR)', 'Amount in words: Indian Rupees Zero Only']),
      );
      const all = text.join(' ');
      expect(all).toContain('CLOKRIX PRO GIVEN FREE OF CHARGE');
      expect(all).toContain('Given free of charge on');
      expect(all).toContain('IGST @ 18% 0.00');
      expect(all).not.toContain('Razorpay');
      expect(all).not.toContain('TAX INVOICE');

      // GST for a month: in 13, as its own series, and in no figure.
      const after = (await post('/dashboard/gst', { ...passOf(given.body), month: month.month })).body;
      const r = after.returns as Returns;
      expect(r.free).toBe((month.returns as Returns).free + 1);
      expect(r.docs).toContainEqual(expect.objectContaining({ kind: 'Invoices for outward supply', to: iv.number }));
      expect(figures(r)).toEqual(figures(month.returns as Returns));
      expect(after.csv as string).toContain('GIV: bills for keys given free of charge, each priced INR 0 with no tax.');

      // Removed only once cancelled, and only a given key; its bill kept.
      let d = await post('/dashboard/remove', { ...passOf(after), lic: row.lic });
      expect([d.status, d.body.error]).toEqual([409, 'state']);
      d = await post('/dashboard/cancel', { ...passOf(d.body), lic: row.lic });
      expect(d.status).toBe(200);
      d = await post('/dashboard/remove', { ...passOf(d.body), lic: row.lic });
      expect([d.status, d.body.removed]).toEqual([200, row.lic]);
      seen = await post('/dashboard/data', passOf(d.body));
      expect((seen.body.keys as Row[]).some((k) => k.key === key)).toBe(false);
      // The app hears that it was cancelled, asked after or typed in.
      expect(await post('/check', { key, pc: pcId() })).toEqual({ status: 200, body: { ok: false, reason: 'revoked', by: 'owner' } });
      expect(await post('/activate', { key, pc: pcId() })).toEqual({ status: 403, body: { error: 'revoked', by: 'owner' } });
      const still = await post('/dashboard/gst', { ...passOf(seen.body), month: month.month });
      expect((still.body.returns as Returns).docs).toContainEqual(expect.objectContaining({ to: iv.number }));
      // A bought key, cancelled, stays.
      const p = payment(await order(null, from(), 'Ravi Rao', { cur: 'INR', email: 'ravi.b@example.test', country: 'IN', state: '27' }), { amount: 1000000, currency: 'INR' });
      const bought = keyIn(await (await paid(p)).text())!;
      seen = await post('/dashboard/data', passOf(still.body));
      const lic = rowOf(seen.body, bought).lic;
      d = await post('/dashboard/cancel', { ...passOf(seen.body), lic });
      d = await post('/dashboard/remove', { ...passOf(d.body), lic });
      expect([d.status, d.body.error]).toEqual([409, 'state']);
    } finally {
      await restart();
    }
  });

  it('keeps a register of complaints: each a ticket, its acknowledgement with the copy, and when it is due', async () => {
    await restart(LIVE_KEY_ID, mailVars(), { KEY_PAGE_PASSPHRASE: DASH, ...MAIL_KEY });
    type C = Record<string, unknown>;
    const list = (body: Record<string, unknown>) => body.complaints as C[];
    try {
      let seen = await signedInData(owner);
      expect(list(seen.body)).toEqual([]);
      // A field to fix: said, with the next pass. No pass: nothing.
      const bad = await post('/dashboard/complaint', { ...passOf(seen.body), name: 'Asha Verma', email: 'not an email', text: 'x' });
      expect([bad.status, bad.body.error]).toEqual([400, 'complaint-email']);
      expect((await post('/dashboard/complaint', { name: 'A', email: 'a@example.test', text: 'x' })).status).toBe(403);

      // Recorded, and acknowledged at once: the number, and the complaint as recorded.
      const before = mails.length;
      const received = Math.floor(Date.now() / 1000) - 3 * 3600;
      const text = 'Pro turned off after a week.\n\nThe key says it is in use.';
      const made = await post('/dashboard/complaint', {
        ...passOf(bad.body),
        name: 'Asha Verma',
        email: 'asha.c@example.test',
        about: 'CLX/26-27/00001',
        text,
        received,
        ack: true,
      });
      expect(made.status).toBe(200);
      const first = made.body.number as string;
      expect(first).toBe(`GRV/${financialYear(Math.floor(Date.now() / 1000)).slice(2)}/00001`);
      expect(made.body.mailed).toBe('sent');
      const ack = mails.slice(before).find((m) => m.body.to[0] === 'asha.c@example.test')!;
      expect(ack.idem).toBe(`complaint/${first}/ack`);
      expect(ack.body).toMatchObject({ bcc: ['help@example.test'], reply_to: 'help@example.test', subject: `Your complaint: ticket ${first}` });
      expect(ack.body.text).toContain(`recorded it as ticket ${first}`);
      expect(ack.body.text).toContain(`About: CLX/26-27/00001\n\n${text}`);
      expect(ack.body.text).toContain('Grievance Officer: A. Tester, Director');
      expect(ack.body.attachments).toBeUndefined();
      const [one] = list(made.body);
      expect(one).toMatchObject({ number: first, name: 'Asha Verma', email: 'asha.c@example.test', text, received, ackedBy: 'email', resolved: null });
      expect(one!.ackBy).toBe(received + 48 * 3600);
      expect(one!.resolveBy as number).toBeGreaterThan(received + 27 * 86400);
      const ackedAt = one!.acked as number;
      expect(ackedAt).toBeGreaterThanOrEqual(received);

      // A second, the next number, shown first; acknowledged by the owner's own reply.
      const second = await post('/dashboard/complaint', { ...passOf(made.body), name: 'Ravi Rao', email: 'ravi@example.test', text: 'No key came.' });
      expect(second.body.number).toBe(first.replace(/00001$/, '00002'));
      expect(second.body.mailed).toBeNull();
      expect(list(second.body).map((c) => c.number)).toEqual([second.body.number, first]);
      expect(list(second.body)[0]).toMatchObject({ acked: null, about: null });
      const hand = await post('/dashboard/complaint/hand', { ...passOf(second.body), number: second.body.number });
      expect(hand.status).toBe(200);
      expect(list(hand.body)[0]).toMatchObject({ ackedBy: 'hand' });

      // Emailed again when asked: a new email; the first acknowledgement stays the one kept.
      const sent = mails.length;
      const again = await post('/dashboard/complaint/ack', { ...passOf(hand.body), number: first });
      expect(again.status).toBe(200);
      await until(() => mails.length > sent);
      expect(mails[mails.length - 1]!.idem.startsWith(`complaint/${first}/again/`)).toBe(true);
      expect(list(again.body)[1]).toMatchObject({ acked: ackedAt, ackedBy: 'email' });

      // Resolved, saying how; not twice; open again.
      const noHow = await post('/dashboard/complaint/resolve', { ...passOf(again.body), number: first, resolution: ' \n ' });
      expect([noHow.status, noHow.body.error]).toEqual([400, 'complaint-resolution']);
      const res = await post('/dashboard/complaint/resolve', { ...passOf(noHow.body), number: first, resolution: 'Freed the key from the old PC.' });
      expect(res.status).toBe(200);
      expect(list(res.body)[1]).toMatchObject({ resolution: 'Freed the key from the old PC.' });
      expect(list(res.body)[1]!.resolved).toEqual(expect.any(Number));
      const twice = await post('/dashboard/complaint/resolve', { ...passOf(res.body), number: first, resolution: 'Again.' });
      expect([twice.status, twice.body.error]).toEqual([409, 'state']);
      const reopened = await post('/dashboard/complaint/reopen', { ...passOf(twice.body), number: first });
      expect(list(reopened.body)[1]).toMatchObject({ resolved: null, resolution: null });
      const unknown = await post('/dashboard/complaint/ack', { ...passOf(reopened.body), number: 'GRV/26-27/09999' });
      expect([unknown.status, unknown.body.error]).toEqual([404, 'no-complaint']);
      // The register comes with the dashboard's data.
      seen = await post('/dashboard/data', passOf(unknown.body));
      expect(list(seen.body).length).toBe(2);

      // Without Resend's key: recorded all the same, and asking to email it says so.
      await restart(LIVE_KEY_ID, mailVars(), { KEY_PAGE_PASSPHRASE: DASH });
      seen = await signedInData(owner);
      const third = await post('/dashboard/complaint', { ...passOf(seen.body), name: 'Meera', email: 'meera.c@example.test', text: 'x', ack: true });
      expect([third.status, third.body.mailed]).toEqual([200, 'no-mail']);
      const off = await post('/dashboard/complaint/ack', { ...passOf(third.body), number: third.body.number });
      expect([off.status, off.body.error]).toEqual([503, 'no-mail']);
      expect(list(off.body)[0]).toMatchObject({ acked: null });

      // Three years after it was resolved, a complaint is deleted.
      const done = await post('/dashboard/complaint/resolve', { ...passOf(off.body), number: first, resolution: 'Freed the key.' });
      expect(done.status).toBe(200);
      const storage = await server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
      await storage.exec('UPDATE complaints SET resolved = resolved - ? WHERE number = ?', KEEP_DAYS * 86400 + 60, first);
      seen = await post('/dashboard/data', passOf(done.body));
      expect(list(seen.body).map((c) => c.number)).toEqual([third.body.number, second.body.number]);
    } finally {
      await restart();
    }
  });

  it('lists the withdrawals sent on the website: what to refund and by when, until each is refunded or closed', async () => {
    await restart(LIVE_KEY_ID, mailVars(), { KEY_PAGE_PASSPHRASE: DASH, ...MAIL_KEY });
    type W = Record<string, unknown> & { bought: Record<string, unknown> | null };
    const list = (body: Record<string, unknown>) => body.withdrawals as W[];
    const withdraw = async (body: Record<string, string>) => {
      const res = await fetch(`${base}/withdraw`, { method: 'POST', headers: from(), body: new URLSearchParams(body) });
      return /WDR\/\d\d-\d\d\/\d{5}/.exec(await res.text())![0];
    };
    try {
      let seen = await signedInData(owner);
      expect(list(seen.body)).toEqual([]);
      const p = payment(await order(null, from(), 'Lena Vogt', { ...BILL, country: 'DE', email: 'lena.dash@example.test' }));
      const key = keyIn(await (await paid(p)).text())!;
      const before = mails.length;
      const one = await withdraw({ name: 'Lena Vogt', purchase: p.id, email: 'lena.dash@example.test' });
      const two = await withdraw({ name: 'Max', purchase: 'pay_NotOneOfOurs01', email: 'max.dash@example.test' });
      await mailTo('max.dash@example.test', before);
      expect(one).toBe(`WDR/${financialYear(Math.floor(Date.now() / 1000)).slice(2)}/00001`);
      expect(two).toBe(one.replace(/1$/, '2'));

      // The newest first, each with how it stands and when it is to be refunded by.
      seen = await post('/dashboard/data', passOf(seen.body));
      expect(list(seen.body).map((w) => [w.number, w.standing, w.settled])).toEqual([[two, 'unknown', false], [one, 'refund', false]]);
      const [max, lena] = list(seen.body);
      expect(max!.bought).toBeNull();
      expect(lena).toMatchObject({ name: 'Lena Vogt', email: 'lena.dash@example.test', purchase: p.id, closed: null });
      expect(lena!.bought).toMatchObject({ payment: p.id, amount: 10000, currency: 'USD', days: 14, known: true, billed: 'lena.dash@example.test', refunded: null, plan: null });
      expect(lena!.refundBy).toBe((lena!.at as number) + 14 * 86400);
      expect(lena!.mailed).toEqual(expect.any(Number));

      // Its confirmation emailed again, when asked: a new email.
      const sent = mails.length;
      const again = await post('/dashboard/withdrawal/mail', { ...passOf(seen.body), number: one });
      expect(again.status).toBe(200);
      expect(mails.slice(sent).map((m) => [m.body.to[0], m.body.subject])).toEqual([['lena.dash@example.test', `Your withdrawal: ${one}`]]);
      expect(mails.at(-1)!.idem.startsWith(`withdrawal/${one}/again/`)).toBe(true);

      // Closed, saying why; not twice; open again. None of it without a pass, or for one not here.
      const none = await post('/dashboard/withdrawal/close', { ...passOf(again.body), number: two, closing: ' ' });
      expect([none.status, none.body.error]).toEqual([400, 'withdrawal-closing']);
      const closed = await post('/dashboard/withdrawal/close', { ...passOf(none.body), number: two, closing: 'Not a purchase of ours: told them.' });
      expect(list(closed.body)[0]).toMatchObject({ number: two, settled: true, closing: 'Not a purchase of ours: told them.' });
      const twice = await post('/dashboard/withdrawal/close', { ...passOf(closed.body), number: two, closing: 'Again.' });
      expect([twice.status, twice.body.error]).toEqual([409, 'state']);
      const reopened = await post('/dashboard/withdrawal/reopen', { ...passOf(twice.body), number: two });
      expect(list(reopened.body)[0]).toMatchObject({ settled: false, closed: null, closing: null });
      const gone = await post('/dashboard/withdrawal/mail', { ...passOf(reopened.body), number: 'WDR/26-27/09999' });
      expect([gone.status, gone.body.error]).toEqual([404, 'no-withdrawal']);
      expect((await post('/dashboard/withdrawal/close', { number: two, closing: 'x' })).status).toBe(403);
      expect((await post('/dashboard/withdrawal/close', { ...passOf(gone.body), number: 'GRV/26-27/00001', closing: 'x' })).status).toBe(400);

      // Refunded in Razorpay: it says so by itself, and the key is off.
      await webhook({ event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_withdrawn', payment_id: p.id, amount: p.amount } } } });
      seen = await post('/dashboard/data', passOf(gone.body));
      expect(list(seen.body)[1]).toMatchObject({ number: one, standing: 'refunded', settled: true });
      expect((await post('/activate', { key, pc: pcId() })).status).toBe(403);

      // Three years after it was refunded, it is deleted; one still open is not.
      const storage = await server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
      await storage.exec('UPDATE licences SET revoked = revoked - ? WHERE payment = ?', KEEP_DAYS * 86400 + 60, p.id);
      seen = await post('/dashboard/data', passOf(seen.body));
      expect(list(seen.body).map((w) => w.number)).toEqual([two]);
      await storage.exec('DELETE FROM withdrawals');
    } finally {
      await restart();
    }
  });

  // The backup (the owner, 2026-12-24: "Release, then backup").
  const ledgerNow = () => server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
  /** Every record gone, as after a loss: the sales', the marks and the numbers skipped. */
  async function lose(): Promise<void> {
    const storage = await ledgerNow();
    for (const t of [...TABLE_NAMES, 'floors', 'marks']) await storage.exec(`DELETE FROM ${t}`);
  }
  type Saved = { name: string; file: Backup; holds: Record<string, number>; backup: { last: number | null; news: Record<string, number>; due: number | null } };
  type Put = PutBack & { saved: number; holds: Record<string, number>; since: { paid: Array<{ id: string }>; refunded: string[] } | null; backup: Saved['backup'] };
  const seqOf = (number: string) => Number(number.split('/')[2]);

  it('saves every record in one file, and tells one that is whole from one that is not', async () => {
    await restart(LIVE_KEY_ID, mailVars(), { KEY_PAGE_PASSPHRASE: DASH, ...MAIL_KEY });
    try {
      expect(await post('/dashboard/backup', {})).toEqual({ status: 403, body: { error: 'pass' } });
      await bought();
      let seen = await signedInData(owner);
      expect((seen.body.backup as Saved['backup']).last).toBeNull();
      const got = await post('/dashboard/backup', passOf(seen.body));
      expect(got.status).toBe(200);
      const { name, file, holds, backup } = got.body as unknown as Saved;
      expect(name).toMatch(/^clokrix-backup-\d{4}-\d\d-\d\d\.json$/);
      expect(file).toMatchObject({ what: 'Clokrix Pro sales records', form: 1, saved: backup.last });
      expect(Object.keys(file.tables)).toEqual(TABLE_NAMES);
      expect(holds.keys).toBe(file.tables.licences.length);
      expect(holds.keys).toBe((seen.body.keys as Row[]).length);
      expect(backup).toMatchObject({ news: { keys: 0, invoices: 0 }, due: null });
      // Neither a passkey nor what counts requests is in it.
      expect(JSON.stringify(file)).not.toContain(owner.id);
      expect(JSON.stringify(file)).not.toContain('10.0.0.');

      // Checked against what is here: whole, nothing missing. A sale since is not in the file, but
      // here: nothing to look for at Razorpay.
      const p = payment(await order(null));
      expect((await paid(p)).status).toBe(200);
      const same = await post('/dashboard/backup/check', { ...passOf(got.body), file });
      expect(same.status).toBe(200);
      expect(same.body).toMatchObject({ saved: file.saved, rows: 0, clashes: [], added: { keys: 0, invoices: 0 } });
      expect((same.body as unknown as Put).since!.paid.map((x) => x.id)).not.toContain(p.id);
      let last = same;
      for (const [bad, error] of [
        [{ ...file, sum: file.sum.replace(/^./, (c) => (c === '0' ? '1' : '0')) }, 'backup-damaged'],
        [{ hello: 'world' }, 'backup-not-one'],
        [{ ...file, form: 2 }, 'backup-newer'],
      ] as const) {
        last = await post('/dashboard/backup/check', { ...passOf(last.body), file: bad });
        expect([last.status, last.body.error]).toEqual([400, error]);
      }
      // Restoring asks for a sign-in of its own: the dashboard's pass does not do it.
      expect(await post('/dashboard/backup/restore', { ...passOf(last.body), file })).toEqual({ status: 403, body: { error: 'passkey' } });
      expect(await post('/dashboard/backup/check', { file })).toEqual({ status: 403, body: { error: 'pass' } });
      seen = await post('/dashboard/data', passOf(last.body));
      expect((seen.body.backup as Saved['backup']).last).toBe(backup.last);
    } finally {
      await restart();
    }
  });

  it('puts everything back after a loss, as it was, and goes on from there', async () => {
    await restart(LIVE_KEY_ID, { ...mailVars(), MONTHLY: 'on' }, { KEY_PAGE_PASSPHRASE: DASH, ...MAIL_KEY });
    try {
      // Every kind of record: a key on a PC, one refunded with a credit note, one given, a monthly
      // plan, a complaint and a withdrawal.
      const sale = async (email: string) => {
        const p = payment(await order(null, from(), 'Asha Rao', { cur: 'INR', email, country: 'IN', state: '27' }), { amount: 1000000, currency: 'INR', created_at: Math.floor(Date.now() / 1000) - 7200 });
        return { p, key: keyIn(await (await paid(p)).text())! };
      };
      const kept = await sale('kept.b@example.test');
      const later = await sale('later.b@example.test');
      const back = await sale('back.b@example.test');
      const pc = pcId();
      expect((await post('/activate', { key: kept.key, pc, about: { name: 'DESKTOP-B' } })).status).toBe(200);
      const before = mails.length;
      await webhook({ event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_backup', payment_id: back.p.id, amount: 1000000 } } } });
      await mailTo('back.b@example.test', before);
      let seen = await signedInData(owner);
      seen = await post('/dashboard/complaint', { ...passOf(seen.body), name: 'Asha Rao', email: 'kept.b@example.test', text: 'It turned off.', ack: false });
      const w = await fetch(`${base}/withdraw`, { method: 'POST', headers: from(), body: new URLSearchParams({ name: 'Asha Rao', purchase: later.p.id, email: 'later.b@example.test' }) });
      expect(w.status).toBe(200);
      const plan = await post('/order', { name: 'Mina', plan: 'monthly', ...BILL, email: 'plan.b@example.test' });
      const s = subsMade.get(plan.body.subscription_id as string)!;
      const now = Math.floor(Date.now() / 1000);
      Object.assign(s, { status: 'active', current_start: now, current_end: now + 31 * 86400 });
      const monthly = payment(`order_of_${s.id}_1`, { id: `pay_${s.id}_1`, amount: 599, created_at: now - 7200 });
      const charged = { event: 'subscription.charged', payload: { subscription: { entity: s }, payment: { entity: monthly } } };
      expect((await webhook(charged)).status).toBe(200);
      // All emailed, so nothing is left to do about any of it.
      const waiting = async () => {
        const st = await ledgerNow();
        const n = await Promise.all(['invoices', 'credits', 'withdrawals'].map(async (t) => ((await st.exec(`SELECT COUNT(*) AS n FROM ${t} WHERE mailed IS NULL AND tries = 0`)) as Array<{ n: number }>)[0]!.n));
        return n.reduce((a, b) => a + b, 0);
      };
      await until(async () => (await waiting()) === 0);

      const got = await post('/dashboard/backup', passOf(seen.body));
      const { file, holds } = got.body as unknown as Saved;
      for (const k of ['keys', 'invoices', 'credits', 'plans', 'complaints', 'withdrawals']) expect(holds[k], k).toBeGreaterThan(0);
      const list = ((await post('/dashboard/data', passOf(got.body))).body.keys as Row[]).map((k) => ({ ...k, buyer: null }));
      const number = rowOf({ keys: list }, later.key).invoice as { number: string };

      // After the backup: one more sale, and `later` refunded. Then all of it is lost.
      const missed = payment('order_missed', { id: 'pay_missed_b', amount: 1000000, currency: 'INR', email: 'missed.b@example.test', created_at: now + 60 });
      refundsMade.push({ id: 'rfnd_later_b', payment_id: later.p.id, created_at: now + 60 });
      await lose();

      // The PCs keep Pro meanwhile: a key not known here is not said to be gone.
      expect(await post('/check', { key: kept.key, pc })).toEqual({ status: 503, body: { error: 'not-known' } });

      const empty = await signedInData(owner);
      expect(empty.body.keys).toEqual([]);
      const asked = await post('/dashboard/backup/check', { ...passOf(empty.body), file });
      const would = asked.body as unknown as Put;
      expect(would.added).toEqual(holds);
      expect(would.clashes).toEqual([]);
      expect(would.since!.paid.map((x) => x.id)).toContain('pay_missed_b');
      expect(would.since!.refunded).toEqual([later.p.id]);
      // Asked only: nothing is back yet.
      expect((await post('/dashboard/data', passOf(asked.body))).body.keys).toEqual([]);

      const sent = mails.length;
      const put = await post('/dashboard/backup/restore', { ...(await signInBody(owner)), file });
      expect(put.status).toBe(200);
      const did = put.body as unknown as Put;
      expect(did.added).toEqual(holds);
      expect(did.rows).toBe(Object.values(file.tables).reduce((a, r) => a + r.length, 0));
      expect(did.backup.last).toBe(file.saved);

      // As it was: every row, and every key as the dashboard shows it, but for the one refunded
      // since, whose key is off now.
      const after = await post('/dashboard/backup', passOf(put.body));
      const again = (after.body as unknown as Saved).file;
      const lic = file.tables.licences.find((l) => l.key === later.key)!.lic;
      const but = (b: Backup) => ({ ...b.tables, licences: b.tables.licences.filter((l) => l.lic !== lic) });
      expect(but(again)).toEqual(but(file));
      const now2 = ((await post('/dashboard/data', passOf(after.body))).body.keys as Row[]).map((k) => ({ ...k, buyer: null }));
      expect(now2.filter((k) => k.key !== later.key)).toEqual(list.filter((k) => k.key !== later.key));
      expect(rowOf({ keys: now2 }, later.key)).toMatchObject({ revokedBy: 'refund', pc: null });
      expect((await post('/check', { key: kept.key, pc })).body).toEqual({ ok: true });
      expect((await post('/check', { key: back.key, pc })).body).toMatchObject({ ok: false, reason: 'revoked' });

      // The next invoice skips the numbers sent since the backup, one for each payment then.
      const lastSeq = Math.max(...file.tables.invoices.filter((i) => i.series === 'CLX' && i.fy === financialYear(now)).map((i) => i.seq as number));
      expect(lastSeq).toBeGreaterThanOrEqual(seqOf(number.number));
      const fresh = await sale('fresh.b@example.test');
      const all = (await signedInData(owner)).body;
      const iv = rowOf(all, fresh.key).invoice as { number: string };
      expect(seqOf(iv.number)).toBe(lastSeq + did.since!.paid.length + 1);
      // And the other series, those Razorpay knows nothing of, only after a gap in time.
      const ticket = await post('/dashboard/complaint', { ...passOf(all), name: 'A', email: 'a@example.test', text: 'x', ack: false });
      expect(ticket.body.number).toMatch(/\/\d{5}$/);

      // Nothing put back was emailed again: only the new sale's invoice went.
      await mailTo('fresh.b@example.test', sent);
      expect(mails.slice(sent).map((m) => m.body.to[0])).toEqual(['fresh.b@example.test']);
      // Restored twice, it is there once.
      const twice = await post('/dashboard/backup/restore', { ...(await signInBody(owner)), file });
      expect(twice.body).toMatchObject({ rows: 0, clashes: [] });
      payments.delete(missed.id);
      refundsMade.length = 0;
    } finally {
      await restart();
    }
  });

  it('leaves out what has another\'s number here, and what the owner removed; skips further without Razorpay', async () => {
    await restart(LIVE_KEY_ID, mailVars(), { KEY_PAGE_PASSPHRASE: DASH, ...MAIL_KEY });
    try {
      const sale = async (email: string) => {
        const p = payment(await order(null, from(), 'Ravi Rao', { cur: 'INR', email, country: 'IN', state: '27' }), { amount: 1000000, currency: 'INR' });
        return { p, key: keyIn(await (await paid(p)).text())! };
      };
      await lose();
      const first = await sale('first.c@example.test');
      const given = await post('/dashboard/give', { ...(await signInBody(owner)), ...GIFT });
      const { file } = (await post('/dashboard/backup', passOf(given.body))).body as unknown as Saved;
      const no = file.tables.invoices.find((i) => i.series === 'CLX')!.number as string;

      // The given key cancelled and removed after the backup: it stays removed.
      const row = given.body.row as Row;
      let d = await post('/dashboard/data', { ...(await signInBody(owner)) });
      d = await post('/dashboard/cancel', { ...passOf(d.body), lic: row.lic });
      d = await post('/dashboard/remove', { ...passOf(d.body), lic: row.lic });
      expect(d.body.removed).toBe(row.lic);
      d = await post('/dashboard/backup/check', { ...passOf(d.body), file });
      expect(d.body).toMatchObject({ rows: 0, clashes: [], added: { keys: 0 } });
      expect((await post('/check', { key: given.body.key, pc: pcId() })).body).toEqual({ ok: false, reason: 'revoked', by: 'owner' });

      // Lost, and sold from before anything was put back: a new sale has the first number again.
      await lose();
      const other = await sale('other.c@example.test');
      const seen = await signedInData(owner);
      expect((rowOf(seen.body, other.key).invoice as { number: string }).number).toBe(no);
      // With Razorpay's lists down, and a backup an hour old and more.
      listsDown = true;
      const old = { ...file, saved: file.saved - 2 * 3600 };
      const put = await post('/dashboard/backup/restore', { ...(await signInBody(owner)), file: old });
      const did = put.body as unknown as Put;
      expect(did.since).toBeNull();
      expect(did.clashes).toEqual([no]);
      expect(did.added).toMatchObject({ keys: 2, invoices: 1 });
      const both = (await signedInData(owner)).body;
      // Both buyers' keys are here; the number is still the new sale's.
      expect(rowOf(both, first.key)).toMatchObject({ invoice: null });
      expect((rowOf(both, other.key).invoice as { number: string }).number).toBe(no);
      const next = await sale('next.c@example.test');
      const more = (await signedInData(owner)).body;
      expect(seqOf((rowOf(more, next.key).invoice as { number: string }).number)).toBe(1 + SKIP_UNKNOWN + 1);
      const gift = await post('/dashboard/give', { ...(await signInBody(owner)), ...GIFT });
      expect(seqOf(((gift.body.row as Row).invoice as { number: string }).number)).toBe(1 + SKIP_OTHERS + 1);
    } finally {
      listsDown = false;
      await restart();
    }
  });

  it('reminds the owner by email once a backup is due: not before, not twice, nor with nothing new', async () => {
    const run = () => restart(LIVE_KEY_ID, { ...mailVars(), SITE: base }, { KEY_PAGE_PASSPHRASE: DASH, ...MAIL_KEY });
    const reminders = (n: number) => mails.slice(n).filter((m) => m.body.subject === 'Time to back up your Clokrix sales records');
    const age = async (sql: string) => (await ledgerNow()).exec(sql);
    const long = (BACKUP_DAYS + 1) * 86400;
    /** The ledger started again and asked something: its alarm then sends `n` reminders more. */
    const wake = async (n: number) => {
      const before = mails.length;
      await run();
      await signedInData(owner);
      if (n) await until(() => reminders(before).length >= n);
      // Long enough for one too many.
      await new Promise((done) => setTimeout(done, 400));
      expect(reminders(before)).toHaveLength(n);
      return reminders(before);
    };
    await run();
    try {
      await lose();
      await bought();
      await wake(0);
      // The first sale more than a month old, and no backup yet.
      await age(`UPDATE licences SET issued = issued - ${long}`);
      const m = (await wake(1))[0]!;
      expect(m.body.to).toEqual([CONTACT.CONTACT_EMAIL]);
      expect(m.body.bcc).toBeUndefined();
      expect(m.idem).toMatch(/^backup\/\d+$/);
      expect(m.body.text).toContain('No backup of your sales records has been saved yet. They hold 1 key and 1 invoice.');
      expect(m.body.text).toContain(`${new URL(base).origin.replace(/:\d+$/, '')}`);
      expect(m.body.text).not.toContain(BUYER);
      await wake(0);

      // Saved: none for a month, nor after it while nothing is new.
      const seen = await signedInData(owner);
      expect((seen.body.backup as Saved['backup']).due).toBeLessThan(Date.now() / 1000);
      expect((await post('/dashboard/backup', passOf(seen.body))).status).toBe(200);
      await age(`UPDATE marks SET at = at - ${long}`);
      await age(`UPDATE licences SET issued = issued - ${long}`);
      await age(`UPDATE invoices SET issued = issued - ${2 * long}`);
      await wake(0);
      // Something new: due again, at once. Refused by Resend, it is tried again later.
      mailDown = true;
      const tries = mailTries;
      await bought();
      await until(() => mailTries >= tries + 2);
      await wake(0);
      mailDown = false;
      expect((await wake(1))[0]!.body.text).toContain('Your last backup was saved on ');
    } finally {
      mailDown = false;
      await restart();
    }
  });

  it('starts setup again under a new passphrase: the old device then gives nothing', async () => {
    const next = { KEY_PAGE_PASSPHRASE: 'another passphrase for the tests' };
    await restart(KEY_ID, {}, next);
    try {
      expect((await page()).page).toContain('<input id="passphrase"');
      expect(await post('/give/start', {})).toEqual({ status: 409, body: { error: 'not-set-up' } });
      const stale = await post('/give/devices', { id: device.id, authenticatorData: 'AA', clientDataJSON: 'AA', signature: 'AA' });
      expect(stale.status).toBe(403);
      // An EdDSA passkey without a counter, as some authenticators make: a sign-in sent again is
      // refused by its challenge, used once, alone.
      const ed = await Device.make(-8, false);
      expect((await setUp(ed, next.KEY_PAGE_PASSPHRASE)).body).toEqual({ ok: true });
      expect((await signIn(ed)).status).toBe(200);
      const seen = await signInBody(ed);
      expect((await post('/give/devices', seen)).status).toBe(200);
      expect((await post('/give/devices', seen)).status).toBe(403);
      expect((await signIn(ed)).status).toBe(200);
    } finally {
      await restart();
    }
  });

  it('takes no setup passphrase, not even the right one, after 20 wrong ones in an hour', async () => {
    const fresh = 'a third passphrase for the tests';
    await restart(KEY_ID, {}, { KEY_PAGE_PASSPHRASE: fresh });
    try {
      while (wrong < 20) expect((await setUp(await Device.make(), `wrong passphrase number ${wrong}`)).status).toBe(403);
      expect(await post('/give/setup/start', { passphrase: fresh })).toEqual({ status: 429, body: { error: 'wait' } });
      expect((await post('/give/setup/start', { passphrase: 'one more wrong passphrase' })).status).toBe(429);
    } finally {
      await restart();
    }
  });
});

describe('keys bought under Razorpay\'s Test keys', () => {
  it('stop turning Pro on once the checkout runs on Live keys, and keys bought then work', async () => {
    const testKey = await bought();
    const pc = pcId();
    expect((await post('/activate', { key: testKey, pc })).status).toBe(200);
    await restart(LIVE_KEY_ID);
    try {
      expect((await post('/check', { key: testKey, pc })).body).toEqual({ ok: false, reason: 'revoked' });
      const elsewhere = await post('/activate', { key: testKey, pc: pcId(), move: true });
      expect(elsewhere.status).toBe(403);
      expect(elsewhere.body.error).toBe('revoked');
      const liveKey = await bought();
      const livePc = pcId();
      expect((await post('/activate', { key: liveKey, pc: livePc })).status).toBe(200);
      expect((await post('/check', { key: liveKey, pc: livePc })).body).toEqual({ ok: true });
    } finally {
      await restart();
    }
    // Back on Test keys, it works again: the key was not deleted, only refused while Live.
    expect((await post('/check', { key: testKey, pc })).body).toEqual({ ok: true });
  });

  it('count every key from before keys were marked', async () => {
    const worker = server.getWorker();
    const ledger = await worker.getDurableObjectStorage('LEDGER', { name: 'ledger' });
    // The ledger as the first deploy made it, with a key in it.
    await ledger.exec('ALTER TABLE licences DROP COLUMN test');
    // Nor what the dashboard (2.6) keeps.
    for (const c of ['checked', 'about', 'revoked_by', 'amount', 'currency', 'label']) await ledger.exec(`ALTER TABLE licences DROP COLUMN ${c}`);
    const key = 'CLKX-0AAAA-AAAAA-AAAAA-AAAAA';
    await ledger.exec('INSERT INTO licences (lic, key, payment, issued) VALUES (?, ?, ?, ?)', 'firstdeploy00001', key, 'pay_first', 1);
    await worker.evictDurableObject('LEDGER', { name: 'ledger' });
    const pc = pcId();
    expect((await post('/activate', { key, pc })).status).toBe(200);
    await restart(LIVE_KEY_ID);
    try {
      expect((await post('/check', { key, pc })).body).toEqual({ ok: false, reason: 'revoked' });
    } finally {
      await restart();
    }
  });
});

describe('tax invoices (the owner, 2026-12-11)', () => {
  const fy = financialYear(Math.floor(Date.now() / 1000)).slice(2);
  const pdfOf = (m: Mail) => Buffer.from(m.body.attachments[0]!.content, 'base64').toString('latin1');
  /** The PDF's strings, as Helvetica draws them, without their escapes. */
  const textOf = (m: Mail) => [...pdfOf(m).matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((x) => x[1]!.replace(/\\(.)/g, '$1'));
  const INR = { amount: 1000000, currency: 'INR' };

  /** A key bought, its page and its email: by the buyer `bill` describes (with `cur`), at the
   * price in its currency. */
  async function buy(name: string, bill: Record<string, unknown>, x: Partial<Pay> = {}) {
    const before = mails.length;
    const p = payment(await order(null, from(), name, bill), bill.cur === 'INR' ? { ...INR, ...x } : x);
    const res = await paid(p);
    expect(res.status).toBe(200);
    const page = await res.text();
    return { p, page, key: keyIn(page)!, mail: await mailTo(bill.email as string, before) };
  }

  beforeAll(() => restart(LIVE_KEY_ID, mailVars(), MAIL_KEY));
  afterAll(() => restart());

  it('in the seller\'s own state: CGST and SGST, emailed with the PDF and the key', async () => {
    const { page, key, mail, p } = await buy('Asha Verma', { cur: 'INR', email: 'asha@example.test', country: 'IN', state: '23' });
    expect(page).toContain('Your tax invoice, with this key, is on its way to asha@example.test');
    const number = /CLX\/\d\d-\d\d\/\d{5}/.exec(mail.body.subject)![0];
    expect(number.startsWith(`CLX/${fy}/`)).toBe(true);
    expect(mail.auth).toBe('Bearer test-mail-key');
    expect(mail.idem).toBe(`invoice/${number}`);
    expect(mail.body).toMatchObject({
      from: 'Clokrix <billing@example.test>',
      to: ['asha@example.test'],
      bcc: ['help@example.test'],
      reply_to: 'help@example.test',
      subject: `Your Clokrix Pro invoice ${number}`,
    });
    expect(mail.body.text).toContain(`Your key: ${key}`);
    expect(mail.body.html).toContain(key);
    expect(mail.body.attachments.map((a) => [a.filename, a.content_type])).toEqual([[`${number.replace(/\//g, '-')}.pdf`, 'application/pdf']]);
    expect(pdfOf(mail).startsWith('%PDF-1.4')).toBe(true);
    const text = textOf(mail);
    for (const s of [
      'TAX INVOICE',
      'Test Seller',
      `GSTIN: ${GSTIN}`,
      'CIN: U00000MH2000PTC000000',
      'Phone: +91 00000 00000',
      '23 - Madhya Pradesh',
      number,
      p.id,
      p.order_id,
      'Asha Verma',
      'CGST @ 9%',
      'SGST @ 9%',
      '762.71',
      '8,474.58',
      '10,000.00',
      'Total (INR)',
      'Amount in words: Indian Rupees Ten Thousand Only',
    ])
      expect(text).toContain(s);
    // The seller's address, line by line, as the website shows it.
    expect(text).toContain('1 <Test> Road');
    expect(text.join(' ')).not.toMatch(/IGST|EXPORT/);
  });

  it('in another state: IGST there; a business with its GSTIN, its name and address', async () => {
    const other = (await buy('Ravi K', { cur: 'INR', email: 'ravi@example.test', country: 'IN', state: '27' })).mail;
    expect(textOf(other)).toEqual(expect.arrayContaining(['27 - Maharashtra', 'IGST @ 18%', '1,525.42', '8,474.58']));
    expect(textOf(other)).not.toContain('CGST @ 9%');

    const business = (
      await buy('Meera Iyer', {
        cur: 'INR',
        email: 'accounts@example.test',
        country: 'IN',
        state: '27',
        gstin: '29aahcj6800h1zg',
        business: 'Example Traders LLP',
        address: '12 Example Lane\nBengaluru 560001',
      })
    ).mail;
    expect(textOf(business)).toEqual(
      expect.arrayContaining(['Example Traders LLP', 'Attn: Meera Iyer', '12 Example Lane', 'Bengaluru 560001', 'GSTIN: 29AAHCJ6800H1ZG', '29 - Karnataka', 'IGST @ 18%']),
    );
  });

  it('abroad in dollars: an export, with IGST paid without a Letter of Undertaking, none with this year\'s', async () => {
    const paidIgst = (await buy('Jo Smith', { cur: 'USD', email: 'jo@example.test', country: 'GB', address: '1 Example Street\nLondon' })).mail;
    expect(textOf(paidIgst)).toEqual(
      expect.arrayContaining(['SUPPLY MEANT FOR EXPORT ON PAYMENT OF INTEGRATED TAX', '96 - Outside India', 'IGST @ 18%', '15.25', '84.75', '100.00', 'Country: United Kingdom']),
    );
    await restart(LIVE_KEY_ID, { ...mailVars(), GST_LUT: `20${fy}:AD2304260000000` }, MAIL_KEY);
    const lut = (await buy('Jo Smith', { cur: 'USD', email: 'jo2@example.test', country: 'DE', address: 'Beispielweg 1\nBerlin' })).mail;
    const text = textOf(lut);
    expect(text).toEqual(
      expect.arrayContaining([
        'IGST @ 0%',
        'Letter of Undertaking ARN: AD2304260000000.',
        'Country of destination: Germany.',
        'Amount in words: US Dollars One Hundred Only',
      ]),
    );
    expect(text.join(' ')).toContain('SUPPLY MEANT FOR EXPORT UNDER BOND OR LETTER OF UNDERTAKING');
    // In rupees, from abroad: not an export, so IGST, with or without one.
    const rupees = (await buy('Jo Smith', { cur: 'INR', email: 'jo3@example.test', country: 'NP', address: 'Example Marg 1\nKathmandu' })).mail;
    expect(textOf(rupees)).toEqual(expect.arrayContaining(['IGST @ 18%', '1,525.42', '96 - Outside India', 'Country: Nepal']));
    expect(textOf(rupees).join(' ')).not.toContain('EXPORT');
    await restart(LIVE_KEY_ID, mailVars(), MAIL_KEY);
  });

  it('checks the billing details before Razorpay makes an order', async () => {
    const before = orders.length;
    const send = (bill: Record<string, unknown>) => post('/order', { c: null, name: BUYER, ...bill });
    const india = { cur: 'INR', email: 'a@example.test', country: 'IN', state: '27' };
    expect(await send({ ...BILL, email: 'not an email' })).toEqual({ status: 400, body: { error: 'email' } });
    expect(await send({ ...BILL, country: '' })).toEqual({ status: 400, body: { error: 'country' } });
    expect(await send({ ...BILL, address: '' })).toEqual({ status: 400, body: { error: 'address' } });
    expect(await send({ ...india, cur: 'USD' })).toEqual({ status: 400, body: { error: 'currency' } });
    expect(await send({ ...india, state: '' })).toEqual({ status: 400, body: { error: 'state' } });
    expect(await send({ ...india, gstin: '29AAHCJ6800H1ZQ' })).toEqual({ status: 400, body: { error: 'gstin' } });
    expect(await send({ ...india, gstin: '29AAHCJ6800H1ZG' })).toEqual({ status: 400, body: { error: 'business' } });
    expect(orders.length).toBe(before);
  });

  it('makes one invoice for a payment the page and the webhook both bring, numbered on from the last', async () => {
    const first = await buy('Asha Verma', { cur: 'INR', email: 'one@example.test', country: 'IN', state: '07' });
    const n1 = Number(first.mail.body.subject.slice(-5));
    const before = mails.length;
    const c = claimCode();
    const p = payment(await order(c, from(), BUYER, { cur: 'INR', email: 'two@example.test', country: 'IN', state: '07' }), INR);
    expect((await webhook({ event: 'payment.captured', payload: { payment: { entity: p } } })).status).toBe(200);
    expect((await paid(p)).status).toBe(200);
    const second = await mailTo('two@example.test', before);
    expect(Number(second.body.subject.slice(-5))).toBe(n1 + 1);
    await new Promise((done) => setTimeout(done, 500));
    expect(mails.slice(before).filter((m) => m.body.to.includes('two@example.test')).length).toBe(1);
  });

  it('under Test keys: its own series, and it says no tax is due on it', async () => {
    await restart(KEY_ID, mailVars(), MAIL_KEY);
    try {
      const { mail } = await buy('Asha Verma', { cur: 'INR', email: 'test@example.test', country: 'IN', state: '23' });
      expect(mail.body.subject).toMatch(new RegExp(`^Clokrix Pro test payment TEST/${fy}/\\d{5}$`));
      expect(mail.body.text).toContain('nothing was charged');
      expect(textOf(mail)).toEqual(expect.arrayContaining(['TEST PAYMENT: NOT A TAX INVOICE']));
      expect(textOf(mail).join(' ')).toContain('no tax is due on it');
    } finally {
      await restart(LIVE_KEY_ID, mailVars(), MAIL_KEY);
    }
  });

  it('none without the seller\'s GSTIN; without Resend\'s key, made, and emailed once it is set', async () => {
    await restart(LIVE_KEY_ID, { ...mailVars(), GSTIN: '' }, MAIL_KEY);
    try {
      const before = mailTries;
      const p = payment(await order(null, from(), BUYER, { cur: 'INR', email: 'none@example.test', country: 'IN', state: '23' }), INR);
      const page = await (await paid(p)).text();
      expect(page).toContain('Razorpay emails you a receipt.');
      await restart(LIVE_KEY_ID, mailVars());
      const q = payment(await order(null, from(), BUYER, { cur: 'INR', email: 'nokey@example.test', country: 'IN', state: '23' }), INR);
      expect(await (await paid(q)).text()).toContain('Razorpay emails you a receipt.');
      await new Promise((done) => setTimeout(done, 500));
      expect(mailTries).toBe(before);
      const ledger = await server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
      const lic = (k: string) => `(SELECT lic FROM licences WHERE payment = '${k}')`;
      expect(await ledger.exec(`SELECT count(*) AS n FROM invoices WHERE lic = ${lic(p.id)}`)).toEqual([{ n: 0 }]);
      expect(await ledger.exec(`SELECT mailed, tries FROM invoices WHERE lic = ${lic(q.id)}`)).toEqual([{ mailed: null, tries: 0 }]);
      // Resend's key set days later (past MAIL_DAYS): the checkout starts again with it, and the
      // invoice, never tried, goes at its first start, with no sale to wake it.
      await ledger.exec(`UPDATE invoices SET issued = issued - 5 * 86400 WHERE lic = ${lic(q.id)}`);
      const mBefore = mails.length;
      await restart(LIVE_KEY_ID, mailVars(), MAIL_KEY);
      expect((await fetch(`${base}/buy`, { headers: from() })).status).toBe(200);
      const late = await mailTo('nokey@example.test', mBefore);
      expect(late.body.attachments).toHaveLength(1);
      const after = await server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
      await until(async () => ((await after.exec(`SELECT mailed FROM invoices WHERE lic = ${lic(q.id)}`)) as Array<{ mailed: number | null }>)[0]!.mailed !== null);
    } finally {
      await restart(LIVE_KEY_ID, mailVars(), MAIL_KEY);
    }
  });

  it('makes a credit note for each refund, emailed, never past what was paid; the key goes off', async () => {
    const { key, mail, p } = await buy('Asha Verma', { cur: 'INR', email: 'refund@example.test', country: 'IN', state: '23' });
    const invoice = /CLX\/\d\d-\d\d\/\d{5}/.exec(mail.body.subject)![0];
    const pc = pcId();
    expect((await post('/activate', { key, pc })).status).toBe(200);
    const refund = async (id: string, amount: number) => {
      const before = mails.length;
      const res = await webhook({ event: 'refund.processed', payload: { refund: { entity: { id, payment_id: p.id, amount, currency: 'INR' } } } });
      expect(res.status).toBe(200);
      return before;
    };

    // Part of it first.
    let before = await refund('rfnd_part', 400000);
    const first = await mailTo('refund@example.test', before);
    const number = /CRN\/\d\d-\d\d\/\d{5}/.exec(first.body.subject)![0];
    expect(number.startsWith(`CRN/${fy}/`)).toBe(true);
    expect(first.body.subject).toBe(`Your Clokrix Pro refund: credit note ${number}`);
    expect(first.idem).toBe(`credit/${number}`);
    expect(first.body.bcc).toEqual(['help@example.test']);
    expect(first.body.text).toContain(`Your refund of INR 4,000.00, against invoice ${invoice}`);
    expect(first.body.text).not.toContain(key);
    expect(first.body.attachments[0]!.filename).toBe(`${number.replace(/\//g, '-')}.pdf`);
    expect(textOf(first)).toEqual(
      expect.arrayContaining(['CREDIT NOTE', number, 'Against invoice', invoice, 'rfnd_part', p.id, 'CGST @ 9%', '305.08', '3,389.84', '4,000.00', 'Total credited (INR)']),
    );
    expect((await post('/check', { key, pc })).body).toEqual({ ok: false, reason: 'revoked' });

    // The same refund again makes nothing; the rest of it, at most what is left.
    before = await refund('rfnd_part', 400000);
    await new Promise((done) => setTimeout(done, 500));
    expect(mails.slice(before).filter((m) => m.body.to.includes('refund@example.test')).length).toBe(0);
    before = await refund('rfnd_rest', 800000);
    const rest = await mailTo('refund@example.test', before);
    expect(rest.body.subject.slice(-5)).toBe(String(Number(number.slice(-5)) + 1).padStart(5, '0'));
    expect(textOf(rest)).toEqual(expect.arrayContaining(['6,000.00', 'Amount in words: Indian Rupees Six Thousand Only']));
    before = await refund('rfnd_more', 100);
    await new Promise((done) => setTimeout(done, 500));
    expect(mails.slice(before).filter((m) => m.body.to.includes('refund@example.test')).length).toBe(0);
  });

  it('makes no credit note for a sale without an invoice; under Test keys, its own series', async () => {
    const tries = mailTries;
    const old = payment(await order(null, from(), BUYER), {});
    const ledger = await server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
    // Paid before invoices were made: its order has no billing details.
    await ledger.exec('UPDATE orders SET bill = NULL WHERE id = ?', old.order_id);
    expect((await paid(old)).status).toBe(200);
    await webhook({ event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_old', payment_id: old.id, amount: 10000 } } } });
    await new Promise((done) => setTimeout(done, 500));
    expect(mailTries).toBe(tries);
    expect(await ledger.exec("SELECT count(*) AS n FROM credits WHERE refund = 'rfnd_old'")).toEqual([{ n: 0 }]);

    await restart(KEY_ID, mailVars(), MAIL_KEY);
    try {
      const { p } = await buy('Asha Verma', { cur: 'INR', email: 'testrefund@example.test', country: 'IN', state: '23' });
      const before = mails.length;
      await webhook({ event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_test', payment_id: p.id, amount: 1000000 } } } });
      const m = await mailTo('testrefund@example.test', before);
      expect(m.body.subject).toMatch(new RegExp(`^Clokrix Pro test refund TCRN/${fy}/\\d{5}$`));
      expect(textOf(m)).toEqual(expect.arrayContaining(['TEST REFUND: NOT A CREDIT NOTE']));
    } finally {
      await restart(LIVE_KEY_ID, mailVars(), MAIL_KEY);
    }
  });

  it('keeps an order\'s billing details only until its invoice, or 7 days if never paid', async () => {
    const ledger = await server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
    const unpaid = await order(null, from(), BUYER, { cur: 'INR', email: 'later@example.test', country: 'IN', state: '23' });
    expect(((await ledger.exec('SELECT bill FROM orders WHERE id = ?', unpaid)) as Array<{ bill: string }>)[0]!.bill).toContain('later@example.test');
    await ledger.exec('UPDATE orders SET created = created - 8 * 86400 WHERE id = ?', unpaid);
    const done = await buy('Asha Verma', { cur: 'INR', email: 'kept@example.test', country: 'IN', state: '23' });
    expect(await ledger.exec('SELECT bill FROM orders WHERE id = ?', unpaid)).toEqual([{ bill: null }]);
    expect(await ledger.exec('SELECT bill FROM orders WHERE id = ?', done.p.order_id)).toEqual([{ bill: null }]);
  });
});

describe('the monthly plan (the owner, 2026-12-22: ₹199 a month in India, $5.99 elsewhere; a Mac ₹299 and $8.99)', () => {
  const MONTH = 31 * 86_400;
  const INDIA = { email: 'monthly@example.test', country: 'IN', state: '27' };
  const now = () => Math.floor(Date.now() / 1000);
  beforeAll(() => restart(KEY_ID, { MONTHLY: 'on', SITE: '', ...mailVars() }, MAIL_KEY));
  afterAll(() => restart());

  it('tells the app whether the plan is on offer', async () => {
    const plans = async () => (await fetch(`${base}/plans`, { headers: from() })).json();
    expect(await plans()).toEqual({ monthly: true });
    expect((await fetch(`${base}/plans`, { method: 'POST', headers: from() })).status).toBe(405);
    await restart();
    expect(await plans()).toEqual({ monthly: false });
    await restart(KEY_ID, { MONTHLY: 'on', SITE: '', ...mailVars() }, MAIL_KEY);
  });

  /** A plan chosen on the page: its subscription, and the first month's payment captured. */
  async function subscribe(x: { claim?: string | null; bill?: Record<string, unknown>; cur?: string; product?: string; amount?: number; currency?: string } = {}) {
    const r = await post('/order', { c: x.claim ?? null, name: BUYER, plan: 'monthly', ...(x.cur ? { cur: x.cur } : {}), ...(x.product ? { product: x.product } : {}), ...(x.bill ?? BILL) });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const s = subsMade.get(r.body.subscription_id as string)!;
    const p: Pay = { id: `pay_${s.id}_1`, order_id: `order_of_${s.id}_1`, amount: x.amount ?? 599, currency: x.currency ?? 'USD', status: 'captured' };
    payments.set(p.id, p);
    Object.assign(s, { status: 'active', current_start: now(), current_end: now() + MONTH });
    return { s, p };
  }
  async function firstPaid(s: TestSub, p: Pay, signature = sign(KEY_SECRET, `${p.id}|${s.id}`)): Promise<Response> {
    const form = new URLSearchParams({ razorpay_payment_id: p.id, razorpay_subscription_id: s.id, razorpay_signature: signature });
    return fetch(`${base}/paid`, { method: 'POST', headers: from(), body: form });
  }
  /** Razorpay's word that month `n` was charged, and when it runs to. */
  async function charged(s: TestSub, n: number, end: number, x: Partial<Pay> = {}): Promise<Pay> {
    const p: Pay = { id: `pay_${s.id}_${n}`, order_id: `order_of_${s.id}_${n}`, amount: 599, currency: 'USD', status: 'captured', ...x };
    payments.set(p.id, p);
    Object.assign(s, { status: 'active', current_start: end - MONTH, current_end: end });
    const res = await webhook({ event: 'subscription.charged', payload: { subscription: { entity: s }, payment: { entity: p } } });
    expect(res.status).toBe(200);
    return p;
  }
  const word = (token: string) => JSON.parse(Buffer.from(token.split('.')[0]!, 'base64url').toString()) as { until?: number; renews?: number; ending?: boolean; platform?: string };

  it('is offered beside the lifetime key, each at its price where the buyer is', async () => {
    const at = (country: string) => ({ ...from(), 'CF-IPCountry': country });
    const life = await (await fetch(`${base}/buy`, { headers: at('US') })).text();
    expect(life).toContain('<b>$5.99 a month</b>');
    expect(life).toContain('<b>$100 once</b>');
    expect(life).toContain('Pay $100</button>');
    const month = await (await fetch(`${base}/buy?plan=monthly`, { headers: at('IN') })).text();
    expect(month).toContain('Pay ₹199 a month</button>');
    expect(month).toContain('charged today, then every month until you cancel');
    expect(month).toContain('name="razorpay_subscription_id"');
    expect(month).toContain('href="/cancel"');
    const mac = await (await fetch(`${base}/buy?p=mac&plan=monthly&cur=usd`, { headers: at('US') })).text();
    expect(mac).toContain('Pay $8.99 a month</button>');
    const home = await (await fetch(`${base}/`, { headers: at('IN') })).text();
    expect(home).toContain('₹199 <small>a month</small>');
    expect(home).toContain('Or ₹10,000 once, for life.');
  });

  it('makes one Razorpay plan for each price, and a subscription to it for each buyer', async () => {
    const before = plansMade.length;
    const { s } = await subscribe();
    const { s: again } = await subscribe();
    expect(plansMade.length - before).toBeLessThanOrEqual(1);
    const plan = plansMade.find((p) => p.id === s.body.plan_id)!;
    expect(plan.body).toEqual({ period: 'monthly', interval: 1, item: { name: 'Clokrix Pro: one month for one PC', amount: 599, currency: 'USD' } });
    expect(again.body.plan_id).toBe(s.body.plan_id);
    expect(s.body).toMatchObject({ total_count: 120, customer_notify: 1, notes: { product: 'clokrix-pro', name: BUYER } });
    const { s: mac } = await subscribe({ product: 'mac' });
    expect(plansMade.find((p) => p.id === mac.body.plan_id)!.body.item).toMatchObject({ amount: 899, currency: 'USD' });
  });

  it('keeps India\'s price for India', async () => {
    const r = await post('/order', { name: BUYER, plan: 'monthly', cur: 'inr', ...BILL });
    expect([r.status, r.body.error]).toEqual([400, 'currency']);
    const { s } = await subscribe({ bill: INDIA, cur: 'inr' });
    expect(plansMade.find((p) => p.id === s.body.plan_id)!.body.item).toMatchObject({ amount: 19900, currency: 'INR' });
  });

  it('gives a key with the first month, to the page and the app, that says until when', async () => {
    const code = claimCode();
    const { s, p } = await subscribe({ claim: code });
    expect((await firstPaid(s, p, sign(KEY_SECRET, `${s.id}|${p.id}`))).status).toBe(400);
    const res = await firstPaid(s, p);
    expect(res.status).toBe(200);
    const page = await res.text();
    const key = keyIn(page)!;
    expect(page).toContain('Your plan is charged again on ');
    // The webhook's word of the same charge is not a second month.
    await charged(s, 1, s.current_end!);
    expect(await claim(code)).toEqual({ status: 200, key });
    expect((await claim(code)).status).toBe(410);
    const pc = pcId();
    const on = await post('/activate', { key, pc });
    expect(on.status).toBe(200);
    const w = word(on.body.activation as string);
    expect(w.renews).toBe(s.current_end);
    expect(w.until).toBe(s.current_end! + 5 * 86_400);
    expect(w.ending).toBeUndefined();
    // A lifetime key's activation says nothing of months, as before.
    const life = await post('/activate', { key: await bought(), pc: pcId() });
    expect(word(life.body.activation as string)).not.toHaveProperty('until');
  });

  it('takes only the plan\'s own price, captured, for a subscription made here', async () => {
    const { s, p } = await subscribe();
    p.amount = 100;
    expect((await firstPaid(s, p)).status).toBe(402);
    p.amount = 599;
    p.currency = 'INR';
    expect((await firstPaid(s, p)).status).toBe(402);
    p.currency = 'USD';
    p.status = 'failed';
    expect((await firstPaid(s, p)).status).toBe(402);
    p.status = 'authorized';
    expect((await firstPaid(s, p)).status).toBe(200);
    const other = { ...s, id: 'sub_elsewhere' };
    subsMade.set(other.id, other);
    expect((await firstPaid(other, p)).status).toBe(400);
    expect((await webhook({ event: 'subscription.charged', payload: { subscription: { entity: other }, payment: { entity: p } } })).status).toBe(200);
  });

  it('goes on each month it is paid, each with its own invoice; the check tells the app', async () => {
    // On Live keys, whose emails say what was paid.
    await restart(LIVE_KEY_ID, { MONTHLY: 'on', SITE: '', ...mailVars() }, MAIL_KEY);
    const before = mails.length;
    const { s, p } = await subscribe({ bill: { ...BILL, email: 'renew@example.test' } });
    const key = keyIn(await (await firstPaid(s, p)).text())!;
    const first = await mailTo('renew@example.test', before);
    expect(first.body.text).toContain('Thank you for choosing Clokrix Pro: your month runs to ');
    expect(first.body.text).toContain(key);
    expect(first.body.text).toContain('Cancel at any time');
    const pc = pcId();
    await post('/activate', { key, pc });
    const one = mails.length;
    const end = now() + 2 * MONTH;
    await charged(s, 2, end);
    const second = await mailTo('renew@example.test', one);
    expect(second.body.text).toContain('Thank you. Clokrix Pro goes on: your month runs to ');
    expect(second.body.attachments[0]!.filename).not.toBe(first.body.attachments[0]!.filename);
    // Said again by Razorpay, it is still one month and one invoice.
    await charged(s, 2, end);
    const c = await post('/check', { key, pc });
    expect(c.body.ok).toBe(true);
    expect(word(c.body.activation as string).renews).toBe(end);
    // A lifetime key's check says only that it is on.
    const life = await bought();
    const lpc = pcId();
    await post('/activate', { key: life, pc: lpc });
    expect((await post('/check', { key: life, pc: lpc })).body).toEqual({ ok: true });
    await restart(KEY_ID, { MONTHLY: 'on', SITE: '', ...mailVars() }, MAIL_KEY);
  });

  it('stays on while a failed charge is tried again, then stops, and starts again once paid', async () => {
    const { s, p } = await subscribe();
    // The month ended two days ago: within the days Razorpay tries again.
    Object.assign(s, { current_start: now() - MONTH - 2 * 86_400, current_end: now() - 2 * 86_400 });
    const key = keyIn(await (await webhookThenPage(s, p)).text())!;
    const pc = pcId();
    expect((await post('/activate', { key, pc })).status).toBe(200);
    expect((await webhook({ event: 'subscription.pending', payload: { subscription: { entity: { ...s, status: 'pending' } } } })).status).toBe(200);
    expect((await post('/check', { key, pc })).body.ok).toBe(true);
    // Six days: over.
    const { s: old, p: op } = await subscribe();
    Object.assign(old, { current_start: now() - MONTH - 6 * 86_400, current_end: now() - 6 * 86_400 });
    const gone = keyIn(await (await webhookThenPage(old, op)).text())!;
    const refused = await post('/activate', { key: gone, pc: pcId() });
    expect([refused.status, refused.body.error]).toEqual([402, 'expired']);
    // Its next month paid, the same key works again.
    await charged(old, 2, now() + MONTH);
    expect((await post('/activate', { key: gone, pc: pcId() })).status).toBe(200);
  });

  it('is asked about at Razorpay when its month looks over here, in case its word never came', async () => {
    const { s, p } = await subscribe();
    Object.assign(s, { current_start: now() - MONTH - 6 * 86_400, current_end: now() - 6 * 86_400 });
    const key = keyIn(await (await webhookThenPage(s, p)).text())!;
    const pc = pcId();
    // Razorpay says no more than the ledger knows: over.
    expect((await post('/activate', { key, pc })).body.error).toBe('expired');
    // Charged since, its word lost: Razorpay asked says so, and the key is on until then.
    const end = now() + MONTH;
    Object.assign(s, { status: 'active', current_start: end - MONTH, current_end: end });
    const on = await post('/activate', { key, pc });
    expect(on.status).toBe(200);
    expect(word(on.body.activation as string).renews).toBe(end);
    // The same for a key that is on, asked after each day; not for a charge that failed.
    const storage = await server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
    await storage.exec('UPDATE licences SET until = ? WHERE key = ?', now() - 6 * 86_400, key);
    s.status = 'halted';
    expect((await post('/check', { key, pc })).body).toEqual({ ok: false, reason: 'expired' });
    s.status = 'active';
    const c = await post('/check', { key, pc });
    expect(c.body.ok).toBe(true);
    expect(word(c.body.activation as string).renews).toBe(end);
  });

  /** The webhook first, with the month as `s` has it (the page would call a past one new). */
  async function webhookThenPage(s: TestSub, p: Pay): Promise<Response> {
    const raw = { event: 'subscription.charged', payload: { subscription: { entity: s }, payment: { entity: p } } };
    expect((await webhook(raw)).status).toBe(200);
    // The page brings the same payment; a month that has ended is not made longer by it.
    return firstPaid(s, p);
  }

  it('is cancelled from the app or the website, and Pro stays until the month ends', async () => {
    const { s, p } = await subscribe({ bill: { ...BILL, email: 'stop@example.test' } });
    const key = keyIn(await (await firstPaid(s, p)).text())!;
    const pc = pcId();
    await post('/activate', { key, pc });
    expect((await post('/stop', { key, pc: pcId() })).status).toBe(404);
    const stopped = await post('/stop', { key, pc });
    expect(stopped.body).toEqual({ ok: true, until: s.current_end });
    expect(s.cancelled).toBe('end');
    // Asked twice, Razorpay is asked once.
    expect((await post('/stop', { key, pc })).status).toBe(200);
    const w = word((await post('/check', { key, pc })).body.activation as string);
    expect([w.ending, w.until]).toEqual([true, s.current_end]);

    const { s: web, p: wp } = await subscribe({ bill: { ...BILL, email: 'web@example.test' } });
    const wkey = keyIn(await (await firstPaid(web, wp)).text())!;
    const cancel = (key: string, email: string) => fetch(`${base}/cancel`, { method: 'POST', headers: from(), body: new URLSearchParams({ key, email }) });
    expect((await fetch(`${base}/cancel`, { headers: from() })).status).toBe(200);
    const wrong = await cancel(wkey, 'someone@example.test');
    expect(wrong.status).toBe(404);
    expect(await wrong.text()).toContain('No monthly plan has that key with that email');
    expect(web.cancelled).toBeUndefined();
    const done = await cancel(wkey.toLowerCase(), 'Web@Example.test');
    expect(done.status).toBe(200);
    expect(await done.text()).toContain('Nothing more is charged.');
    expect(web.cancelled).toBe('end');
    // A lifetime key has nothing to cancel.
    expect((await cancel(await bought(), BILL.email)).status).toBe(404);
  });

  it('refunded, the key goes off, the plan ends at once, and the month has a credit note', async () => {
    const { s, p } = await subscribe({ bill: { ...BILL, email: 'back@example.test' } });
    const key = keyIn(await (await firstPaid(s, p)).text())!;
    const pc = pcId();
    await post('/activate', { key, pc });
    const second = await charged(s, 2, now() + 2 * MONTH);
    const before = mails.length;
    const refund = { event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_month', payment_id: second.id, amount: 599 } } } };
    expect((await webhook(refund)).status).toBe(200);
    expect(s.cancelled).toBe('now');
    expect((await post('/check', { key, pc })).body).toMatchObject({ ok: false, reason: 'revoked' });
    const credit = () => mails.slice(before).filter((m) => m.body.to.includes('back@example.test') && m.body.subject.includes('refund'));
    await until(() => credit().length > 0);
    expect(credit()[0]!.body.attachments[0]!.filename).toMatch(/^TCRN-/);
    // Heard again, no second credit note.
    await webhook(refund);
    await new Promise((d) => setTimeout(d, 400));
    expect(credit().length).toBe(1);
  });

  it('withdrawn from with the email its invoices go to, is charged no more', async () => {
    const withdraw = async (body: Record<string, string>) => {
      const res = await fetch(`${base}/withdraw`, { method: 'POST', headers: from(), body: new URLSearchParams(body) });
      return { status: res.status, page: await res.text() };
    };
    const { s, p } = await subscribe({ bill: { ...BILL, country: 'DE', email: 'lena.month@example.test' } });
    const key = keyIn(await (await firstPaid(s, p)).text())!;
    // By someone with the key and another email: kept, and the plan goes on.
    const other = await withdraw({ name: 'Someone Else', purchase: key, email: 'someone.month@example.test' });
    expect(other.status).toBe(200);
    expect(s.cancelled).toBeUndefined();

    const before = mails.length;
    const done = await withdraw({ name: 'Lena Vogt', purchase: s.id, email: 'Lena.Month@example.test' });
    expect(done.status).toBe(200);
    expect(done.page).toContain('we refund the full price you paid, USD 5.99,');
    expect(done.page).toContain('the plan ends, and nothing more is charged.');
    expect(s.cancelled).toBe('end');
    const mail = await mailTo('Lena.Month@example.test', before);
    expect(mail.body.text).toContain('That is your plan’s first month');
    // Pro stays on until it is refunded, or the month ends.
    const pc = pcId();
    const on = await post('/activate', { key, pc });
    expect(word(on.body.activation as string).ending).toBe(true);

    // In a later month: past its days, and the plan is cancelled all the same.
    const { s: late, p: first } = await subscribe({ bill: { ...BILL, country: 'DE', email: 'late.month@example.test' } });
    await firstPaid(late, first);
    const second = await charged(late, 2, now() + 2 * MONTH);
    const storage = await server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
    await storage.exec('UPDATE licences SET issued = issued - ? WHERE payment = ?', MONTH, first.id);
    const page = (await withdraw({ name: 'Lena Vogt', purchase: second.id, email: 'late.month@example.test' })).page;
    expect(page).toContain('after the 14 days your purchase has for a change of mind');
    expect(page).toContain('Your monthly plan is cancelled: nothing more is charged, and Pro stays on until');
    expect(late.cancelled).toBe('end');
  });

  it('is not offered, nor sold, while it is off', async () => {
    await restart(KEY_ID, {}, {});
    const page = await (await fetch(`${base}/buy?plan=monthly`, { headers: from() })).text();
    expect(page).toContain('Pay $100</button>');
    expect(page).not.toContain('a month');
    const r = await post('/order', { name: BUYER, plan: 'monthly', ...BILL });
    expect([r.status, r.body.error]).toEqual([409, 'no-monthly']);
    const home = await (await fetch(`${base}/`, { headers: from() })).text();
    expect(home).not.toContain('a month');
    await restart(KEY_ID, { MONTHLY: 'on', SITE: '', ...mailVars() }, MAIL_KEY);
  });
});

describe('withdrawing from a purchase, on the website', () => {
  const withdraw = async (body: Record<string, string>, ip = from()) => {
    const res = await fetch(`${base}/withdraw`, { method: 'POST', headers: ip, body: new URLSearchParams(body) });
    return { status: res.status, page: await res.text() };
  };
  /** A key bought for life by `email` in `country`, and what names the purchase. */
  async function sale(email: string, country = 'DE') {
    const before = mails.length;
    const p = payment(await order(null, from(), 'Lena Vogt', { ...BILL, country, email }));
    const key = keyIn(await (await paid(p)).text())!;
    const mail = await mailTo(email, before);
    return { p, key, invoice: /CLX\/\d\d-\d\d\/\d{5}/.exec(mail.body.subject)![0] };
  }
  const ledger = () => server.getWorker().getDurableObjectStorage('LEDGER', { name: 'ledger' });
  beforeAll(() => restart(LIVE_KEY_ID, mailVars(), MAIL_KEY));
  afterAll(async () => {
    await (await ledger()).exec('DELETE FROM withdrawals');
    await restart();
  });

  it('is a short form, with the purchase filled in when a link names one', async () => {
    const res = await fetch(`${base}/withdraw`, { headers: from() });
    expect(res.status).toBe(200);
    const page = await res.text();
    expect(page).toContain('I withdraw from this purchase of Clokrix Pro:');
    expect(page).toContain('<button type="submit">Confirm withdrawal</button>');
    expect([...page.matchAll(/<input id="([a-z]+)"[^>]* required value=""/g)].map((m) => m[1])).toEqual(['purchase', 'name', 'email']);
    expect(page).toContain('within 3 days of buying, or 14 if you live in the EU or the\nUK');
    // Nothing of its own to run, and nothing from elsewhere.
    expect(page).not.toMatch(/<script|src="https?:/);
    const filled = await (await fetch(`${base}/withdraw?p=${encodeURIComponent('CLX/26-27/00007')}`, { headers: from() })).text();
    expect(filled).toContain('value="CLX/26-27/00007"');
    const not = await (await fetch(`${base}/withdraw?p=${encodeURIComponent('"><script>alert(1)</script>')}`, { headers: from() })).text();
    expect(not).not.toContain('alert(1)');
    expect((await fetch(`${base}/withdraw`, { method: 'PUT', headers: from() })).status).toBe(405);
  });

  it('says which field to fix, and keeps what was typed', async () => {
    const typed = { name: 'Lena & Co', purchase: 'my last order', email: 'lena@example.test' };
    const purchase = await withdraw(typed);
    expect(purchase.status).toBe(400);
    expect(purchase.page).toContain('That is not an invoice number, a payment id or a key.');
    expect(purchase.page).toContain('<a href="mailto:help@example.test">');
    expect(purchase.page).toContain('value="my last order" aria-invalid="true" aria-describedby="purchase-err" autofocus>');
    expect(purchase.page).toContain('value="Lena &amp; Co"');
    expect((await withdraw({ ...typed, purchase: 'CLX/26-27/00007', name: '' })).page).toContain('id="name-err"');
    expect((await withdraw({ ...typed, purchase: 'CLX/26-27/00007', email: 'lena' })).page).toContain('id="email-err"');
    expect((await withdraw({})).status).toBe(400);
  });

  it('in time is taken with the time it was sent, confirmed on the page and by email, once', async () => {
    const { p } = await sale('lena.w@example.test');
    const before = mails.length;
    const sent = { name: 'Lena Vogt', purchase: ` ${p.id} `, email: 'lena.w@example.test' };
    const { status, page } = await withdraw(sent);
    expect(status).toBe(200);
    expect(page).toContain('<h1>We have your withdrawal</h1>');
    const number = /WDR\/\d\d-\d\d\/\d{5}/.exec(page)![0];
    expect(page).toMatch(/<dt>Sent<\/dt><dd>\d+ \w{3} \d{4}, \d+:\d\d [ap]m IST \(\d+ \w{3} \d{4}, \d\d:\d\d UTC\)<\/dd>/);
    expect(page).toContain(`<dt>Purchase</dt><dd>${p.id}</dd>`);
    expect(page).toContain('You sent it within the 14 days your purchase has, so we refund the full price you paid, USD 100.00,');
    expect(page).toContain('This confirmation is on its way to lena.w@example.test: please keep it.');

    const mail = await mailTo('lena.w@example.test', before);
    expect(mail.idem).toBe(`withdrawal/${number}`);
    expect(mail.body).toMatchObject({ from: 'Clokrix <billing@example.test>', bcc: ['help@example.test'], reply_to: 'help@example.test', subject: `Your withdrawal: ${number}` });
    const when = /<dt>Sent<\/dt><dd>([^<]+)<\/dd>/.exec(page)![1]!;
    for (const line of [`Reference: ${number}`, `Sent: ${when}`, 'Name: Lena Vogt', `Purchase: ${p.id}`, 'Confirmation to: lena.w@example.test', 'Phone: +91 00000 00000']) {
      expect(mail.body.text).toContain(line);
    }
    expect(mail.body.attachments).toBeUndefined();

    // Sent again just the same: the first stands, and no second email.
    const again = await withdraw({ ...sent, email: 'Lena.W@example.test' });
    expect(again.page).toContain(number);
    expect(again.page).toContain(when);
    await new Promise((d) => setTimeout(d, 400));
    expect(mails.slice(before).filter((m) => m.body.subject.startsWith('Your withdrawal')).length).toBe(1);
  });

  it('takes an invoice\'s number only with the email that invoice went to', async () => {
    const { invoice, key } = await sale('ines.w@example.test');
    // A number can be guessed from another: with any other email it finds nothing, as one that is
    // nobody's does.
    const other = await withdraw({ name: 'Someone', purchase: invoice, email: 'someone.w@example.test' });
    const nobody = await withdraw({ name: 'Someone', purchase: 'CLX/26-27/99999', email: 'someone.w@example.test' });
    for (const x of [other, nobody]) {
      expect(x.status).toBe(200);
      expect(x.page).toContain('We could not find that purchase yet. We look for it ourselves and write to you at someone.w@example.test within 2 working days.');
      expect(x.page).toContain('<a href="/withdraw">Send it again</a>');
    }
    expect((await withdraw({ name: 'Ines', purchase: invoice.replace(/\//g, '-'), email: 'Ines.W@example.test' })).page).toContain('so we refund the full price you paid');
    // The key, which nobody guesses, finds it with another email too; but it can be shared, so the
    // refund waits until the buyer is asked, whose own email is not told.
    const shared = (await withdraw({ name: 'Ines', purchase: key.toLowerCase(), email: 'ines.new@example.test' })).page;
    expect(shared).toContain('This is not the email we have for it, so we first make sure that it is yours; then we refund the full price you paid');
    expect(shared.toLowerCase()).not.toContain('ines.w@example.test');
  });

  it('after its days is taken too, and answered: 3 days, or 14 in the EU and the UK', async () => {
    const us = await sale('ann.w@example.test', 'US');
    const gb = await sale('tom.w@example.test', 'GB');
    const ann = { name: 'Ann', purchase: us.p.id, email: 'ann.w@example.test' };
    const tom = { name: 'Tom', purchase: gb.p.id, email: 'tom.w@example.test' };
    for (const x of [ann, tom]) expect((await withdraw(x)).page).toContain('so we refund the full price you paid');
    // As if both had been sent `days` later. (Not bought earlier: before 23 December 2026 everyone
    // had 14 days.) Sent again just the same, each shows as it stands.
    const later = async (days: number) => {
      const storage = await ledger();
      for (const x of [ann, tom]) await storage.exec('UPDATE withdrawals SET issued = issued + ? WHERE purchase = ?', days * 86400, x.purchase);
    };
    await later(5);
    const late = (await withdraw(ann)).page;
    expect(late).toContain('You sent it after the 3 days your purchase has for a change of mind.');
    expect(late).toContain('we fix or refund that, as you choose, at any time.');
    expect(late).not.toContain('we refund the full price');
    expect((await withdraw(tom)).page).toContain('within the 14 days your purchase has');
    await later(11);
    expect((await withdraw(tom)).page).toContain('after the 14 days your purchase has');
  });

  it('does not email strangers without end: past a few a day of no purchase known, the page is the confirmation', async () => {
    const storage = await ledger();
    await storage.exec('DELETE FROM withdrawals');
    const at = Math.floor(Date.now() / 1000);
    const fill = async (from: number, to: number) => {
      for (let i = from; i < to; i++) {
        await storage.exec(
          "INSERT INTO withdrawals (number, fy, seq, issued, name, email, purchase, doc, mailed) VALUES (?, 'x', ?, ?, 'N', 'n@example.test', 'pay_x', '{}', 1)",
          `x${i}`,
          i,
          at,
        );
      }
    };
    await fill(0, UNKNOWN_MAILED - 1);
    let before = mails.length;
    const stranger = (n: number) => ({ name: 'N', purchase: `pay_Unknown${n}`, email: `stranger${n}@example.test` });
    expect((await withdraw(stranger(1))).page).toContain('is on its way to stranger1@example.test');
    await mailTo('stranger1@example.test', before);
    before = mails.length;
    const held = await withdraw(stranger(2));
    expect(held.status).toBe(200);
    expect(held.page).toContain('This confirmation could not be emailed, so please keep this page: save or print it.');
    // Nor with a key, to an address its invoice did not go to; it is taken all the same.
    const { p, key } = await sale('mia.w@example.test');
    const elsewhere = await withdraw({ name: 'Mia', purchase: key, email: 'elsewhere.w@example.test' });
    expect(elsewhere.page).toContain('then we refund the full price you paid');
    expect(elsewhere.page).toContain('This confirmation could not be emailed');
    // To the address its invoice went to, it is still emailed.
    await withdraw({ name: 'Mia', purchase: p.id, email: 'mia.w@example.test' });
    await until(() => mails.slice(before).some((m) => m.body.subject.startsWith('Your withdrawal') && m.body.to[0] === 'mia.w@example.test'));
    expect(mails.slice(before).some((m) => ['stranger2@example.test', 'elsewhere.w@example.test'].includes(m.body.to[0]!))).toBe(false);
    // Past many more, none is taken: the page says where to write instead.
    await fill(UNKNOWN_MAILED, UNKNOWN_KEPT);
    const full = await withdraw(stranger(3));
    expect(full.status).toBe(429);
    expect(full.page).toContain('This form has taken all it can for today. Please email us at <a href="mailto:help@example.test">');
    expect(full.page).toContain('value="pay_Unknown3"');
    expect((await withdraw({ name: 'Mia R', purchase: p.id, email: 'mia.w@example.test' })).status).toBe(200);
    // Nor one purchase over and over: past a few in a day, its last one stands.
    const numbers = new Set<string>();
    for (let i = 0; i < SAME_KEPT + 3; i++) {
      numbers.add(/WDR\/\d\d-\d\d\/\d{5}/.exec((await withdraw({ name: `Mia ${i}`, purchase: p.id, email: 'mia.w@example.test' })).page)![0]);
    }
    expect(await storage.exec('SELECT COUNT(*) AS n FROM withdrawals WHERE lic IS NOT NULL')).toEqual([{ n: SAME_KEPT }]);
    expect(numbers.size).toBe(SAME_KEPT - 3);
    await storage.exec('DELETE FROM withdrawals');
  });

  it('is kept without Resend\'s key, or while it fails, and emailed once it can be', async () => {
    const { p } = await sale('zoe.w@example.test');
    await restart(LIVE_KEY_ID, mailVars());
    const off = await withdraw({ name: 'Zoe', purchase: p.id, email: 'zoe.w@example.test' });
    expect(off.page).toContain('This confirmation could not be emailed, so please keep this page');
    const before = mails.length;
    await restart(LIVE_KEY_ID, mailVars(), MAIL_KEY);
    // The ledger starts with the first request after the key is set.
    await fetch(`${base}/withdraw`, { headers: from() });
    const mail = await mailTo('zoe.w@example.test', before);
    expect(mail.body.subject).toMatch(/^Your withdrawal: WDR/);
    expect(mail.body.text).toContain(/<dt>Sent<\/dt><dd>([^<]+)<\/dd>/.exec(off.page)![1]!);
  });
});
