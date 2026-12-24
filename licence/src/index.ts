// Clokrix Pro's checkout and keys (2.5), and Clokrix's website around them (site.ts).
//
// The buyer's side, in a browser:
//   GET  /, /terms, /privacy, /refunds, /delivery, /contact
//                            the website: what Razorpay checks before it gives Live keys.
//   GET  /buy[?c=<claim>][&cur=inr|usd]
//                            the page that pays. `c` is the code of the app that opened it, which
//                            then turns Pro on by itself. ₹10,000 in India, $100 elsewhere, by the
//                            connection's country; `cur` is the buyer's choice of the other.
// With SITE set, those pages are only at SITE: asked for on another address (the workers.dev one
// 2.5.0's app opens), they send the browser there, so Razorpay sees payments from the website's
// own domain.
//   POST /order              {c?, cur?, name, email, country, state?, gstin?, business?, address?}:
//                            a Razorpay order, made when Pay is pressed, at the price in `cur` (INR
//                            or USD; by the buyer's country if not given), with the buyer's name
//                            (2.6), which Razorpay keeps with it, and their billing details, kept
//                            for the invoice (gst.ts).
//   POST /paid               where Razorpay's checkout sends a payment: checked, then the key, and
//                            the tax invoice emailed to the buyer (mail.ts).
//                            With `plan: 'monthly'` (3.4), a subscription instead, charged each
//                            month until cancelled: {subscription_id}. Only with MONTHLY set.
//   POST /razorpay/webhook   Razorpay's own word of a payment (or refund), in case the page closed.
//                            A refund turns the key off, and makes a credit note against the
//                            sale's invoice, emailed to the buyer. Each month a subscription is
//                            charged keeps its key on for that month, with an invoice of its own.
//   GET, POST /cancel        the page that cancels a monthly plan, with its key and the email its
//                            invoices go to: no more charges, Pro until the month ends.
//   GET, POST /withdraw[?p=<purchase>]
//                            the page that withdraws from a purchase (withdraw.ts, 2026-12-24):
//                            a name, the purchase (its invoice number, payment id or key; `p`
//                            fills it in) and an email. Kept with the time it was sent, and
//                            confirmed by email; a monthly plan it names stops being charged.
// The app's side, as JSON:
//   GET  /plans              {monthly}: whether the monthly plan is on offer; asked with nothing.
//   GET  /claim/<claim>      the key of the purchase the app opened, once paid; given once.
//   POST /activate           {key, pc, move?, about?}: Pro on this PC; answers a signed activation.
//   POST /release            {key, pc}: the key off this PC, for another to take.
//   POST /stop               {key, pc}: the monthly plan this PC's key is paid by, cancelled.
//   POST /check              {key, pc, about?}: still Pro here? (not if moved, released, refunded
//                            or cancelled, or a monthly key's month ended unpaid). A monthly key's
//                            answer has its activation signed again, for the month paid for. `about` (2.6) is what the app says of the PC (rules.ts,
//                            aboutPc), kept for the dashboard.
// The seller's side (2.5.5), in a browser: keys given, not sold (the owner, 2026-11-26: "build
// the key page"), only to the owner's own device (webauthn.ts; the owner: "Use some safety and
// privacy so only i can generate the key in whole jainav infotech"). Closed without a
// KEY_PAGE_PASSPHRASE of at least MIN_PASSPHRASE characters.
//   GET  /give               sets up the device's passkey, with that passphrase, while none is
//                            set up; then signs in with it.
//   POST /give/setup/start, /give/setup/finish
//                            the passkey made and kept: with the passphrase, while none is set up.
//                            WRONG_PER_HOUR wrong passphrases in an hour close setup for the rest
//                            of it.
//   POST /give/start         the challenge of a sign-in with the passkey, checked (fingerprint,
//                            face or PIN), for the requests below that ask for one.
//   POST /give/key           410: keys are given from the dashboard (2026-12-17).
//   POST /give/add/start, /give/add/finish
//                            another device's passkey (up to MAX_DEVICES), after a sign-in with one
//                            set up. The start also gives a code for the other device itself:
//   POST /give/add/code      {code}: the same ceremony, begun on the other device, once.
//   POST /give/devices       the devices set up, after a sign-in, with a pass for removing them;
//   POST /give/remove        {pass, by, id}: that device removed, within CHALLENGE_SECONDS of the
//                            sign-in. Not the last that signs in here.
// The owner's dashboard (2.6; the owner, 2026-11-27: "Make an admin panel dashboard where i can see
// keys which are currently in use and also including the system the key is in use and names of
// the person who owns that key"), signed in with the same passkeys:
//   GET  /dashboard          the page: nothing in it until a sign-in.
//   POST /dashboard/data     every key, with its PC and its buyer's name, email and phone (from
//                            Razorpay now, never kept), after a sign-in; or again with a pass.
//   POST /dashboard/cancel, /dashboard/restore, /dashboard/free, /dashboard/label
//                            {pass, by, at, lic, label?}: a key turned off or on again, taken off
//                            its PC, or named. Each answers a new pass; a pass is good for
//                            CHALLENGE_SECONDS, and none past DASH_SECONDS after the sign-in.
//   POST /dashboard/give     {name, email, country, state?, gstin?, business?, address?}: a new
//                            key, after a sign-in, given to that person, with its bill: GIV
//                            series, priced ₹0, emailed to them (the owner's accountant,
//                            2026-12-17). With {check: true} instead of a sign-in, only whether
//                            the details are good.
//   POST /dashboard/remove   {pass, by, at, lic}: a given key the owner cancelled, deleted; its
//                            bill kept.
//   POST /dashboard/invoice, /dashboard/mail
//                            {pass, by, at, lic, credit?}: a sold key's tax invoice (or with
//                            `credit`, its latest credit note), as a PDF, or emailed to its buyer
//                            again.
//   POST /dashboard/invoice/make
//                            {pass, by, at, lic, name, email, country, state?, gstin?, business?,
//                            address?}: an invoice now for a key sold before invoices were, to the
//                            buyer the owner names, emailed to them.
//   POST /dashboard/gst      {pass, by, at, month?}: a month's GST figures for the accountant
//                            (returns.ts), and the months there are: the latest without `month`.
//   POST /dashboard/complaint {pass, by, at, name, email, about?, text, received?, ack?}: a
//                            complaint recorded with its ticket (complaints.ts), its
//                            acknowledgement emailed at once with `ack`. The register comes with
//                            /dashboard/data, and with each of these:
//   POST /dashboard/complaint/ack, /hand, /resolve, /reopen {pass, by, at, number, resolution?}:
//                            its acknowledgement emailed (again), or marked as sent by hand; it
//                            resolved, saying how, or opened again.
//   POST /dashboard/withdrawal/mail, /close, /reopen {pass, by, at, number, closing?}:
//                            a withdrawal's confirmation emailed again; it closed without a
//                            refund, saying why, or opened again. The list of them comes with
//                            /dashboard/data, and with each of these.
//   POST /dashboard/backup   {pass, by, at}: every record in one file (backup.ts), for the owner
//                            to keep elsewhere. When the last was saved, and whether another is
//                            due, come with /dashboard/data.
//   POST /dashboard/backup/check {pass, by, at, file}: what a backup file holds and what of it is
//                            missing here, changing nothing.
//   POST /dashboard/backup/restore {file}, after a sign-in: that, put back.
// Clokrix itself (2.5.2, downloads.ts), from the R2 bucket the Release workflow fills:
//   GET  /download, /download/<tag>/<file>, /updates/latest.json
// The emails' moving logo (mail.ts), on any address, for any email app to fetch:
//   GET  /mail/clokrix-1.gif

import {
  cancelSubscription,
  capture,
  createOrder,
  createPlan,
  createSubscription,
  getPayment,
  getSubscription,
  listOrders,
  listPayments,
  listRefunds,
  note,
  paidFor,
  type Payment,
  type Razorpay,
  type Subscription,
} from './razorpay';
import { cancelledPage, cancelPage, checkoutPage, errorPage, keyPage, pageHeaders, paidPage, withdrawnPage, withdrawPage, type Typed } from './page';
import { dashboardPage } from './dashboard';
import mailLogo from './mail-logo.gif';
import { ALGS, authData, bytes, clientData, freshChallenge, newChallenge, ours, publicKey, signed, vouched } from './webauthn';
import { earlierPage, isEarlierPage, isSitePage, sitePage, type Seller } from './site';
import { download, isDownload } from './downloads';
import { shotAt } from './shots';
import { fontAt } from './fonts';
import { LEDGER_NAME, MAIL_TRIES, type KeyRow, type Ledger, type Paid, type Passkey } from './ledger';
import { billFrom, countryName, COUNTRIES, normalGstin, parseLut, type SellerTax } from './gst';
import { base64, MAIL_ART, mailer } from './mail';
import { invoiceFile, invoicePdf } from './pdf';
import { cleanMonth, monthOf, monthsOf, returnsCsv, returnsOf } from './returns';
import { ackBy, cleanNumber, cleanText, complaintFrom, resolveBy, sendAck, type Complaint, type Signer } from './complaints';
import { cleanReference, isSettled, purchaseNamed, refundBy, sentLines, standing, whatNext, withdrawalFrom } from './withdraw';
import { backupName, countsOf, openBackup, pack, type Backup, type Since } from './backup';
import {
  aboutPc,
  b64url,
  chosenCurrency,
  cleanName,
  chosenPlan,
  chosenProduct,
  currencyFor,
  DASH_SECONDS,
  deviceName,
  GRACE_DAYS,
  hmacHex,
  isClaim,
  isPc,
  MAX_DEVICES,
  MIN_PASSPHRASE,
  newCode,
  normalCode,
  normalKey,
  priceOf,
  same,
  samePassphrase,
  signActivation,
  setupId,
  signingKey,
  unb64,
  type Activation,
  type Currency,
  type Product,
} from './rules';

export { Ledger } from './ledger';

interface Env {
  LEDGER: DurableObjectNamespace<Ledger>;
  /** Clokrix's installers and the updater's manifest (2.5.2); the Release workflow fills it. */
  DOWNLOADS?: R2Bucket;
  SELLER?: string;
  /** The website's address (https://host), where its pages are served; unset, they are served
   * anywhere. */
  SITE?: string;
  /** How to reach the seller, for the website's pages. */
  CONTACT_EMAIL?: string;
  CONTACT_PHONE?: string;
  CONTACT_ADDRESS?: string;
  /** When the seller answers ("9:00 am to 6:00 pm IST, Monday to Saturday"), the company's CIN,
   * and its Grievance Officer ("<name>, <title>"), for the website's pages. */
  CONTACT_HOURS?: string;
  CIN?: string;
  GRIEVANCE_OFFICER?: string;
  /** Razorpay's API; the tests point it at their stand-in. */
  RAZORPAY_API?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  /** "on" once Razorpay's Subscriptions are open on the seller's account: the checkout and the
   * website then offer the monthly plan beside the lifetime key. */
  MONTHLY?: string;
  LICENCE_SIGNING_KEY?: string;
  /** The key page's passphrase (2.5.5); unset or shorter than MIN_PASSPHRASE, the page is
   * closed. */
  KEY_PAGE_PASSPHRASE?: string;
  /** The seller's GSTIN: unset, sales get no tax invoice (gst.ts). */
  GSTIN?: string;
  /** The Letter of Undertaking for exports without IGST: "2026-27:<its ARN>" (gst.ts). */
  GST_LUT?: string;
  /** How invoices are emailed (mail.ts): Resend's API (the tests' stand-in), its key (a secret),
   * and who they come from. */
  MAIL_API?: string;
  MAIL_API_KEY?: string;
  MAIL_FROM?: string;
}

/** The seller's tax details for invoices; null without a GSTIN (or one that is not one). */
function sellerTax(env: Env): SellerTax | null {
  const gstin = normalGstin(env.GSTIN);
  if (!gstin) return null;
  return {
    name: env.SELLER || 'Clokrix',
    gstin,
    address: env.CONTACT_ADDRESS?.trim() || undefined,
    email: env.CONTACT_EMAIL?.trim() || undefined,
    cin: env.CIN?.trim() || undefined,
    phone: env.CONTACT_PHONE?.trim() || undefined,
    website: siteHost(env),
    lut: parseLut(env.GST_LUT),
  };
}

/** Every country a buyer can be billed in, by name, for the checkout's list. */
function countries(): Array<[string, string]> {
  return [...COUNTRIES].map((c): [string, string] => [c, countryName(c)]).sort((a, b) => a[1].localeCompare(b[1], 'en'));
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

function nonce(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

function html(status: number, n: string, body: string): Response {
  return new Response(body, { status, headers: pageHeaders(n) });
}

/** The checkout runs on Razorpay's Live keys: real payments. Keys bought before, under Test keys,
 * then no longer turn Pro on (the owner, 2026-11-16: "Cancel test keys at go-live"). */
function live(env: Env): boolean {
  return (env.RAZORPAY_KEY_ID ?? '').startsWith('rzp_live_');
}

function seller(env: Env): Seller {
  return {
    name: env.SELLER || 'Clokrix',
    email: env.CONTACT_EMAIL?.trim() || undefined,
    phone: env.CONTACT_PHONE?.trim() || undefined,
    address: env.CONTACT_ADDRESS?.trim() || undefined,
    gstin: normalGstin(env.GSTIN) ?? undefined,
    cin: env.CIN?.trim() || undefined,
    hours: env.CONTACT_HOURS?.trim() || undefined,
    officer: env.GRIEVANCE_OFFICER?.trim() || undefined,
  };
}

/** SITE's host (clokrix.example.com), for invoices; undefined when unset or not an address. */
function siteHost(env: Env): string | undefined {
  const o = siteOrigin(env);
  return o ? new URL(o).host : undefined;
}

/** SITE's origin, or null when unset or not an address. */
function siteOrigin(env: Env): string | null {
  if (!env.SITE) return null;
  try {
    return new URL(env.SITE).origin;
  } catch {
    return null;
  }
}

/** The buyer's currency: the one they chose (`cur`), else by their connection's country, as
 * Cloudflare gives it in CF-IPCountry and in request.cf (the header first, so the tests can set
 * it). Either way it picks only the price shown first: the page offers the other. */
function currency(req: Request, chosen: unknown): Currency {
  return chosenCurrency(chosen) ?? currencyFor(req.headers.get('CF-IPCountry') ?? (req.cf?.country as string | undefined));
}

function razorpay(env: Env): Razorpay | null {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) return null;
  return { api: env.RAZORPAY_API || 'https://api.razorpay.com', keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET };
}

async function body(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const v: unknown = await req.json();
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** A captured payment for `orderId`, capturing one only authorised; null if it is not paid in full. */
async function settled(r: Razorpay, paymentId: string, orderId: string): Promise<Payment | null> {
  let p = await getPayment(r, paymentId);
  if (p.status === 'authorized' && p.order_id === orderId) p = await capture(r, p);
  return paidFor(p, orderId) ? p : null;
}

/** The monthly plan is offered (Env.MONTHLY). Turned off again, plans already running go on. */
function monthlyOpen(env: Env): boolean {
  return env.MONTHLY?.trim().toLowerCase() === 'on';
}

const DAY = 86_400;

/** The month a subscription's charge paid for. Razorpay names it once the charge is counted; for
 * the moment before that, a month from now, made right by the webhook's word. */
function monthPaid(s: Subscription, now = Math.floor(Date.now() / 1000)): { start: number; until: number } {
  const start = s.current_start ?? now;
  if (s.current_end && s.current_end > now) return { start, until: s.current_end };
  const d = new Date(start * 1000);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return { start, until: Math.floor(d.getTime() / 1000) };
}

/** Whether a monthly key whose month looks over here is paid for by Razorpay's word, asked now:
 * its own word of the last month never came, or came after the backup these records were put back
 * from. The month is kept then. */
async function caughtUp(env: Env, ledger: DurableObjectStub<Ledger>, key: string): Promise<boolean> {
  const r = razorpay(env);
  const plan = r ? await ledger.planOf(key) : null;
  if (!r || !plan) return false;
  const s = await getSubscription(r, plan.id).catch(() => null);
  if (s?.status !== 'active' || !s.current_end || s.current_end <= Date.now() / 1000) return false;
  await ledger.renewed(plan.id, s.current_end);
  return true;
}

/** A payment taken since a backup was saved, as Razorpay lists it. */
interface PaidSince {
  id: string;
  at: number | null;
  amount: number;
  currency: string;
  email: string | null;
}

/** What Razorpay has had since `file` was saved that neither the file nor the ledger has: the
 * payments, and the payments refunded. Null when Razorpay cannot be asked. */
async function sinceSaved(r: Razorpay | null, ledger: DurableObjectStub<Ledger>, file: Backup): Promise<{ paid: PaidSince[]; refunded: string[] } | null> {
  if (!r) return null;
  const has = new Set([...file.tables.licences, ...file.tables.months].map((x) => x.payment));
  const credited = new Set(file.tables.credits.map((x) => x.refund));
  try {
    const [pays, refunds] = await Promise.all([listPayments(r, file.saved - 3600), listRefunds(r, file.saved - 3600)]);
    const paid = pays.filter((p) => typeof p?.id === 'string' && (p.status === 'captured' || p.status === 'refunded') && !has.has(p.id));
    const back = refunds.filter((x) => typeof x?.id === 'string' && typeof x.payment_id === 'string' && !credited.has(x.id));
    const left = await ledger.unknown(
      paid.map((p) => p.id),
      back.map((x) => x.id),
    );
    return {
      paid: paid
        .filter((p) => left.payments.includes(p.id))
        .map((p) => ({ id: p.id, at: p.created_at ?? null, amount: p.amount, currency: p.currency, email: p.email || null })),
      refunded: back.filter((x) => left.refunds.includes(x.id)).map((x) => x.payment_id),
    };
  } catch {
    return null;
  }
}

/** Razorpay's plan for this product and currency, made the first time one is needed: Test keys'
 * and Live keys' apart, and a new price a new plan. */
async function planFor(r: Razorpay, ledger: DurableObjectStub<Ledger>, env: Env, product: Product, cur: Currency): Promise<string> {
  const name = `${live(env) ? 'live' : 'test'}:${product}:${cur}:${priceOf(product, cur, 'monthly').amount}`;
  return (await ledger.plan(name)) ?? (await ledger.keepPlan(name, await createPlan(r, product, cur)));
}

/** What an activation says for a key on `pc`: for a monthly key, until when. */
function says(lic: string, pc: string, product: Product, paid: Paid | null): Activation {
  return {
    v: 1,
    lic,
    pc,
    edition: 'pro',
    issued: Math.floor(Date.now() / 1000),
    ...(product === 'mac' ? { platform: 'mac' as const } : {}),
    ...(paid ? { until: paid.until + (paid.ending ? 0 : GRACE_DAYS * DAY), renews: paid.until, ...(paid.ending ? { ending: true as const } : {}) } : {}),
  };
}

/** A buyer as Razorpay has them: what they typed into its window, and the name at checkout. */
interface Buyer {
  name: string | null;
  email: string | null;
  phone: string | null;
}

/** A key as the dashboard shows it: its PC by a short code of its hash, never the hash itself. */
function shown(k: KeyRow, buyer: Buyer | null) {
  const source = k.payment.startsWith('given:') ? 'given' : k.test ? 'test' : 'bought';
  return {
    lic: k.lic,
    key: k.key,
    source,
    payment: source === 'given' ? null : k.payment,
    order: k.order,
    issued: k.issued,
    pc: k.pc ? k.pc.slice(0, 8).toUpperCase() : null,
    activated: k.activated,
    moved: k.moved,
    checked: k.checked,
    about: k.about,
    revoked: k.revoked,
    revokedBy: k.revokedBy,
    amount: k.amount,
    currency: k.currency,
    label: k.label,
    product: k.product,
    sub: k.sub,
    invoice: k.invoice,
    credits: k.credits,
    buyer,
  };
}

/** Every key for the dashboard, each bought one with its buyer, read from Razorpay's lists now
 * (`razorpay`: 'ok', 'off' without Razorpay's keys, or 'failed' when it could not be read: the
 * keys come anyway). A price not kept yet is kept from the list. */
async function dashboard(ledger: DurableObjectStub<Ledger>, r: Razorpay | null) {
  const rows = await ledger.all();
  const sold = rows.filter((k) => !k.payment.startsWith('given:'));
  const buyers = new Map<string, Buyer>();
  let state: 'ok' | 'off' | 'failed' = r ? 'ok' : 'off';
  if (r && sold.length > 0) {
    try {
      // From two days before the first sale: its order and payment came a little before its key.
      const from = Math.min(...sold.map((k) => k.issued)) - 2 * 86_400;
      const [pays, ords] = await Promise.all([listPayments(r, from), listOrders(r, from)]);
      const named = new Map(ords.map((o) => [o.id, note(o.notes, 'name')]));
      for (const p of pays) {
        if (typeof p?.id !== 'string') continue;
        const str = (v: unknown) => (typeof v === 'string' && v ? v : null);
        buyers.set(p.id, {
          name: cleanName(note(p.notes, 'name') ?? (p.order_id ? named.get(p.order_id) : null)),
          email: str(p.email),
          phone: str(p.contact),
        });
        const k = sold.find((x) => x.payment === p.id);
        if (k && k.amount === null && typeof p.amount === 'number' && typeof p.currency === 'string') {
          await ledger.setPrice(k.lic, p.amount, p.currency);
          k.amount = p.amount;
          k.currency = p.currency;
        }
      }
    } catch {
      state = 'failed';
    }
  }
  return { keys: rows.map((k) => shown(k, buyers.get(k.payment) ?? null)), razorpay: state };
}

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    const ledger = env.LEDGER.get(env.LEDGER.idFromName(LEDGER_NAME));
    const ip = req.headers.get('CF-Connecting-IP') ?? 'local';
    const path = url.pathname;
    const n = nonce();

    // The website's screenshots (3.0), kept a year: a new picture comes under a new address.
    const pic = path.startsWith('/shots/') ? shotAt(path) : null;
    if (pic && (req.method === 'GET' || req.method === 'HEAD')) {
      return new Response(req.method === 'HEAD' ? null : pic.bytes, {
        headers: {
          'Content-Type': 'image/webp',
          'Content-Length': String(pic.bytes.byteLength),
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    // The website's display font (3.2), the same way.
    const font = path.startsWith('/fonts/') ? fontAt(path) : null;
    if (font && (req.method === 'GET' || req.method === 'HEAD')) {
      return new Response(req.method === 'HEAD' ? null : font, {
        headers: {
          'Content-Type': 'font/woff2',
          'Content-Length': String(font.byteLength),
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    // Kept a year by whoever fetches it: a new picture comes under a new name (MAIL_ART).
    if (path === MAIL_ART && (req.method === 'GET' || req.method === 'HEAD')) {
      return new Response(req.method === 'HEAD' ? null : mailLogo, {
        headers: {
          'Content-Type': 'image/gif',
          'Content-Length': String(mailLogo.byteLength),
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    if (path === '/razorpay/webhook') {
      if (req.method !== 'POST') return json(405, { error: 'not-allowed' });
      const secret = env.RAZORPAY_WEBHOOK_SECRET;
      const raw = await req.text();
      const sig = req.headers.get('X-Razorpay-Signature') ?? '';
      if (!secret || !same(await hmacHex(secret, raw), sig)) return json(400, { error: 'signature' });
      let event: { event?: string; payload?: Record<string, { entity?: Record<string, unknown> }> };
      try {
        event = JSON.parse(raw);
      } catch {
        return json(400, { error: 'body' });
      }
      const payment = event.payload?.payment?.entity as unknown as Payment | undefined;
      const sub = event.payload?.subscription?.entity as unknown as Subscription | undefined;
      if (event.event?.startsWith('subscription.') && typeof sub?.id === 'string') {
        const price = await ledger.subPrice(sub.id);
        if (price) {
          if (event.event === 'subscription.charged' && payment?.status === 'captured' && payment.amount === price.amount && payment.currency === price.currency) {
            const m = monthPaid(sub);
            await ledger.month(sub.id, payment.id, m.start, m.until, !live(env), sellerTax(env));
          }
          if (typeof sub.status === 'string') await ledger.subStatus(sub.id, sub.status);
        }
        return json(200, { ok: true });
      }
      if ((event.event === 'payment.captured' || event.event === 'order.paid') && payment?.order_id) {
        if (paidFor(payment, payment.order_id)) {
          await ledger.issue(payment.order_id, payment.id, !live(env), payment.amount, payment.currency, sellerTax(env));
        }
      } else if (event.event === 'refund.processed' || event.event === 'payment.refunded') {
        const refund = event.payload?.refund?.entity;
        const id = (refund?.payment_id as string | undefined) ?? payment?.id;
        if (id) {
          // A month refunded ends its plan too, so the buyer is not charged again.
          const plan = await ledger.subOfPayment(id);
          const r = plan ? razorpay(env) : null;
          if (plan && r) await cancelSubscription(r, plan, true).catch(() => null);
          if (plan) await ledger.subEnding(plan);
          await ledger.revoke(id);
          // Its credit note: Razorpay's refund by its id and amount, when its word gives them.
          const rid = typeof refund?.id === 'string' && refund.id ? refund.id : null;
          const amount = typeof refund?.amount === 'number' && Number.isInteger(refund.amount) ? refund.amount : null;
          await ledger.credit(id, rid, amount, sellerTax(env));
        }
      }
      // Anything else signed is taken and left alone, so Razorpay does not send it again.
      return json(200, { ok: true });
    }

    // Downloads and update checks: on every address, and not counted against purchases.
    if (isDownload(path)) return download(req, env.DOWNLOADS);

    const s = seller(env);
    const at = { nonce: n, seller: s.name };
    const isPage = ['/buy', '/cancel', '/withdraw', '/give', '/dashboard'].includes(path) || isSitePage(path) || isEarlierPage(path);
    const origin = siteOrigin(env);
    // By host: Cloudflare, not this, sends http to https.
    if (isPage && origin && url.host !== new URL(origin).host && (req.method === 'GET' || req.method === 'HEAD')) {
      // 302, not 301: a browser would keep a permanent one even after the website moved.
      return Response.redirect(`${origin}${path}${url.search}`, 302);
    }

    if (!(await ledger.hit(ip))) return json(429, { error: 'too-many' });

    if (isSitePage(path)) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'not-allowed' });
      return html(200, n, sitePage(path, s, n, currency(req, null), monthlyOpen(env)));
    }
    const was = isEarlierPage(path) ? earlierPage(path, s, n) : null;
    if (was) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'not-allowed' });
      return html(200, n, was);
    }

    if (path === '/buy') {
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'not-allowed' });
      const c = url.searchParams.get('c');
      if (c !== null && !isClaim(c)) return html(400, n, errorPage(at, 'Not a Clokrix link', 'Open Buy Pro in Clokrix again.'));
      if (c) {
        const key = await ledger.keyOf(c);
        if (key) return html(200, n, paidPage({ ...at, key, fromApp: true }));
      }
      const r = razorpay(env);
      if (!r) return html(503, n, errorPage(at, 'Not open yet', 'Clokrix Pro cannot be bought here yet.'));
      // The order is made when Pay is pressed, not for every look at the page.
      const country = (req.headers.get('CF-IPCountry') ?? (req.cf?.country as string | undefined) ?? '').toUpperCase();
      return html(
        200,
        n,
        checkoutPage({
          ...at,
          keyId: r.keyId,
          claim: c,
          currency: currency(req, url.searchParams.get('cur')),
          country: COUNTRIES.has(country) ? country : null,
          countries: countries(),
          product: chosenProduct(url.searchParams.get('p')),
          monthly: monthlyOpen(env),
          plan: monthlyOpen(env) ? chosenPlan(url.searchParams.get('plan')) : 'lifetime',
        }),
      );
    }

    // What the app may offer: asked with nothing in it (3.4).
    if (path === '/plans') {
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'not-allowed' });
      return json(200, { monthly: monthlyOpen(env) && razorpay(env) !== null });
    }

    // Cancelling a monthly plan: as easy as starting it, from here or from the app (/stop).
    if (path === '/cancel') {
      if (req.method === 'GET' || req.method === 'HEAD') return html(200, n, cancelPage(at));
      if (req.method !== 'POST') return json(405, { error: 'not-allowed' });
      const r = razorpay(env);
      if (!r) return html(503, n, errorPage(at, 'Not open yet', 'Clokrix Pro cannot be bought here yet.'));
      const form = await req.formData().catch(() => null);
      const key = normalKey(String(form?.get('key') ?? ''));
      const plan = key ? await ledger.subFor(key, { email: String(form?.get('email') ?? '') }) : null;
      // The same answer whatever is wrong: a key is not looked up for whoever asks.
      if (!plan) return html(404, n, cancelPage({ ...at, wrong: true }));
      if (!plan.ending) {
        try {
          await cancelSubscription(r, plan.id);
        } catch {
          return html(502, n, errorPage(at, 'Not cancelled yet', 'Razorpay did not answer. Try again in a minute, or write to the seller.'));
        }
        await ledger.subEnding(plan.id);
      }
      return html(200, n, cancelledPage({ ...at, until: plan.until }));
    }

    // Withdrawing from a purchase (withdraw.ts): kept as it was sent whatever it names, with when,
    // and confirmed on the page and by email.
    if (path === '/withdraw') {
      const form = { ...at, email: s.email };
      if (req.method === 'GET' || req.method === 'HEAD') {
        return html(200, n, withdrawPage({ ...form, typed: { purchase: purchaseNamed(url.searchParams.get('p')) ?? '' } }));
      }
      if (req.method !== 'POST') return json(405, { error: 'not-allowed' });
      const f = await req.formData().catch(() => null);
      const said = (k: keyof Typed): string => String(f?.get(k) ?? '').slice(0, 254);
      const typed: Typed = { name: said('name'), purchase: said('purchase'), email: said('email') };
      const w = withdrawalFrom({ ...typed });
      if ('error' in w) return html(400, n, withdrawPage({ ...form, typed, wrong: w.error }));
      const got = await ledger.withdraw(w, { name: s.name, email: s.email, phone: s.phone });
      if (!got) return html(429, n, withdrawPage({ ...form, typed, wrong: 'busy' }));
      // Its monthly plan is charged no more, from now: the refund itself, later, ends the plan too.
      const r = got.plan ? razorpay(env) : null;
      if (got.plan && r) {
        const stopped = await cancelSubscription(r, got.plan).catch(() => null);
        if (stopped) await ledger.subEnding(got.plan);
      }
      const now = (await ledger.withdrawal(got.withdrawal.number)) ?? got.withdrawal;
      // Held back, or with no way to email it: this page is then the one to keep.
      const mailed = mailer(env) && (now.mailed !== null || now.tries < MAIL_TRIES) ? now.email : null;
      return html(200, n, withdrawnPage({ ...at, sent: sentLines(now), next: whatNext(now), found: now.bought !== null, mailed }));
    }

    if (path === '/order') {
      if (req.method !== 'POST') return json(405, { error: 'not-allowed' });
      const r = razorpay(env);
      if (!r) return json(503, { error: 'not-open' });
      const b = await body(req);
      const c = b?.c ?? null;
      if (c !== null && !isClaim(c as string)) return json(400, { error: 'claim' });
      const claim = c as string | null;
      // The buyer's name (2.6), for the owner's dashboard: kept by Razorpay with the order.
      const name = cleanName(b?.name);
      if (!name) return json(400, { error: 'name' });
      // And their billing details, for the invoice.
      const cur = currency(req, b?.cur);
      const bill = billFrom(b ?? {}, cur);
      if ('error' in bill) return json(400, { error: bill.error });
      const product = chosenProduct(b?.product);
      if (chosenPlan(b?.plan) === 'monthly') {
        if (!monthlyOpen(env)) return json(409, { error: 'no-monthly' });
        // The month's price in rupees is India's only.
        if (cur === 'INR' && bill.country !== 'IN') return json(400, { error: 'currency' });
        let sub: string;
        try {
          sub = await createSubscription(r, await planFor(r, ledger, env, product, cur), claim, name, product);
        } catch {
          return json(502, { error: 'razorpay' });
        }
        await ledger.addSub(sub, claim, bill, product, priceOf(product, cur, 'monthly').amount, cur);
        return json(200, { subscription_id: sub });
      }
      let order: string;
      try {
        order = await createOrder(r, `clokrix-${n.slice(0, 20)}`, claim, cur, name, product);
      } catch {
        return json(502, { error: 'razorpay' });
      }
      await ledger.addOrder(order, claim, bill);
      return json(200, { order_id: order });
    }

    if (path === '/paid') {
      if (req.method !== 'POST') return json(405, { error: 'not-allowed' });
      const r = razorpay(env);
      if (!r) return html(503, n, errorPage(at, 'Not open yet', 'Clokrix Pro cannot be bought here yet.'));
      const form = await req.formData().catch(() => null);
      const paymentId = String(form?.get('razorpay_payment_id') ?? '');
      const orderId = String(form?.get('razorpay_order_id') ?? '');
      const sig = String(form?.get('razorpay_signature') ?? '');
      const subId = String(form?.get('razorpay_subscription_id') ?? '');
      const sorry = 'If you were charged, the key comes by itself within minutes: open Buy Pro in Clokrix again, or write to the seller with your Razorpay receipt.';
      if (subId) {
        // The first month of a plan: Razorpay signs the payment and the subscription together.
        const price = await ledger.subPrice(subId);
        if (!paymentId || !price || !same(await hmacHex(r.keySecret, `${paymentId}|${subId}`), sig)) {
          return html(400, n, errorPage(at, 'Payment not confirmed', sorry));
        }
        let p: Payment;
        let plan: Subscription;
        try {
          [p, plan] = await Promise.all([getPayment(r, paymentId), getSubscription(r, subId)]);
          if (p.status === 'authorized' && p.amount === price.amount) p = await capture(r, p);
        } catch {
          return html(502, n, errorPage(at, 'Payment not confirmed yet', sorry));
        }
        if (p.status !== 'captured' || p.amount !== price.amount || p.currency !== price.currency) {
          return html(402, n, errorPage(at, 'Payment not complete', sorry));
        }
        const m = monthPaid(plan);
        const l = await ledger.month(subId, p.id, m.start, m.until, !live(env), sellerTax(env));
        if (!l) return html(400, n, errorPage(at, 'Payment not confirmed', sorry));
        const inv = await ledger.invoiceOf(l.lic);
        return html(200, n, paidPage({ ...at, key: l.key, fromApp: await ledger.subFromApp(subId), mailedTo: inv && mailer(env) ? inv.bill.email : null, renews: m.until }));
      }
      if (!paymentId || !orderId || !same(await hmacHex(r.keySecret, `${orderId}|${paymentId}`), sig)) {
        return html(400, n, errorPage(at, 'Payment not confirmed', sorry));
      }
      if (!(await ledger.hasOrder(orderId))) return html(400, n, errorPage(at, 'Payment not confirmed', sorry));
      let paid: Payment | null;
      try {
        paid = await settled(r, paymentId, orderId);
      } catch {
        return html(502, n, errorPage(at, 'Payment not confirmed yet', sorry));
      }
      if (!paid) return html(402, n, errorPage(at, 'Payment not complete', sorry));
      const l = await ledger.issue(orderId, paid.id, !live(env), paid.amount, paid.currency, sellerTax(env));
      if (!l) return html(400, n, errorPage(at, 'Payment not confirmed', sorry));
      const inv = await ledger.invoiceOf(l.lic);
      const mailedTo = inv && mailer(env) ? inv.bill.email : null;
      return html(200, n, paidPage({ ...at, key: l.key, fromApp: await ledger.fromApp(orderId), mailedTo }));
    }

    if (path === '/give' || path.startsWith('/give/') || path === '/dashboard' || path.startsWith('/dashboard/')) {
      const set = (env.KEY_PAGE_PASSPHRASE ?? '').trim();
      const open = set.length >= MIN_PASSPHRASE;
      // A passkey belongs to the setup passphrase it was let in under: a new one starts again.
      const setup = await setupId(set);
      // The website a passkey is for, as the browser sees it.
      const rpId = url.hostname;
      const now = Math.floor(Date.now() / 1000);
      if (path === '/give') {
        if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'not-allowed' });
        if (!open) return html(503, n, errorPage(at, 'Not open', 'Nothing is here.'));
        const ready = (await ledger.passkeys(setup)).some((p) => p.rp === rpId);
        return html(200, n, keyPage({ ...at, mode: ready ? 'sign-in' : 'setup' }));
      }
      if (path === '/dashboard') {
        if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'not-allowed' });
        if (!open) return html(503, n, errorPage(at, 'Not open', 'Nothing is here.'));
        const ready = (await ledger.passkeys(setup)).some((p) => p.rp === rpId);
        return html(200, n, dashboardPage({ ...at, ready, countries: countries() }));
      }
      if (req.method !== 'POST') return json(405, { error: 'not-allowed' });
      if (!open) return json(503, { error: 'not-open' });
      const b = (await body(req)) ?? {};

      // Every passkey set up (on any of the checkout's addresses), and those for this website.
      const all = await ledger.passkeys(setup);
      const passkeys = all.filter((p) => p.rp === rpId);
      // The same name for everyone, and a random user id: nothing about the owner.
      const making = async (kind: 'create' | 'add', challenge?: string) => ({
        challenge: challenge ?? (await newChallenge(set, kind, now)),
        rp: { id: rpId, name: 'Clokrix' },
        user: { id: b64url(crypto.getRandomValues(new Uint8Array(16))), name: 'Clokrix Pro keys' },
        algs: ALGS,
        exclude: all.map((p) => p.id),
      });

      /** A passkey this browser just made, for a challenge of `kind` (`create` at setup, `add` for
       * another device): the passkey to keep, or why it is refused. */
      const made = async (kind: 'create' | 'add'): Promise<Passkey | string> => {
        const id = typeof b.id === 'string' && /^[A-Za-z0-9_-]{16,1364}$/.test(b.id) ? b.id : null;
        const spki = bytes(b.spki);
        const auth = bytes(b.authenticatorData);
        const client = bytes(b.clientDataJSON);
        const alg = typeof b.alg === 'number' ? b.alg : NaN;
        if (!id || !spki || !auth || !client) return 'body';
        const c = clientData(client);
        if (!c || !ours(c, 'webauthn.create', url.origin) || !(await freshChallenge(set, kind, c.challenge, now))) return 'ceremony';
        const a = authData(auth);
        if (!a || !(await vouched(a, rpId))) return 'authenticator';
        if (!(await publicKey(spki, alg))) return 'algorithm';
        if (!(await ledger.useChallenge(c.challenge))) return 'ceremony';
        const name = deviceName(req.headers.get('User-Agent'), b.attachment, b.transports);
        return { id, rp: rpId, spki: b64url(spki), alg, count: a.count, setup, name };
      };

      /** A sign-in with a passkey set up here: the passkey, once all is checked and the
       * challenge used; null if it is not one. No wait after failures: a passkey's signature
       * cannot be guessed, and a wait would let anyone keep the owner out. */
      const signedIn = async (): Promise<Passkey | null> => {
        const pk = passkeys.find((p) => p.id === b.id);
        const auth = bytes(b.authenticatorData);
        const client = bytes(b.clientDataJSON);
        const sig = bytes(b.signature, 1024);
        if (!pk || !auth || !client || !sig) return null;
        const c = clientData(client);
        if (!c || !ours(c, 'webauthn.get', url.origin) || !(await freshChallenge(set, 'get', c.challenge, now))) return null;
        const a = authData(auth);
        const key = await publicKey(unb64(pk.spki), pk.alg);
        if (!a || !key || !(await vouched(a, rpId)) || !(await signed(key, pk.alg, auth, client, sig))) return null;
        // A counter that did not go up is a copy of the passkey (authenticators without one say 0).
        if ((a.count !== 0 || pk.count !== 0) && a.count <= pk.count) return null;
        // Last, once all else holds: a sign-in sent again finds its challenge used.
        if (!(await ledger.useChallenge(c.challenge))) return null;
        // A sign-in from another device in the browser's window names no device.
        await ledger.signedIn(pk.id, a.count, deviceName(req.headers.get('User-Agent'), b.attachment));
        return pk;
      };

      if (path === '/give/setup/start' || path === '/give/setup/finish') {
        // Waiting, the right passphrase is refused too: otherwise the wait would not slow guessing.
        if (!(await ledger.passphraseTaken())) return json(429, { error: 'wait' });
        if (typeof b.passphrase !== 'string' || !(await samePassphrase(b.passphrase.trim(), set))) {
          await ledger.wrongPassphrase();
          return json(403, { error: 'passphrase' });
        }
        // The passphrase sets up the first device only; more are added from a device set up.
        if (all.length > 0) return json(409, { error: 'set-up' });
        if (path === '/give/setup/start') return json(200, await making('create'));
        const p = await made('create');
        if (typeof p === 'string') return json(400, { error: p });
        return (await ledger.addPasskey(p, true)) ? json(200, { ok: true }) : json(409, { error: 'set-up' });
      }

      if (path === '/give/start') {
        if (passkeys.length === 0) return json(409, { error: 'not-set-up' });
        return json(200, { challenge: await newChallenge(set, 'get', now), rpId, ids: passkeys.map((p) => p.id) });
      }

      // Keys are given from the dashboard, with the billing details of the person each is given
      // to, and a bill (2026-12-17): the key page gives none.
      if (path === '/give/key') return json(410, { error: 'dashboard' });

      // Another device (2.5.5; the owner, 2026-11-26: "A backup device for the key page"): only
      // after a sign-in with a device set up, which gives the challenge the new passkey answers.
      if (path === '/give/add/start') {
        if (!(await signedIn())) return json(403, { error: 'passkey' });
        if (all.length >= MAX_DEVICES) return json(409, { error: 'devices' });
        const o = await making('add');
        // The same challenge by a short name, to type on the other device itself.
        const code = newCode();
        await ledger.addCode(code, o.challenge);
        return json(200, { ...o, code });
      }

      // The other device itself, with the code a device set up showed (the owner, 2026-11-27,
      // when the browser's window on the PC could not reach another: "It throws an error"). No
      // Bluetooth or browser window between the two. The code names that sign-in's challenge,
      // once, while the challenge is good; its passkey is then checked as any other's.
      if (path === '/give/add/code') {
        const code = normalCode(b.code);
        if (!code) return json(400, { error: 'code' });
        if (all.length >= MAX_DEVICES) return json(409, { error: 'devices' });
        const challenge = await ledger.takeCode(code);
        if (!challenge || !(await freshChallenge(set, 'add', challenge, now))) return json(403, { error: 'code' });
        return json(200, await making('add', challenge));
      }

      if (path === '/give/add/finish') {
        const p = await made('add');
        if (typeof p === 'string') return json(400, { error: p });
        if (!(await ledger.addPasskey(p, false))) return json(409, { error: 'devices' });
        return json(200, { ok: true, devices: all.length + 1 });
      }

      // Removing a device (the owner, 2026-11-27: "build the remove device option"), one that is
      // lost or in the wrong hands, without starting again under a new passphrase. The devices
      // come after a sign-in, with a pass for removing them: a challenge of its own kind, named
      // for the passkey that signed in, good while that passkey is set up, for CHALLENGE_SECONDS.
      const listed = async () =>
        (await ledger.devices(setup)).map((d) => ({ id: d.id, name: d.name, created: d.created, used: d.used, here: d.rp === rpId }));
      if (path === '/give/devices') {
        const pk = await signedIn();
        if (!pk) return json(403, { error: 'passkey' });
        return json(200, { pass: await newChallenge(set, `remove:${pk.id}`, now), by: pk.id, devices: await listed() });
      }

      if (path === '/give/remove') {
        const by = typeof b.by === 'string' && b.by.length <= 1364 ? b.by : null;
        if (!by || typeof b.pass !== 'string' || !(await freshChallenge(set, `remove:${by}`, b.pass, now))) return json(403, { error: 'pass' });
        if (typeof b.id !== 'string') return json(400, { error: 'body' });
        const r = await ledger.removePasskey(setup, rpId, by, b.id);
        if (r === 'signed-out') return json(403, { error: 'pass' });
        if (r === 'last') return json(409, { error: 'last' });
        return json(200, { ok: true, devices: await listed() });
      }

      // The dashboard (2.6). A sign-in gives a pass, named for the passkey that signed in and the
      // time it did: good for CHALLENGE_SECONDS, while that passkey is set up, and never past
      // DASH_SECONDS after the sign-in. Each request with one answers the next.
      const passFor = async (by: string, signedAt: number) => ({ pass: await newChallenge(set, `dash:${by}:${signedAt}`, now), by, at: signedAt });
      const passed = async (): Promise<{ by: string; at: number } | null> => {
        const by = typeof b.by === 'string' && b.by.length <= 1364 ? b.by : null;
        const signedAt = typeof b.at === 'number' && Number.isInteger(b.at) ? b.at : null;
        if (!by || signedAt === null || typeof b.pass !== 'string') return null;
        if (signedAt > now || now - signedAt > DASH_SECONDS) return null;
        if (!passkeys.some((p) => p.id === by)) return null;
        return (await freshChallenge(set, `dash:${by}:${signedAt}`, b.pass, now)) ? { by, at: signedAt } : null;
      };

      /** The complaints register as the dashboard shows it: each with when it is due. */
      const register = async () => (await ledger.complaints()).map((c) => ({ ...c, ackBy: ackBy(c.received), resolveBy: resolveBy(c.received) }));
      /** The withdrawals as the dashboard shows them: each with how it stands and when it is to be
       * refunded by. */
      const withdrawn = async () => (await ledger.withdrawals()).map((w) => ({ ...w, standing: standing(w), settled: isSettled(w), refundBy: refundBy(w.at) }));

      if (path === '/dashboard/data') {
        let who = typeof b.pass === 'string' ? await passed() : null;
        if (!who && typeof b.pass !== 'string') {
          const pk = await signedIn();
          if (pk) who = { by: pk.id, at: now };
        }
        if (!who) return json(403, { error: typeof b.pass === 'string' ? 'pass' : 'passkey' });
        const { keys, razorpay: rz } = await dashboard(ledger, razorpay(env));
        return json(200, {
          ...(await passFor(who.by, who.at)),
          keys,
          razorpay: rz,
          live: live(env),
          complaints: await register(),
          withdrawals: await withdrawn(),
          backup: await ledger.backup(),
        });
      }

      // A backup of every record (backup.ts), for the owner to keep somewhere else.
      if (path === '/dashboard/backup') {
        const who = await passed();
        if (!who) return json(403, { error: 'pass' });
        const next = await passFor(who.by, who.at);
        const got = await ledger.records();
        if (!got) return json(507, { ...next, error: 'backup-big' });
        const file = await pack(got.rows, got.at, siteHost(env) ?? null);
        return json(200, { ...next, name: backupName(got.at), file, holds: countsOf(got.rows), backup: await ledger.backup() });
      }

      // One looked at: what it holds, and what of it is missing here. Then, after a sign-in of its
      // own, that put back. Refunds made since it was saved turn their keys off here too.
      if (path === '/dashboard/backup/check' || path === '/dashboard/backup/restore') {
        const dry = path === '/dashboard/backup/check';
        const pk = dry ? null : await signedIn();
        const who = dry ? await passed() : pk && { by: pk.id, at: now };
        if (!who) return json(403, { error: dry ? 'pass' : 'passkey' });
        const next = await passFor(who.by, who.at);
        const file = await openBackup(b.file);
        if ('error' in file) return json(400, { ...next, error: `backup-${file.error}` });
        const since = await sinceSaved(razorpay(env), ledger, file);
        const count: Since | null = since ? { paid: since.paid.length, refunded: since.refunded.length } : null;
        const put = await ledger.putBack(file.tables, file.saved, count, dry);
        if (!dry) {
          for (const id of since?.refunded ?? []) {
            const plan = await ledger.subOfPayment(id);
            if (plan) await ledger.subEnding(plan);
            await ledger.revoke(id);
          }
        }
        return json(200, {
          ...next,
          saved: file.saved,
          site: file.site,
          holds: countsOf(file.tables),
          ...put,
          since,
          backup: await ledger.backup(),
        });
      }

      // A key given, with its bill (the owner's accountant, 2026-12-17): every billing detail a
      // purchase asks for, checked before the sign-in is spent, then a bill in its own series,
      // priced ₹0, emailed to the person it is given to.
      if (path === '/dashboard/give') {
        const seller = sellerTax(env);
        if (!seller) return json(503, { error: 'no-gstin' });
        const bill = billFrom(b, 'INR');
        if ('error' in bill) return json(400, { error: `bill-${bill.error}` });
        // The page asks first, before the passkey's prompt: the details are good.
        if (b.check === true) return json(200, { ok: true });
        const pk = await signedIn();
        if (!pk) return json(403, { error: 'passkey' });
        const l = await ledger.give(bill.business ?? bill.name, bill, seller, chosenProduct(b.product));
        const row = (await ledger.all()).find((x) => x.lic === l.lic);
        return json(200, { ...(await passFor(pk.id, now)), key: l.key, row: row ? shown(row, null) : null });
      }

      // A given key the owner cancelled, taken off the list; its bill, if it has one, kept.
      if (path === '/dashboard/remove') {
        const who = await passed();
        if (!who) return json(403, { error: 'pass' });
        const lic = typeof b.lic === 'string' && /^[0-9a-f]{16}$/.test(b.lic) ? b.lic : null;
        if (!lic) return json(400, { error: 'body' });
        const removed = await ledger.removeGiven(lic);
        return json(removed ? 200 : 409, { ...(await passFor(who.by, who.at)), ...(removed ? { removed: lic } : { error: 'state' }) });
      }

      // An invoice for a key sold before invoices were: the owner gives who it is for.
      if (path === '/dashboard/invoice/make') {
        const who = await passed();
        if (!who) return json(403, { error: 'pass' });
        const lic = typeof b.lic === 'string' && /^[0-9a-f]{16}$/.test(b.lic) ? b.lic : null;
        if (!lic) return json(400, { error: 'body' });
        const next = await passFor(who.by, who.at);
        const seller = sellerTax(env);
        if (!seller) return json(503, { ...next, error: 'no-gstin' });
        const row = (await ledger.all()).find((x) => x.lic === lic);
        if (!row) return json(404, { ...next, error: 'no-key' });
        const bill = billFrom(b, row.currency ?? '', true);
        if ('error' in bill) return json(400, { ...next, error: `bill-${bill.error}` });
        const made = await ledger.invoiceLater(lic, bill, seller);
        if (typeof made === 'string') return json(made === 'no-key' ? 404 : 409, { ...next, error: made });
        const now = (await ledger.all()).find((x) => x.lic === lic);
        return json(200, { ...next, row: now ? shown(now, null) : null });
      }

      // A month's GST figures, grouped as GSTR-1 and GSTR-3B ask, and as a CSV for the accountant.
      if (path === '/dashboard/gst') {
        // A month not as the page sends one is refused before the pass is spent.
        const asked = b.month === undefined ? null : cleanMonth(b.month);
        if (b.month !== undefined && !asked) return json(400, { error: 'body' });
        const who = await passed();
        if (!who) return json(403, { error: 'pass' });
        const { invoices, credits } = await ledger.gstDocs();
        const months = monthsOf(invoices, credits);
        const month = asked ?? months[0] ?? monthOf(now);
        const returns = returnsOf(month, invoices, credits);
        const seller = sellerTax(env);
        const named = { name: seller?.name ?? invoices[0]?.seller.name ?? '', gstin: seller?.gstin ?? invoices[0]?.seller.gstin ?? '' };
        return json(200, { ...(await passFor(who.by, who.at)), months, month, returns, csv: returnsCsv(returns, named) });
      }

      // The complaints register (complaints.ts): a complaint recorded with its ticket, its
      // acknowledgement emailed (or marked as sent by the owner's own reply), then resolved, or
      // opened again. Each answer carries the register as it is now.
      const ackNow = async (c: Complaint): Promise<'sent' | 'failed' | 'no-mail'> => {
        const m = mailer(env);
        if (!m) return 'no-mail';
        const s = seller(env);
        const signer: Signer = { name: s.name, officer: s.officer, email: s.email, phone: s.phone };
        // The first acknowledgement is sent once, however often it is tried; one asked for after
        // that is a new email.
        const idem = c.acked === null ? `complaint/${c.number}/ack` : `complaint/${c.number}/again/${Date.now()}`;
        try {
          await sendAck(m, c, signer, idem);
        } catch {
          return 'failed';
        }
        await ledger.ackComplaint(c.number, 'email');
        return 'sent';
      };
      if (path === '/dashboard/complaint') {
        const who = await passed();
        if (!who) return json(403, { error: 'pass' });
        const next = await passFor(who.by, who.at);
        const c = complaintFrom(b, now);
        if ('error' in c) return json(400, { ...next, error: `complaint-${c.error}` });
        const made = await ledger.addComplaint(c);
        const mailed = b.ack === true ? await ackNow(made) : null;
        return json(200, { ...next, number: made.number, mailed, complaints: await register() });
      }
      const step = /^\/dashboard\/complaint\/(ack|hand|resolve|reopen)$/.exec(path)?.[1];
      if (step) {
        const who = await passed();
        if (!who) return json(403, { error: 'pass' });
        const number = cleanNumber(b.number);
        if (!number) return json(400, { error: 'body' });
        const next = await passFor(who.by, who.at);
        const c = await ledger.complaint(number);
        if (!c) return json(404, { ...next, error: 'no-complaint' });
        if (step === 'ack') {
          const sent = await ackNow(c);
          const status = sent === 'sent' ? 200 : sent === 'no-mail' ? 503 : 502;
          return json(status, { ...next, ...(sent === 'sent' ? {} : { error: sent }), complaints: await register() });
        }
        let ok = true;
        if (step === 'hand') await ledger.ackComplaint(number, 'hand');
        else if (step === 'reopen') ok = await ledger.resolveComplaint(number, null);
        else {
          const resolution = cleanText(b.resolution, 1000);
          if (!resolution) return json(400, { ...next, error: 'complaint-resolution' });
          ok = await ledger.resolveComplaint(number, resolution);
        }
        return json(ok ? 200 : 409, { ...next, ...(ok ? {} : { error: 'state' }), complaints: await register() });
      }

      // The withdrawals (withdraw.ts): one's confirmation emailed again, or it closed without a
      // refund (a refund in Razorpay settles it by itself), or opened again. Each answer carries
      // the list as it is now.
      const move = /^\/dashboard\/withdrawal\/(mail|close|reopen)$/.exec(path)?.[1];
      if (move) {
        const who = await passed();
        if (!who) return json(403, { error: 'pass' });
        const number = cleanReference(b.number);
        if (!number) return json(400, { error: 'body' });
        const next = await passFor(who.by, who.at);
        if (!(await ledger.withdrawal(number))) return json(404, { ...next, error: 'no-withdrawal' });
        if (move === 'mail') {
          const sent = await ledger.mailWithdrawal(number);
          const status = sent === 'sent' ? 200 : sent === 'no-mail' ? 503 : 502;
          return json(status, { ...next, ...(sent === 'sent' ? {} : { error: sent }), withdrawals: await withdrawn() });
        }
        const closing = move === 'close' ? cleanText(b.closing, 1000) : null;
        if (move === 'close' && !closing) return json(400, { ...next, error: 'withdrawal-closing' });
        const ok = await ledger.closeWithdrawal(number, closing);
        return json(ok ? 200 : 409, { ...next, ...(ok ? {} : { error: 'state' }), withdrawals: await withdrawn() });
      }

      // A sold key's invoice: the PDF, for the owner to keep or send on; or emailed again.
      if (path === '/dashboard/invoice' || path === '/dashboard/mail') {
        const who = await passed();
        if (!who) return json(403, { error: 'pass' });
        const lic = typeof b.lic === 'string' && /^[0-9a-f]{16}$/.test(b.lic) ? b.lic : null;
        if (!lic) return json(400, { error: 'body' });
        const credit = b.credit === true;
        const doc = credit ? await ledger.creditOf(lic) : await ledger.invoiceOf(lic);
        if (!doc) return json(404, { error: credit ? 'no-credit' : 'no-invoice', ...(await passFor(who.by, who.at)) });
        if (path === '/dashboard/invoice') {
          return json(200, { ...(await passFor(who.by, who.at)), name: invoiceFile(doc), pdf: base64(invoicePdf(doc)) });
        }
        const sent = await ledger.mailAgain(lic, credit);
        const row = (await ledger.all()).find((x) => x.lic === lic);
        const done = sent === 'sent';
        return json(done ? 200 : sent === 'no-mail' ? 503 : 502, {
          ...(await passFor(who.by, who.at)),
          ...(done ? {} : { error: sent }),
          row: row ? shown(row, null) : null,
        });
      }

      const action = /^\/dashboard\/(cancel|restore|free|label)$/.exec(path)?.[1];
      if (action) {
        const who = await passed();
        if (!who) return json(403, { error: 'pass' });
        const lic = typeof b.lic === 'string' && /^[0-9a-f]{16}$/.test(b.lic) ? b.lic : null;
        if (!lic) return json(400, { error: 'body' });
        // A monthly key the owner turns off is not charged for again: its plan is cancelled first.
        const plan = action === 'cancel' ? await ledger.subOf(lic) : null;
        if (plan && !plan.ending) {
          const r = razorpay(env);
          try {
            if (r) await cancelSubscription(r, plan.id);
          } catch {
            // Its plan would still be charged, so the key stays as it is.
            const same = (await ledger.all()).find((x) => x.lic === lic);
            return json(502, { ...(await passFor(who.by, who.at)), error: 'plan', row: same ? shown(same, null) : null });
          }
          await ledger.subEnding(plan.id);
        }
        const done =
          action === 'cancel'
            ? await ledger.cancel(lic)
            : action === 'restore'
              ? await ledger.restore(lic)
              : action === 'free'
                ? await ledger.free(lic)
                : await ledger.setLabel(lic, cleanName(b.label));
        const row = (await ledger.all()).find((x) => x.lic === lic);
        if (!row) return json(404, { error: 'no-key' });
        return json(done ? 200 : 409, { ...(await passFor(who.by, who.at)), ...(done ? {} : { error: 'state' }), row: shown(row, null) });
      }

      return json(404, { error: 'not-found' });
    }

    const claimAt = /^\/claim\/([0-9a-f]{32})$/.exec(path);
    if (claimAt) {
      if (req.method !== 'GET') return json(405, { error: 'not-allowed' });
      const got = await ledger.claim(claimAt[1]!);
      return 'key' in got ? json(200, { key: got.key }) : json(got.status, { error: got.status === 410 ? 'collected' : 'not-paid' });
    }

    if (path === '/activate' || path === '/release' || path === '/stop' || path === '/check') {
      if (req.method !== 'POST') return json(405, { error: 'not-allowed' });
      const b = await body(req);
      const key = typeof b?.key === 'string' ? normalKey(b.key) : null;
      const pc = b?.pc;
      if (!key) return json(400, { error: 'key' });
      if (!isPc(pc)) return json(400, { error: 'pc' });
      if (path === '/release') return (await ledger.release(key, pc)) ? json(200, { ok: true }) : json(409, { error: 'not-here' });
      if (path === '/stop') {
        const r = razorpay(env);
        if (!r) return json(503, { error: 'not-open' });
        const plan = await ledger.subFor(key, { pc });
        if (!plan) return json(404, { error: 'no-plan' });
        if (!plan.ending) {
          try {
            await cancelSubscription(r, plan.id);
          } catch {
            return json(502, { error: 'razorpay' });
          }
          await ledger.subEnding(plan.id);
        }
        return json(200, { ok: true, until: plan.until });
      }
      const about = aboutPc(b?.about);
      if (path === '/check') {
        let c = await ledger.check(key, pc, live(env), about);
        if (!c.ok && c.reason === 'expired' && (await caughtUp(env, ledger, key))) c = await ledger.check(key, pc, live(env), about);
        // Every key that turned Pro on was made here, and one taken off the list is remembered: so
        // one not known is a record lost, not a key gone. The app turns Pro off at `no-key`, and
        // changes nothing when the checkout does not answer it, as here, until the record is back.
        if (!c.ok && c.reason === 'no-key') return json(503, { error: 'not-known' });
        // A monthly key's month moves on: the app is told until when, signed again.
        if (!c.ok || !c.paid || !env.LICENCE_SIGNING_KEY) return json(200, c.ok ? { ok: true } : c);
        const activation = await signActivation(await signingKey(env.LICENCE_SIGNING_KEY), says(c.lic, pc, c.product, c.paid));
        return json(200, { ok: true, activation });
      }
      if (!env.LICENCE_SIGNING_KEY) return json(503, { error: 'not-open' });
      // The app's computer (3.1): a Mac says so; an app that says nothing is Windows'.
      const platform = chosenProduct(b?.platform);
      const turnOn = () => ledger.activate(key, pc, b?.move === true, live(env), about, platform);
      let a = await turnOn();
      if (!a.ok && a.error === 'expired' && (await caughtUp(env, ledger, key))) a = await turnOn();
      if (!a.ok) {
        return json(a.status, {
          error: a.error,
          ...(a.until ? { until: a.until } : {}),
          ...(a.by ? { by: a.by } : {}),
          ...(a.product ? { product: a.product } : {}),
        });
      }
      const token = await signActivation(await signingKey(env.LICENCE_SIGNING_KEY), says(a.lic, pc, a.product, a.paid));
      return json(200, { activation: token, key });
    }

    return json(404, { error: 'not-found' });
  },
} satisfies ExportedHandler<Env>;
