// Withdrawing from a purchase, on the website (2026-12-24). The page at /withdraw takes a name, the
// purchase and an email; the ledger keeps each withdrawal with the time it was sent, and emails its
// confirmation: what was sent, and when. One sent within the days the refunds page gives is
// refunded in full, by the owner in Razorpay, who has a list of them on the dashboard; any other is
// looked at and answered. Pure functions, tested on their own. The ledger deletes a withdrawal
// KEEP_DAYS after it is settled (complaints.ts; the privacy page says so).

import { istTime, type Signer } from './complaints';
import { cleanEmail, figure, istDate } from './gst';
import { foot, letter, para, type Mailer } from './mail';
import { esc } from './page';
import { cleanName, normalKey, PRODUCTS, type Product } from './rules';

/** References: WDR/26-27/00001, each financial year starting again at 1. */
export const WITHDRAWAL_SERIES = 'WDR';
/** What was paid is refunded within this many days of the withdrawal. */
export const REFUND_BY_DAYS = 14;
/** So that the form cannot be used to email strangers: this many a day are confirmed by email to
 * an address no invoice of the purchase went to; more wait for the owner... */
export const UNKNOWN_MAILED = 10;
/** ...past this many, none that names no purchase known here is taken, and the page gives the
 * seller's own email... */
export const UNKNOWN_KEPT = 100;
/** ...and one purchase has this many a day: past them, its last one stands. */
export const SAME_KEPT = 5;

const DAY = 86_400;
/** India Standard Time, which the invoices are dated in. */
const IST_SECONDS = 5.5 * 3600;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** What the page sends. */
export interface NewWithdrawal {
  name: string;
  email: string;
  /** The purchase, as `purchaseNamed` keeps it. */
  purchase: string;
}

/** The purchase a withdrawal names, as the ledger has it now. */
export interface Bought {
  lic: string;
  product: Product;
  /** The payment to refund: a monthly plan's first. */
  payment: string;
  /** When it was paid (Unix seconds), and how much; null if the price is not known. */
  paid: number;
  amount: number | null;
  currency: string | null;
  /** The days it has for a change of mind (rules.ts, refundDays), and when they are over. */
  days: number;
  until: number;
  /** A key given, not sold: nothing was paid for it. */
  free: boolean;
  refunded: number | null;
  /** The email the withdrawal gave is the one the purchase's invoice went to, `billed` (null
   * without an invoice). Only the owner is shown it. */
  known: boolean;
  billed: string | null;
  /** A monthly plan: when the month paid for ends, and whether it is cancelled. */
  plan: { until: number; ending: boolean } | null;
}

/** One withdrawal, as the ledger keeps it. */
export interface Withdrawal extends NewWithdrawal {
  number: string;
  /** When it was sent (Unix seconds). */
  at: number;
  /** Its purchase, or null while none is known. */
  bought: Bought | null;
  /** When its confirmation was emailed; null while not yet, after `tries` failed tries. */
  mailed: number | null;
  tries: number;
  /** Closed by the owner without a refund, and why, in their words. */
  closed: number | null;
  closing: string | null;
}

/** How a withdrawal stands: to refund, sent after its days, refunded, of a key given free, or of
 * no purchase known here. */
export type Standing = 'refund' | 'late' | 'refunded' | 'free' | 'unknown';

/** A purchase as typed, by whatever names it: its key, Razorpay's payment, order or subscription
 * id, or its invoice's number (also as the invoice's file is named, with dashes). Null if it is
 * none of these. */
export function purchaseNamed(typed: unknown): string | null {
  if (typeof typed !== 'string' || typed.length > 100) return null;
  // Copied from an email, it may bring characters that are not seen.
  const t = typed.replace(/[\u200b-\u200d\u2060\ufeff]/g, '').trim();
  // Razorpay's ids tell capitals from small letters.
  if (/^(pay|order|sub)_[A-Za-z0-9_]{2,40}$/.test(t)) return t;
  const key = normalKey(t);
  if (key) return key;
  const n = /^(CLX|TEST|GIV)[/-](\d\d-\d\d)[/-](\d{5,8})$/.exec(t.toUpperCase().replace(/\s+/g, '').replace(/\.PDF$/, ''));
  return n ? `${n[1]}/${n[2]}/${n[3]}` : null;
}

/** A withdrawal's reference as the dashboard sends it, or null. */
export function cleanReference(s: unknown): string | null {
  return typeof s === 'string' && /^WDR\/\d\d-\d\d\/\d{5,8}$/.test(s) ? s : null;
}

/** An invoice's number, which can be guessed from another's: it names a purchase only together
 * with the email that invoice went to. A key or one of Razorpay's ids cannot be guessed. */
export function guessable(purchase: string): boolean {
  return /^(CLX|TEST|GIV)\//.test(purchase);
}

/** A withdrawal as the page sent it, cleaned; or the first field to fix, in the page's order. A
 * name holds no address of a website: it goes into the confirmation's email. */
export function withdrawalFrom(b: Record<string, unknown>): NewWithdrawal | { error: 'purchase' | 'name' | 'email' } {
  const purchase = purchaseNamed(b.purchase);
  if (!purchase) return { error: 'purchase' };
  const name = cleanName(b.name);
  if (!name || /[/\\<>@]|www\./i.test(name)) return { error: 'name' };
  const email = cleanEmail(b.email);
  if (!email) return { error: 'email' };
  return { name, email, purchase };
}

/** When the `days` a purchase paid at `paid` has for a change of mind are over (Unix seconds). The
 * day of buying is not counted, and the last one counts to its end: in India, by whose dates the
 * invoices go; or, for a buyer in the EU or the UK (or not known where), `anywhere`, which is
 * never less than the calendar there gives. */
export function daysEnd(paid: number, days: number, anywhere: boolean): number {
  if (anywhere) return paid + (days + 1) * DAY;
  return (Math.floor((paid + IST_SECONDS) / DAY) + days + 1) * DAY - IST_SECONDS;
}

export function standing(w: Withdrawal): Standing {
  const b = w.bought;
  if (!b) return 'unknown';
  if (b.free) return 'free';
  if (b.refunded !== null) return 'refunded';
  return w.at < b.until ? 'refund' : 'late';
}

/** When a withdrawal sent at `at` is refunded by. */
export function refundBy(at: number): number {
  return at + REFUND_BY_DAYS * DAY;
}

/** Nothing is left to do for it: refunded, or closed by the owner. */
export function isSettled(w: Withdrawal): boolean {
  return w.closed !== null || standing(w) === 'refunded';
}

/** A moment in India's time and in UTC, for a buyer anywhere: "24 Dec 2026, 12:31 am IST (23 Dec
 * 2026, 19:01 UTC)". */
export function bothTimes(t: number): string {
  const d = new Date(t * 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${istTime(t)} (${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${two(d.getUTCHours())}:${two(d.getUTCMinutes())} UTC)`;
}

/** The withdrawal as it was sent, line by line: what its confirmation repeats. */
export function sentLines(w: Withdrawal): Array<[string, string]> {
  return [
    ['Reference', w.number],
    ['Sent', bothTimes(w.at)],
    ['Name', w.name],
    ['Purchase', w.purchase],
    ['Confirmation to', w.email],
  ];
}

/** What happens next, said on the page and in the email, a paragraph each. A key can be shared or
 * lost: with an email that is not the buyer's, the refund waits for the owner to ask them. */
export function whatNext(w: Withdrawal): string[] {
  const b = w.bought;
  const write = `write to you at ${w.email} within 2 working days`;
  switch (standing(w)) {
    case 'refund': {
      const price = b!.amount !== null && b!.currency !== null ? `the full price you paid, ${b!.currency} ${figure(b!.amount, b!.currency)}` : 'the full price you paid';
      const first = b!.known ? ', so we refund' : '. This is not the email we have for it, so we first make sure that it is yours; then we refund';
      return [
        `You sent it within the ${b!.days} days your purchase has${first} ${price}, to the way you paid, through Razorpay, by ${istDate(refundBy(w.at))}.${
          b!.plan ? ' That is your plan’s first month: the plan ends, and nothing more is charged.' : ''
        }`,
        `The key of that purchase then stops turning Pro on, and the ${PRODUCTS[b!.product].computer} goes back to Clokrix Free.`,
      ];
    }
    case 'late':
      return [
        `You sent it after the ${b!.days} days your purchase has for a change of mind. We look at it and ${write}.`,
        ...(b!.plan?.ending ? [`Your monthly plan is cancelled: nothing more is charged, and Pro stays on until ${istDate(b!.plan.until)}.`] : []),
        'If Clokrix Pro is defective or not as described, tell us in a reply: we fix or refund that, as you choose, at any time.',
      ];
    case 'refunded':
      return [`That purchase was refunded on ${istDate(b!.refunded!)}.`];
    case 'free':
      return ['That key was given free of charge, so there is nothing to refund.'];
    case 'unknown':
      return [`We could not find that purchase yet. We look for it ourselves and ${write}. If something in it is mistyped, send it again with that put right.`];
  }
}

/** The confirmation: what was sent and when, and what happens next. One that names no purchase
 * known here greets nobody by name: anyone may have typed it. */
export function withdrawalMail(w: Withdrawal, s: Signer, art: string | null = null): { subject: string; text: string; html: string } {
  const subject = `Your withdrawal: ${w.number}`;
  const hello = w.bought ? `Hello ${w.name},` : 'Hello,';
  const said = `We have received your withdrawal from your purchase of ${PRODUCTS[w.bought?.product ?? 'windows'].name}. This email confirms it: please keep it.`;
  const facts = sentLines(w).map(([k, v]) => `${k}: ${v}`);
  const next = whatNext(w);
  const ask = 'Questions: reply to this email.';
  const reach = [s.email ? `Email: ${s.email}` : '', s.phone ? `Phone: ${s.phone}` : ''].filter(Boolean);
  const sign = [s.name, ...(reach.length ? [reach.join(' · ')] : [])];
  const text = [hello, '', said, '', 'Your withdrawal, as you sent it:', '', ...facts, '', ...next.flatMap((p) => [p, '']), ask, '', ...sign].join('\n');
  const body = [
    para(esc(hello)),
    para(esc(said)),
    para('Your withdrawal, as you sent it:', 'margin-bottom: 8px;'),
    `<p style="margin: 0 0 14px; padding: 10px 14px; border-left: 3px solid #b9c0cc; border-radius: 4px; background: #f6f7fb; text-align: left; overflow-wrap: anywhere;">${facts.map(esc).join('<br>')}</p>`,
    ...next.map((p) => para(esc(p))),
    para(esc(ask), 'margin-bottom: 0;'),
    foot(sign),
  ].join('\n');
  return { subject, text, html: letter(subject, body, art) };
}

/** The confirmation sent to the address the withdrawal gave, with a copy to the seller, who gets
 * the replies. `idem` names this sending, as for invoices (mail.ts). Throws if Resend did not take
 * it. */
export async function sendWithdrawal(m: Mailer, w: Withdrawal, s: Signer, idem: string): Promise<void> {
  const { subject, text, html } = withdrawalMail(w, s, m.art);
  const res = await fetch(`${m.api}/emails`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${m.key}`, 'Content-Type': 'application/json', 'Idempotency-Key': idem },
    body: JSON.stringify({
      from: m.from,
      to: [w.email],
      ...(m.seller ? { bcc: [m.seller], reply_to: m.seller } : {}),
      subject,
      text,
      html,
    }),
  });
  if (!res.ok) throw new Error(`Resend: ${res.status}`);
}
