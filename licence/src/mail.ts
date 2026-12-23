// The email that carries a buyer's tax invoice (the owner, 2026-12-11: "When the purchase is made
// the mail should be sent to the buyer with the attach invoice"), sent through Resend's API
// (resend.com), which sends from the website's own domain once that domain is set up there.
// The seller gets a copy of each (CONTACT_EMAIL), and the buyer's reply goes there too. A refund's
// credit note goes the same way. Each email's words are centred on a card, under Clokrix's moving
// logo (the owner, 2026-12-17: "make it center-aligned and add clokrix animation in it"), a GIF
// the Worker serves at MAIL_ART on the website (scripts/mail-logo.mjs).

import { esc, WITHDRAW } from './page';
import { figure, istDate, type CreditNote, type Invoice } from './gst';
import { invoiceFile, invoicePdf, isCredit } from './pdf';
import { PRODUCTS, refundDays } from './rules';

/** Where the Worker serves the emails' moving logo. A new picture takes a new name: whoever
 * fetched this one (an email app, or its image proxy) may keep it a year. */
export const MAIL_ART = '/mail/clokrix-1.gif';

export interface Mailer {
  /** https://api.resend.com, or the tests' stand-in. */
  api: string;
  key: string;
  /** "Clokrix <billing@example.com>". */
  from: string;
  /** The seller's own address: replies go there, with a copy of each invoice. */
  seller: string | null;
  /** The moving logo's address, on the website (SITE); null without it, and the emails go
   * without the logo. */
  art: string | null;
}

/** The mail settings: MAIL_API_KEY (a secret), and MAIL_FROM, or else billing@ the website's
 * host. Null, and nothing is sent, while either is missing. */
export function mailer(env: { MAIL_API?: string; MAIL_API_KEY?: string; MAIL_FROM?: string; SITE?: string; CONTACT_EMAIL?: string }): Mailer | null {
  const key = env.MAIL_API_KEY?.trim();
  if (!key) return null;
  let site: URL | null = null;
  try {
    site = env.SITE ? new URL(env.SITE) : null;
  } catch {
    site = null;
  }
  const from = env.MAIL_FROM?.trim() || (site ? `Clokrix <billing@${site.hostname}>` : null);
  if (!from) return null;
  return {
    api: env.MAIL_API || 'https://api.resend.com',
    key,
    from,
    seller: env.CONTACT_EMAIL?.trim() || null,
    art: site ? `${site.origin}${MAIL_ART}` : null,
  };
}

/** A paragraph of an email: its HTML, said already. */
export const para = (html: string, style = ''): string => `<p style="margin: 0 0 14px;${style ? ' ' + style : ''}">${html}</p>`;

/** The seller's lines at the foot of an email, under a rule. */
export const foot = (lines: string[]): string =>
  `<p style="margin: 20px 0 0; padding-top: 16px; border-top: 1px solid #e6e9ef; color: #5b6475; font-size: 13px;">${lines.map(esc).join('<br>')}</p>`;

/** An email's HTML: `body` centred on a white card, under the moving logo when `art` is its
 * address. Tables and inline styles, as email apps read them; the logo 320 x 100, from a picture
 * twice that, so it is sharp on a phone. */
export function letter(title: string, body: string, art: string | null): string {
  const logo = art
    ? `<tr><td align="center" style="padding: 28px 24px 0;"><img src="${esc(art)}" width="320" height="100" alt="Clokrix" style="display: block; width: 320px; max-width: 100%; height: auto; border: 0; border-radius: 12px;"></td></tr>
`
    : '';
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin: 0; padding: 0; background: #eef0f5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #eef0f5;">
<tr><td align="center" style="padding: 28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 560px; background: #ffffff; border: 1px solid #dfe3ea; border-radius: 16px;">
${logo}<tr><td align="center" style="padding: 24px 20px 26px; font: 15px/1.6 'Segoe UI', system-ui, -apple-system, sans-serif; color: #141821; text-align: center;">
${body}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

/** `bytes` in base64. */
export function base64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** The email's words, as text and as HTML: thanks, the invoice attached, and the key; the HTML
 * under the moving logo at `art`. */
export function invoiceMail(inv: Invoice, key: string | null, art: string | null = null): { subject: string; text: string; html: string } {
  const paid = `${inv.currency} ${figure(inv.total, inv.currency)}`;
  // Clokrix Pro, or Clokrix Pro for Mac (3.1).
  const what = PRODUCTS[inv.product ?? 'windows'];
  const subject = inv.free
    ? `Your ${what.name} key, given free of charge: bill ${inv.number}`
    : inv.test
      ? `${what.name} test payment ${inv.number}`
      : `Your ${what.name} invoice ${inv.number}`;
  // A month of a monthly plan (3.4): the first gives the key, each one after renews it.
  const m = inv.month;
  const lines = [
    `Hello ${inv.bill.name},`,
    '',
    inv.free
      ? `You have been given ${what.name}, free of charge: nothing was charged, and nothing is due. Its bill, ${inv.number}, for ${paid}, is attached.`
      : inv.test
        ? `This is a test payment, made under Razorpay's Test keys: nothing was charged. Its invoice, ${inv.number}, is attached.`
        : m
          ? `${m.n === 1 ? `Thank you for choosing ${what.name}` : `Thank you. ${what.name} goes on`}: your month runs to ${istDate(m.to)}. Its tax invoice, ${inv.number}, for ${paid}, is attached.`
          : `Thank you for buying ${what.name}. Your tax invoice, ${inv.number}, for ${paid} paid on ${istDate(inv.paid ?? inv.issued)}, is attached.`,
  ];
  if (key) {
    lines.push(
      '',
      `Your key: ${key}`,
      '',
      inv.product === 'mac'
        ? 'Keep it: you need it to set Pro up again after reinstalling macOS, or to move Pro to another Mac. In Clokrix: Settings → Clokrix Pro → Enter key.'
        : 'Keep it: you need it to set Pro up again after reinstalling Windows, or to move Pro to another PC. In Clokrix: Settings → Clokrix Pro → Enter key.',
    );
  }
  const days = refundDays(inv.paid ?? inv.issued, inv.bill.country);
  // A key given was not paid for, so there is nothing to refund.
  const ask = inv.free
    ? 'Questions: reply to this email.'
    : m
      ? `The next month is charged on ${istDate(m.to)}. Cancel at any time in Clokrix (Settings → Clokrix Pro) or at ${inv.seller.website ? `https://${inv.seller.website}/cancel` : 'the website'}. Questions${m.n === 1 ? `, or a refund within ${days} days` : ''}: reply to this email.`
      : `Questions, or a refund within ${days} days: reply to this email.`;
  // Where to withdraw from the purchase (withdraw.ts), its invoice filled in: not from a key given,
  // nor from a later month of a plan.
  const leave = !inv.free && (!m || m.n === 1) && inv.seller.website ? `https://${inv.seller.website}/withdraw?p=${encodeURIComponent(inv.number)}` : null;
  if (leave) lines.push('', `Changed your mind? ${WITHDRAW}, within ${days} days: ${leave}`);
  lines.push('', ask, '', inv.seller.name, `GSTIN ${inv.seller.gstin}`);
  const text = lines.join('\n');
  const body = [
    para(`Hello ${esc(inv.bill.name)},`),
    para(esc(lines[2]!)),
    ...(key
      ? [
          para('Your key:', 'margin-bottom: 8px;'),
          para(
            `<span style="display: inline-block; padding: 10px 12px; border: 1px dashed #b9c0cc; border-radius: 8px; font: 600 16px/1.4 Consolas, ui-monospace, monospace;">${esc(key)}</span>`,
          ),
          para(esc(lines[6]!)),
        ]
      : []),
    ...(leave ? [para(`Changed your mind? <a href="${esc(leave)}" style="color: #1d4ed8;">${WITHDRAW}</a>, within ${days} days.`)] : []),
    para(esc(ask), 'margin-bottom: 0;'),
    foot([inv.seller.name, `GSTIN ${inv.seller.gstin}`]),
  ].join('\n');
  return { subject, text, html: letter(subject, body, art) };
}

/** A credit note's email: the refund made, the credit note attached, the key off. */
export function creditMail(cn: CreditNote, art: string | null = null): { subject: string; text: string; html: string } {
  const back = `${cn.currency} ${figure(cn.total, cn.currency)}`;
  const what = PRODUCTS[cn.product ?? 'windows'].name;
  const subject = cn.test ? `${what} test refund ${cn.number}` : `Your ${what} refund: credit note ${cn.number}`;
  const said = cn.test
    ? `This is a test refund, made under Razorpay's Test keys: nothing was charged or refunded. Its credit note, ${cn.number}, is attached.`
    : `Your refund of ${back}, against invoice ${cn.against.number}, has been made through Razorpay, to the way you paid. Banks usually show it within 5 to 7 working days. The credit note, ${cn.number}, is attached.`;
  const off = 'The key of that purchase no longer turns Pro on: the PC goes back to Clokrix Free at its next check.';
  const lines = [`Hello ${cn.bill.name},`, '', said, '', off, '', 'Questions: reply to this email.', '', cn.seller.name, `GSTIN ${cn.seller.gstin}`];
  const body = [
    para(`Hello ${esc(cn.bill.name)},`),
    para(esc(said)),
    para(esc(off)),
    para('Questions: reply to this email.', 'margin-bottom: 0;'),
    foot([cn.seller.name, `GSTIN ${cn.seller.gstin}`]),
  ].join('\n');
  return { subject, text: lines.join('\n'), html: letter(subject, body, art) };
}

/** The invoice (with its key) or credit note sent to the buyer, with a copy to the seller. `idem`
 * names this sending: Resend sends a repeat of the same name once only, so a try that timed out
 * after sending is not sent twice. Throws if Resend did not take it. */
export async function sendInvoice(m: Mailer, inv: Invoice | CreditNote, key: string | null, idem: string): Promise<void> {
  const { subject, text, html } = isCredit(inv) ? creditMail(inv, m.art) : invoiceMail(inv, key, m.art);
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

