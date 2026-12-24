// Every order and key (2.5), in one SQLite-backed Durable Object. An order is what the checkout
// made with Razorpay; once paid it gets a licence: its key, and the one PC it is Pro on. Nothing
// about the buyer is kept here: Razorpay has that.
//
// A licence bought while the checkout ran on Razorpay's Test keys is marked `test`: anyone can
// pay there with Razorpay's public test cards. Once the checkout runs on Live keys, such a key no
// longer turns Pro on (the owner, 2026-11-16: "Cancel test keys at go-live").
//
// A key given (2.5.5), not sold, has no order: its payment is `given:` and a random id, and it is
// never test, so it turns Pro on whichever keys the checkout runs on. It is given only to the
// owner's passkey (webauthn.ts), kept here with the setup it was let in under: a hash of the
// setup passphrase, so a new passphrase starts the setup again. From 2026-12-17 each comes with a
// bill in its own series, priced ₹0, to the person it is given to (the owner's accountant), kept
// and emailed as an invoice is; one the owner cancelled can be taken off the list, its bill kept.
//
// For the owner's dashboard (2.6), each key also keeps when its PC last checked in, what the app
// (2.6 and later) says of that PC (its name, processor, graphics, Windows and Clokrix versions),
// the price paid, the name a given key was given to, and who turned it off: the owner, or a
// refund. The buyer's name, email and phone stay with Razorpay, read when the dashboard opens.
//
// Each sale's tax invoice (gst.ts; the owner, 2026-12-11: "invoice format and export treatment
// make them ASAP"): the buyer's billing details come with the order, and go into the invoice
// made with the key, in its own series for each financial year. Invoices are kept, as Indian law
// requires of accounts; an order never paid forgets its billing details after BILL_DAYS. A refund
// of a sale with an invoice makes a credit note against it, in a series of its own. Each is
// emailed to its buyer (mail.ts), again after a failure, MAIL_TRIES times within MAIL_DAYS. One
// made while Resend's key was missing gets its first try once the key is there, at the ledger's
// next start (setting a secret, or a deploy, starts it again), whatever its age.
//
// Withdrawals sent on the website (withdraw.ts, 2026-12-24) are kept as they were sent, with when,
// and their confirmations emailed the same way. Each looks its purchase up anew, so it shows as
// refunded once Razorpay says the purchase is.
//
// All of it can be saved to a file by the owner and put back after a loss (backup.ts, 2026-12-24).
// The ledger keeps when that was last done, and emails the owner when it is due again.

import { DurableObject } from 'cloudflare:workers';
import {
  CHALLENGE_SECONDS,
  GRACE_DAYS,
  inEuOrUk,
  MAX_DEVICES,
  MOVE_DAYS,
  newKey,
  productOf,
  RATE_PER_MIN,
  REFUND_DAYS_EU,
  refundDays,
  WRONG_PER_HOUR,
  type AboutPc,
  type Product,
} from './rules';
import {
  CREDIT_SERIES,
  financialYear,
  GIVEN_SERIES,
  invoiceNumber,
  makeCredit,
  makeInvoice,
  SERIES,
  TEST_CREDIT_SERIES,
  TEST_SERIES,
  type Bill,
  type CreditNote,
  type Invoice,
  type Month,
  type SellerTax,
} from './gst';
import { mailer, sendInvoice, type Mailer } from './mail';
import {
  BACKUP_DAYS,
  countsOf,
  MAX_BYTES,
  reminderMail,
  sendReminder,
  SKIP_OTHERS,
  SKIP_UNKNOWN,
  TABLE_NAMES,
  TABLES,
  type Counts,
  type PutBack,
  type Row,
  type Rows,
  type Since,
  type Table,
} from './backup';
import { COMPLAINT_SERIES, KEEP_DAYS, ticketNumber, type Complaint, type NewComplaint, type Signer } from './complaints';
import {
  daysEnd,
  guessable,
  SAME_KEPT,
  sendWithdrawal,
  UNKNOWN_KEPT,
  UNKNOWN_MAILED,
  WITHDRAWAL_SERIES,
  type Bought,
  type NewWithdrawal,
  type Withdrawal,
} from './withdraw';

/** What the ledger reads of the Worker's settings: how to email invoices (mail.ts). */
export interface LedgerEnv {
  MAIL_API?: string;
  MAIL_API_KEY?: string;
  MAIL_FROM?: string;
  SITE?: string;
  CONTACT_EMAIL?: string;
  /** Who signs the reminder to save a backup. */
  SELLER?: string;
}

/** An order never paid forgets its buyer's billing details after this many days. */
export const BILL_DAYS = 7;
/** An invoice's email is tried this many times, by itself... */
export const MAIL_TRIES = 6;
/** ...within this many days of the sale; after that, only from the dashboard. A first try is never
 * too late: a document made while Resend's key was missing has had none. */
export const MAIL_DAYS = 3;
/** Seconds to wait after each failed try, the first to the last. */
const MAIL_WAIT = [60, 300, 1800, 3 * 3600, 12 * 3600];
/** A document still to email (with MAIL_TRIES and the oldest issue time retried). */
const PENDING = 'mailed IS NULL AND tries < ? AND (issued >= ? OR tries = 0)';
/** Where invoices, credit notes and withdrawals are kept: each emailed the same way. */
type Docs = 'invoices' | 'credits' | 'withdrawals';
/** Each with the name its emails go by (mail.ts, `idem`). */
const MAILED: Record<Docs, string> = { invoices: 'invoice', credits: 'credit', withdrawals: 'withdrawal' };
const DOCS = Object.keys(MAILED) as Docs[];
/** Seconds before a reminder to save a backup that did not go is tried again. */
const REMIND_WAIT = 6 * 3600;

export const LEDGER_NAME = 'ledger';

export interface Licence {
  lic: string;
  key: string;
  pc: string | null;
  revoked: boolean;
  /** What it was bought for (3.1): a key works on its own product's computers only. */
  product: Product;
}

/** Who turned a key off: the owner, on the dashboard (2.6), or a refund. */
export type OffBy = 'owner' | 'refund';

/** A monthly key's month (rules.ts, Activation): until when it is paid for, and whether it was
 * cancelled, so it ends then. */
export interface Paid {
  until: number;
  ending: boolean;
}

export type Activated =
  | { ok: true; lic: string; product: Product; paid: Paid | null }
  | {
      ok: false;
      status: number;
      /** `expired`: a monthly key whose month ended unpaid, `until` when. */
      error: 'no-key' | 'revoked' | 'in-use' | 'moved-recently' | 'other-product' | 'expired';
      until?: number;
      by?: 'owner';
      /** With `other-product`: what the key is for. */
      product?: Product;
    };

export type Checked =
  | { ok: true; lic: string; product: Product; paid: Paid | null }
  | { ok: false; reason: 'no-key' | 'revoked' | 'moved' | 'released' | 'expired'; by?: 'owner' };

/** A subscription as the dashboard shows it, and as the buyer cancels it. */
export interface Sub {
  id: string;
  /** Razorpay's word for it: active, pending (a charge failed, tried again), halted, cancelled… */
  status: string;
  /** The month paid for ends then. */
  until: number;
  /** Cancelled: it ends at `until`. */
  ending: boolean;
  /** Months paid for so far. */
  months: number;
}

/** A key as the dashboard shows it (2.6). Times are Unix seconds. */
export interface KeyRow {
  lic: string;
  key: string;
  /** Razorpay's payment id, or `given:` and a random id. */
  payment: string;
  /** The Razorpay order it was bought with, if any. */
  order: string | null;
  issued: number;
  /** The PC's hash, or null while on none. */
  pc: string | null;
  activated: number | null;
  moved: number | null;
  /** When its PC last checked in (or turned it on), since 2.6's checkout. */
  checked: number | null;
  about: AboutPc | null;
  revoked: number | null;
  revokedBy: OffBy | null;
  test: boolean;
  amount: number | null;
  currency: string | null;
  /** Who a given key was given to. */
  label: string | null;
  /** What it is for (3.1). */
  product: Product;
  /** Its subscription, for a monthly key; null for one bought for life or given. */
  sub: Sub | null;
  /** Its tax invoice, if it was sold with one: a monthly key's latest. */
  invoice: InvoiceRow | null;
  /** Its credit notes, the oldest first: one for each refund of it. */
  credits: CreditRow[];
}

/** A credit note, as the dashboard shows it and exports it. */
export interface CreditRow {
  number: string;
  issued: number;
  mailed: number | null;
  tries: number;
  total: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
}

/** A key's invoice, as the dashboard shows it and exports it for GST's returns. */
export interface InvoiceRow {
  number: string;
  issued: number;
  /** When it was emailed to the buyer; null while not yet. */
  mailed: number | null;
  /** Failed tries to email it. */
  tries: number;
  bill: Bill;
  currency: string;
  total: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  placeOfSupply: string;
  treatment: string;
  /** A given key's bill, priced ₹0 (GIVEN_SERIES). */
  free: boolean;
}

/** The owner's passkey: its credential id, the website it is for, its public key (SPKI, base64url)
 * and algorithm, its signature counter, the setup it was let in under, and its device's name
 * (rules.ts, deviceName). */
export interface Passkey {
  id: string;
  rp: string;
  spki: string;
  alg: number;
  count: number;
  setup: string;
  name: string | null;
}

/** A device set up, as the owner sees it to remove one: when it was set up and last signed in. */
export interface Device {
  id: string;
  rp: string;
  name: string | null;
  created: number;
  used: number | null;
}

const DAY = 86_400;

export class Ledger extends DurableObject<LedgerEnv> {
  private sql = this.ctx.storage.sql;

  constructor(ctx: DurableObjectState, env: LedgerEnv) {
    super(ctx, env);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY, claim TEXT, created INTEGER NOT NULL, lic TEXT, collected INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS orders_claim ON orders (claim);
      CREATE TABLE IF NOT EXISTS licences (
        lic TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, payment TEXT NOT NULL UNIQUE, issued INTEGER NOT NULL,
        pc TEXT, activated INTEGER, moved INTEGER, revoked INTEGER
      );
      CREATE TABLE IF NOT EXISTS hits (ip TEXT NOT NULL, minute INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (ip, minute));
      CREATE TABLE IF NOT EXISTS wrong (at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS passkeys (
        id TEXT PRIMARY KEY, rp TEXT NOT NULL, spki TEXT NOT NULL, alg INTEGER NOT NULL, count INTEGER NOT NULL, setup TEXT NOT NULL,
        created INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS used (value TEXT PRIMARY KEY, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, challenge TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS invoices (
        number TEXT PRIMARY KEY, series TEXT NOT NULL, fy TEXT NOT NULL, seq INTEGER NOT NULL, lic TEXT NOT NULL UNIQUE,
        issued INTEGER NOT NULL, doc TEXT NOT NULL, mailed INTEGER, mailing INTEGER, tries INTEGER NOT NULL DEFAULT 0, next INTEGER,
        UNIQUE (series, fy, seq)
      );
      CREATE TABLE IF NOT EXISTS credits (
        number TEXT PRIMARY KEY, series TEXT NOT NULL, fy TEXT NOT NULL, seq INTEGER NOT NULL, refund TEXT NOT NULL UNIQUE, lic TEXT NOT NULL,
        issued INTEGER NOT NULL, total INTEGER NOT NULL, doc TEXT NOT NULL, mailed INTEGER, mailing INTEGER, tries INTEGER NOT NULL DEFAULT 0,
        next INTEGER, UNIQUE (series, fy, seq)
      );
      CREATE TABLE IF NOT EXISTS complaints (
        number TEXT PRIMARY KEY, fy TEXT NOT NULL, seq INTEGER NOT NULL, received INTEGER NOT NULL, recorded INTEGER NOT NULL,
        name TEXT NOT NULL, email TEXT NOT NULL, about TEXT, text TEXT NOT NULL, acked INTEGER, acked_by TEXT, resolved INTEGER,
        resolution TEXT, UNIQUE (fy, seq)
      );
      CREATE TABLE IF NOT EXISTS withdrawals (
        number TEXT PRIMARY KEY, fy TEXT NOT NULL, seq INTEGER NOT NULL, issued INTEGER NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL,
        purchase TEXT NOT NULL, lic TEXT, known INTEGER NOT NULL DEFAULT 0, doc TEXT NOT NULL, mailed INTEGER, mailing INTEGER,
        tries INTEGER NOT NULL DEFAULT 0, next INTEGER, closed INTEGER, closing TEXT, UNIQUE (fy, seq)
      );
      CREATE TABLE IF NOT EXISTS plans (name TEXT PRIMARY KEY, id TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS subs (
        id TEXT PRIMARY KEY, claim TEXT, created INTEGER NOT NULL, product TEXT NOT NULL, amount INTEGER NOT NULL, currency TEXT NOT NULL,
        bill TEXT, lic TEXT, collected INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'created', ending INTEGER
      );
      CREATE INDEX IF NOT EXISTS subs_claim ON subs (claim);
      CREATE TABLE IF NOT EXISTS months (
        payment TEXT PRIMARY KEY, sub TEXT NOT NULL, lic TEXT NOT NULL, n INTEGER NOT NULL, paid INTEGER NOT NULL, start INTEGER NOT NULL,
        until INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS removed (lic TEXT PRIMARY KEY, key TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS floors (series TEXT NOT NULL, fy TEXT NOT NULL, seq INTEGER NOT NULL, PRIMARY KEY (series, fy));
      CREATE TABLE IF NOT EXISTS marks (what TEXT PRIMARY KEY, at INTEGER NOT NULL);
    `);
    // Added with invoices: the buyer's billing details, from the order until its invoice.
    const orderCols = this.sql.exec<{ name: string }>('PRAGMA table_info(orders)').toArray();
    if (!orderCols.some((c) => c.name === 'bill')) this.sql.exec('ALTER TABLE orders ADD COLUMN bill TEXT');
    // Added after the first deploy, when every key yet had been bought under Test keys: so they
    // all count as test.
    const cols = this.sql.exec<{ name: string }>('PRAGMA table_info(licences)').toArray();
    if (!cols.some((c) => c.name === 'test')) this.sql.exec('ALTER TABLE licences ADD COLUMN test INTEGER NOT NULL DEFAULT 1');
    // Added with removing a device: a passkey set up before has no name until it signs in.
    const keyCols = this.sql.exec<{ name: string }>('PRAGMA table_info(passkeys)').toArray();
    if (!keyCols.some((c) => c.name === 'name')) this.sql.exec('ALTER TABLE passkeys ADD COLUMN name TEXT');
    if (!keyCols.some((c) => c.name === 'used')) this.sql.exec('ALTER TABLE passkeys ADD COLUMN used INTEGER');
    // Added with the dashboard (2.6). A key turned off before has no `revoked_by`: a refund.
    for (const [name, type] of [
      ['checked', 'INTEGER'],
      ['about', 'TEXT'],
      ['revoked_by', 'TEXT'],
      ['amount', 'INTEGER'],
      ['currency', 'TEXT'],
      ['label', 'TEXT'],
      // Added with Clokrix Pro for Mac (3.1): every key before it is Windows'.
      ['product', "TEXT NOT NULL DEFAULT 'windows'"],
      // Added with the monthly plan: when a monthly key's month ends. None on every other key.
      ['until', 'INTEGER'],
    ]) {
      if (!cols.some((c) => c.name === name)) this.sql.exec(`ALTER TABLE licences ADD COLUMN ${name} ${type}`);
    }
    // Keys refunded before a refund dropped their PC's details (2026-12): dropped now.
    this.sql.exec("UPDATE licences SET pc = NULL, about = NULL WHERE revoked IS NOT NULL AND COALESCE(revoked_by, 'refund') = 'refund' AND pc IS NOT NULL");
    this.mailWaiting();
  }

  /** The alarm now, if an invoice, a credit note or a withdrawal's confirmation is due to be
   * emailed, or the owner to be reminded of a backup; or by when that reminder is. Without Resend's
   * key the alarm does nothing and is not set again, so documents made then (and any whose try is
   * overdue) would otherwise wait for the next sale. */
  private mailWaiting(): void {
    const m = mailer(this.env);
    if (!m) return;
    const now = this.now();
    const remind = m.seller ? this.remindAt() : null;
    const due = DOCS.some(
      (t) =>
        this.sql
          .exec(`SELECT 1 FROM ${t} WHERE ${PENDING} AND COALESCE(next, 0) <= ? AND COALESCE(mailing, 0) <= ? LIMIT 1`, MAIL_TRIES, now - MAIL_DAYS * DAY, now, now - 120)
          .toArray().length > 0,
    );
    if (due || (remind !== null && remind <= now)) void this.ctx.storage.setAlarm(Date.now());
    else if (remind !== null) void this.wakeBy(remind);
  }

  /** The alarm at `at` (Unix seconds), unless it is set for sooner. */
  private async wakeBy(at: number): Promise<void> {
    const set = await this.ctx.storage.getAlarm();
    if (set === null || set > at * 1000) await this.ctx.storage.setAlarm(at * 1000);
  }

  private now(): number {
    return Math.floor(Date.now() / 1000);
  }

  /** The next number of `series` in the financial year `fy`, kept in `table`: after its last one
   * here, and after any sent before a loss that the backup put back did not have (`floors`). */
  private nextSeq(table: 'invoices' | 'credits' | 'complaints' | 'withdrawals', series: string, fy: string): number {
    const last =
      table === 'invoices' || table === 'credits'
        ? this.sql.exec<{ n: number }>(`SELECT COALESCE(MAX(seq), 0) AS n FROM ${table} WHERE series = ? AND fy = ?`, series, fy).one().n
        : this.sql.exec<{ n: number }>(`SELECT COALESCE(MAX(seq), 0) AS n FROM ${table} WHERE fy = ?`, fy).one().n;
    const floor = this.sql.exec<{ seq: number }>('SELECT seq FROM floors WHERE series = ? AND fy = ?', series, fy).toArray()[0]?.seq ?? 0;
    return Math.max(last, floor) + 1;
  }

  /** One more request from `ip`: false once it has made too many this minute. Billing details of
   * orders never paid are forgotten here too, once BILL_DAYS old. */
  hit(ip: string, limit = RATE_PER_MIN): boolean {
    const minute = Math.floor(Date.now() / 60_000);
    this.sql.exec('DELETE FROM hits WHERE minute < ?', minute - 1);
    this.forgetBills();
    const n = this.sql
      .exec<{ n: number }>('INSERT INTO hits (ip, minute, n) VALUES (?, ?, 1) ON CONFLICT (ip, minute) DO UPDATE SET n = n + 1 RETURNING n', ip, minute)
      .one().n;
    return n <= limit;
  }

  /** A new order, with its buyer's billing details for the invoice (gst.ts). Those of orders never
   * paid are forgotten after BILL_DAYS. */
  addOrder(id: string, claim: string | null, bill: Bill | null = null): void {
    this.forgetBills();
    this.sql.exec('INSERT OR IGNORE INTO orders (id, claim, created, bill) VALUES (?, ?, ?, ?)', id, claim, this.now(), bill ? JSON.stringify(bill) : null);
  }

  /** The billing details of orders never paid, forgotten once BILL_DAYS old; and complaints
   * resolved KEEP_DAYS ago, deleted (complaints.ts), as are withdrawals closed or refunded then
   * (withdraw.ts). */
  private forgetBills(): void {
    this.sql.exec('UPDATE orders SET bill = NULL WHERE lic IS NULL AND bill IS NOT NULL AND created < ?', this.now() - BILL_DAYS * DAY);
    // A subscription's are kept while it may still be charged: each month's invoice needs them.
    this.sql.exec('UPDATE subs SET bill = NULL WHERE lic IS NULL AND bill IS NOT NULL AND created < ?', this.now() - BILL_DAYS * DAY);
    this.sql.exec('DELETE FROM complaints WHERE resolved IS NOT NULL AND resolved < ?', this.now() - KEEP_DAYS * DAY);
    this.sql.exec(
      `DELETE FROM withdrawals WHERE COALESCE(closed, (SELECT l.revoked FROM licences l
        WHERE l.lic = withdrawals.lic AND COALESCE(l.revoked_by, 'refund') = 'refund')) < ?`,
      this.now() - KEEP_DAYS * DAY,
    );
  }

  /** Razorpay's plan kept under `name` (its keys, product, currency and price), or null. */
  plan(name: string): string | null {
    return this.sql.exec<{ id: string }>('SELECT id FROM plans WHERE name = ?', name).toArray()[0]?.id ?? null;
  }

  /** Keeps a plan just made; the one kept first, if two buyers came at once. */
  keepPlan(name: string, id: string): string {
    this.sql.exec('INSERT OR IGNORE INTO plans (name, id) VALUES (?, ?)', name, id);
    return this.plan(name)!;
  }

  /** A new subscription, not paid yet, with its buyer's billing details for each month's invoice. */
  addSub(id: string, claim: string | null, bill: Bill, product: Product, amount: number, currency: string): void {
    this.forgetBills();
    this.sql.exec(
      'INSERT OR IGNORE INTO subs (id, claim, created, product, amount, currency, bill) VALUES (?, ?, ?, ?, ?, ?, ?)',
      id,
      claim,
      this.now(),
      product,
      amount,
      currency,
      JSON.stringify(bill),
    );
  }

  /** What subscription `id` is charged each month; null for one this checkout did not make. */
  subPrice(id: string): { amount: number; currency: string } | null {
    return this.sql.exec<{ amount: number; currency: string }>('SELECT amount, currency FROM subs WHERE id = ?', id).toArray()[0] ?? null;
  }

  /** Started from the app (it waits for the key itself)? */
  subFromApp(id: string): boolean {
    return this.sql.exec<{ claim: string | null }>('SELECT claim FROM subs WHERE id = ?', id).toArray()[0]?.claim != null;
  }

  /** One month of subscription `id`, paid by `paymentId`: the first gives its key, each one after
   * keeps it on until `until`. The page and the webhook bring the same payment once each, and it
   * counts once. With the `seller`'s tax details, each month has its own invoice. */
  month(id: string, paymentId: string, start: number, until: number, test: boolean, seller: SellerTax | null = null): Licence | null {
    let invoiced = false;
    const l = this.ctx.storage.transactionSync(() => {
      const s = this.sql
        .exec<{ lic: string | null; product: string; amount: number; currency: string; bill: string | null }>(
          'SELECT lic, product, amount, currency, bill FROM subs WHERE id = ?',
          id,
        )
        .toArray()[0];
      if (!s) return null;
      const now = this.now();
      const had = this.sql.exec<{ lic: string }>('SELECT lic FROM months WHERE payment = ?', paymentId).toArray()[0];
      if (had) {
        // Heard again, with a later end than was known the first time.
        this.sql.exec('UPDATE months SET until = MAX(until, ?) WHERE payment = ?', until, paymentId);
        this.sql.exec('UPDATE licences SET until = MAX(until, ?) WHERE lic = ?', until, had.lic);
        return this.licence(had.lic);
      }
      const product: Product = s.product === 'mac' ? 'mac' : 'windows';
      const lic = s.lic ?? crypto.randomUUID().replace(/-/g, '').slice(0, 16);
      if (s.lic) {
        this.sql.exec('UPDATE licences SET until = MAX(COALESCE(until, 0), ?) WHERE lic = ?', until, lic);
      } else {
        this.sql.exec(
          'INSERT INTO licences (lic, key, payment, issued, test, amount, currency, product, until) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          lic,
          newKey(),
          paymentId,
          now,
          test ? 1 : 0,
          s.amount,
          s.currency,
          product,
          until,
        );
        this.sql.exec('UPDATE subs SET lic = ? WHERE id = ?', lic, id);
      }
      const n = this.sql.exec<{ n: number }>('SELECT COUNT(*) + 1 AS n FROM months WHERE sub = ?', id).one().n;
      this.sql.exec('INSERT INTO months (payment, sub, lic, n, paid, start, until) VALUES (?, ?, ?, ?, ?, ?, ?)', paymentId, id, lic, n, now, start, until);
      this.sql.exec("UPDATE subs SET status = 'active' WHERE id = ? AND status IN ('created', 'authenticated', 'pending', 'halted')", id);
      // An invoice that cannot be made never keeps the key from the buyer.
      // Its details, or once those are forgotten, its last invoice's.
      const bill = s.bill ? (JSON.parse(s.bill) as Bill) : this.invoiceOf(lic)?.bill;
      if (seller && bill) {
        try {
          this.addInvoice(n === 1 ? lic : `${lic}/${n}`, null, paymentId, test, s.amount, s.currency, seller, bill, undefined, false, {
            product,
            month: { n, from: start, to: until },
          });
          invoiced = true;
        } catch {
          invoiced = false;
        }
      }
      return this.licence(lic);
    });
    if (invoiced) void this.ctx.storage.setAlarm(Date.now());
    return l;
  }

  /** Razorpay's word of subscription `id`: its state now. Cancelled, it ends with the month paid
   * for; once over, its billing details are forgotten (each month's invoice has its own). */
  subStatus(id: string, status: string): void {
    this.sql.exec('UPDATE subs SET status = ? WHERE id = ?', status, id);
    if (status === 'cancelled' || status === 'completed' || status === 'expired') {
      this.sql.exec('UPDATE subs SET ending = COALESCE(ending, ?), bill = NULL WHERE id = ?', this.now(), id);
    }
  }

  /** Cancelled by its buyer (or the seller): no more charges, Pro until the month ends. */
  subEnding(id: string): void {
    this.sql.exec('UPDATE subs SET ending = COALESCE(ending, ?) WHERE id = ?', this.now(), id);
  }

  /** The subscription licence `lic` is paid by, or null. */
  subOf(lic: string): Sub | null {
    const r = this.sql
      .exec<{ id: string; status: string; ending: number | null; until: number | null; months: number }>(
        `SELECT s.id, s.status, s.ending, l.until, (SELECT COUNT(*) FROM months m WHERE m.sub = s.id) AS months
         FROM subs s JOIN licences l ON l.lic = s.lic WHERE s.lic = ?`,
        lic,
      )
      .toArray()[0];
    return r ? { id: r.id, status: r.status, until: r.until ?? 0, ending: r.ending !== null, months: r.months } : null;
  }

  /** The subscription behind `key`, for cancelling it: from the PC it is on (`pc`), or with the
   * email its invoices go to. Null when they do not match, whatever the reason. */
  subFor(key: string, who: { pc: string } | { email: string }): Sub | null {
    const l = this.byKey(key);
    if (!l) return null;
    if ('pc' in who ? l.pc !== who.pc : !this.billedTo(l.lic, who.email)) return null;
    return this.subOf(l.lic);
  }

  /** The subscription `key` is paid by, to ask Razorpay how it stands; null for any other key. */
  planOf(key: string): Sub | null {
    const l = this.byKey(key);
    return l ? this.subOf(l.lic) : null;
  }

  /** Subscription `id` is paid until `until`: Razorpay's answer, its own word of it having never
   * come. The month's invoice comes with that word, if it does. */
  renewed(id: string, until: number): void {
    this.sql.exec('UPDATE licences SET until = MAX(COALESCE(until, 0), ?) WHERE lic = (SELECT lic FROM subs WHERE id = ?)', until, id);
    this.sql.exec("UPDATE subs SET status = 'active' WHERE id = ?", id);
  }

  private billedTo(lic: string, email: string): boolean {
    const raw = this.sql.exec<{ bill: string | null }>('SELECT bill FROM subs WHERE lic = ?', lic).toArray()[0]?.bill;
    try {
      const bill = raw ? (JSON.parse(raw) as Bill) : this.invoiceOf(lic)?.bill;
      return !!bill && bill.email.toLowerCase() === email.trim().toLowerCase();
    } catch {
      return false;
    }
  }

  /** The subscription a payment was a month of, or null. */
  subOfPayment(paymentId: string): string | null {
    return this.sql.exec<{ sub: string }>('SELECT sub FROM months WHERE payment = ?', paymentId).toArray()[0]?.sub ?? null;
  }

  /** The invoice kept for licence `lic`, by the name it is kept under: a monthly key's latest
   * (`<lic>/<month>` from the second on). */
  private latestInvoice(lic: string): string {
    return (
      this.sql
        .exec<{ lic: string }>("SELECT lic FROM invoices WHERE lic = ? OR lic LIKE ? || '/%' ORDER BY issued DESC, rowid DESC LIMIT 1", lic, lic)
        .toArray()[0]?.lic ?? lic
    );
  }

  /** Every complaint in the register, the newest first. */
  complaints(): Complaint[] {
    this.forgetBills();
    return this.sql.exec<ComplaintRow>('SELECT * FROM complaints ORDER BY recorded DESC, seq DESC').toArray().map(complaintOf);
  }

  /** One complaint, by its ticket's number. */
  complaint(number: string): Complaint | null {
    const r = this.sql.exec<ComplaintRow>('SELECT * FROM complaints WHERE number = ?', number).toArray()[0];
    return r ? complaintOf(r) : null;
  }

  /** A complaint recorded, with its ticket: the next number in this financial year's series. */
  addComplaint(c: NewComplaint): Complaint {
    const now = this.now();
    const fy = financialYear(now);
    const number = this.ctx.storage.transactionSync(() => {
      const seq = this.nextSeq('complaints', COMPLAINT_SERIES, fy);
      const n = ticketNumber(now, seq);
      this.sql.exec(
        'INSERT INTO complaints (number, fy, seq, received, recorded, name, email, about, text) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        n,
        fy,
        seq,
        c.received,
        now,
        c.name,
        c.email,
        c.about,
        c.text,
      );
      return n;
    });
    return this.complaint(number)!;
  }

  /** A complaint acknowledged, by email from here or by the owner's own reply. The first
   * acknowledgement is the one kept. False if there is no such complaint. */
  ackComplaint(number: string, by: 'email' | 'hand'): boolean {
    this.sql.exec('UPDATE complaints SET acked = ?, acked_by = ? WHERE number = ? AND acked IS NULL', this.now(), by, number);
    return this.complaint(number) !== null;
  }

  /** A complaint resolved, saying how; or open again (`resolution` null). False if there is no
   * such complaint, or it already is so. */
  resolveComplaint(number: string, resolution: string | null): boolean {
    const r =
      resolution === null
        ? this.sql.exec('UPDATE complaints SET resolved = NULL, resolution = NULL WHERE number = ? AND resolved IS NOT NULL', number)
        : this.sql.exec('UPDATE complaints SET resolved = ?, resolution = ? WHERE number = ? AND resolved IS NULL', this.now(), resolution, number);
    return r.rowsWritten > 0;
  }

  /** The licence a purchase's name is of (withdraw.ts, purchaseNamed), or null. */
  private namedBy(purchase: string): string | null {
    const lic = (q: string) => this.sql.exec<{ lic: string | null }>(q, purchase).toArray()[0]?.lic ?? null;
    if (purchase.startsWith('CLKX-')) return lic('SELECT lic FROM licences WHERE key = ?');
    if (purchase.startsWith('pay_')) return lic('SELECT lic FROM licences WHERE payment = ?') ?? lic('SELECT lic FROM months WHERE payment = ?');
    if (purchase.startsWith('order_')) return lic('SELECT lic FROM orders WHERE id = ?');
    if (purchase.startsWith('sub_')) return lic('SELECT lic FROM subs WHERE id = ?');
    // A month's invoice is kept under its licence and its number (`<lic>/2`).
    return lic('SELECT lic FROM invoices WHERE number = ?')?.split('/')[0] ?? null;
  }

  /** The purchase of licence `lic` as it is now, for a withdrawal that gave `email`; null if the
   * licence is gone (a given key taken off the list). */
  private bought(lic: string, email: string): Bought | null {
    const l = this.sql
      .exec<{ payment: string; issued: number; amount: number | null; currency: string | null; product: string; revoked: number | null; revoked_by: string | null }>(
        'SELECT payment, issued, amount, currency, product, revoked, revoked_by FROM licences WHERE lic = ?',
        lic,
      )
      .toArray()[0];
    if (!l) return null;
    // Where the buyer is not known (a sale without an invoice), the longer of the two.
    const bill = this.invoiceOf(lic)?.bill;
    const country = bill?.country;
    const days = country ? refundDays(l.issued, country) : REFUND_DAYS_EU;
    const sub = this.subOf(lic);
    return {
      lic,
      product: l.product === 'mac' ? 'mac' : 'windows',
      payment: l.payment,
      paid: l.issued,
      amount: l.amount,
      currency: l.currency,
      days,
      until: daysEnd(l.issued, days, !country || inEuOrUk(country)),
      free: l.payment.startsWith('given:'),
      refunded: l.revoked !== null && l.revoked_by !== 'owner' ? l.revoked : null,
      known: this.billedTo(lic, email),
      billed: bill?.email ?? null,
      plan: sub ? { until: sub.until, ending: sub.ending } : null,
    };
  }

  private withdrawalOf(r: WithdrawalRow): Withdrawal {
    return {
      number: r.number,
      at: r.issued,
      name: r.name,
      email: r.email,
      purchase: r.purchase,
      bought: r.lic ? this.bought(r.lic, r.email) : null,
      mailed: r.mailed,
      tries: r.tries,
      closed: r.closed,
      closing: r.closing,
    };
  }

  /** Every withdrawal, the newest first. */
  withdrawals(): Withdrawal[] {
    this.forgetBills();
    return this.sql
      .exec<WithdrawalRow>('SELECT * FROM withdrawals ORDER BY issued DESC, seq DESC')
      .toArray()
      .map((r) => this.withdrawalOf(r));
  }

  /** One withdrawal, by its reference. */
  withdrawal(number: string): Withdrawal | null {
    const r = this.sql.exec<WithdrawalRow>('SELECT * FROM withdrawals WHERE number = ?', number).toArray()[0];
    return r ? this.withdrawalOf(r) : null;
  }

  /** A withdrawal kept as it was sent, now, and its confirmation (signed by `s`) emailed straight
   * after; sent again just the same, it is the first one that stands. `plan` is the monthly plan
   * to cancel at Razorpay, when it still runs and the email is the one its invoices go to: the
   * confirmation waits a moment for that. Null when too many today named no purchase known here
   * (withdraw.ts has the limits). */
  withdraw(w: NewWithdrawal, s: Signer): { withdrawal: Withdrawal; plan: string | null } | null {
    const number = this.ctx.storage.transactionSync(() => {
      const had = this.sql
        .exec<{ number: string }>('SELECT number FROM withdrawals WHERE name = ? AND lower(email) = lower(?) AND purchase = ?', w.name, w.email, w.purchase)
        .toArray()[0];
      if (had) return had.number;
      const now = this.now();
      const of = this.namedBy(w.purchase);
      // The email is the one its invoice went to.
      const known = !!of && this.billedTo(of, w.email);
      const lic = known || !guessable(w.purchase) ? of : null;
      const today = lic
        ? this.sql.exec<{ number: string }>('SELECT number FROM withdrawals WHERE lic = ? AND issued > ? ORDER BY issued DESC, seq DESC', lic, now - DAY).toArray()
        : [];
      if (today.length >= SAME_KEPT) return today[0]!.number;
      const strange = known ? 0 : this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM withdrawals WHERE known = 0 AND issued > ?', now - DAY).one().n;
      if (!lic && strange >= UNKNOWN_KEPT) return null;
      const fy = financialYear(now);
      const seq = this.nextSeq('withdrawals', WITHDRAWAL_SERIES, fy);
      const n = invoiceNumber(WITHDRAWAL_SERIES, fy, seq);
      this.sql.exec(
        'INSERT INTO withdrawals (number, fy, seq, issued, name, email, purchase, lic, known, doc, tries) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        n,
        fy,
        seq,
        now,
        w.name,
        w.email,
        w.purchase,
        lic,
        known ? 1 : 0,
        JSON.stringify(s),
        // Past UNKNOWN_MAILED, only the owner emails it, from the dashboard.
        strange >= UNKNOWN_MAILED ? MAIL_TRIES : 0,
      );
      return n;
    });
    if (!number) return null;
    const withdrawal = this.withdrawal(number)!;
    const b = withdrawal.bought;
    const plan = b?.known && b.plan && !b.plan.ending ? (this.subOf(b.lic)?.id ?? null) : null;
    void this.ctx.storage.setAlarm(Date.now() + (plan ? 5000 : 0));
    return { withdrawal, plan };
  }

  /** A withdrawal's confirmation emailed again now, from the dashboard. */
  async mailWithdrawal(number: string): Promise<'sent' | 'failed' | 'no-mail'> {
    if (!mailer(this.env)) return 'no-mail';
    return (await this.mailOne('withdrawals', number, `withdrawal/${number}/again/${Date.now()}`)) ? 'sent' : 'failed';
  }

  /** A withdrawal closed by the owner without a refund, saying why; or open again (`closing`
   * null). False if there is no such withdrawal, or it already is so. */
  closeWithdrawal(number: string, closing: string | null): boolean {
    const r =
      closing === null
        ? this.sql.exec('UPDATE withdrawals SET closed = NULL, closing = NULL WHERE number = ? AND closed IS NOT NULL', number)
        : this.sql.exec('UPDATE withdrawals SET closed = ?, closing = ? WHERE number = ? AND closed IS NULL', this.now(), closing, number);
    return r.rowsWritten > 0;
  }

  /** Started from the app (it waits for the key itself)? */
  fromApp(id: string): boolean {
    return this.sql.exec<{ claim: string | null }>('SELECT claim FROM orders WHERE id = ?', id).toArray()[0]?.claim != null;
  }

  hasOrder(id: string): boolean {
    return this.sql.exec('SELECT 1 FROM orders WHERE id = ?', id).toArray().length > 0;
  }

  /** The order's licence, made now if the order has none: a page and the webhook for the same
   * payment get the same key. `test`: paid under Razorpay's Test keys; `amount` in `currency`'s
   * smallest unit, what was paid. With the `seller`'s tax details, a new licence comes with its
   * invoice, emailed straight after. */
  issue(
    orderId: string,
    paymentId: string,
    test: boolean,
    amount: number | null = null,
    currency: string | null = null,
    seller: SellerTax | null = null,
  ): Licence | null {
    if (!this.hasOrder(orderId)) return null;
    let invoiced = false;
    const l = this.ctx.storage.transactionSync(() => {
      const had = this.sql.exec<{ lic: string | null }>('SELECT lic FROM orders WHERE id = ?', orderId).one().lic;
      if (had) return this.licence(had);
      // A payment already given a key (another order cannot have it, but be sure).
      const paid = this.sql.exec<{ lic: string }>('SELECT lic FROM licences WHERE payment = ?', paymentId).toArray()[0];
      const lic = paid?.lic ?? crypto.randomUUID().replace(/-/g, '').slice(0, 16);
      if (!paid) {
        this.sql.exec(
          'INSERT INTO licences (lic, key, payment, issued, test, amount, currency, product) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          lic,
          newKey(),
          paymentId,
          this.now(),
          test ? 1 : 0,
          amount,
          currency,
          // The price paid says which: ₹15,000 or $180 is the Mac's (3.1).
          (amount !== null && currency !== null ? productOf(amount, currency) : null) ?? 'windows',
        );
        // An invoice that cannot be made never keeps the key from the buyer.
        if (seller && amount !== null && currency !== null) {
          try {
            invoiced = this.invoice(lic, orderId, paymentId, test, amount, currency, seller);
          } catch {
            invoiced = false;
          }
        }
      }
      this.sql.exec('UPDATE orders SET lic = ? WHERE id = ?', lic, orderId);
      return this.licence(lic);
    });
    // Emailed now, by the alarm, so the page with the key is not kept waiting.
    if (invoiced) void this.ctx.storage.setAlarm(Date.now());
    return l;
  }

  /** The invoice for licence `lic`, from its order's billing details, which it then keeps instead:
   * false if the order has none (made before invoices were). The next number in its series and
   * financial year. */
  private invoice(lic: string, orderId: string, paymentId: string, test: boolean, amount: number, currency: string, seller: SellerTax): boolean {
    const raw = this.sql.exec<{ bill: string | null }>('SELECT bill FROM orders WHERE id = ?', orderId).toArray()[0]?.bill;
    let bill: Bill | null = null;
    try {
      bill = raw ? (JSON.parse(raw) as Bill) : null;
    } catch {
      bill = null;
    }
    if (!bill) return false;
    this.addInvoice(lic, orderId, paymentId, test, amount, currency, seller, bill);
    this.sql.exec('UPDATE orders SET bill = NULL WHERE id = ?', orderId);
    return true;
  }

  /** The next invoice in its series, kept: for licence `lic`, paid `paid` if before now; or, for
   * a key given `free`, its bill, priced ₹0. */
  private addInvoice(
    lic: string,
    orderId: string | null,
    paymentId: string,
    test: boolean,
    amount: number,
    currency: string,
    seller: SellerTax,
    bill: Bill,
    paid?: number,
    free = false,
    monthly?: { product: Product; month: Month },
  ): Invoice {
    const now = this.now();
    const fy = financialYear(now);
    const series = free ? GIVEN_SERIES : test ? TEST_SERIES : SERIES;
    const seq = this.nextSeq('invoices', series, fy);
    // Its product (3.1), as the key's.
    const product =
      monthly?.product ?? (this.sql.exec<{ product: string }>('SELECT product FROM licences WHERE lic = ?', lic).toArray()[0]?.product === 'mac' ? 'mac' : 'windows');
    const inv = makeInvoice({
      seq,
      issued: now,
      test,
      seller,
      bill,
      total: amount,
      currency,
      payment: paymentId,
      order: orderId,
      paid,
      free,
      product,
      month: monthly?.month,
    });
    this.sql.exec(
      'INSERT INTO invoices (number, series, fy, seq, lic, issued, doc) VALUES (?, ?, ?, ?, ?, ?, ?)',
      inv.number,
      series,
      fy,
      seq,
      lic,
      now,
      JSON.stringify(inv),
    );
    return inv;
  }

  /** An invoice made now by the owner (the dashboard) for licence `lic`, sold before invoices
   * were, to `bill`: dated today, saying when it was paid, emailed straight after. Or why not: a
   * key given, not sold; one with an invoice already; one refunded (its sale undone); one whose
   * price is not known yet. */
  invoiceLater(lic: string, bill: Bill, seller: SellerTax): Invoice | 'no-key' | 'given' | 'invoiced' | 'refunded' | 'no-price' {
    const made = this.ctx.storage.transactionSync(() => {
      const l = this.sql
        .exec<{ payment: string; issued: number; test: number; amount: number | null; currency: string | null; revoked_by: string | null; revoked: number | null }>(
          'SELECT payment, issued, test, amount, currency, revoked_by, revoked FROM licences WHERE lic = ?',
          lic,
        )
        .toArray()[0];
      if (!l) return 'no-key' as const;
      if (l.payment.startsWith('given:')) return 'given' as const;
      if (this.sql.exec('SELECT 1 FROM invoices WHERE lic = ?', lic).toArray().length > 0) return 'invoiced' as const;
      if (l.revoked && l.revoked_by !== 'owner') return 'refunded' as const;
      if (l.amount === null || l.currency === null) return 'no-price' as const;
      const order = this.sql.exec<{ id: string }>('SELECT id FROM orders WHERE lic = ? LIMIT 1', lic).toArray()[0]?.id ?? null;
      return this.addInvoice(lic, order, l.payment, !!l.test, l.amount, l.currency, seller, bill, l.issued);
    });
    if (typeof made !== 'string') void this.ctx.storage.setAlarm(Date.now());
    return made;
  }

  /** Licence `lic`'s invoice, as issued; null if it has none. */
  invoiceOf(lic: string): Invoice | null {
    const r = this.sql.exec<{ doc: string }>('SELECT doc FROM invoices WHERE lic = ?', this.latestInvoice(lic)).toArray()[0];
    try {
      return r ? (JSON.parse(r.doc) as Invoice) : null;
    } catch {
      return null;
    }
  }

  /** Invoice, credit note or withdrawal `number` (kept in `table`) emailed to its buyer, unless
   * another try is under way: true once Resend has taken it. `idem` names the sending (mail.ts).
   * A failure counts, and waits its turn. An invoice's email carries its key; a credit note's
   * does not. */
  private async mailOne(table: Docs, number: string, idem: string): Promise<boolean> {
    const m = mailer(this.env);
    if (!m) return false;
    const now = this.now();
    const r = this.sql
      .exec<{ doc: string; lic: string | null; mailing: number | null; tries: number }>(`SELECT doc, lic, mailing, tries FROM ${table} WHERE number = ?`, number)
      .toArray()[0];
    if (!r || (r.mailing !== null && now - r.mailing < 120)) return false;
    // Taken before any wait: no other try starts until this one ends.
    this.sql.exec(`UPDATE ${table} SET mailing = ? WHERE number = ?`, now, number);
    const key = table === 'invoices' && r.lic ? (this.licence(r.lic.split('/')[0]!)?.key ?? null) : null;
    try {
      if (table === 'withdrawals') await sendWithdrawal(m, this.withdrawal(number)!, JSON.parse(r.doc) as Signer, idem);
      else await sendInvoice(m, JSON.parse(r.doc) as Invoice | CreditNote, key, idem);
      this.sql.exec(`UPDATE ${table} SET mailed = ?, mailing = NULL, next = NULL WHERE number = ?`, this.now(), number);
      return true;
    } catch {
      const wait = MAIL_WAIT[Math.min(r.tries, MAIL_WAIT.length - 1)]!;
      this.sql.exec(`UPDATE ${table} SET mailing = NULL, tries = tries + 1, next = ? WHERE number = ?`, this.now() + wait, number);
      return false;
    }
  }

  /** Invoices, credit notes and withdrawals' confirmations not yet emailed, tried in turn, and the
   * owner reminded of a backup once one is due; the alarm set again for the next one due. */
  override async alarm(): Promise<void> {
    const m = mailer(this.env);
    if (!m) return;
    const pending = PENDING;
    let next: number | null = null;
    for (const table of DOCS) {
      const now = this.now();
      const since = now - MAIL_DAYS * DAY;
      const due = this.sql
        .exec<{ number: string }>(`SELECT number FROM ${table} WHERE ${pending} AND COALESCE(next, 0) <= ? ORDER BY issued LIMIT 20`, MAIL_TRIES, since, now)
        .toArray();
      for (const d of due) await this.mailOne(table, d.number, `${MAILED[table]}/${d.number}`);
      // One that another try is still sending is looked at again once that try counts as lost.
      const at = this.sql
        .exec<{ at: number | null }>(`SELECT MIN(MAX(COALESCE(next, 0), COALESCE(mailing, 0) + 120)) AS at FROM ${table} WHERE ${pending}`, MAIL_TRIES, since)
        .one().at;
      if (at !== null) next = next === null ? at : Math.min(next, at);
    }
    let remind = m.seller ? this.remindAt() : null;
    if (m.seller && remind !== null && remind <= this.now()) {
      remind = (await this.remind({ ...m, seller: m.seller }, remind)) ? this.remindAt() : this.now() + REMIND_WAIT;
    }
    if (remind !== null) next = next === null ? remind : Math.min(next, remind);
    if (next !== null) await this.ctx.storage.setAlarm(Math.max(next, this.now() + 1) * 1000);
  }

  /** Licence `lic`'s invoice, or its latest credit note, emailed again now, from the dashboard. */
  async mailAgain(lic: string, credit = false): Promise<'sent' | 'failed' | 'no-invoice' | 'no-credit' | 'no-mail'> {
    if (!mailer(this.env)) return 'no-mail';
    const table: Docs = credit ? 'credits' : 'invoices';
    const r = this.sql
      .exec<{ number: string }>(`SELECT number FROM ${table} WHERE lic = ? OR lic LIKE ? || '/%' ORDER BY issued DESC, seq DESC LIMIT 1`, lic, lic)
      .toArray()[0];
    if (!r) return credit ? 'no-credit' : 'no-invoice';
    return (await this.mailOne(table, r.number, `${credit ? 'credit' : 'invoice'}/${r.number}/again/${Date.now()}`)) ? 'sent' : 'failed';
  }

  /** A refund of payment `paymentId` as a credit note against its invoice, emailed straight
   * after: `amount` of it (all not yet credited, if not given), once for each refund
   * (`refundId`; the payment's whole refund, when Razorpay's word names none). False when there
   * is nothing to credit: no invoice, that refund credited already, or nothing left of it. A
   * credit note that cannot be made never keeps the key on. */
  credit(paymentId: string, refundId: string | null, amount: number | null, seller: SellerTax | null = null): boolean {
    let made = false;
    try {
      this.ctx.storage.transactionSync(() => {
        const r = this.sql
          .exec<{ doc: string; lic: string }>(
            `SELECT i.doc, i.lic FROM invoices i JOIN licences l ON l.lic = i.lic WHERE l.payment = ?1
             UNION ALL SELECT i.doc, i.lic FROM months m JOIN invoices i ON i.lic = m.lic || '/' || m.n WHERE m.payment = ?1 AND m.n > 1`,
            paymentId,
          )
          .toArray()[0];
        if (!r) return;
        const refund = refundId ?? `payment:${paymentId}`;
        if (this.sql.exec('SELECT 1 FROM credits WHERE refund = ?', refund).toArray().length > 0) return;
        const inv = JSON.parse(r.doc) as Invoice;
        const done = this.sql.exec<{ n: number }>('SELECT COALESCE(SUM(total), 0) AS n FROM credits WHERE lic = ?', r.lic).one().n;
        const left = inv.total - done;
        const amt = Math.min(amount !== null && amount > 0 ? amount : left, left);
        if (amt <= 0) return;
        const now = this.now();
        const fy = financialYear(now);
        const series = inv.test ? TEST_CREDIT_SERIES : CREDIT_SERIES;
        const seq = this.nextSeq('credits', series, fy);
        const cn = makeCredit({ seq, issued: now, inv, amount: amt, refund: refundId, seller });
        this.sql.exec(
          'INSERT INTO credits (number, series, fy, seq, refund, lic, issued, total, doc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          cn.number,
          series,
          fy,
          seq,
          refund,
          r.lic,
          now,
          amt,
          JSON.stringify(cn),
        );
        made = true;
      });
    } catch {
      made = false;
    }
    if (made) void this.ctx.storage.setAlarm(Date.now());
    return made;
  }

  /** Licence `lic`'s latest credit note, as issued; null if it has none. */
  creditOf(lic: string): CreditNote | null {
    const r = this.sql
      .exec<{ doc: string }>("SELECT doc FROM credits WHERE lic = ? OR lic LIKE ? || '/%' ORDER BY issued DESC, seq DESC LIMIT 1", lic, lic)
      .toArray()[0];
    try {
      return r ? (JSON.parse(r.doc) as CreditNote) : null;
    } catch {
      return null;
    }
  }

  /** A key given, not sold (the key page), to `label` if the owner named who (the dashboard). */
  give(label: string | null = null, bill: Bill | null = null, seller: SellerTax | null = null, product: Product = 'windows'): Licence {
    const lic = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const payment = `given:${crypto.randomUUID()}`;
    // The key and its bill together, or neither (the owner's accountant, 2026-12-17: a bill for
    // each key given, priced ₹0); emailed straight after, as an invoice is.
    this.ctx.storage.transactionSync(() => {
      this.sql.exec(
        'INSERT INTO licences (lic, key, payment, issued, test, label, product) VALUES (?, ?, ?, ?, 0, ?, ?)',
        lic,
        newKey(),
        payment,
        this.now(),
        label,
        product,
      );
      if (bill && seller) this.addInvoice(lic, null, payment, false, 0, 'INR', seller, bill, undefined, true);
    });
    if (bill && seller) void this.ctx.storage.setAlarm(Date.now());
    return this.licence(lic)!;
  }

  /** A given key the owner cancelled, taken off the list: its record deleted, its PC's details
   * with it. Its bill, if it has one, stays with the accounts, and the key's own code as removed: a
   * PC still asking about it hears that it was cancelled, and an old backup does not bring it back.
   * False for any other key. */
  removeGiven(lic: string): boolean {
    return this.ctx.storage.transactionSync(() => {
      const l = this.sql.exec<{ key: string }>("DELETE FROM licences WHERE lic = ? AND payment LIKE 'given:%' AND revoked_by = 'owner' RETURNING key", lic).toArray()[0];
      if (!l) return false;
      this.sql.exec('INSERT OR REPLACE INTO removed (lic, key, at) VALUES (?, ?, ?)', lic, l.key, this.now());
      return true;
    });
  }

  /** A key taken off the list (removeGiven). */
  private wasRemoved(key: string): boolean {
    return this.sql.exec('SELECT 1 FROM removed WHERE key = ?', key).toArray().length > 0;
  }

  /** The passkeys let in under `setup`. */
  passkeys(setup: string): Passkey[] {
    return this.sql.exec<Passkey & Record<string, string | number | null>>('SELECT id, rp, spki, alg, count, setup, name FROM passkeys WHERE setup = ?', setup).toArray();
  }

  /** The devices set up under `setup`, the oldest first. */
  devices(setup: string): Device[] {
    return this.sql
      .exec<Device & Record<string, string | number | null>>('SELECT id, rp, name, created, used FROM passkeys WHERE setup = ? ORDER BY created, rowid', setup)
      .toArray();
  }

  /** A passkey let in under `setup`: the `first` (set up with the passphrase) only while none
   * is, another only while one is and fewer than MAX_DEVICES are. False otherwise, or if the
   * passkey is already kept. */
  addPasskey(p: Passkey, first: boolean): boolean {
    return this.ctx.storage.transactionSync(() => {
      const n = this.passkeys(p.setup).length;
      if (first ? n > 0 : n === 0 || n >= MAX_DEVICES) return false;
      if (this.sql.exec('SELECT 1 FROM passkeys WHERE id = ?', p.id).toArray().length > 0) return false;
      this.sql.exec('INSERT INTO passkeys (id, rp, spki, alg, count, setup, created, name) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', p.id, p.rp, p.spki, p.alg, p.count, p.setup, this.now(), p.name);
      return true;
    });
  }

  /** A sign-in: its signature counter, kept so that a copied passkey's sign-in is refused, and
   * its time; and the device's `name`, if the passkey has none yet (set up before names were
   * kept). */
  signedIn(id: string, count: number, name: string | null): void {
    this.sql.exec('UPDATE passkeys SET count = ?, used = ?, name = COALESCE(name, ?) WHERE id = ?', count, this.now(), name, id);
  }

  /** Passkey `id` removed from `setup`, by a sign-in on `rp` with passkey `by`: refused if `by`
   * is not set up there (removed meanwhile), or if no other device would be left to sign in there
   * (then the passphrase alone would set one up again). One already gone is removed. */
  removePasskey(setup: string, rp: string, by: string, id: string): 'removed' | 'signed-out' | 'last' {
    return this.ctx.storage.transactionSync(() => {
      const here = this.passkeys(setup).filter((p) => p.rp === rp);
      if (!here.some((p) => p.id === by)) return 'signed-out';
      if (!here.some((p) => p.id !== id)) return 'last';
      this.sql.exec('DELETE FROM passkeys WHERE id = ? AND setup = ?', id, setup);
      return 'removed';
    });
  }

  /** A complete ceremony's challenge, marked used: false if it was already (a ceremony sent
   * again). Kept only as long as a challenge is good. */
  useChallenge(value: string): boolean {
    return this.ctx.storage.transactionSync(() => {
      const now = this.now();
      this.sql.exec('DELETE FROM used WHERE at < ?', now - CHALLENGE_SECONDS - 60);
      if (this.sql.exec('SELECT 1 FROM used WHERE value = ?', value).toArray().length > 0) return false;
      this.sql.exec('INSERT INTO used (value, at) VALUES (?, ?)', value, now);
      return true;
    });
  }

  /** A code naming an `add` challenge, to type on the other device itself. Kept only as long as
   * a challenge is good. */
  addCode(code: string, challenge: string): void {
    const now = this.now();
    this.sql.exec('DELETE FROM codes WHERE at < ?', now - CHALLENGE_SECONDS);
    this.sql.exec('INSERT INTO codes (code, challenge, at) VALUES (?, ?, ?)', code, challenge, now);
  }

  /** The challenge `code` names, once: null if it names none, or one too old, or was taken. */
  takeCode(code: string): string | null {
    return this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM codes WHERE at < ?', this.now() - CHALLENGE_SECONDS);
      const r = this.sql.exec<{ challenge: string }>('SELECT challenge FROM codes WHERE code = ?', code).toArray()[0];
      if (!r) return null;
      this.sql.exec('DELETE FROM codes WHERE code = ?', code);
      return r.challenge;
    });
  }

  /** The key page takes a passphrase now: fewer than WRONG_PER_HOUR wrong ones in the last hour. */
  passphraseTaken(limit = WRONG_PER_HOUR): boolean {
    const hourAgo = this.now() - 3600;
    this.sql.exec('DELETE FROM wrong WHERE at <= ?', hourAgo);
    return this.sql.exec<{ n: number }>('SELECT count(*) AS n FROM wrong').one().n < limit;
  }

  /** One more wrong passphrase on the key page. */
  wrongPassphrase(): void {
    this.sql.exec('INSERT INTO wrong (at) VALUES (?)', this.now());
  }

  private licence(lic: string): Licence | null {
    const r = this.sql
      .exec<{ lic: string; key: string; pc: string | null; revoked: number | null; product: string }>(
        'SELECT lic, key, pc, revoked, product FROM licences WHERE lic = ?',
        lic,
      )
      .toArray()[0];
    return r ? { lic: r.lic, key: r.key, pc: r.pc, revoked: !!r.revoked, product: r.product === 'mac' ? 'mac' : 'windows' } : null;
  }

  /** The key of a paid purchase the app started, once: a code seen again gets nothing. */
  claim(code: string): { key: string } | { status: 404 | 410 } {
    return this.ctx.storage.transactionSync(() => {
      const r = this.sql
        .exec<{ id: string; lic: string | null; collected: number; kind: string }>(
          `SELECT id, lic, collected, 'orders' AS kind FROM orders WHERE claim = ?1 AND lic IS NOT NULL
           UNION ALL SELECT id, lic, collected, 'subs' AS kind FROM subs WHERE claim = ?1 AND lic IS NOT NULL`,
          code,
        )
        .toArray()[0];
      if (!r?.lic) return { status: 404 as const };
      if (r.collected) return { status: 410 as const };
      this.sql.exec(`UPDATE ${r.kind === 'subs' ? 'subs' : 'orders'} SET collected = 1 WHERE id = ?`, r.id);
      const l = this.licence(r.lic);
      return l ? { key: l.key } : { status: 404 as const };
    });
  }

  /** The key of a paid order, for its page shown again. */
  keyOf(claim: string): string | null {
    const r = this.sql
      .exec<{ lic: string | null }>('SELECT lic FROM orders WHERE claim = ?1 AND lic IS NOT NULL UNION ALL SELECT lic FROM subs WHERE claim = ?1 AND lic IS NOT NULL', claim)
      .toArray()[0];
    return r?.lic ? (this.licence(r.lic)?.key ?? null) : null;
  }

  private byKey(key: string) {
    return this.sql
      .exec<{
        lic: string;
        pc: string | null;
        moved: number | null;
        revoked: number | null;
        revoked_by: string | null;
        test: number;
        product: string;
        until: number | null;
      }>(
        'SELECT lic, pc, moved, revoked, revoked_by, test, product, until FROM licences WHERE key = ?',
        key,
      )
      .toArray()[0];
  }

  /** Turned off by the owner (2.6): said so, beside `revoked`, which 2.5's app already knows. */
  private by(l: { revoked: number | null; revoked_by: string | null }): { by?: 'owner' } {
    return l.revoked && l.revoked_by === 'owner' ? { by: 'owner' } : {};
  }

  /** Refunded, or bought under Test keys while the checkout is `live`: it turns nothing on. The app
   * hears either as `revoked`, a word 2.5.0 already knows. */
  private off(l: { revoked: number | null; test: number }, live: boolean): boolean {
    return !!l.revoked || (live && !!l.test);
  }

  /** A monthly key's month, or null for a key for life. */
  private paid(l: { lic: string; until: number | null }): Paid | null {
    if (l.until === null) return null;
    const ending = this.sql.exec<{ ending: number | null }>('SELECT ending FROM subs WHERE lic = ?', l.lic).toArray()[0]?.ending ?? null;
    return { until: l.until, ending: ending !== null };
  }

  /** A monthly key whose month, and the days Razorpay tries again in, are over. One cancelled has
   * no such days: nothing is being tried. */
  private expired(p: Paid | null): boolean {
    return p !== null && this.now() > p.until + (p.ending ? 0 : GRACE_DAYS * DAY);
  }

  /** Pro on `pc`: the PC the key is on already, or a key on none. With `move`, also a key on another
   * PC, at most once in MOVE_DAYS: that PC is then no longer Pro. `about` is what the app (2.6)
   * says of the PC: a PC the key moves to starts with its own, or none. */
  activate(key: string, pc: string, move: boolean, live: boolean, about: AboutPc | null = null, platform: Product = 'windows'): Activated {
    return this.ctx.storage.transactionSync((): Activated => {
      const l = this.byKey(key);
      if (!l) return this.wasRemoved(key) ? { ok: false, status: 403, error: 'revoked', by: 'owner' } : { ok: false, status: 404, error: 'no-key' };
      if (this.off(l, live)) return { ok: false, status: 403, error: 'revoked', ...this.by(l) };
      // A key for the other kind of computer (3.1) turns nothing on, and its PC stays as it was.
      const product: Product = l.product === 'mac' ? 'mac' : 'windows';
      if (product !== platform) return { ok: false, status: 409, error: 'other-product', product };
      const paid = this.paid(l);
      if (this.expired(paid)) return { ok: false, status: 402, error: 'expired', until: paid!.until };
      const now = this.now();
      const said = about ? JSON.stringify(about) : null;
      if (l.pc && l.pc !== pc) {
        if (!move) return { ok: false, status: 409, error: 'in-use' };
        if (l.moved && now - l.moved < MOVE_DAYS * DAY) return { ok: false, status: 409, error: 'moved-recently', until: l.moved + MOVE_DAYS * DAY };
        this.sql.exec('UPDATE licences SET pc = ?, activated = ?, moved = ?, checked = ?, about = ? WHERE lic = ?', pc, now, now, now, said, l.lic);
      } else if (l.pc !== pc) {
        this.sql.exec('UPDATE licences SET pc = ?, activated = ?, checked = ?, about = ? WHERE lic = ?', pc, now, now, said, l.lic);
      } else {
        this.sql.exec('UPDATE licences SET checked = ?, about = COALESCE(?, about) WHERE lic = ?', now, said, l.lic);
      }
      return { ok: true, lic: l.lic, product, paid };
    });
  }

  /** The key off `pc`, so another PC can take it. What was said of that PC goes with it. */
  release(key: string, pc: string): boolean {
    const l = this.byKey(key);
    if (!l || l.pc !== pc) return false;
    this.sql.exec('UPDATE licences SET pc = NULL, about = NULL WHERE lic = ?', l.lic);
    return true;
  }

  /** Still Pro on `pc`? The PC the key is on is seen checking in, and what it says of itself
   * (2.6) kept; any other PC's word is not. */
  check(key: string, pc: string, live: boolean, about: AboutPc | null = null): Checked {
    const l = this.byKey(key);
    if (!l) return this.wasRemoved(key) ? { ok: false, reason: 'revoked', by: 'owner' } : { ok: false, reason: 'no-key' };
    if (l.pc === pc) {
      this.sql.exec('UPDATE licences SET checked = ?, about = COALESCE(?, about) WHERE lic = ?', this.now(), about ? JSON.stringify(about) : null, l.lic);
    }
    if (this.off(l, live)) return { ok: false, reason: 'revoked', ...this.by(l) };
    if (l.pc !== pc) return { ok: false, reason: l.pc ? 'moved' : 'released' };
    const paid = this.paid(l);
    if (this.expired(paid)) return { ok: false, reason: 'expired' };
    return { ok: true, lic: l.lic, product: l.product === 'mac' ? 'mac' : 'windows', paid };
  }

  /** A refunded payment's key stops working. Turned off by the owner before, it now stays off:
   * only a key the owner turned off can be turned on again. The PC's details go: a refunded key
   * is never on a PC again (the website's privacy page says so). */
  revoke(paymentId: string): boolean {
    const r = this.sql.exec(
      `UPDATE licences SET revoked = COALESCE(revoked, ?1), revoked_by = 'refund', pc = NULL, about = NULL
       WHERE (payment = ?2 OR lic = (SELECT lic FROM months WHERE payment = ?2)) AND (revoked IS NULL OR revoked_by = 'owner')`,
      this.now(),
      paymentId,
    );
    return r.rowsWritten > 0;
  }

  /** Every invoice and credit note issued, Test keys' too, as issued: for a month's GST figures
   * (returns.ts). */
  gstDocs(): { invoices: Invoice[]; credits: CreditNote[] } {
    const read = <T>(table: Docs): T[] =>
      this.sql
        .exec<{ doc: string }>(`SELECT doc FROM ${table} ORDER BY issued, seq`)
        .toArray()
        .flatMap((r) => {
          try {
            return [JSON.parse(r.doc) as T];
          } catch {
            return [];
          }
        });
    return { invoices: read<Invoice>('invoices'), credits: read<CreditNote>('credits') };
  }

  private marked(what: 'backup' | 'reminded'): number | null {
    return this.sql.exec<{ at: number }>('SELECT at FROM marks WHERE what = ?', what).toArray()[0]?.at ?? null;
  }

  private mark(what: 'backup' | 'reminded', at: number): void {
    this.sql.exec('INSERT INTO marks (what, at) VALUES (?, ?) ON CONFLICT (what) DO UPDATE SET at = MAX(at, excluded.at)', what, at);
  }

  /** What is new since `t`; everything there is, when null. */
  private news(t: number | null): Counts {
    const n = (table: string, at: string) => this.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE ${at} > ?`, t ?? 0).one().n;
    return {
      keys: n('licences', 'issued'),
      invoices: n('invoices', 'issued'),
      credits: n('credits', 'issued'),
      plans: n('subs', 'lic IS NOT NULL AND created'),
      complaints: n('complaints', 'recorded'),
      withdrawals: n('withdrawals', 'issued'),
    };
  }

  /** The last backup saved, what is new since, and when the next is due: BACKUP_DAYS after it (or
   * after the first sale, while none was saved); null while there is nothing new to save. */
  backup(): { last: number | null; news: Counts; due: number | null } {
    const last = this.marked('backup');
    const news = this.news(last);
    const from = last ?? this.sql.exec<{ at: number | null }>('SELECT MIN(issued) AS at FROM licences').one().at;
    return { last, news, due: from !== null && Object.values(news).some((n) => n > 0) ? from + BACKUP_DAYS * DAY : null };
  }

  /** When the owner is next reminded of a backup: once it is due, then as long after each. */
  private remindAt(): number | null {
    const { due } = this.backup();
    const said = this.marked('reminded');
    return due === null ? null : Math.max(due, said === null ? 0 : said + BACKUP_DAYS * DAY);
  }

  /** The owner reminded, by email to the seller's own address; false if it did not go. `due` names
   * the reminder, so one tried again is sent once. */
  private async remind(m: Mailer & { seller: string }, due: number): Promise<boolean> {
    const { last, news } = this.backup();
    let site: string | null = null;
    try {
      site = this.env.SITE ? new URL(this.env.SITE).origin : null;
    } catch {
      site = null;
    }
    try {
      await sendReminder(m, reminderMail(last, news, site, this.env.SELLER || 'Clokrix', m.art), `backup/${due}`);
    } catch {
      return false;
    }
    this.mark('reminded', this.now());
    return true;
  }

  /** Every row a backup holds (backup.ts), read at once, and now kept as when the last was saved;
   * null, and nothing kept, once they are too many for one file. */
  records(): { rows: Rows; at: number } | null {
    if (this.sql.databaseSize > MAX_BYTES) return null;
    const rows = {} as Rows;
    for (const t of TABLE_NAMES) rows[t] = this.sql.exec<Row>(`SELECT * FROM ${t} ORDER BY rowid`).toArray();
    const at = this.now();
    this.mark('backup', at);
    return { rows, at };
  }

  /** Of these payments and refunds, those nothing here knows: no key or month was paid by the
   * payment, no credit note made for the refund. */
  unknown(payments: string[], refunds: string[]): { payments: string[]; refunds: string[] } {
    const not = (ids: string[], q: string) => ids.filter((id) => this.sql.exec(q, id).toArray().length === 0);
    return {
      payments: not(payments, 'SELECT 1 FROM licences WHERE payment = ?1 UNION ALL SELECT 1 FROM months WHERE payment = ?1 LIMIT 1'),
      refunds: not(refunds, 'SELECT 1 FROM credits WHERE refund = ?'),
    };
  }

  /** The rows of a backup saved at `saved` put back where they are missing; with `dry`, only what
   * that would do. What is here stays as it is: newer than the file's, or another's under the same
   * number, which is then said. A given key the owner removed stays removed, and what is kept only
   * so long (forgetBills) is not kept longer for having been in a backup. Nothing put back is
   * emailed by itself. The numbers sent between the backup and the loss (`since`, from Razorpay;
   * null when it could not be asked) are skipped, so none is given twice. */
  putBack(rows: Rows, saved: number, since: Since | null, dry: boolean): PutBack {
    const undo = new Error('dry');
    const out: PutBack = { added: countsOf(noRows()), rows: 0, clashes: [] };
    try {
      this.ctx.storage.transactionSync(() => {
        const put = noRows();
        for (const t of TABLE_NAMES) {
          const has = new Set(this.sql.exec<{ name: string }>(`PRAGMA table_info(${t})`).toArray().map((c) => c.name));
          for (const r of rows[t]) {
            const id = r[TABLES[t]]!;
            const here = this.sql.exec<Row>(`SELECT * FROM ${t} WHERE ${TABLES[t]} = ?`, id).toArray()[0];
            if (here) {
              if (!sameThing(t, here, r)) out.clashes.push(String(id));
              continue;
            }
            if (t === 'licences' && this.sql.exec('SELECT 1 FROM removed WHERE lic = ?', id).toArray().length > 0) continue;
            const row = t === 'invoices' || t === 'credits' || t === 'withdrawals' ? { ...r, mailing: null, next: null, tries: r.mailed === null ? MAIL_TRIES : (r.tries ?? 0) } : r;
            const cols = Object.keys(row).filter((c) => has.has(c));
            const done = this.sql
              .exec(`INSERT OR IGNORE INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) RETURNING 1 AS n`, ...cols.map((c) => row[c as keyof typeof row]!))
              .toArray();
            if (done.length > 0) put[t].push(r);
            // Another row here has its key, its payment or its place in the series.
            else out.clashes.push(String(id));
          }
        }
        this.forgetBills();
        for (const t of TABLE_NAMES) {
          put[t] = put[t].filter((r) => this.sql.exec(`SELECT 1 FROM ${t} WHERE ${TABLES[t]} = ?`, r[TABLES[t]]!).toArray().length > 0);
          out.rows += put[t].length;
        }
        out.added = countsOf(put);
        if (put.licences.length + put.invoices.length > 0) this.skipPast(since, this.now() - saved > 3600);
        this.mark('backup', saved);
        if (dry) throw undo;
      });
    } catch (e) {
      if (e !== undo) throw e;
    }
    return out;
  }

  /** Each series goes on past the numbers that may have been sent since a backup put back: as many
   * as Razorpay had payments and refunds since, or SKIP_UNKNOWN when it could not be asked; and,
   * with a `gap` since it was saved, SKIP_OTHERS for those Razorpay knows nothing of. */
  private skipPast(since: Since | null, gap: boolean): void {
    const fy = financialYear(this.now());
    const paid = since?.paid ?? SKIP_UNKNOWN;
    const refunded = since?.refunded ?? SKIP_UNKNOWN;
    const others = gap ? SKIP_OTHERS : 0;
    for (const [table, series, n] of [
      ['invoices', SERIES, paid],
      ['invoices', TEST_SERIES, paid],
      ['invoices', GIVEN_SERIES, others],
      ['credits', CREDIT_SERIES, refunded],
      ['credits', TEST_CREDIT_SERIES, refunded],
      ['complaints', COMPLAINT_SERIES, others],
      ['withdrawals', WITHDRAWAL_SERIES, others],
    ] as const) {
      const last = this.nextSeq(table, series, fy) - 1;
      this.sql.exec('INSERT INTO floors (series, fy, seq) VALUES (?, ?, ?) ON CONFLICT (series, fy) DO UPDATE SET seq = excluded.seq', series, fy, last + n);
    }
  }

  /** Every key, the newest first, for the dashboard (2.6). */
  all(): KeyRow[] {
    type Row = {
      lic: string;
      key: string;
      payment: string;
      ord: string | null;
      issued: number;
      pc: string | null;
      activated: number | null;
      moved: number | null;
      checked: number | null;
      about: string | null;
      revoked: number | null;
      revoked_by: string | null;
      test: number;
      amount: number | null;
      currency: string | null;
      label: string | null;
      product: string;
      doc: string | null;
      mailed: number | null;
      tries: number | null;
    };
    const credits = new Map<string, CreditRow[]>();
    for (const c of this.sql
      .exec<{ lic: string; doc: string; mailed: number | null; tries: number }>('SELECT lic, doc, mailed, tries FROM credits ORDER BY issued, seq')
      .toArray()) {
      const row = creditRow(c.doc, c.mailed, c.tries);
      const lic = c.lic.split('/')[0]!;
      if (row) credits.set(lic, [...(credits.get(lic) ?? []), row]);
    }
    return this.sql
      .exec<Row>(
        `SELECT l.lic, l.key, l.payment, (SELECT o.id FROM orders o WHERE o.lic = l.lic LIMIT 1) AS ord, l.issued, l.pc, l.activated,
          l.moved, l.checked, l.about, l.revoked, l.revoked_by, l.test, l.amount, l.currency, l.label, l.product, i.doc, i.mailed, i.tries
         FROM licences l LEFT JOIN invoices i ON i.lic = l.lic || COALESCE('/' || (SELECT MAX(m.n) FROM months m WHERE m.lic = l.lic AND m.n > 1), '')
         ORDER BY l.issued DESC, l.rowid DESC`,
      )
      .toArray()
      .map((r) => {
        let about: AboutPc | null = null;
        try {
          about = r.about ? (JSON.parse(r.about) as AboutPc) : null;
        } catch {
          about = null;
        }
        return {
          lic: r.lic,
          key: r.key,
          payment: r.payment,
          order: r.ord,
          issued: r.issued,
          pc: r.pc,
          activated: r.activated,
          moved: r.moved,
          checked: r.checked,
          about,
          revoked: r.revoked,
          revokedBy: r.revoked ? (r.revoked_by === 'owner' ? 'owner' : 'refund') : null,
          test: !!r.test,
          amount: r.amount,
          currency: r.currency,
          label: r.label,
          product: r.product === 'mac' ? 'mac' : 'windows',
          sub: this.subOf(r.lic),
          invoice: invoiceRow(r.doc, r.mailed, r.tries ?? 0),
          credits: credits.get(r.lic) ?? [],
        };
      });
  }

  /** The key turned off by the owner (the dashboard): its PC turns Free at its next check-in.
   * False if there is no such key, or it is off already. */
  cancel(lic: string): boolean {
    return this.sql.exec("UPDATE licences SET revoked = ?, revoked_by = 'owner' WHERE lic = ? AND revoked IS NULL", this.now(), lic).rowsWritten > 0;
  }

  /** A key the owner turned off, on again. Never one a refund turned off. */
  restore(lic: string): boolean {
    return this.sql.exec("UPDATE licences SET revoked = NULL, revoked_by = NULL WHERE lic = ? AND revoked_by = 'owner'", lic).rowsWritten > 0;
  }

  /** The key off whatever PC it is on (the dashboard), so another can take it without a move.
   * False if it is on none. */
  free(lic: string): boolean {
    return this.sql.exec('UPDATE licences SET pc = NULL, about = NULL WHERE lic = ? AND pc IS NOT NULL', lic).rowsWritten > 0;
  }

  /** Who the key was given to, or null for no one named. False if there is no such key. */
  setLabel(lic: string, label: string | null): boolean {
    return this.sql.exec('UPDATE licences SET label = ? WHERE lic = ?', label, lic).rowsWritten > 0;
  }

  /** The price paid for a key bought before prices were kept, from Razorpay's list. */
  setPrice(lic: string, amount: number, currency: string): void {
    this.sql.exec('UPDATE licences SET amount = ?, currency = ? WHERE lic = ? AND amount IS NULL', amount, currency, lic);
  }
}

/** No rows, of every table a backup holds. */
function noRows(): Rows {
  return Object.fromEntries(TABLE_NAMES.map((t) => [t, []])) as unknown as Rows;
}

/** Whether a row here and a backup's of the same name are of one thing. Razorpay's ids and the
 * keys' own are one thing's only; a number starts again in an empty ledger, so its documents are
 * compared. */
function sameThing(t: Table, here: Row, was: Row): boolean {
  const alike = (cols: string[]) => cols.every((c) => here[c] === was[c]);
  if (t === 'invoices' || t === 'credits') return alike(['doc']);
  if (t === 'complaints') return alike(['received', 'email', 'text']);
  if (t === 'withdrawals') return alike(['issued', 'email', 'purchase']);
  return true;
}

/** An invoice as the dashboard shows it, from what was issued; null if there is none. */
function invoiceRow(doc: string | null, mailed: number | null, tries: number): InvoiceRow | null {
  if (!doc) return null;
  let inv: Invoice;
  try {
    inv = JSON.parse(doc) as Invoice;
  } catch {
    return null;
  }
  const tax = (name: string) => inv.tax.lines.filter((t) => t.name === name).reduce((a, t) => a + t.amount, 0);
  return {
    number: inv.number,
    issued: inv.issued,
    mailed,
    tries,
    bill: inv.bill,
    currency: inv.currency,
    total: inv.total,
    taxable: inv.tax.taxable,
    cgst: tax('CGST'),
    sgst: tax('SGST'),
    igst: tax('IGST'),
    placeOfSupply: inv.tax.placeOfSupply,
    treatment: inv.tax.treatment,
    free: !!inv.free,
  };
}

/** A credit note as the dashboard shows it; null if it cannot be read. */
function creditRow(doc: string, mailed: number | null, tries: number): CreditRow | null {
  let cn: CreditNote;
  try {
    cn = JSON.parse(doc) as CreditNote;
  } catch {
    return null;
  }
  const tax = (name: string) => cn.tax.lines.filter((t) => t.name === name).reduce((a, t) => a + t.amount, 0);
  return {
    number: cn.number,
    issued: cn.issued,
    mailed,
    tries,
    total: cn.total,
    taxable: cn.tax.taxable,
    cgst: tax('CGST'),
    sgst: tax('SGST'),
    igst: tax('IGST'),
  };
}

/** A withdrawal as its table has it: `issued` when it was sent, `doc` who signs its email. */
interface WithdrawalRow {
  number: string;
  issued: number;
  name: string;
  email: string;
  purchase: string;
  lic: string | null;
  mailed: number | null;
  tries: number;
  closed: number | null;
  closing: string | null;
  [k: string]: SqlStorageValue;
}

/** A complaint as the register's table has it. */
interface ComplaintRow {
  number: string;
  received: number;
  recorded: number;
  name: string;
  email: string;
  about: string | null;
  text: string;
  acked: number | null;
  acked_by: string | null;
  resolved: number | null;
  resolution: string | null;
  [k: string]: SqlStorageValue;
}

function complaintOf(r: ComplaintRow): Complaint {
  return {
    number: r.number,
    received: r.received,
    recorded: r.recorded,
    name: r.name,
    email: r.email,
    about: r.about,
    text: r.text,
    acked: r.acked,
    ackedBy: r.acked_by === 'email' || r.acked_by === 'hand' ? r.acked_by : null,
    resolved: r.resolved,
    resolution: r.resolution,
  };
}
