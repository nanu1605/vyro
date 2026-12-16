// A month's GST figures for the seller's accountant (on "continue", 2026-12-15; the owner chose to
// keep dollar sales in dollars): the month's invoices and credit notes, grouped as GSTR-1 and
// GSTR-3B ask for them. Pure functions over the documents as issued, tested on their own.
//
// The month is India's (IST), as the documents are dated. A credit note counts in the month it is
// issued, against the same table as its invoice: a B2C (Others) one nets into that table, others
// are listed. Test keys' documents are not tax invoices and are left out. A key given's bill
// (GIVEN_SERIES, priced ₹0) is in 13 alone, as its own series.
//
// Every figure stays in its document's currency. GST is paid in rupees, and Razorpay gives no rupee
// figure for a dollar payment, so the accountant converts dollar rows at the rate they use for each
// document's date. Not a file the GST portal takes, nor legal advice: the accountant checks it.

import { type Bill, type CreditNote, GIVEN_SERIES, GST_RATE, type Invoice, SAC, STATES, type Tax, countryName } from './gst';

const IST_SECONDS = 5.5 * 3600;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** GSTR-1's B2C (Large): an inter-state invoice to an unregistered buyer for more than ₹1,00,000
 * (in paise). Clokrix Pro's price is far below it, but the rule is kept. */
export const B2CL_OVER = 100_000_00;

/** The month of Unix time `t` in India: "2026-12". */
export function monthOf(t: number): string {
  const d = new Date((t + IST_SECONDS) * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** "2026-12" as "December 2026". */
export function monthName(m: string): string {
  const [y, n] = m.split('-');
  return `${LONG_MONTHS[Number(n) - 1] ?? n} ${y}`;
}

/** A month as the dashboard sends it, or null. */
export function cleanMonth(v: unknown): string | null {
  return typeof v === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(v) ? v : null;
}

/** Unix time `t` as GSTR-1's offline tool writes a date: "01-Dec-2026", in India. */
export function gstDate(t: number): string {
  const d = new Date((t + IST_SECONDS) * 1000);
  return `${String(d.getUTCDate()).padStart(2, '0')}-${MONTHS[d.getUTCMonth()]}-${d.getUTCFullYear()}`;
}

/** A place of supply as GSTR-1 names it: "23-Madhya Pradesh", "96-Other Countries". */
export function placeName(code: string): string {
  return code === '96' ? '96-Other Countries' : `${code}-${STATES[code] ?? 'Unknown'}`;
}

/** The GSTR-1 table a sale goes in: B2B (to a GSTIN), B2C (Large), exports, or B2C (Others). */
export type Table = 'b2b' | 'b2cl' | 'exp' | 'b2cs';

/** Where a document goes, from its buyer and its tax; `value` is its invoice's total. */
export function tableOf(bill: Bill, tax: Tax, currency: string, value: number): Table {
  if (tax.treatment === 'export-igst' || tax.treatment === 'export-lut') return 'exp';
  if (bill.gstin) return 'b2b';
  if (tax.treatment !== 'intra' && currency === 'INR' && value > B2CL_OVER) return 'b2cl';
  return 'b2cs';
}

/** Tax amounts, in the smallest unit. */
export interface Taxes {
  taxable: number;
  igst: number;
  cgst: number;
  sgst: number;
}

function taxes(t: Tax, sign = 1): Taxes {
  const of = (n: string) => sign * t.lines.filter((l) => l.name === n).reduce((a, l) => a + l.amount, 0);
  return { taxable: sign * t.taxable, igst: of('IGST'), cgst: of('CGST'), sgst: of('SGST') };
}

function add(a: Taxes, b: Taxes): void {
  a.taxable += b.taxable;
  a.igst += b.igst;
  a.cgst += b.cgst;
  a.sgst += b.sgst;
}

const none = (): Taxes => ({ taxable: 0, igst: 0, cgst: 0, sgst: 0 });

/** An invoice's or a credit note's rate: the GST it would carry, 18 (also under a Letter of
 * Undertaking, where none is paid). */
const RATE = GST_RATE;

export interface Returns {
  month: string;
  /** 4A: invoices to a GSTIN. */
  b2b: Array<{ gstin: string; name: string; number: string; date: string; value: number; pos: string; currency: string } & Taxes>;
  /** 5: B2C (Large). */
  b2cl: Array<{ number: string; date: string; value: number; pos: string; currency: string } & Taxes>;
  /** 6A: exports of services, with IGST paid (WPAY) or under a Letter of Undertaking (WOPAY). */
  exp: Array<{ type: 'WPAY' | 'WOPAY'; number: string; date: string; value: number; country: string; currency: string } & Taxes>;
  /** 7: B2C (Others), by place of supply, net of the month's credit notes against it. */
  b2cs: Array<{ type: 'Intra-state' | 'Inter-state'; pos: string; currency: string } & Taxes>;
  /** 9B: credit notes to a GSTIN (CDNR). */
  cdnr: Array<{ gstin: string; name: string; number: string; date: string; against: string; againstDate: string; value: number; pos: string; currency: string } & Taxes>;
  /** 9B: credit notes against exports or B2C (Large) (CDNUR). */
  cdnur: Array<{ type: 'EXPWP' | 'EXPWOP' | 'B2CL'; number: string; date: string; against: string; againstDate: string; value: number; pos: string; currency: string } & Taxes>;
  /** 12: by SAC, to a GSTIN (B2B) or not (B2C), net of credit notes. */
  hsn: Array<{ part: 'B2B' | 'B2C'; sac: string; currency: string; value: number } & Taxes>;
  /** 13: each series' first and last number this month, and how many. */
  docs: Array<{ kind: 'Invoices for outward supply' | 'Credit notes'; from: string; to: string; count: number }>;
  /** GSTR-3B, net of the month's credit notes. 3.1(a): taxable, not zero-rated. */
  outward: Array<{ currency: string } & Taxes>;
  /** 3.1(b): zero-rated (exports). */
  zeroRated: Array<{ currency: string } & Taxes>;
  /** 3.2: inter-state to unregistered buyers, by place of supply. */
  unregistered: Array<{ pos: string; currency: string; taxable: number; igst: number }>;
  /** The month's sales and refunds, by currency. */
  totals: Array<{ currency: string; invoices: number; value: number; credits: number; credited: number }>;
  /** Test keys' documents, left out. */
  test: { invoices: number; credits: number };
  /** Bills for keys given free of charge (GIVEN_SERIES, priced ₹0): in 13 only, as their own
   * series, and in no figure (the owner's accountant, 2026-12-17). */
  free: number;
}

/** Rows kept by a key, in the order first seen. */
function keyed<T>(): { get(k: string, make: () => T): T; all(): T[] } {
  const m = new Map<string, T>();
  return {
    get(k, make) {
      let v = m.get(k);
      if (!v) m.set(k, (v = make()));
      return v;
    },
    all: () => [...m.values()],
  };
}

/** The months with documents (Test keys' aside), newest first. */
export function monthsOf(invoices: Invoice[], credits: CreditNote[]): string[] {
  const s = new Set<string>();
  for (const d of [...invoices, ...credits]) if (!d.test) s.add(monthOf(d.issued));
  return [...s].sort().reverse();
}

/** Month `month`'s figures, from every invoice and credit note issued (any month: a credit note
 * names an invoice that may be older). */
export function returnsOf(month: string, invoices: Invoice[], credits: CreditNote[]): Returns {
  const ofMonth = <T extends { issued: number; test: boolean; number: string }>(ds: T[]) =>
    ds.filter((d) => monthOf(d.issued) === month).sort((a, b) => a.issued - b.issued || (a.number < b.number ? -1 : 1));
  const inMonth = ofMonth(invoices);
  const cnMonth = ofMonth(credits);
  const r: Returns = {
    month,
    b2b: [],
    b2cl: [],
    exp: [],
    b2cs: [],
    cdnr: [],
    cdnur: [],
    hsn: [],
    docs: [],
    outward: [],
    zeroRated: [],
    unregistered: [],
    totals: [],
    test: { invoices: inMonth.filter((d) => d.test).length, credits: cnMonth.filter((d) => d.test).length },
    free: 0,
  };
  const b2cs = keyed<Returns['b2cs'][number]>();
  const hsn = keyed<Returns['hsn'][number]>();
  const outward = keyed<Returns['outward'][number]>();
  const zero = keyed<Returns['zeroRated'][number]>();
  const unreg = keyed<Returns['unregistered'][number]>();
  const totals = keyed<Returns['totals'][number]>();
  const docs = keyed<Returns['docs'][number]>();

  // One document's share of the tables every document goes in: B2C (Others), SAC, GSTR-3B.
  const count = (table: Table, bill: Bill, tax: Tax, currency: string, value: number, sign: number) => {
    const t = taxes(tax, sign);
    if (table === 'b2cs') {
      const type = tax.treatment === 'intra' ? 'Intra-state' : 'Inter-state';
      add(b2cs.get(`${type}|${tax.placeOfSupply}|${currency}`, () => ({ type, pos: placeName(tax.placeOfSupply), currency, ...none() })), t);
    }
    const part = bill.gstin ? 'B2B' : 'B2C';
    const h = hsn.get(`${part}|${currency}`, () => ({ part, sac: SAC, currency, value: 0, ...none() }));
    h.value += sign * value;
    add(h, t);
    add((table === 'exp' ? zero : outward).get(currency, () => ({ currency, ...none() })), t);
    if (table !== 'exp' && table !== 'b2b' && tax.treatment !== 'intra') {
      const u = unreg.get(`${tax.placeOfSupply}|${currency}`, () => ({ pos: placeName(tax.placeOfSupply), currency, taxable: 0, igst: 0 }));
      u.taxable += t.taxable;
      u.igst += t.igst;
    }
  };
  const series = (kind: Returns['docs'][number]['kind'], number: string) => {
    const name = number.slice(0, number.lastIndexOf('/'));
    const d = docs.get(`${kind}|${name}`, () => ({ kind, from: number, to: number, count: 0 }));
    if (number < d.from) d.from = number;
    if (number > d.to) d.to = number;
    d.count += 1;
  };

  for (const iv of inMonth) {
    if (iv.test) continue;
    if (iv.free) {
      series('Invoices for outward supply', iv.number);
      r.free += 1;
      continue;
    }
    const table = tableOf(iv.bill, iv.tax, iv.currency, iv.total);
    const base = { number: iv.number, date: gstDate(iv.issued), value: iv.total, currency: iv.currency, ...taxes(iv.tax) };
    if (table === 'b2b') r.b2b.push({ gstin: iv.bill.gstin!, name: iv.bill.business ?? iv.bill.name, pos: placeName(iv.tax.placeOfSupply), ...base });
    else if (table === 'b2cl') r.b2cl.push({ pos: placeName(iv.tax.placeOfSupply), ...base });
    else if (table === 'exp') r.exp.push({ type: iv.tax.treatment === 'export-lut' ? 'WOPAY' : 'WPAY', country: countryName(iv.bill.country), ...base });
    count(table, iv.bill, iv.tax, iv.currency, iv.total, 1);
    series('Invoices for outward supply', iv.number);
    const t = totals.get(iv.currency, () => ({ currency: iv.currency, invoices: 0, value: 0, credits: 0, credited: 0 }));
    t.invoices += 1;
    t.value += iv.total;
  }
  const byNumber = new Map(invoices.map((iv) => [iv.number, iv]));
  for (const cn of cnMonth) {
    if (cn.test) continue;
    const inv = byNumber.get(cn.against.number);
    const table = tableOf(cn.bill, cn.tax, cn.currency, inv ? inv.total : cn.total);
    const base = {
      number: cn.number,
      date: gstDate(cn.issued),
      against: cn.against.number,
      againstDate: gstDate(cn.against.issued),
      value: cn.total,
      currency: cn.currency,
      ...taxes(cn.tax),
    };
    if (table === 'b2b') {
      r.cdnr.push({ gstin: cn.bill.gstin!, name: cn.bill.business ?? cn.bill.name, pos: placeName(cn.tax.placeOfSupply), ...base });
    } else if (table !== 'b2cs') {
      const type = table === 'b2cl' ? 'B2CL' : cn.tax.treatment === 'export-lut' ? 'EXPWOP' : 'EXPWP';
      r.cdnur.push({ type, pos: table === 'b2cl' ? placeName(cn.tax.placeOfSupply) : '', ...base });
    }
    count(table, cn.bill, cn.tax, cn.currency, cn.total, -1);
    series('Credit notes', cn.number);
    const t = totals.get(cn.currency, () => ({ currency: cn.currency, invoices: 0, value: 0, credits: 0, credited: 0 }));
    t.credits += 1;
    t.credited += cn.total;
  }
  const byPos = <T extends { pos: string; currency: string }>(a: T, b: T) => (a.pos < b.pos ? -1 : a.pos > b.pos ? 1 : a.currency < b.currency ? -1 : 1);
  r.b2cs = b2cs.all().sort(byPos);
  r.hsn = hsn.all();
  r.docs = docs.all();
  r.outward = outward.all();
  r.zeroRated = zero.all();
  r.unregistered = unreg.all().sort(byPos);
  r.totals = totals.all();
  return r;
}

/** `amount` (in the smallest unit) as a plain figure: 8474.58, -1694.92. */
export function plain(amount: number): string {
  const a = Math.abs(amount);
  return `${amount < 0 ? '-' : ''}${Math.floor(a / 100)}.${String(a % 100).padStart(2, '0')}`;
}

/** The figures as one CSV file, each table under its heading, for the accountant. */
export function returnsCsv(r: Returns, seller: { name: string; gstin: string }): string {
  // Text that a spreadsheet would run as a formula starts with a quote mark; figures do not.
  const text = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).split('"').join('""')}"`;
  const fig = (n: number) => plain(n);
  const rows: string[] = [];
  const line = (cells: string[]) => rows.push(cells.join(','));
  const table = (title: string, head: string[], body: string[][]) => {
    rows.push('');
    line([text(title)]);
    line(head.map(text));
    if (body.length === 0) line([text('None')]);
    for (const b of body) line(b);
  };
  const tx = (t: Taxes) => [fig(t.taxable), fig(t.igst), fig(t.cgst), fig(t.sgst)];
  const TX = ['Taxable value', 'IGST', 'CGST', 'SGST'];
  line([text(`GST for ${monthName(r.month)}: ${seller.name}, GSTIN ${seller.gstin}`)]);
  line([
    text(
      "Each figure is in its row's currency. GST is paid in rupees: convert USD rows at the rate you use for each document's date. " +
        'Dates are in India (IST). Not a file the GST portal takes: check it before filing.',
    ),
  ]);
  if (r.test.invoices || r.test.credits) {
    line([text(`Left out: ${r.test.invoices} invoice(s) and ${r.test.credits} credit note(s) under Razorpay's Test keys, which are not tax documents.`)]);
  }
  if (r.free) {
    line([text(`${r.free} bill(s) for keys given free of charge (series ${GIVEN_SERIES}, priced INR 0, no tax): in table 13 only, as their own series, and in no figure.`)]);
  }
  table(
    'Totals this month',
    ['Currency', 'Invoices', 'Invoiced (with GST)', 'Credit notes', 'Credited (with GST)'],
    r.totals.map((t) => [text(t.currency), String(t.invoices), fig(t.value), String(t.credits), fig(t.credited)]),
  );
  table(
    'GSTR-1, 4A: B2B invoices',
    ['GSTIN of recipient', 'Receiver name', 'Invoice number', 'Invoice date', 'Invoice value', 'Place of supply', 'Reverse charge', 'Invoice type', 'Rate', ...TX, 'Cess', 'Currency'],
    r.b2b.map((x) => [text(x.gstin), text(x.name), text(x.number), text(x.date), fig(x.value), text(x.pos), text('N'), text('Regular B2B'), String(RATE), ...tx(x), '0.00', text(x.currency)]),
  );
  table(
    'GSTR-1, 5: B2C (Large) invoices',
    ['Invoice number', 'Invoice date', 'Invoice value', 'Place of supply', 'Rate', 'Taxable value', 'IGST', 'Cess', 'Currency'],
    r.b2cl.map((x) => [text(x.number), text(x.date), fig(x.value), text(x.pos), String(RATE), fig(x.taxable), fig(x.igst), '0.00', text(x.currency)]),
  );
  table(
    'GSTR-1, 6A: Exports of services (no port code or shipping bill)',
    ['Export type', 'Invoice number', 'Invoice date', 'Invoice value', 'Country', 'Rate', 'Taxable value', 'IGST', 'Cess', 'Currency'],
    r.exp.map((x) => [text(x.type), text(x.number), text(x.date), fig(x.value), text(x.country), String(RATE), fig(x.taxable), fig(x.igst), '0.00', text(x.currency)]),
  );
  table(
    "GSTR-1, 7: B2C (Others), net of this month's credit notes against it (type OE)",
    ['Supply type', 'Place of supply', 'Rate', ...TX, 'Cess', 'Currency'],
    r.b2cs.map((x) => [text(x.type), text(x.pos), String(RATE), ...tx(x), '0.00', text(x.currency)]),
  );
  table(
    'GSTR-1, 9B: Credit notes to registered buyers (CDNR)',
    ['GSTIN of recipient', 'Receiver name', 'Note number', 'Note date', 'Note type', 'Place of supply', 'Reverse charge', 'Note supply type', 'Note value', 'Rate', ...TX, 'Cess', 'Against invoice', 'Invoice date', 'Currency'],
    r.cdnr.map((x) => [
      text(x.gstin),
      text(x.name),
      text(x.number),
      text(x.date),
      text('C'),
      text(x.pos),
      text('N'),
      text('Regular B2B'),
      fig(x.value),
      String(RATE),
      ...tx(x),
      '0.00',
      text(x.against),
      text(x.againstDate),
      text(x.currency),
    ]),
  );
  table(
    'GSTR-1, 9B: Credit notes to unregistered buyers (CDNUR)',
    ['UR type', 'Note number', 'Note date', 'Note type', 'Place of supply', 'Note value', 'Rate', 'Taxable value', 'IGST', 'Cess', 'Against invoice', 'Invoice date', 'Currency'],
    r.cdnur.map((x) => [
      text(x.type),
      text(x.number),
      text(x.date),
      text('C'),
      text(x.pos),
      fig(x.value),
      String(RATE),
      fig(x.taxable),
      fig(x.igst),
      '0.00',
      text(x.against),
      text(x.againstDate),
      text(x.currency),
    ]),
  );
  table(
    'GSTR-1, 12: HSN/SAC summary, net of credit notes',
    ['Part', 'SAC', 'Description', 'UQC', 'Total quantity', 'Total value', ...TX, 'Cess', 'Currency'],
    r.hsn.map((x) => [text(x.part), text(x.sac), text('Clokrix Pro licence'), text('NA'), '0', fig(x.value), ...tx(x), '0.00', text(x.currency)]),
  );
  table(
    'GSTR-1, 13: Documents issued (none cancelled)',
    ['Nature of document', 'From', 'To', 'Total number', 'Cancelled', 'Net issued'],
    r.docs.map((x) => [text(x.kind), text(x.from), text(x.to), String(x.count), '0', String(x.count)]),
  );
  if (r.free) line([text(`${GIVEN_SERIES}: bills for keys given free of charge, each priced INR 0 with no tax.`)]);
  table(
    'GSTR-3B, 3.1(a): Outward taxable supplies (other than zero rated), net of credit notes',
    [...TX, 'Cess', 'Currency'],
    r.outward.map((x) => [...tx(x), '0.00', text(x.currency)]),
  );
  table(
    'GSTR-3B, 3.1(b): Outward taxable supplies (zero rated), net of credit notes',
    ['Taxable value', 'IGST', 'Cess', 'Currency'],
    r.zeroRated.map((x) => [fig(x.taxable), fig(x.igst), '0.00', text(x.currency)]),
  );
  table(
    'GSTR-3B, 3.2: Inter-state supplies to unregistered persons, net of credit notes',
    ['Place of supply', 'Taxable value', 'IGST', 'Currency'],
    r.unregistered.map((x) => [text(x.pos), fig(x.taxable), fig(x.igst), text(x.currency)]),
  );
  return rows.join('\r\n') + '\r\n';
}
