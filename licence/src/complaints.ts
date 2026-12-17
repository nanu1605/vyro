// The complaints register (the owner, 2026-12-16: "Build the register"). The website's terms say a
// complaint about something bought gets a ticket number with its acknowledgement, within 48 hours,
// that the Grievance Officer's first reply includes a copy of the complaint as recorded, and that
// it is resolved within one month. The owner records each complaint on the dashboard, and its
// acknowledgement email carries the number and the copy. Pure functions, tested on their own; the
// ledger keeps the register, and deletes a complaint KEEP_DAYS after it is resolved (the privacy
// page says so).

import { cleanEmail, financialYear, invoiceNumber, istDate } from './gst';
import { foot, letter, para, type Mailer } from './mail';
import { esc } from './page';
import { cleanName } from './rules';

/** Tickets: GRV/26-27/00001, each financial year starting again at 1. */
export const COMPLAINT_SERIES = 'GRV';
/** A complaint is acknowledged within this many hours of coming in. */
export const ACK_HOURS = 48;
/** A resolved complaint is deleted this long after it was resolved: three years. */
export const KEEP_DAYS = 3 * 365;
/** The longest complaint kept, in characters, and its most lines. */
export const TEXT_MAX = 5000;
const LINES_MAX = 200;
/** A complaint can be recorded as having come in this long ago at most. */
const BACK_DAYS = 366;
const IST_SECONDS = 5.5 * 3600;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** One complaint, as the register keeps it. */
export interface Complaint {
  number: string;
  /** When it came in, and when it was recorded here (Unix seconds). */
  received: number;
  recorded: number;
  name: string;
  email: string;
  /** What it is about, as given: a key, a payment or an invoice. */
  about: string | null;
  /** The complaint, as recorded: the copy its acknowledgement carries. */
  text: string;
  /** When it was first acknowledged, and how: emailed from here, or by the owner's own reply. */
  acked: number | null;
  ackedBy: 'email' | 'hand' | null;
  resolved: number | null;
  /** How it was resolved, in the owner's words. */
  resolution: string | null;
}

/** What the dashboard sends to record a complaint. */
export interface NewComplaint {
  name: string;
  email: string;
  about: string | null;
  text: string;
  received: number;
}

/** A ticket's number as the dashboard sends it, or null. */
export function cleanNumber(s: unknown): string | null {
  return typeof s === 'string' && /^GRV\/\d\d-\d\d\/\d{5}$/.test(s) ? s : null;
}

/** Text as typed, its lines kept: control characters gone, each line's end trimmed, at most
 * `max` characters and LINES_MAX lines; null if nothing is left. */
export function cleanText(s: unknown, max = TEXT_MAX): string | null {
  if (typeof s !== 'string') return null;
  const lines = s
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
    .split('\n')
    .map((l) => l.replace(/[\t ]+$/, ''))
    .slice(0, LINES_MAX);
  const t = lines.join('\n').replace(/^\n+|\n+$/g, '').replace(/\n{3,}/g, '\n\n');
  return t.trim() ? [...t].slice(0, max).join('') : null;
}

/** A complaint as the dashboard sent it, cleaned; or the field to fix. It came in `received`
 * (Unix seconds; now if not given), at most BACK_DAYS ago and never later than now. */
export function complaintFrom(b: Record<string, unknown>, now: number): NewComplaint | { error: 'name' | 'email' | 'text' | 'received' } {
  const name = cleanName(b.name);
  if (!name) return { error: 'name' };
  const email = cleanEmail(b.email);
  if (!email) return { error: 'email' };
  const text = cleanText(b.text);
  if (!text) return { error: 'text' };
  let received = now;
  if (b.received !== undefined && b.received !== null) {
    if (typeof b.received !== 'number' || !Number.isInteger(b.received)) return { error: 'received' };
    // A minute ahead is a clock a little fast, taken as now; more is a mistake.
    if (b.received > now + 60 || b.received < now - BACK_DAYS * 86400) return { error: 'received' };
    received = Math.min(b.received, now);
  }
  const about = cleanName(b.about) ?? null;
  return { name, email, about: about ? [...about].slice(0, 100).join('') : null, text, received };
}

/** A ticket's number: `seq` in the series of `recorded`'s financial year. */
export function ticketNumber(recorded: number, seq: number): string {
  return invoiceNumber(COMPLAINT_SERIES, financialYear(recorded), seq);
}

/** When a complaint that came in at `received` is to be acknowledged by. */
export function ackBy(received: number): number {
  return received + ACK_HOURS * 3600;
}

/** When it is to be resolved by: a month after it came in, the same day of the next month in
 * India (that month's last, if it has no such day), at the same time. */
export function resolveBy(received: number): number {
  const d = new Date((received + IST_SECONDS) * 1000);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const at = Date.UTC(y, m, Math.min(d.getUTCDate(), last), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds());
  return at / 1000 - IST_SECONDS;
}

/** A moment as India reads it: "16 Dec 2026, 7:45 pm IST". */
export function istTime(t: number): string {
  const d = new Date((t + IST_SECONDS) * 1000);
  const h = d.getUTCHours();
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${h % 12 || 12}:${mm} ${h < 12 ? 'am' : 'pm'} IST`;
}

/** Who answers, as the acknowledgement is signed. */
export interface Signer {
  name: string;
  officer?: string;
  email?: string;
  phone?: string;
}

/** The acknowledgement: its ticket number, when it will be resolved by, and the complaint as
 * recorded; the HTML under the moving logo at `art` (mail.ts), the complaint as they wrote it
 * kept to the left, to read. */
export function ackMail(c: Complaint, s: Signer, art: string | null = null): { subject: string; text: string; html: string } {
  const subject = `Your complaint: ticket ${c.number}`;
  const said = `We have received your complaint and recorded it as ticket ${c.number}. To ask about it, reply to this email with that number.`;
  const when = `We will resolve it within one month of receiving it: by ${istDate(resolveBy(c.received))}.`;
  const facts = [`Ticket: ${c.number}`, `Received: ${istTime(c.received)}`, ...(c.about ? [`About: ${c.about}`] : [])];
  const reach = [s.email ? `Email: ${s.email}` : '', s.phone ? `Phone: ${s.phone}` : ''].filter(Boolean);
  const sign = [s.name, ...(s.officer ? [`Grievance Officer: ${s.officer}`] : []), ...(reach.length ? [reach.join(' · ')] : [])];
  const text = [`Hello ${c.name},`, '', said, '', when, '', 'Your complaint, as we recorded it:', '', ...facts, '', c.text, '', ...sign].join('\n');
  const body = [
    para(`Hello ${esc(c.name)},`),
    para(esc(said)),
    para(esc(when)),
    para('Your complaint, as we recorded it:', 'margin-bottom: 8px;'),
    `<div style="padding: 10px 14px; border-left: 3px solid #b9c0cc; border-radius: 4px; background: #f6f7fb; text-align: left;">
<p style="margin: 0 0 8px; color: #5b6475;">${facts.map(esc).join('<br>')}</p>
<p style="margin: 0; white-space: pre-wrap;">${esc(c.text)}</p>
</div>`,
    foot(sign),
  ].join('\n');
  return { subject, text, html: letter(subject, body, art) };
}

/** The acknowledgement sent to the complainant, with a copy to the seller, who gets the replies.
 * `idem` names this sending, as for invoices (mail.ts). Throws if Resend did not take it. */
export async function sendAck(m: Mailer, c: Complaint, s: Signer, idem: string): Promise<void> {
  const { subject, text, html } = ackMail(c, s, m.art);
  const res = await fetch(`${m.api}/emails`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${m.key}`, 'Content-Type': 'application/json', 'Idempotency-Key': idem },
    body: JSON.stringify({
      from: m.from,
      to: [c.email],
      ...(m.seller ? { bcc: [m.seller], reply_to: m.seller } : {}),
      subject,
      text,
      html,
    }),
  });
  if (!res.ok) throw new Error(`Resend: ${res.status}`);
}
