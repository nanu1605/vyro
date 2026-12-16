// A month's GST figures for the accountant (returns.ts), from invoices and credit notes made as
// the checkout makes them. Every buyer, date and amount here is constructed.

import { describe, expect, it } from 'vitest';
import { makeCredit, makeInvoice, type Bill, type Invoice, type SellerTax } from '../src/gst';
import { cleanMonth, gstDate, monthName, monthOf, monthsOf, placeName, plain, returnsCsv, returnsOf } from '../src/returns';

const seller: SellerTax = { name: 'Test Seller', gstin: '23AAHCJ6800H1ZS', address: '1 Test Road\nIndore', lut: null };
/** Unix seconds at `h` o'clock in India on that day. */
const at = (y: number, m: number, d: number, h = 12) => Date.UTC(y, m - 1, d, h) / 1000 - 5.5 * 3600;
const india = (state: string): Bill => ({ name: 'A Buyer', email: 'a@example.test', country: 'IN', state });
/** A GSTIN with its check character made right, from its first 14. */
function gstin(first14: string): string {
  const A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = A.indexOf(first14[i]!) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(v / 36) + (v % 36);
  }
  return first14 + A[(36 - (sum % 36)) % 36];
}
const business: Bill = {
  name: 'A Buyer',
  email: 'b@example.test',
  country: 'IN',
  state: '27',
  gstin: gstin('27AAHCJ6800H1Z'),
  business: '=Example Traders Pvt Ltd',
  address: '2 Test Lane\nMumbai',
};
const us: Bill = { name: 'A Buyer', email: 'c@example.test', country: 'US', address: '1 Test Street\nSpringfield' };

let seq = 0;
const sale = (issued: number, bill: Bill, total: number, currency = 'INR', test = false): Invoice =>
  makeInvoice({ seq: test ? 1 : ++seq, issued, test, seller, bill, total, currency, payment: `pay_${seq}`, order: null });

// November: one sale, refunded in part in December.
const nov = sale(at(2026, 11, 30, 23), india('23'), 1_000_000);
// December, the first at 3 in the morning of the 1st (the 30th of November in UTC).
const intra = sale(at(2026, 12, 1, 3), india('23'), 1_000_000);
const inter = sale(at(2026, 12, 3), india('29'), 1_000_000);
const b2b = sale(at(2026, 12, 5), business, 1_000_000);
const exported = sale(at(2026, 12, 7), us, 10_000, 'USD');
const abroadInr = sale(at(2026, 12, 8), us, 1_000_000);
const large = sale(at(2026, 12, 9), india('07'), 15_000_000);
const test = sale(at(2026, 12, 10), india('23'), 1_000_000, 'INR', true);
const invoices = [nov, intra, inter, b2b, exported, abroadInr, large, test];

let cseq = 0;
const refund = (inv: Invoice, amount: number, issued: number) => makeCredit({ seq: inv.test ? 1 : ++cseq, issued, inv, amount, refund: `rfnd_${cseq}` });
const credits = [
  refund(inter, 500_000, at(2026, 12, 11)),
  refund(b2b, 1_000_000, at(2026, 12, 12)),
  refund(exported, 4_000, at(2026, 12, 13)),
  refund(nov, 200_000, at(2026, 12, 14)),
  refund(test, 1_000_000, at(2026, 12, 15)),
];

describe("a month's GST figures", () => {
  it('go by the month in India, as the documents are dated', () => {
    expect(monthOf(intra.issued)).toBe('2026-12');
    expect(new Date(intra.issued * 1000).toISOString().slice(0, 10)).toBe('2026-11-30');
    expect(gstDate(intra.issued)).toBe('01-Dec-2026');
    expect(monthOf(nov.issued)).toBe('2026-11');
    expect(monthName('2026-12')).toBe('December 2026');
    expect(monthsOf(invoices, credits)).toEqual(['2026-12', '2026-11']);
    expect(cleanMonth('2026-12')).toBe('2026-12');
    for (const v of ['2026-13', '2026-1', '26-12', 202612, null]) expect(cleanMonth(v)).toBeNull();
    expect(placeName('23')).toBe('23-Madhya Pradesh');
    expect(placeName('96')).toBe('96-Other Countries');
  });

  const r = returnsOf('2026-12', invoices, credits);

  it('list B2B, B2C (Large) and export invoices, each in its own currency', () => {
    expect(r.b2b).toEqual([
      expect.objectContaining({ gstin: business.gstin, name: '=Example Traders Pvt Ltd', number: b2b.number, date: '05-Dec-2026', value: 1_000_000, pos: '27-Maharashtra', currency: 'INR', taxable: 847_458, igst: 152_542, cgst: 0, sgst: 0 }),
    ]);
    expect(r.b2cl).toEqual([expect.objectContaining({ number: large.number, pos: '07-Delhi', value: 15_000_000, taxable: 12_711_864, igst: 2_288_136 })]);
    expect(r.exp).toEqual([
      expect.objectContaining({ type: 'WPAY', number: exported.number, date: '07-Dec-2026', value: 10_000, country: 'United States', currency: 'USD', taxable: 8_475, igst: 1_525 }),
    ]);
  });

  it('sum B2C (Others) by place of supply, net of the credit notes issued this month', () => {
    expect(r.b2cs).toEqual([
      // The December sale, less a refund this month of November's: 847,458 - 169,492.
      { type: 'Intra-state', pos: '23-Madhya Pradesh', currency: 'INR', taxable: 677_966, igst: 0, cgst: 61_017, sgst: 61_017 },
      { type: 'Inter-state', pos: '29-Karnataka', currency: 'INR', taxable: 423_729, igst: 76_271, cgst: 0, sgst: 0 },
      // Paid in rupees from abroad: not an export.
      { type: 'Inter-state', pos: '96-Other Countries', currency: 'INR', taxable: 847_458, igst: 152_542, cgst: 0, sgst: 0 },
    ]);
  });

  it('list credit notes to a GSTIN and against exports, naming their invoices', () => {
    expect(r.cdnr).toEqual([
      expect.objectContaining({ gstin: business.gstin, number: credits[1]!.number, date: '12-Dec-2026', against: b2b.number, againstDate: '05-Dec-2026', value: 1_000_000, igst: 152_542 }),
    ]);
    expect(r.cdnur).toEqual([expect.objectContaining({ type: 'EXPWP', number: credits[2]!.number, against: exported.number, value: 4_000, currency: 'USD', taxable: 3_390, igst: 610, pos: '' })]);
  });

  it('give the SAC summary and the documents issued', () => {
    expect(r.hsn).toEqual([
      // Rupee sales to buyers without a GSTIN, less what was refunded to them this month.
      { part: 'B2C', sac: '998313', currency: 'INR', value: 17_300_000, taxable: 14_661_017, igst: 2_516_949, cgst: 61_017, sgst: 61_017 },
      { part: 'B2B', sac: '998313', currency: 'INR', value: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0 },
      { part: 'B2C', sac: '998313', currency: 'USD', value: 6_000, taxable: 5_085, igst: 915, cgst: 0, sgst: 0 },
    ]);
    expect(r.docs).toEqual([
      { kind: 'Invoices for outward supply', from: intra.number, to: large.number, count: 6 },
      { kind: 'Credit notes', from: credits[0]!.number, to: credits[3]!.number, count: 4 },
    ]);
    expect(intra.number).toBe('CLX/26-27/00002');
  });

  it("give GSTR-3B's figures, and leave Test keys' documents out", () => {
    expect(r.outward).toEqual([{ currency: 'INR', taxable: 14_661_017, igst: 2_516_949, cgst: 61_017, sgst: 61_017 }]);
    expect(r.zeroRated).toEqual([{ currency: 'USD', taxable: 5_085, igst: 915, cgst: 0, sgst: 0 }]);
    expect(r.unregistered).toEqual([
      { pos: '07-Delhi', currency: 'INR', taxable: 12_711_864, igst: 2_288_136 },
      { pos: '29-Karnataka', currency: 'INR', taxable: 423_729, igst: 76_271 },
      { pos: '96-Other Countries', currency: 'INR', taxable: 847_458, igst: 152_542 },
    ]);
    expect(r.totals).toEqual([
      { currency: 'INR', invoices: 5, value: 19_000_000, credits: 3, credited: 1_700_000 },
      { currency: 'USD', invoices: 1, value: 10_000, credits: 1, credited: 4_000 },
    ]);
    expect(r.test).toEqual({ invoices: 1, credits: 1 });
    // Every figure adds up: what was invoiced less what was credited, by currency.
    const inr = r.outward[0]!;
    expect(inr.taxable + inr.igst + inr.cgst + inr.sgst).toBe(19_000_000 - 1_700_000);
  });

  it('list keys given free in 13 alone, as their own series, adding to no figure', () => {
    // Two keys given this month, each with its bill (the owner's accountant, 2026-12-17).
    const give = (n: number, bill: Bill, issued: number) =>
      makeInvoice({ seq: n, issued, test: false, seller, bill, total: 0, currency: 'INR', payment: `given:${n}`, order: null, free: true });
    const gifts = [give(1, india('23'), at(2026, 12, 3)), give(2, business, at(2026, 12, 20))];
    expect(gifts.map((g) => g.number)).toEqual(['GIV/26-27/00001', 'GIV/26-27/00002']);
    const withGifts = returnsOf('2026-12', [...invoices, ...gifts], credits);
    expect(withGifts.free).toBe(2);
    expect(r.free).toBe(0);
    expect(withGifts.docs).toEqual([...r.docs.slice(0, 1), { kind: 'Invoices for outward supply', from: 'GIV/26-27/00001', to: 'GIV/26-27/00002', count: 2 }, ...r.docs.slice(1)]);
    const { docs: _a, free: _b, ...figures } = withGifts;
    const { docs: _c, free: _d, ...before } = r;
    expect(figures).toEqual(before);
    const csv = returnsCsv(withGifts, seller);
    expect(csv).toContain('"Invoices for outward supply","GIV/26-27/00001","GIV/26-27/00002",2,0,2');
    expect(csv).toContain('"2 bill(s) for keys given free of charge (series GIV, priced INR 0, no tax): in table 13 only, as their own series, and in no figure."');
    expect(returnsCsv(r, seller)).not.toContain('GIV');
  });

  it('make one CSV, each table under its heading, figures as plain numbers', () => {
    const csv = returnsCsv(r, seller);
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('"GST for December 2026: Test Seller, GSTIN 23AAHCJ6800H1ZS"');
    expect(csv).toContain('"Left out: 1 invoice(s) and 1 credit note(s)');
    for (const h of ['GSTR-1, 4A: B2B invoices', 'GSTR-1, 6A: Exports', 'GSTR-1, 7: B2C (Others)', 'GSTR-1, 9B: Credit notes to registered', 'GSTR-1, 12: HSN/SAC', 'GSTR-1, 13: Documents', 'GSTR-3B, 3.1(a)', 'GSTR-3B, 3.1(b)', 'GSTR-3B, 3.2']) {
      expect(csv).toContain(`"${h}`);
    }
    // A buyer's name a spreadsheet would run as a formula is kept as text.
    expect(csv).toContain(`"${business.gstin}","'=Example Traders Pvt Ltd","${b2b.number}","05-Dec-2026",10000.00,"27-Maharashtra","N","Regular B2B",18,8474.58,1525.42,0.00,0.00,0.00,"INR"`);
    expect(csv).toContain('"WPAY","' + exported.number + '","07-Dec-2026",100.00,"United States",18,84.75,15.25,0.00,"USD"');
    expect(plain(-169_492)).toBe('-1694.92');
    expect(plain(5)).toBe('0.05');
    // A month with nothing says so under each table.
    const empty = returnsCsv(returnsOf('2027-01', invoices, credits), seller);
    expect(empty.split('"None"').length - 1).toBe(12);
  });
});
