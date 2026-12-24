// A backup of the sales records (the owner, 2026-12-24: "Release, then backup"): everything the
// ledger keeps about each sale, in one file. The owner saves it from the dashboard about once a
// month, reminded by email, and puts it back there after a loss. Pure functions, tested on their
// own; the ledger reads the rows and puts them back (ledger.ts).
//
// In the file: orders, keys, invoices, credit notes, monthly plans and their months, complaints and
// withdrawals, each row as its table has it, and a sum of them all, so a file cut short or changed
// is found out. Left out: the counts that guard the pages, which last minutes, and the passkeys:
// after a loss a device is set up afresh with the passphrase, and a device the owner removed never
// comes back from an old file.
//
// Putting one back only adds what is missing: nothing here is changed or deleted.

import { istDate } from './gst';
import { foot, letter, para, type Mailer } from './mail';
import { esc } from './page';

/** The tables a backup holds, in the order they are put back, each with the column that names a
 * row in it. */
export const TABLES = {
  removed: 'lic',
  plans: 'name',
  orders: 'id',
  licences: 'lic',
  invoices: 'number',
  credits: 'number',
  subs: 'id',
  months: 'payment',
  complaints: 'number',
  withdrawals: 'number',
} as const;
export type Table = keyof typeof TABLES;
export const TABLE_NAMES = Object.keys(TABLES) as Table[];

export type Row = Record<string, string | number | null>;
export type Rows = Record<Table, Row[]>;

/** What the file says it is. */
export const WHAT = 'Clokrix Pro sales records';
/** The file's form. One with a higher number was made by a later checkout than this. */
export const FORM = 1;
/** Days from one backup to the next: the dashboard says one is due, and the owner is emailed. */
export const BACKUP_DAYS = 30;
/** The largest ledger one file is made of, in bytes: a Durable Object gives no more than 32 MB in
 * one answer. */
export const MAX_BYTES = 20 * 1024 * 1024;
/** With Razorpay not answering, how many numbers a series skips after its last in the file, in case
 * that many invoices or credit notes went out since it was saved. */
export const SKIP_UNKNOWN = 100;
/** The same for the series Razorpay knows nothing of: given keys' bills, complaints, withdrawals. */
export const SKIP_OTHERS = 10;

const IST_SECONDS = 5.5 * 3600;

export interface Backup {
  what: typeof WHAT;
  form: typeof FORM;
  /** When it was saved (Unix seconds), and the website it is of. */
  saved: number;
  site: string | null;
  /** SHA-256 of the tables, as JSON without spaces. */
  sum: string;
  tables: Rows;
}

/** How many of each thing: in a file, added from one, or new since the last. */
export interface Counts {
  keys: number;
  invoices: number;
  credits: number;
  plans: number;
  complaints: number;
  withdrawals: number;
}

/** What putting a backup back did, or would do. */
export interface PutBack {
  /** What was missing here and is added. */
  added: Counts;
  /** Every row added, the ones not counted above too (orders, months, Razorpay's plans). */
  rows: number;
  /** Numbers that name something else here: the file's own is left out. */
  clashes: string[];
}

/** Payments and refunds Razorpay has had since a file was saved that the file does not have. */
export interface Since {
  paid: number;
  refunded: number;
}

async function sumOf(tables: unknown): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(tables)));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** `tables` as a backup saved at `saved` from the website `site`. */
export async function pack(tables: Rows, saved: number, site: string | null): Promise<Backup> {
  return { what: WHAT, form: FORM, saved, site, sum: await sumOf(tables), tables };
}

/** Its file's name, by India's date: clokrix-backup-2026-12-24.json. */
export function backupName(saved: number): string {
  return `clokrix-backup-${new Date((saved + IST_SECONDS) * 1000).toISOString().slice(0, 10)}.json`;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function isRow(v: unknown, name: string): v is Row {
  return (
    isObject(v) && typeof v[name] === 'string' && Object.values(v).every((x) => x === null || typeof x === 'string' || (typeof x === 'number' && Number.isFinite(x)))
  );
}

/** A backup file as the dashboard sends it, checked; or why it is not one: another file
 * (`not-one`), one made by a later checkout (`newer`), or one cut short or changed (`damaged`). A
 * table added to backups after the file was saved is empty in it. */
export async function openBackup(v: unknown): Promise<Backup | { error: 'not-one' | 'newer' | 'damaged' }> {
  if (!isObject(v) || v.what !== WHAT) return { error: 'not-one' };
  if (typeof v.form !== 'number' || v.form > FORM) return { error: 'newer' };
  if (!isObject(v.tables) || typeof v.saved !== 'number' || !Number.isInteger(v.saved)) return { error: 'damaged' };
  if ((await sumOf(v.tables)) !== v.sum) return { error: 'damaged' };
  if (Object.keys(v.tables).some((t) => !(t in TABLES))) return { error: 'newer' };
  const tables = {} as Rows;
  for (const t of TABLE_NAMES) {
    const rows = v.tables[t] ?? [];
    if (!Array.isArray(rows) || !rows.every((r) => isRow(r, TABLES[t]))) return { error: 'damaged' };
    tables[t] = rows;
  }
  return { what: WHAT, form: FORM, saved: v.saved, site: typeof v.site === 'string' ? v.site : null, sum: v.sum as string, tables };
}

/** What `rows` hold, as the owner counts it. */
export function countsOf(rows: Pick<Rows, 'licences' | 'invoices' | 'credits' | 'subs' | 'complaints' | 'withdrawals'>): Counts {
  return {
    keys: rows.licences.length,
    invoices: rows.invoices.length,
    credits: rows.credits.length,
    // One begun and never paid is no plan.
    plans: rows.subs.filter((s) => s.lic !== null).length,
    complaints: rows.complaints.length,
    withdrawals: rows.withdrawals.length,
  };
}

/** Counts in words: "3 keys, 2 invoices and 1 withdrawal"; empty when there is nothing. */
export function counted(c: Counts): string {
  const parts = (
    [
      [c.keys, 'key', 'keys'],
      [c.invoices, 'invoice', 'invoices'],
      [c.credits, 'credit note', 'credit notes'],
      [c.plans, 'monthly plan', 'monthly plans'],
      [c.complaints, 'complaint', 'complaints'],
      [c.withdrawals, 'withdrawal', 'withdrawals'],
    ] as const
  )
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? '');
}

/** The reminder that a backup is due: the last one's date (null if none was saved yet) and what is
 * new since, with the way to the dashboard. No buyer is named in it. */
export function reminderMail(
  last: number | null,
  news: Counts,
  site: string | null,
  seller: string,
  art: string | null = null,
): { subject: string; text: string; html: string } {
  const subject = 'Time to back up your Clokrix sales records';
  const what = counted(news);
  const said = last
    ? `Your last backup was saved on ${istDate(last)}. New since then: ${what}.`
    : `No backup of your sales records has been saved yet. They hold ${what}.`;
  const how = 'On your dashboard, open Backup, then choose Save a backup. Keep the file somewhere private, away from that computer too: it has your customers’ details and their keys.';
  const link = site ? `${site}/dashboard#backup` : null;
  const again = `You get this once every ${BACKUP_DAYS} days, until a backup is saved.`;
  const text = [said, '', how, ...(link ? ['', link] : []), '', again, '', seller].join('\n');
  const body = [
    para(esc(said)),
    para(esc(how)),
    ...(link
      ? [
          para(
            `<a href="${esc(link)}" style="display: inline-block; padding: 11px 18px; border-radius: 10px; background: #1d4ed8; color: #ffffff; font-weight: 600; text-decoration: none;">Open the dashboard</a>`,
          ),
        ]
      : []),
    para(esc(again), 'margin-bottom: 0;'),
    foot([seller]),
  ].join('\n');
  return { subject, text, html: letter(subject, body, art) };
}

/** The reminder sent to the seller's own address. `idem` names this sending, as for invoices
 * (mail.ts). Throws if Resend did not take it. */
export async function sendReminder(m: Mailer & { seller: string }, mail: { subject: string; text: string; html: string }, idem: string): Promise<void> {
  const res = await fetch(`${m.api}/emails`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${m.key}`, 'Content-Type': 'application/json', 'Idempotency-Key': idem },
    body: JSON.stringify({ from: m.from, to: [m.seller], ...mail }),
  });
  if (!res.ok) throw new Error(`Resend: ${res.status}`);
}
