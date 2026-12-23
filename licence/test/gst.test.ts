// The tax invoice's rules, its PDF and its email (gst.ts, pdf.ts, mail.ts), on their own. Every
// buyer, address and number here is constructed; the GSTIN is the owner's (2026-12-11).

import { describe, expect, it } from 'vitest';
import {
  billFrom,
  cleanAddress,
  creditTax,
  makeCredit,
  figure,
  financialYear,
  inWords,
  invoiceNumber,
  makeInvoice,
  normalGstin,
  parseLut,
  taxOf,
  type Bill,
  type SellerTax,
} from '../src/gst';
import { invoiceFile, invoicePdf, winAnsi } from '../src/pdf';
import { creditMail, invoiceMail, mailer } from '../src/mail';

const GSTIN = '23AAHCJ6800H1ZS';
const seller: SellerTax = {
  name: 'Test Seller',
  gstin: GSTIN,
  address: '1 Test Road\nIndore',
  email: 'help@example.test',
  cin: 'U00000MH2000PTC000000',
  phone: '+91 00000 00000',
  website: 'clokrix.example.test',
  lut: null,
};
const india = (state: string): Bill => ({ name: 'A Buyer', email: 'a@example.test', country: 'IN', state });
const abroad: Bill = { name: 'A Buyer', email: 'a@example.test', country: 'US', address: '1 Test Street\nSpringfield' };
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

describe('a GSTIN', () => {
  it('is checked: its state, its PAN, and its check character', () => {
    expect(normalGstin(GSTIN)).toBe(GSTIN);
    expect(normalGstin(' 23aahcj6800h1zs ')).toBe(GSTIN);
    expect(normalGstin('23AAHCJ6800H1ZT')).toBeNull();
    expect(normalGstin(gstin('99AAHCJ6800H1Z'))).toBeNull();
    expect(normalGstin(gstin('27AAHCJ6800H1Z'))).toBe(gstin('27AAHCJ6800H1Z'));
    for (const v of ['', '23AAHCJ6800H1Z', '23AAHCJ6800H1ZSX', 42, null]) expect(normalGstin(v)).toBeNull();
  });
});

describe('the tax, taken out of the price', () => {
  const fy = '2026-27';
  it('in the seller\'s own state: CGST and SGST, 9% each, always equal', () => {
    expect(taxOf(india('23'), 1_000_000, 'INR', seller, fy)).toEqual({
      treatment: 'intra',
      taxable: 847_458,
      lines: [
        { name: 'CGST', rate: 9, amount: 76_271 },
        { name: 'SGST', rate: 9, amount: 76_271 },
      ],
      placeOfSupply: '23',
    });
    // An odd number of cents: the taxable value takes what rounding leaves.
    const usd = taxOf(india('23'), 10_000, 'USD', seller, fy);
    expect(usd.lines.map((l) => l.amount)).toEqual([763, 763]);
    expect(usd.taxable).toBe(8_474);
  });

  it('in another state, or for its business: IGST 18%, where the buyer is', () => {
    expect(taxOf(india('27'), 1_000_000, 'INR', seller, fy)).toEqual({
      treatment: 'inter',
      taxable: 847_458,
      lines: [{ name: 'IGST', rate: 18, amount: 152_542 }],
      placeOfSupply: '27',
    });
    const business = { ...india('23'), gstin: gstin('29AAACB1234C1Z'), business: 'B Ltd' };
    expect(taxOf(business, 1_000_000, 'INR', seller, fy).placeOfSupply).toBe('29');
    // No state on record: where the seller is.
    expect(taxOf({ name: 'A', email: 'a@example.test', country: 'IN' }, 1_000_000, 'INR', seller, fy).treatment).toBe('intra');
  });

  it('abroad, in dollars: an export, with no IGST only under this year\'s Letter of Undertaking', () => {
    expect(taxOf(abroad, 10_000, 'USD', seller, fy)).toEqual({
      treatment: 'export-igst',
      taxable: 8_475,
      lines: [{ name: 'IGST', rate: 18, amount: 1_525 }],
      placeOfSupply: '96',
    });
    const lut = { ...seller, lut: parseLut('2026-27:AD2304260000000') };
    expect(taxOf(abroad, 10_000, 'USD', lut, fy)).toEqual({ treatment: 'export-lut', taxable: 10_000, lines: [{ name: 'IGST', rate: 0, amount: 0 }], placeOfSupply: '96' });
    expect(taxOf(abroad, 10_000, 'USD', lut, '2027-28').treatment).toBe('export-igst');
    // In rupees it is not paid in foreign exchange: not an export.
    expect(taxOf(abroad, 1_000_000, 'INR', lut, fy)).toMatchObject({ treatment: 'abroad', taxable: 847_458, placeOfSupply: '96' });
  });

  it('always adds up to what was paid', () => {
    for (const total of [1, 99, 10_000, 1_000_000, 1_234_567])
      for (const [bill, cur] of [
        [india('23'), 'INR'],
        [india('07'), 'INR'],
        [abroad, 'USD'],
        [abroad, 'INR'],
      ] as const) {
        const t = taxOf(bill, total, cur, seller, fy);
        expect(t.taxable + t.lines.reduce((a, l) => a + l.amount, 0)).toBe(total);
      }
  });

  it('reads a Letter of Undertaking as set, or not at all', () => {
    expect(parseLut(' 2026-27 : ad2304260000000 ')).toEqual({ fy: '2026-27', arn: 'AD2304260000000' });
    for (const v of ['AD2304260000000', '2026:AD2304260000000', '2026-27:', undefined]) expect(parseLut(v)).toBeNull();
  });
});

describe('an invoice\'s number, date and figures', () => {
  it('runs from April to March, in India', () => {
    expect(financialYear(Date.UTC(2027, 2, 31, 18, 29, 59) / 1000)).toBe('2026-27');
    expect(financialYear(Date.UTC(2027, 2, 31, 18, 30, 0) / 1000)).toBe('2027-28');
    expect(financialYear(Date.UTC(2099, 11, 31) / 1000)).toBe('2099-00');
    expect(invoiceNumber('CLX', '2026-27', 1)).toBe('CLX/26-27/00001');
    expect(invoiceNumber('TEST', '2026-27', 99_999).length).toBeLessThanOrEqual(16);
  });

  it('groups rupees as India does, and says amounts in words', () => {
    expect(figure(1_000_000, 'INR')).toBe('10,000.00');
    expect(figure(10_000_000, 'INR')).toBe('1,00,000.00');
    expect(figure(123_456_789, 'INR')).toBe('12,34,567.89');
    expect(figure(123_456_789, 'USD')).toBe('1,234,567.89');
    expect(figure(5, 'USD')).toBe('0.05');
    expect(inWords(1_000_000, 'INR')).toBe('Indian Rupees Ten Thousand Only');
    expect(inWords(152_542, 'INR')).toBe('Indian Rupees One Thousand Five Hundred Twenty Five and Forty Two Paise Only');
    expect(inWords(12_345_678_900, 'INR')).toBe('Indian Rupees Twelve Crore Thirty Four Lakh Fifty Six Thousand Seven Hundred Eighty Nine Only');
    expect(inWords(10_000, 'USD')).toBe('US Dollars One Hundred Only');
    expect(inWords(1_525, 'USD')).toBe('US Dollars Fifteen and Twenty Five Cents Only');
  });
});

describe('the billing details the checkout sends', () => {
  it('in India: the state, in rupees; a business with its GSTIN, name and address', () => {
    expect(billFrom({ name: ' A  Buyer ', email: ' a@example.test ', country: 'in', state: '27' }, 'INR')).toEqual({
      name: 'A Buyer',
      email: 'a@example.test',
      country: 'IN',
      state: '27',
    });
    const g = gstin('29AAACB1234C1Z');
    expect(billFrom({ name: 'A', email: 'a@example.test', country: 'IN', state: '27', gstin: g.toLowerCase(), business: 'B Ltd', address: '1 Road\n\nBengaluru' }, 'INR')).toEqual({
      name: 'A',
      email: 'a@example.test',
      country: 'IN',
      state: '29',
      gstin: g,
      business: 'B Ltd',
      address: '1 Road\nBengaluru',
    });
    const ok = { name: 'A', email: 'a@example.test', country: 'IN', state: '27' };
    expect(billFrom(ok, 'USD')).toEqual({ error: 'currency' });
    expect(billFrom({ ...ok, state: '99' }, 'INR')).toEqual({ error: 'state' });
    expect(billFrom({ ...ok, gstin: '23AAHCJ6800H1ZT' }, 'INR')).toEqual({ error: 'gstin' });
    expect(billFrom({ ...ok, gstin: g }, 'INR')).toEqual({ error: 'business' });
    expect(billFrom({ ...ok, gstin: g, business: 'B' }, 'INR')).toEqual({ error: 'address' });
  });

  it('elsewhere: the address, which an export invoice shows', () => {
    const ok = { name: 'A', email: 'a@example.test', country: 'US', address: '1 Test Street' };
    expect(billFrom(ok, 'USD')).toEqual(ok);
    expect(billFrom(ok, 'INR')).toEqual(ok);
    expect(billFrom({ ...ok, address: ' \n ' }, 'USD')).toEqual({ error: 'address' });
    expect(billFrom({ ...ok, country: 'XX' }, 'USD')).toEqual({ error: 'country' });
    for (const email of ['', 'a@b', 'a b@example.test', 'a@example.test, b@example.test', 'x'.repeat(250) + '@e.test'])
      expect(billFrom({ ...ok, email }, 'USD')).toEqual({ error: 'email' });
    expect(billFrom({ ...ok, name: ' ' }, 'USD')).toEqual({ error: 'name' });
  });

  it('keeps an address\'s lines, at most 6 and 300 characters', () => {
    expect(cleanAddress('a\r\nb\rc\n\u0007d')).toBe('a\nb\nc\nd');
    expect(cleanAddress('1\n2\n3\n4\n5\n6\n7')).toBe('1\n2\n3\n4\n5\n6');
    expect([...cleanAddress('x'.repeat(400))!].length).toBe(300);
  });
});

describe('the invoice as a PDF', () => {
  const inv = makeInvoice({
    seq: 12,
    issued: Date.UTC(2026, 11, 11, 6) / 1000,
    test: false,
    seller,
    bill: { ...abroad, name: 'José (Ōtsuka) 山田 \\' },
    total: 10_000,
    currency: 'USD',
    payment: 'pay_T1',
    order: 'order_T1',
  });
  const pdf = Buffer.from(invoicePdf(inv)).toString('latin1');

  it('is whole: each object where the table says, the table where the end says', () => {
    expect(pdf.startsWith('%PDF-1.4\n')).toBe(true);
    expect(pdf.endsWith('%%EOF\n')).toBe(true);
    const start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(pdf)![1]);
    expect(pdf.slice(start, start + 4)).toBe('xref');
    const offsets = [...pdf.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    expect(offsets.length).toBe(7);
    offsets.forEach((o, i) => expect(pdf.slice(o).startsWith(`${i + 1} 0 obj\n`)).toBe(true));
    const len = Number(/\/Length (\d+) >>\nstream\n/.exec(pdf)![1]);
    const body = pdf.indexOf('stream\n') + 'stream\n'.length;
    expect(pdf.slice(body + len, body + len + 10)).toBe('\nendstream');
  });

  it('says what an export invoice must, in figures and words', () => {
    for (const s of [
      '(TAX INVOICE)',
      '(CLX/26-27/00012)',
      '(11 Dec 2026)',
      '(GSTIN: 23AAHCJ6800H1ZS)',
      '(96 - Outside India)',
      '(998313)',
      '(IGST @ 18%)',
      '(15.25)',
      '(84.75)',
      '(100.00)',
      '(Amount in words: US Dollars One Hundred Only)',
      '(SUPPLY MEANT FOR EXPORT ON PAYMENT OF INTEGRATED TAX)',
      '(Country of destination: United States.)',
      '(CIN: U00000MH2000PTC000000)',
      '(Phone: +91 00000 00000)',
      '(Website: clokrix.example.test)',
    ])
      expect(pdf).toContain(s);
    // Helvetica's own characters only: accents kept where WinAnsi has them, the rest as "?".
    expect(pdf).toContain('(Jos\xe9 \\(Otsuka\\) ?? \\\\)');
    expect(invoiceFile(inv)).toBe('CLX-26-27-00012.pdf');
  });

  it('writes what Helvetica cannot as near as it can', () => {
    expect(winAnsi('₹10 – “ok” € Ōō')).toBe('INR 10 \x96 \x93ok\x94 \x80 Oo');
  });
});

describe('the invoice\'s email', () => {
  it('goes from MAIL_FROM, or billing@ the website, once Resend\'s key is set', () => {
    expect(mailer({ MAIL_FROM: 'A <a@example.test>' })).toBeNull();
    expect(mailer({ MAIL_API_KEY: 'k' })).toBeNull();
    expect(mailer({ MAIL_API_KEY: 'k', SITE: 'https://shop.example.test' })).toEqual({
      api: 'https://api.resend.com',
      key: 'k',
      from: 'Clokrix <billing@shop.example.test>',
      seller: null,
      art: 'https://shop.example.test/mail/clokrix-1.gif',
    });
    const own = mailer({ MAIL_API_KEY: 'k', MAIL_FROM: 'A <a@example.test>', CONTACT_EMAIL: 'help@example.test' });
    expect([own?.seller, own?.art]).toEqual(['help@example.test', null]);
    expect(mailer({ MAIL_API_KEY: 'k', MAIL_FROM: 'A <a@example.test>', SITE: 'not an address' })?.art).toBeNull();
  });

  it('centres the words on a card, under the moving logo from the website', () => {
    const inv = makeInvoice({ seq: 1, issued: 1_797_000_000, test: false, seller, bill: india('23'), total: 1_000_000, currency: 'INR', payment: 'pay_T', order: null });
    const art = 'https://shop.example.test/mail/clokrix-1.gif';
    const m = invoiceMail(inv, 'CLKX-AAAAA-BBBBB-CCCCC-DDDDD', art);
    expect(m.html).toContain(`<img src="${art}" width="320" height="100" alt="Clokrix"`);
    expect(m.html).toContain(`<title>${m.subject}</title>`);
    // The card, and the words in it, centred.
    expect(m.html).toMatch(/<td align="center"[^>]*text-align: center;">/);
    expect(m.html).toContain('max-width: 560px');
    expect(m.html).toContain('CLKX-AAAAA-BBBBB-CCCCC-DDDDD</span>');
    expect(m.html).toContain(`${seller.name}<br>GSTIN ${seller.gstin}`);
    // Without the website's address, no logo; the words the same.
    const bare = invoiceMail(inv, 'CLKX-AAAAA-BBBBB-CCCCC-DDDDD');
    expect(bare.html).not.toContain('<img');
    expect(m.html.replace(/<tr><td align="center" style="padding: 28px 24px 0;"><img [^\n]*\n/, '')).toBe(bare.html);
    expect(creditMail(makeCredit({ seq: 1, issued: 1_797_100_000, inv, amount: 1_000_000, refund: 'rfnd_T', seller }), art).html).toContain(`<img src="${art}"`);
  });

  it('names Clokrix Pro for Mac on its invoice, refund and email (3.1)', () => {
    const inv = makeInvoice({ seq: 3, issued: 1_797_000_000, test: false, seller, bill: india('23'), total: 1_500_000, currency: 'INR', payment: 'pay_M', order: null, product: 'mac' });
    expect(inv.product).toBe('mac');
    // ₹15,000 is ₹12,711.86 and ₹2,288.14 of GST, as docs/pro.md says.
    expect(inv.tax.taxable).toBe(1_271_186);
    expect(inv.tax.lines.reduce((a, l) => a + l.amount, 0)).toBe(228_814);
    expect(Buffer.from(invoicePdf(inv)).toString('latin1')).toContain('(Clokrix Pro for Mac: lifetime licence for one Mac)');
    const m = invoiceMail(inv, 'CLKX-AAAAA-BBBBB-CCCCC-DDDDD');
    expect(m.subject).toBe(`Your Clokrix Pro for Mac invoice ${inv.number}`);
    expect(m.text).toContain('Thank you for buying Clokrix Pro for Mac.');
    expect(m.text).toContain('after reinstalling macOS, or to move Pro to another Mac');
    expect(m.html).toContain('after reinstalling macOS');
    const cn = makeCredit({ seq: 9, issued: 1_797_100_000, inv, amount: 1_500_000, refund: 'rfnd_M', seller });
    expect(cn.product).toBe('mac');
    expect(Buffer.from(invoicePdf(cn)).toString('latin1')).toContain('(Refund: Clokrix Pro for Mac: lifetime licence for one Mac)');
    expect(creditMail(cn).subject).toBe('Your Clokrix Pro for Mac refund: credit note CRN/26-27/00009');
    // Windows' invoices say as they did, with no product written.
    const win = makeInvoice({ seq: 4, issued: 1_797_000_000, test: false, seller, bill: india('23'), total: 1_000_000, currency: 'INR', payment: 'pay_W', order: null });
    expect('product' in win).toBe(false);
    expect(invoiceMail(win, 'CLKX-AAAAA-BBBBB-CCCCC-DDDDD').text).toContain('after reinstalling Windows');
  });

  it('thanks the buyer, names the invoice and gives the key, escaped in HTML', () => {
    const inv = makeInvoice({ seq: 1, issued: 1_797_000_000, test: false, seller, bill: { ...india('23'), name: '<A&B>' }, total: 1_000_000, currency: 'INR', payment: 'pay_T', order: null });
    const m = invoiceMail(inv, 'CLKX-AAAAA-BBBBB-CCCCC-DDDDD');
    expect(m.subject).toBe(`Your Clokrix Pro invoice ${inv.number}`);
    expect(m.text).toContain('for INR 10,000.00 paid on');
    expect(m.text).toContain('Your key: CLKX-AAAAA-BBBBB-CCCCC-DDDDD');
    expect(m.html).toContain('Hello &lt;A&amp;B&gt;,');
    expect(m.html).not.toContain('<A&B>');
    expect(invoiceMail({ ...inv, test: true }, null).text).not.toContain('Your key');
  });
});

describe('a credit note, for a refund', () => {
  const sale = (bill: Bill, total: number, currency: string, test = false) =>
    makeInvoice({ seq: 3, issued: Date.UTC(2026, 11, 1, 6) / 1000, test, seller, bill, total, currency, payment: 'pay_T3', order: 'order_T3' });

  it('takes the tax out as its invoice did, at its rates', () => {
    const intra = sale(india('23'), 1_000_000, 'INR');
    expect(creditTax(intra, 1_000_000)).toEqual(intra.tax);
    expect(creditTax(intra, 400_000)).toEqual({
      treatment: 'intra',
      taxable: 338_984,
      lines: [
        { name: 'CGST', rate: 9, amount: 30_508 },
        { name: 'SGST', rate: 9, amount: 30_508 },
      ],
      placeOfSupply: '23',
    });
    expect(creditTax(sale(india('27'), 1_000_000, 'INR'), 1_000_000).lines).toEqual([{ name: 'IGST', rate: 18, amount: 152_542 }]);
    const lut = makeInvoice({ seq: 1, issued: Date.UTC(2026, 11, 1) / 1000, test: false, seller: { ...seller, lut: parseLut('2026-27:AD2304260000000') }, bill: abroad, total: 10_000, currency: 'USD', payment: 'pay_L', order: null });
    expect(creditTax(lut, 10_000)).toMatchObject({ taxable: 10_000, lines: [{ name: 'IGST', rate: 0, amount: 0 }] });
    for (const amount of [1, 333, 400_000, 999_999]) {
      const t = creditTax(intra, amount);
      expect(t.taxable + t.lines.reduce((a, l) => a + l.amount, 0)).toBe(amount);
    }
  });

  it('is numbered in its own series, names its invoice, and says what was refunded', () => {
    const inv = sale(india('23'), 1_000_000, 'INR');
    const cn = makeCredit({ seq: 2, issued: Date.UTC(2026, 11, 5, 6) / 1000, inv, amount: 400_000, refund: 'rfnd_T1' });
    expect(cn.number).toBe('CRN/26-27/00002');
    expect(makeCredit({ seq: 1, issued: cn.issued, inv: sale(india('23'), 1_000_000, 'INR', true), amount: 1, refund: null }).number).toBe('TCRN/26-27/00001');
    const pdf = Buffer.from(invoicePdf(cn)).toString('latin1');
    for (const s of [
      '(CREDIT NOTE)',
      '(CRN/26-27/00002)',
      '(Against invoice)',
      `(${inv.number})`,
      '(1 Dec 2026)',
      '(5 Dec 2026)',
      '(rfnd_T1)',
      '(ISSUED TO)',
      '(Refund: Clokrix Pro: lifetime licence for one PC)',
      '(CGST @ 9%)',
      '(305.08)',
      '(3,389.84)',
      '(Total credited \\(INR\\))',
      '(4,000.00)',
      '(Amount in words: Indian Rupees Four Thousand Only)',
      '(This is a computer-generated credit note.)',
    ])
      expect(pdf).toContain(s);
    expect(pdf).not.toContain('(TAX INVOICE)');
    expect(invoiceFile(cn)).toBe('CRN-26-27-00002.pdf');
    const m = creditMail(cn);
    expect(m.subject).toBe('Your Clokrix Pro refund: credit note CRN/26-27/00002');
    expect(m.text).toContain(`Your refund of INR 4,000.00, against invoice ${inv.number}, has been made through Razorpay`);
    expect(m.text).not.toContain('CLKX');
  });

  it('names the CIN, phone and website; one issued before them is shown as it was', () => {
    // An invoice issued before the CIN, phone and website were added, as its record has it.
    const { cin, phone, website, ...was } = sale(india('23'), 1_000_000, 'INR').seller;
    expect([cin, phone, website]).toEqual(['U00000MH2000PTC000000', '+91 00000 00000', 'clokrix.example.test']);
    const old = { ...sale(india('23'), 1_000_000, 'INR'), seller: was };
    const oldPdf = Buffer.from(invoicePdf(old)).toString('latin1');
    expect(oldPdf).toContain('(Email: help@example.test)');
    for (const s of ['(CIN:', '(Phone:', '(Website:']) expect(oldPdf).not.toContain(s);
    // Its credit note, made now, takes them from the seller now; without them, it goes without.
    const now = { ...seller, cin: 'U11111MP2026PTC111111', phone: '+91 11111 11111', website: 'clokrix.example.org' };
    const cn = makeCredit({ seq: 4, issued: Date.UTC(2026, 11, 20) / 1000, inv: old, amount: 1_000_000, refund: 'rfnd_T4', seller: now });
    expect(cn.seller).toEqual({ ...was, cin: now.cin, phone: now.phone, website: now.website });
    expect(Buffer.from(invoicePdf(cn)).toString('latin1')).toContain('(CIN: U11111MP2026PTC111111)');
    expect(makeCredit({ seq: 5, issued: cn.issued, inv: old, amount: 1, refund: null }).seller).toEqual({ ...was, cin: null, phone: null, website: null });
    // A newer invoice's own stay on its credit notes.
    const fresh = sale(india('23'), 1_000_000, 'INR');
    expect(makeCredit({ seq: 6, issued: cn.issued, inv: fresh, amount: 1, refund: null, seller: now }).seller).toEqual(fresh.seller);
  });
});

describe('the bill of a key given free of charge (the owner\'s accountant, 2026-12-17)', () => {
  const give = (bill: Bill, seq = 1) =>
    makeInvoice({ seq, issued: Date.UTC(2026, 11, 17, 6) / 1000, test: false, seller, bill, total: 1_000_000, currency: 'USD', payment: 'given:x', order: null, free: true });

  it('is in its own series, priced ₹0 with no tax, whatever it is given for', () => {
    const inv = give(india('27'), 3);
    expect(inv).toMatchObject({ number: 'GIV/26-27/00003', free: true, total: 0, currency: 'INR', export: null, lut: null });
    expect(inv.tax).toEqual({ treatment: 'inter', taxable: 0, lines: [{ name: 'IGST', rate: 18, amount: 0 }], placeOfSupply: '27' });
    expect(give(india('23')).tax.lines).toEqual([
      { name: 'CGST', rate: 9, amount: 0 },
      { name: 'SGST', rate: 9, amount: 0 },
    ]);
    // Abroad too, in rupees: no export, nothing charged.
    expect(give(abroad)).toMatchObject({ total: 0, currency: 'INR', export: null });
  });

  it('says it was given free, in the PDF and the email, and names no payment', () => {
    const inv = give(india('27'));
    const pdf = Buffer.from(invoicePdf(inv)).toString('latin1');
    for (const s of [
      '(BILL: FREE OF CHARGE)',
      '(Bill no.)',
      '(GIV/26-27/00001)',
      '(GIVEN TO)',
      '(998313)',
      '(IGST @ 18%)',
      '(0.00)',
      '(Total \\(INR\\))',
      '(Amount in words: Indian Rupees Zero Only)',
      '(Software licence, given free of charge, delivered online as a key)',
      '(Given free of charge on 17 Dec 2026. Nothing was charged, and nothing is due.)',
      '(This is a computer-generated bill.)',
    ])
      expect(pdf).toContain(s);
    expect(pdf).toContain('CLOKRIX PRO GIVEN FREE OF CHARGE');
    for (const s of ['Razorpay', 'TAX INVOICE', 'Tax in words', 'Paid in full']) expect(pdf).not.toContain(s);
    expect(invoiceFile(inv)).toBe('GIV-26-27-00001.pdf');
    const m = invoiceMail(inv, 'CLKX-AAAAA-BBBBB-CCCCC-DDDDD');
    expect(m.subject).toBe('Your Clokrix Pro key, given free of charge: bill GIV/26-27/00001');
    expect(m.text).toContain('You have been given Clokrix Pro, free of charge: nothing was charged, and nothing is due. Its bill, GIV/26-27/00001, for INR 0.00, is attached.');
    expect(m.text).toContain('Your key: CLKX-AAAAA-BBBBB-CCCCC-DDDDD');
    expect(m.text).toContain('Questions: reply to this email.');
    expect(m.text).not.toContain('refund');
    expect(m.html).not.toContain('refund');
  });
});

describe('an invoice made later, for a sale from before invoices', () => {
  it('is dated when it is made, and says when it was paid', () => {
    const inv = makeInvoice({
      seq: 9,
      issued: Date.UTC(2026, 11, 14, 6) / 1000,
      test: false,
      seller,
      bill: india('27'),
      total: 10_000,
      currency: 'USD',
      payment: 'pay_old',
      order: null,
      paid: Date.UTC(2026, 10, 20, 6) / 1000,
    });
    expect(inv.paid).toBe(Date.UTC(2026, 10, 20, 6) / 1000);
    const pdf = Buffer.from(invoicePdf(inv)).toString('latin1');
    for (const s of ['(Invoice date)', '(14 Dec 2026)', '(Paid on)', '(20 Nov 2026)', '(Paid in full on 20 Nov 2026 through Razorpay. Nothing is due.)'])
      expect(pdf).toContain(s);
    expect(invoiceMail(inv, null).text).toContain('for USD 100.00 paid on 20 Nov 2026');
    // Paid as it was issued: no second date.
    expect(makeInvoice({ ...inv, seq: 1, seller, paid: inv.issued }).paid).toBeUndefined();
  });

  it('offers the refund days of the day it was paid, also when sent again later', () => {
    const mail = (issued: number, paid?: number, month?: { n: number; from: number; to: number }, bill: Bill = india('27')) =>
      invoiceMail(
        makeInvoice({ seq: 1, issued, test: false, seller, bill, total: 19_900, currency: bill.country === 'IN' ? 'INR' : 'USD', payment: 'pay_R', order: null, ...(paid ? { paid } : {}), ...(month ? { month } : {}) }),
        null,
      ).text;
    // 23 December 2026 begins in India, and the second before.
    const day = Date.UTC(2026, 11, 22, 18, 30) / 1000;
    expect(mail(day - 1)).toContain('a refund within 14 days');
    expect(mail(day)).toContain('a refund within 3 days');
    expect(mail(day + 86_400, day - 1)).toContain('a refund within 14 days');
    // 14 still, in the EU and the UK.
    for (const country of ['DE', 'GR', 'GB']) expect(mail(day, undefined, undefined, { ...abroad, country })).toContain('a refund within 14 days');
    for (const country of ['US', 'NO']) expect(mail(day, undefined, undefined, { ...abroad, country })).toContain('a refund within 3 days');
    const month = { from: day, to: day + 30 * 86_400 };
    expect(mail(day, undefined, { n: 1, ...month })).toContain('a refund within 3 days');
    expect(mail(day, undefined, { n: 2, ...month })).not.toContain('refund');
  });

  it('leads to the page that withdraws from the purchase, its invoice filled in', () => {
    const at = Date.UTC(2026, 11, 24, 6) / 1000;
    const mail = (x: Partial<Parameters<typeof makeInvoice>[0]> = {}) =>
      invoiceMail(makeInvoice({ seq: 7, issued: at, test: false, seller: { ...seller, website: 'shop.example.test' }, bill: { ...abroad, country: 'DE' }, total: 10_000, currency: 'USD', payment: 'pay_W', order: null, ...x }), null);
    const link = 'https://shop.example.test/withdraw?p=CLX%2F26-27%2F00007';
    expect(mail().text).toContain(`Changed your mind? Withdraw from contract here, within 14 days: ${link}\n`);
    expect(mail().html).toContain(`<a href="${link}" style="color: #1d4ed8;">Withdraw from contract here</a>, within 14 days.`);
    expect(mail({ bill: india('27'), currency: 'INR' }).text).toContain('Withdraw from contract here, within 3 days');
    const month = { from: at, to: at + 30 * 86_400 };
    expect(mail({ month: { n: 1, ...month } }).text).toContain(link);
    // Not from a plan's later month, nor a key given free, nor without a website to lead to.
    for (const x of [{ month: { n: 2, ...month } }, { free: true, payment: 'given:x' }, { seller: { ...seller, website: undefined } }]) {
      expect(mail(x).text).not.toContain('Withdraw');
      expect(mail(x).html).not.toContain('Withdraw');
    }
  });

  it('takes a buyer in India in what the sale was paid in', () => {
    const b = { name: 'A', email: 'a@example.test', country: 'IN', state: '27' };
    expect(billFrom(b, 'USD')).toEqual({ error: 'currency' });
    expect(billFrom(b, 'USD', true)).toEqual(b);
  });
});
