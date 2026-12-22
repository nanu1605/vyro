// Clokrix Pro's tax invoice (the owner, 2026-12-11: "GST: 23AAHCJ6800H1ZS, SAC code: 998313,
// invoice format and export treatment make them ASAP"). Pure functions, tested on their own: who
// the buyer is, how GST applies to their purchase, the invoice's number, and every figure on it.
//
// The price includes any GST: ₹10,000 in India, $100 elsewhere. So the tax is taken out of it,
// never added (docs/pro.md, Taxes):
//   - a buyer in India: GST at 18%, as CGST 9% and SGST 9% where the place of supply is the
//     seller's own state, else as IGST 18%;
//   - a buyer outside India who pays in dollars: an export of services, zero-rated. Under a Letter
//     of Undertaking (GST_LUT) no IGST is paid; without one, IGST 18% is paid (and can be claimed
//     back as a refund);
//   - a buyer outside India who pays in rupees: not an export (it is not paid in foreign
//     exchange), so IGST 18%.
// The seller's accountant approved SAC 998313 (2026-12-15). Not legal advice: they check the rate
// and these rules.

import { cleanName, type Product } from './rules';

/** The SAC the owner gave for Clokrix Pro. */
export const SAC = '998313';
/** GST on it, in per cent: 18, the rate for its SAC heading (9983). */
export const GST_RATE = 18;
/** Invoices for payments under Razorpay's Test keys: their own series, and not tax invoices. */
export const TEST_SERIES = 'TEST';
/** Invoices for sales. Each financial year starts again at 1. */
export const SERIES = 'CLX';
/** Bills for keys given free of charge (the owner's accountant, 2026-12-17: a bill for each, priced
 * ₹0, saying so, in a series of its own). */
export const GIVEN_SERIES = 'GIV';
/** Credit notes for refunds, in their own series; TCRN for Test keys' refunds. */
export const CREDIT_SERIES = 'CRN';
export const TEST_CREDIT_SERIES = 'TCRN';
/** India Standard Time, which invoice dates and financial years follow. */
const IST_SECONDS = 5.5 * 3600;

/** India's states and union territories by their GST state code. 96 is "outside India". */
export const STATES: Record<string, string> = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
};

const BASE36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** `typed` as a GSTIN: 15 characters (any case, spaces dropped), a state code India has, a PAN, and
 * the check character right; null otherwise. */
export function normalGstin(typed: unknown): string | null {
  if (typeof typed !== 'string' || typed.length > 40) return null;
  const g = typed.toUpperCase().replace(/\s/g, '');
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return null;
  if (!STATES[g.slice(0, 2)]) return null;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = BASE36.indexOf(g[i]!) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(v / 36) + (v % 36);
  }
  return BASE36[(36 - (sum % 36)) % 36] === g[14] ? g : null;
}

/** A country as ISO 3166 names it (two letters, any case), or null. */
export function normalCountry(typed: unknown): string | null {
  if (typeof typed !== 'string') return null;
  const c = typed.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(c) && COUNTRIES.has(c) ? c : null;
}

/** A state of India by its GST code, or null. */
export function normalState(typed: unknown): string | null {
  return typeof typed === 'string' && STATES[typed] ? typed : null;
}

/** Who the invoice is for, as the buyer gave it at checkout. */
export interface Bill {
  name: string;
  email: string;
  /** ISO 3166 two letters. */
  country: string;
  /** In India: the GST state code (the GSTIN's own, when one is given). */
  state?: string;
  /** A business in India registered for GST, with its legal name. */
  gstin?: string;
  business?: string;
  /** The billing address, as typed (lines kept). Needed abroad and with a GSTIN. */
  address?: string;
}

/** `s` on one line, without control characters, trimmed, at most `max` characters; null if
 * nothing is left. */
function line(s: unknown, max: number): string | null {
  if (typeof s !== 'string') return null;
  const t = s.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim();
  return t ? [...t].slice(0, max).join('') : null;
}

/** A billing address as typed: its lines kept (at most 6, without empty ones), at most 300
 * characters in all; null if nothing is left. */
export function cleanAddress(s: unknown): string | null {
  if (typeof s !== 'string') return null;
  const lines = s
    .split(/\r?\n|\r/)
    .map((l) => line(l, 300))
    .filter((l): l is string => !!l)
    .slice(0, 6);
  const t = lines.join('\n');
  return t ? [...t].slice(0, 300).join('') : null;
}

/** An email address as typed, trimmed: one @, a dot after it, nothing that cannot be in one; at
 * most 254 characters. */
export function cleanEmail(s: unknown): string | null {
  if (typeof s !== 'string') return null;
  const t = s.trim();
  return t.length <= 254 && /^[^\s@<>()",;:\\[\]]+@[^\s@<>()",;:\\[\]]+\.[^\s@<>()",;:\\[\]]+$/.test(t) ? t : null;
}

/** What is wrong with billing details the checkout sent, by the field to fix. */
export type BillError = 'name' | 'email' | 'country' | 'state' | 'gstin' | 'business' | 'address' | 'currency';

/** The buyer's billing details as the checkout sends them (`b`), for a purchase in `currency`:
 * the Bill, or what is wrong. In India: the state (a GSTIN's own, with the business's name and
 * address), and only in rupees, the price there, unless `paidAlready` (the owner's invoice for a
 * sale from before invoices, in whatever it was paid). Elsewhere: the address, which an export
 * invoice must show. */
export function billFrom(b: Record<string, unknown>, currency: string, paidAlready = false): Bill | { error: BillError } {
  const name = cleanName(b.name);
  if (!name) return { error: 'name' };
  const email = cleanEmail(b.email);
  if (!email) return { error: 'email' };
  const country = normalCountry(b.country);
  if (!country) return { error: 'country' };
  const address = cleanAddress(b.address);
  if (country !== 'IN') return address ? { name, email, country, address } : { error: 'address' };
  if (currency !== 'INR' && !paidAlready) return { error: 'currency' };
  if (typeof b.gstin === 'string' && b.gstin.trim()) {
    const gstin = normalGstin(b.gstin);
    if (!gstin) return { error: 'gstin' };
    const business = line(b.business, 120);
    if (!business) return { error: 'business' };
    if (!address) return { error: 'address' };
    return { name, email, country, state: gstin.slice(0, 2), gstin, business, address };
  }
  const state = normalState(b.state);
  if (!state) return { error: 'state' };
  return address ? { name, email, country, state, address } : { name, email, country, state };
}

/** How GST applies to one sale. */
export type Treatment = 'intra' | 'inter' | 'export-lut' | 'export-igst' | 'abroad';

/** The tax on one sale: `total` (what was paid, in the currency's smallest unit) split into its
 * taxable value and tax. Each tax line has its rate in per cent. */
export interface Tax {
  treatment: Treatment;
  taxable: number;
  lines: Array<{ name: 'CGST' | 'SGST' | 'IGST'; rate: number; amount: number }>;
  /** The GST state code where it is supplied: the buyer's state, or 96, outside India. */
  placeOfSupply: string;
}

/** The seller's own tax details, as the Worker is set up. */
export interface SellerTax {
  name: string;
  gstin: string;
  address?: string;
  email?: string;
  /** The company's CIN, phone and website (its host), which its invoices also carry. */
  cin?: string;
  phone?: string;
  website?: string;
  /** The Letter of Undertaking for exports: its financial year (2026-27) and ARN. */
  lut?: { fy: string; arn: string } | null;
}

/** GST_LUT as set ("2026-27:AD2304260012345"), or null if unset or not one. */
export function parseLut(v: unknown): { fy: string; arn: string } | null {
  if (typeof v !== 'string') return null;
  const m = /^\s*(20\d\d-\d\d)\s*:\s*([A-Z0-9]{8,20})\s*$/i.exec(v);
  return m ? { fy: m[1]!, arn: m[2]!.toUpperCase() } : null;
}

/** The tax in `total`, which includes it. Rounded to the smallest unit; CGST and SGST are always
 * equal, the taxable value takes what rounding leaves. */
export function taxOf(bill: Bill, total: number, currency: string, seller: SellerTax, fy: string): Tax {
  const home = seller.gstin.slice(0, 2);
  if (bill.country === 'IN') {
    const pos = (bill.gstin ? bill.gstin.slice(0, 2) : bill.state) || home;
    if (pos === home) {
      const half = Math.round((total * (GST_RATE / 2)) / (100 + GST_RATE));
      return {
        treatment: 'intra',
        taxable: total - 2 * half,
        lines: [
          { name: 'CGST', rate: GST_RATE / 2, amount: half },
          { name: 'SGST', rate: GST_RATE / 2, amount: half },
        ],
        placeOfSupply: pos,
      };
    }
    const igst = Math.round((total * GST_RATE) / (100 + GST_RATE));
    return { treatment: 'inter', taxable: total - igst, lines: [{ name: 'IGST', rate: GST_RATE, amount: igst }], placeOfSupply: pos };
  }
  if (currency !== 'INR' && seller.lut && seller.lut.fy === fy) {
    return { treatment: 'export-lut', taxable: total, lines: [{ name: 'IGST', rate: 0, amount: 0 }], placeOfSupply: '96' };
  }
  const igst = Math.round((total * GST_RATE) / (100 + GST_RATE));
  return {
    treatment: currency === 'INR' ? 'abroad' : 'export-igst',
    taxable: total - igst,
    lines: [{ name: 'IGST', rate: GST_RATE, amount: igst }],
    placeOfSupply: '96',
  };
}

/** The Indian financial year (April to March) of Unix time `t`, in India: "2026-27". */
export function financialYear(t: number): string {
  const d = new Date((t + IST_SECONDS) * 1000);
  const y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}

/** An invoice's number: CLX/26-27/00001, at most 16 characters as GST's rules allow. */
export function invoiceNumber(series: string, fy: string, seq: number): string {
  return `${series}/${fy.slice(2)}/${String(seq).padStart(5, '0')}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Unix time `t` as a date in India: "11 Dec 2026". */
export function istDate(t: number): string {
  const d = new Date((t + IST_SECONDS) * 1000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** `amount` in the currency's smallest unit, with two decimals and grouped as its country groups
 * it: 10,000.00 in rupees (and 1,00,000.00), 100.00 in dollars. */
export function figure(amount: number, currency: string): string {
  const neg = amount < 0;
  const a = Math.abs(Math.round(amount));
  const whole = String(Math.floor(a / 100));
  const cents = String(a % 100).padStart(2, '0');
  let grouped: string;
  if (currency === 'INR' && whole.length > 3) {
    const head = whole.slice(0, -3);
    grouped = `${head.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${whole.slice(-3)}`;
  } else {
    grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  return `${neg ? '-' : ''}${grouped}.${cents}`;
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const rest = r < 20 ? ONES[r]! : `${TENS[Math.floor(r / 10)]}${r % 10 ? ` ${ONES[r % 10]}` : ''}`;
  return [h ? `${ONES[h]} Hundred` : '', rest].filter(Boolean).join(' ');
}

/** A whole number in words, as India counts in rupees (lakh, crore) or as the rest of the world
 * does (thousand, million). */
function words(n: number, indian: boolean): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const scales: Array<[number, string]> = indian
    ? [
        [10_000_000, 'Crore'],
        [100_000, 'Lakh'],
        [1_000, 'Thousand'],
      ]
    : [
        [1_000_000_000, 'Billion'],
        [1_000_000, 'Million'],
        [1_000, 'Thousand'],
      ];
  let rest = n;
  for (const [size, name] of scales) {
    const q = Math.floor(rest / size);
    if (q) {
      parts.push(`${indian && size === 10_000_000 ? words(q, true) : below1000(q)} ${name}`);
      rest %= size;
    }
  }
  if (rest) parts.push(below1000(rest));
  return parts.join(' ');
}

/** `amount` (smallest unit) in words, as invoices in India say it: "Indian Rupees Ten Thousand
 * Only", "US Dollars One Hundred and Twenty Cents Only". */
export function inWords(amount: number, currency: string): string {
  const a = Math.abs(Math.round(amount));
  const whole = Math.floor(a / 100);
  const cents = a % 100;
  const indian = currency === 'INR';
  const name = indian ? 'Indian Rupees' : currency === 'USD' ? 'US Dollars' : currency;
  const small = indian ? 'Paise' : 'Cents';
  return `${name} ${words(whole, indian)}${cents ? ` and ${words(cents, indian)} ${small}` : ''} Only`;
}

/** Everything an invoice shows, fixed when it is issued: shown again, it is the same. */
export interface Invoice {
  number: string;
  /** Unix seconds. */
  issued: number;
  test: boolean;
  /** The seller as it was then. `cin`, `phone` and `website` are absent from documents issued
   * before they were added (2026-12-16), which are shown as issued. */
  seller: {
    name: string;
    gstin: string;
    state: string;
    address: string | null;
    email: string | null;
    cin?: string | null;
    phone?: string | null;
    website?: string | null;
  };
  bill: Bill;
  currency: string;
  /** What was paid, in the currency's smallest unit: the invoice's total. */
  total: number;
  tax: Tax;
  /** Razorpay's payment and order. */
  payment: string;
  order: string | null;
  /** The endorsement GST's rules ask of an export invoice, if this is one. */
  export: string | null;
  lut: string | null;
  /** When it was paid, for an invoice made later than that: one for a sale from before invoices
   * were (Unix seconds). Otherwise it was paid the moment it was issued. */
  paid?: number;
  /** A key given free of charge: its bill, in GIVEN_SERIES, priced ₹0 with no tax, and no
   * payment. */
  free?: true;
  /** Clokrix Pro for Mac (3.1); absent for Windows', as on every invoice before it. */
  product?: 'mac';
  /** One month of a monthly plan: which one, from when to when (Unix seconds). Absent on a
   * lifetime key's. */
  month?: Month;
}

export interface Month {
  /** 1 for the first. */
  n: number;
  from: number;
  to: number;
}

/** The invoice for one sale: `seq` its number in the series of `issued`'s financial year. */
export function makeInvoice(o: {
  seq: number;
  issued: number;
  test: boolean;
  seller: SellerTax;
  bill: Bill;
  total: number;
  currency: string;
  payment: string;
  order: string | null;
  paid?: number;
  /** Given free of charge: priced ₹0, whatever `total` and `currency` say. */
  free?: boolean;
  product?: Product;
  month?: Month;
}): Invoice {
  const fy = financialYear(o.issued);
  const total = o.free ? 0 : o.total;
  const currency = o.free ? 'INR' : o.currency;
  const tax = taxOf(o.bill, total, currency, o.seller, fy);
  const exp =
    tax.treatment === 'export-lut'
      ? 'Supply meant for export under bond or letter of undertaking without payment of integrated tax'
      : tax.treatment === 'export-igst'
        ? 'Supply meant for export on payment of integrated tax'
        : null;
  return {
    number: invoiceNumber(o.free ? GIVEN_SERIES : o.test ? TEST_SERIES : SERIES, fy, o.seq),
    issued: o.issued,
    test: o.test,
    seller: {
      name: o.seller.name,
      gstin: o.seller.gstin,
      state: o.seller.gstin.slice(0, 2),
      address: o.seller.address ?? null,
      email: o.seller.email ?? null,
      cin: o.seller.cin ?? null,
      phone: o.seller.phone ?? null,
      website: o.seller.website ?? null,
    },
    bill: o.bill,
    currency,
    total,
    tax,
    payment: o.payment,
    order: o.order,
    export: exp,
    lut: tax.treatment === 'export-lut' ? (o.seller.lut?.arn ?? null) : null,
    ...(o.paid !== undefined && o.paid < o.issued ? { paid: o.paid } : {}),
    ...(o.free ? { free: true as const } : {}),
    ...(o.product === 'mac' ? { product: 'mac' as const } : {}),
    ...(o.month ? { month: o.month } : {}),
  };
}

/** A state code as an invoice names it: "27 - Maharashtra", or "96 - Outside India". */
export function stateName(code: string): string {
  return code === '96' ? '96 - Outside India' : `${code} - ${STATES[code] ?? 'Unknown'}`;
}

/** A country's name in English, from its two letters; the letters themselves if not known. */
export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Every country a buyer can be billed in (ISO 3166-1, two letters). */
export const COUNTRIES = new Set(
  (
    'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF ' +
    'CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH ' +
    'GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW ' +
    'KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG ' +
    'NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN ' +
    'SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE ' +
    'YT ZA ZM ZW'
  ).split(' '),
);

/** A credit note: a refund of all or part of a sale, against its invoice (GST's section 34). Its
 * buyer, seller and tax treatment are the invoice's; its tax is the refund's share of it. */
export interface CreditNote {
  number: string;
  /** Unix seconds. */
  issued: number;
  test: boolean;
  seller: Invoice['seller'];
  bill: Bill;
  currency: string;
  /** What was refunded, in the currency's smallest unit. */
  total: number;
  tax: Tax;
  /** The invoice it is against. */
  against: { number: string; issued: number };
  payment: string;
  /** Razorpay's refund, when its word named it. */
  refund: string | null;
  /** As its invoice's (3.1). */
  product?: 'mac';
  month?: Month;
}

/** The tax in `amount` of a refund against `inv`: split as the invoice's was, at its rates. Each
 * tax line is its own share, rounded (CGST and SGST stay equal); the taxable value takes the
 * rest. */
export function creditTax(inv: Invoice, amount: number): Tax {
  const rate = inv.tax.lines.reduce((a, l) => a + l.rate, 0);
  const lines = inv.tax.lines.map((l) => ({ ...l, amount: rate > 0 ? Math.round((amount * l.rate) / (100 + rate)) : 0 }));
  return { treatment: inv.tax.treatment, taxable: amount - lines.reduce((a, l) => a + l.amount, 0), lines, placeOfSupply: inv.tax.placeOfSupply };
}

/** The credit note for a refund of `amount` against `inv`: `seq` its number in its series for
 * `issued`'s financial year. The seller is the invoice's; the CIN, phone and website an older
 * invoice lacks come from `seller`, the seller now. */
export function makeCredit(o: { seq: number; issued: number; inv: Invoice; amount: number; refund: string | null; seller?: SellerTax | null }): CreditNote {
  const fy = financialYear(o.issued);
  const was = o.inv.seller;
  return {
    number: invoiceNumber(o.inv.test ? TEST_CREDIT_SERIES : CREDIT_SERIES, fy, o.seq),
    issued: o.issued,
    test: o.inv.test,
    seller: {
      ...was,
      cin: was.cin ?? o.seller?.cin ?? null,
      phone: was.phone ?? o.seller?.phone ?? null,
      website: was.website ?? o.seller?.website ?? null,
    },
    bill: o.inv.bill,
    currency: o.inv.currency,
    total: o.amount,
    tax: creditTax(o.inv, o.amount),
    against: { number: o.inv.number, issued: o.inv.issued },
    payment: o.inv.payment,
    refund: o.refund,
    ...(o.inv.product === 'mac' ? { product: 'mac' as const } : {}),
    ...(o.inv.month ? { month: o.inv.month } : {}),
  };
}
