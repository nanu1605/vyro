// The email that carries a buyer's tax invoice (the owner, 2026-12-11: "When the purchase is made
// the mail should be sent to the buyer with the attach invoice"), sent through Resend's API
// (resend.com), which sends from the website's own domain once that domain is set up there.
// The seller gets a copy of each (CONTACT_EMAIL), and the buyer's reply goes there too. A refund's
// credit note goes the same way.

import { esc } from './page';
import { figure, istDate, type CreditNote, type Invoice } from './gst';
import { invoiceFile, invoicePdf, isCredit } from './pdf';
import { REFUND_DAYS } from './rules';

export interface Mailer {
  /** https://api.resend.com, or the tests' stand-in. */
  api: string;
  key: string;
  /** "Clokrix <billing@example.com>". */
  from: string;
  /** The seller's own address: replies go there, with a copy of each invoice. */
  seller: string | null;
}

/** The mail settings: MAIL_API_KEY (a secret), and MAIL_FROM, or else billing@ the website's
 * host. Null, and nothing is sent, while either is missing. */
export function mailer(env: { MAIL_API?: string; MAIL_API_KEY?: string; MAIL_FROM?: string; SITE?: string; CONTACT_EMAIL?: string }): Mailer | null {
  const key = env.MAIL_API_KEY?.trim();
  if (!key) return null;
  let from = env.MAIL_FROM?.trim() || null;
  if (!from && env.SITE) {
    try {
      from = `Clokrix <billing@${new URL(env.SITE).hostname}>`;
    } catch {
      from = null;
    }
  }
  if (!from) return null;
  return { api: env.MAIL_API || 'https://api.resend.com', key, from, seller: env.CONTACT_EMAIL?.trim() || null };
}

/** `bytes` in base64. */
export function base64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** The email's words, as text and as HTML: thanks, the invoice attached, and the key. */
export function invoiceMail(inv: Invoice, key: string | null): { subject: string; text: string; html: string } {
  const paid = `${inv.currency} ${figure(inv.total, inv.currency)}`;
  const subject = inv.free
    ? `Your Clokrix Pro key, given free of charge: bill ${inv.number}`
    : inv.test
      ? `Clokrix Pro test payment ${inv.number}`
      : `Your Clokrix Pro invoice ${inv.number}`;
  const lines = [
    `Hello ${inv.bill.name},`,
    '',
    inv.free
      ? `You have been given Clokrix Pro, free of charge: nothing was charged, and nothing is due. Its bill, ${inv.number}, for ${paid}, is attached.`
      : inv.test
        ? `This is a test payment, made under Razorpay's Test keys: nothing was charged. Its invoice, ${inv.number}, is attached.`
        : `Thank you for buying Clokrix Pro. Your tax invoice, ${inv.number}, for ${paid} paid on ${istDate(inv.paid ?? inv.issued)}, is attached.`,
  ];
  if (key) {
    lines.push(
      '',
      `Your key: ${key}`,
      '',
      'Keep it: you need it to set Pro up again after reinstalling Windows, or to move Pro to another PC. In Clokrix: Settings → Clokrix Pro → Enter key.',
    );
  }
  // A key given was not paid for, so there is nothing to refund.
  const ask = inv.free ? 'Questions: reply to this email.' : `Questions, or a refund within ${REFUND_DAYS} days: reply to this email.`;
  lines.push('', ask, '', inv.seller.name, `GSTIN ${inv.seller.gstin}`);
  const text = lines.join('\n');
  const html = `<!doctype html><html lang="en"><body style="font: 15px/1.5 'Segoe UI', system-ui, sans-serif; color: #141821;">
<p>Hello ${esc(inv.bill.name)},</p>
<p>${esc(lines[2]!)}</p>
${
  key
    ? `<p>Your key:</p>
<p style="font: 600 17px/1.4 Consolas, ui-monospace, monospace; padding: 10px 12px; border: 1px dashed #b9c0cc; border-radius: 8px; display: inline-block;">${esc(key)}</p>
<p>Keep it: you need it to set Pro up again after reinstalling Windows, or to move Pro to another PC. In Clokrix: Settings → Clokrix Pro → Enter key.</p>`
    : ''
}
<p>${esc(ask)}</p>
<p style="color: #5b6475;">${esc(inv.seller.name)}<br>GSTIN ${esc(inv.seller.gstin)}</p>
</body></html>`;
  return { subject, text, html };
}

/** A credit note's email: the refund made, the credit note attached, the key off. */
export function creditMail(cn: CreditNote): { subject: string; text: string; html: string } {
  const back = `${cn.currency} ${figure(cn.total, cn.currency)}`;
  const subject = cn.test ? `Clokrix Pro test refund ${cn.number}` : `Your Clokrix Pro refund: credit note ${cn.number}`;
  const said = cn.test
    ? `This is a test refund, made under Razorpay's Test keys: nothing was charged or refunded. Its credit note, ${cn.number}, is attached.`
    : `Your refund of ${back}, against invoice ${cn.against.number}, has been made through Razorpay, to the way you paid. Banks usually show it within 5 to 7 working days. The credit note, ${cn.number}, is attached.`;
  const off = 'The key of that purchase no longer turns Pro on: the PC goes back to Clokrix Free at its next check.';
  const lines = [`Hello ${cn.bill.name},`, '', said, '', off, '', 'Questions: reply to this email.', '', cn.seller.name, `GSTIN ${cn.seller.gstin}`];
  const html = `<!doctype html><html lang="en"><body style="font: 15px/1.5 'Segoe UI', system-ui, sans-serif; color: #141821;">
<p>Hello ${esc(cn.bill.name)},</p>
<p>${esc(said)}</p>
<p>${esc(off)}</p>
<p>Questions: reply to this email.</p>
<p style="color: #5b6475;">${esc(cn.seller.name)}<br>GSTIN ${esc(cn.seller.gstin)}</p>
</body></html>`;
  return { subject, text: lines.join('\n'), html };
}

/** The invoice (with its key) or credit note sent to the buyer, with a copy to the seller. `idem`
 * names this sending: Resend sends a repeat of the same name once only, so a try that timed out
 * after sending is not sent twice. Throws if Resend did not take it. */
export async function sendInvoice(m: Mailer, inv: Invoice | CreditNote, key: string | null, idem: string): Promise<void> {
  const { subject, text, html } = isCredit(inv) ? creditMail(inv) : invoiceMail(inv, key);
  const res = await fetch(`${m.api}/emails`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${m.key}`, 'Content-Type': 'application/json', 'Idempotency-Key': idem },
    body: JSON.stringify({
      from: m.from,
      to: [inv.bill.email],
      ...(m.seller ? { bcc: [m.seller], reply_to: m.seller } : {}),
      subject,
      text,
      html,
      attachments: [{ filename: invoiceFile(inv), content: base64(invoicePdf(inv)), content_type: 'application/pdf' }],
    }),
  });
  if (!res.ok) throw new Error(`Resend: ${res.status}`);
}

