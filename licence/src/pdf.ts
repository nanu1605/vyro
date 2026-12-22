// The tax invoice as a PDF (gst.ts has its figures): one A4 page in the PDF viewer's own
// Helvetica, so nothing is embedded and it stays a few kilobytes. Written here, with no library.
//
// Helvetica has the WinAnsi characters only (Latin letters, with their accents). Anything else is
// written without its accents if that is enough, or as "?": the email that carries the invoice
// shows every name as typed.

import { countryName, figure, inWords, istDate, SAC, stateName, type CreditNote, type Invoice } from './gst';
import { MONTHLY, PRODUCTS } from './rules';

const A4 = { w: 595.28, h: 841.89 };
const LEFT = 48;
const RIGHT = A4.w - 48;

/** WinAnsi's characters from 0x80 to 0x9f that are not Latin-1's. */
const WIN: Record<string, number> = {
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b,
  'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99,
  'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
};

function winChar(c: string): number | null {
  const code = c.codePointAt(0)!;
  if ((code >= 0x20 && code < 0x7f) || (code >= 0xa0 && code <= 0xff)) return code;
  return WIN[c] ?? null;
}

/** `s` in WinAnsi, one character per byte: a character it lacks loses its accents, or is "?". */
export function winAnsi(s: string): string {
  let out = '';
  for (const c of s.replace(/₹/g, 'INR ').normalize('NFC')) {
    let b = winChar(c);
    if (b === null) {
      const base = c.normalize('NFD').replace(/[̀-ͯ]/g, '');
      b = base.length === 1 ? winChar(base) : null;
    }
    out += String.fromCharCode(b ?? 0x3f);
  }
  return out;
}

/** A PDF string: WinAnsi, with its brackets and backslashes escaped. */
function str(s: string): string {
  return `(${winAnsi(s).replace(/[\\()]/g, (c) => `\\${c}`)})`;
}

/** How wide `s` is in Helvetica at `size`. Exact for figures (every digit is 556/1000 of the
 * size, the comma and point 278): the right-aligned columns hold only those. Letters are a little
 * over-estimated, so wrapped text never runs past its column. */
function width(s: string, size: number, bold = false): number {
  let w = 0;
  for (const c of s) {
    if (/[0-9]/.test(c)) w += 556;
    else if (c === ',' || c === '.' || c === ' ') w += 278;
    else if (/[iljfrtI!|:;'()[\]]/.test(c)) w += bold ? 340 : 300;
    else if (/[A-Z]/.test(c)) w += bold ? 760 : 720;
    else if (/[mwMW@%]/.test(c)) w += 950;
    else w += bold ? 600 : 560;
  }
  return (w / 1000) * size;
}

/** `text` in lines no wider than `max` at `size`: at its own line breaks, then between words. */
function wrap(text: string, max: number, size: number, bold = false): string[] {
  const lines: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (width(next, size, bold) <= max || !line) {
        line = next;
      } else {
        lines.push(line);
        line = word;
      }
      // A word too long for the column on its own is cut.
      while (width(line, size, bold) > max && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && width(line.slice(0, cut), size, bold) > max) cut--;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

/** One page being drawn, from the top down: `y` is how far down the page, in points. */
class Page {
  ops: string[] = [];

  text(x: number, y: number, s: string, size = 9.5, bold = false, align: 'left' | 'right' = 'left'): void {
    const at = align === 'right' ? x - width(s, size, bold) : x;
    this.ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${at.toFixed(2)} ${(A4.h - y).toFixed(2)} Td ${str(s)} Tj ET`);
  }

  /** Lines of text from `y`, each `lead` points below the last; answers where the next goes. */
  lines(x: number, y: number, lines: string[], size = 9.5, bold = false, lead = 13): number {
    for (const l of lines) {
      this.text(x, y, l, size, bold);
      y += lead;
    }
    return y;
  }

  rule(x1: number, y: number, x2: number, w = 0.6, grey = 0.75): void {
    this.ops.push(`${grey} G ${w} w ${x1.toFixed(2)} ${(A4.h - y).toFixed(2)} m ${x2.toFixed(2)} ${(A4.h - y).toFixed(2)} l S`);
  }

  fill(x: number, y: number, w: number, h: number, grey: number): void {
    this.ops.push(`${grey} g ${x.toFixed(2)} ${(A4.h - y - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f 0 g`);
  }
}

/** The PDF file around one page's drawing. */
function file(content: string, title: string, author: string, issued: number): Uint8Array {
  const d = new Date(issued * 1000);
  const p2 = (n: number) => String(n).padStart(2, '0');
  const when = `D:${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}${p2(d.getUTCSeconds())}Z`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    `<< /Title ${str(title)} /Author ${str(author)} /Producer (Clokrix) /CreationDate (${when}) >>`,
  ];
  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}

/** A credit note, not an invoice. */
export function isCredit(d: Invoice | CreditNote): d is CreditNote {
  return 'against' in d;
}

/** The document's title, as its page heads it. */
export function invoiceTitle(d: Invoice | CreditNote): string {
  if (isCredit(d)) return d.test ? 'Test refund: not a credit note' : 'Credit note';
  if (d.free) return 'Bill: free of charge';
  return d.test ? 'Test payment: not a tax invoice' : 'Tax invoice';
}

/** A key given free of charge, as its bill says it under the title. */
export const FREE_LINE = 'Clokrix Pro given free of charge: nothing was charged, and nothing is due';

/** The same for a Mac's key (3.1). */
export const freeLine = (d: Invoice | CreditNote) =>
  d.product === 'mac' ? FREE_LINE.replace('Clokrix Pro', PRODUCTS.mac.name) : FREE_LINE;

/** An invoice or a credit note (the refund of one), as a PDF. */
export function invoicePdf(d: Invoice | CreditNote): Uint8Array {
  const p = new Page();
  const cur = d.currency;
  const s = d.seller;
  const b = d.bill;
  const credit = isCredit(d);
  const inv = credit ? null : d;
  const free = !!inv?.free;

  // The heading, and the copy this is.
  p.text(LEFT, 62, invoiceTitle(d).toUpperCase(), 17, true);
  p.text(RIGHT, 62, 'Original for recipient', 8.5, false, 'right');
  let y = 80;
  if (inv?.export) {
    y = p.lines(LEFT, y, wrap(inv.export.toUpperCase(), RIGHT - LEFT, 8.5, true), 8.5, true, 11.5);
  }
  if (free) y = p.lines(LEFT, y, wrap(freeLine(d).toUpperCase(), RIGHT - LEFT, 8.5, true), 8.5, true, 11.5);
  p.rule(LEFT, y, RIGHT, 1.2, 0.2);

  // The seller, on the left; the invoice's own details, on the right.
  const top = y + 20;
  let ly = p.lines(LEFT, top, [s.name], 11.5, true, 15);
  if (s.address) ly = p.lines(LEFT, ly, wrap(s.address, 250, 9.5));
  ly = p.lines(LEFT, ly, [`GSTIN: ${s.gstin}`, `State: ${stateName(s.state)}`]);
  if (s.cin) ly = p.lines(LEFT, ly, [`CIN: ${s.cin}`]);
  if (s.email) ly = p.lines(LEFT, ly, [`Email: ${s.email}`]);
  if (s.phone) ly = p.lines(LEFT, ly, [`Phone: ${s.phone}`]);
  if (s.website) ly = p.lines(LEFT, ly, [`Website: ${s.website}`]);

  const meta: Array<[string, string]> = credit
    ? [
        ['Credit note no.', d.number],
        ['Credit note date', istDate(d.issued)],
        ['Against invoice', d.against.number],
        ['Invoice date', istDate(d.against.issued)],
      ]
    : [
        [free ? 'Bill no.' : 'Invoice no.', d.number],
        [free ? 'Bill date' : 'Invoice date', istDate(d.issued)],
        ...(d.paid !== undefined ? [['Paid on', istDate(d.paid)] as [string, string]] : []),
      ];
  meta.push(['Place of supply', stateName(d.tax.placeOfSupply)], ['Reverse charge', 'No']);
  if (credit && d.refund) meta.push(['Razorpay refund', d.refund]);
  // A key given has no payment: its id is the checkout's own.
  if (!free) meta.push(['Razorpay payment', d.payment]);
  if (inv?.order) meta.push(['Razorpay order', inv.order]);
  let ry = top;
  meta.forEach(([k, v], i) => {
    p.text(330, ry, k, 8.5);
    p.text(420, ry, v, 9.5, i === 0);
    ry += 13;
  });
  y = Math.max(ly, ry) + 10;
  p.rule(LEFT, y, RIGHT);

  // Who it is for.
  y += 18;
  p.text(LEFT, y, credit ? 'ISSUED TO' : free ? 'GIVEN TO' : 'BILL TO', 8.5, true);
  y += 15;
  y = p.lines(LEFT, y, wrap(b.business || b.name, 300, 10.5, true), 10.5, true, 14);
  if (b.business && b.name !== b.business) y = p.lines(LEFT, y, [`Attn: ${b.name}`]);
  if (b.address) y = p.lines(LEFT, y, wrap(b.address, 300, 9.5));
  if (b.country === 'IN') {
    if (b.state) y = p.lines(LEFT, y, [`State: ${stateName(b.state)}`, 'Country: India']);
    else y = p.lines(LEFT, y, ['Country: India']);
  } else {
    y = p.lines(LEFT, y, [`Country: ${countryName(b.country)}`]);
  }
  if (b.gstin) y = p.lines(LEFT, y, [`GSTIN: ${b.gstin}`]);
  if (b.email) y = p.lines(LEFT, y, [`Email: ${b.email}`]);

  // The one thing sold.
  y += 12;
  const col = { n: LEFT + 6, desc: LEFT + 28, sac: 330, qty: 395, rate: 470, amount: RIGHT - 6 };
  p.fill(LEFT, y, RIGHT - LEFT, 20, 0.92);
  const head = y + 13.5;
  p.text(col.n, head, '#', 8.5, true);
  p.text(col.desc, head, 'Description', 8.5, true);
  p.text(col.sac, head, 'SAC', 8.5, true);
  p.text(col.qty, head, 'Qty', 8.5, true);
  p.text(col.rate, head, `Rate (${cur})`, 8.5, true, 'right');
  p.text(col.amount, head, `Amount (${cur})`, 8.5, true, 'right');
  y += 36;
  p.text(col.n, y, '1', 9.5);
  p.text(col.desc, y, `${credit ? 'Refund: ' : ''}${(d.month ? MONTHLY : PRODUCTS)[d.product ?? 'windows'].line}`, 9.5, true);
  p.text(col.sac, y, SAC, 9.5);
  p.text(col.qty, y, '1', 9.5);
  p.text(col.rate, y, figure(d.tax.taxable, cur), 9.5, false, 'right');
  p.text(col.amount, y, figure(d.tax.taxable, cur), 9.5, false, 'right');
  const what = credit
    ? `Against invoice ${d.against.number} of ${istDate(d.against.issued)}`
    : free
      ? 'Software licence, given free of charge, delivered online as a key'
      : d.month
        ? `Software licence, ${istDate(d.month.from)} to ${istDate(d.month.to)}, delivered online as a key`
        : 'Software licence, delivered online as a key';
  y = p.lines(col.desc, y + 13, [what], 8.5, false, 12);
  y += 4;
  p.rule(LEFT, y, RIGHT);

  // The tax, and the total.
  y += 18;
  const label = 330;
  const totals: Array<[string, number]> = [['Taxable value', d.tax.taxable]];
  for (const t of d.tax.lines) totals.push([`${t.name} @ ${t.rate}%`, t.amount]);
  for (const [k, v] of totals) {
    p.text(label, y, k, 9.5);
    p.text(col.amount, y, figure(v, cur), 9.5, false, 'right');
    y += 15;
  }
  p.rule(label, y - 6, RIGHT, 0.8, 0.4);
  y += 9;
  p.text(label, y, `Total${credit ? ' credited' : ''} (${cur})`, 11, true);
  p.text(col.amount, y, figure(d.total, cur), 11, true, 'right');
  y += 24;

  y = p.lines(LEFT, y, wrap(`Amount in words: ${inWords(d.total, cur)}`, RIGHT - LEFT, 9.5, true), 9.5, true);
  const taxTotal = d.tax.lines.reduce((a, t) => a + t.amount, 0);
  if (taxTotal > 0) y = p.lines(LEFT, y, wrap(`Tax in words: ${inWords(taxTotal, cur)}`, RIGHT - LEFT, 9.5));
  y += 6;
  const settled = credit
    ? `Refunded on ${istDate(d.issued)} through Razorpay, to the way it was paid. Its key no longer turns Pro on.`
    : free
      ? `Given free of charge on ${istDate(d.issued)}. Nothing was charged, and nothing is due.`
      : `Paid in full on ${istDate(d.paid ?? d.issued)} through Razorpay. Nothing is due.`;
  y = p.lines(LEFT, y, wrap(settled, RIGHT - LEFT, 9.5));

  // What an export invoice must say, and what this one is.
  if (inv?.export) {
    y += 8;
    const notes = [inv.export + '.'];
    if (inv.lut) notes.push(`Letter of Undertaking ARN: ${inv.lut}.`);
    notes.push(`Country of destination: ${countryName(b.country)}.`);
    for (const n of notes) y = p.lines(LEFT, y, wrap(n, RIGHT - LEFT, 9.5));
  }
  if (d.test) {
    y += 8;
    const test = credit
      ? 'Refunded under Razorpay\'s Test keys: no money changed hands.'
      : 'Paid under Razorpay\'s Test keys: no money changed hands, and no tax is due on it.';
    y = p.lines(LEFT, y, wrap(test, RIGHT - LEFT, 9.5, true), 9.5, true);
  }

  // Signed by the seller.
  y = Math.max(y + 36, 690);
  p.rule(LEFT, y - 14, RIGHT);
  p.text(LEFT, y, `This is a computer-generated ${credit ? 'credit note' : free ? 'bill' : 'invoice'}.`, 8.5);
  p.text(330, y, `For ${s.name}`, 9.5, true);
  p.text(330, y + 40, 'Authorised signatory', 8.5);

  return file(p.ops.join('\n'), `${invoiceTitle(d)} ${d.number}`, s.name, d.issued);
}

/** The document's file name: its number, with its slashes as hyphens. */
export function invoiceFile(d: Invoice | CreditNote): string {
  return `${d.number.replace(/\//g, '-')}.pdf`;
}
