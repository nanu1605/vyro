import { describe, expect, it } from 'vitest';
import {
  bothTimes,
  cleanReference,
  daysEnd,
  guessable,
  isSettled,
  purchaseNamed,
  refundBy,
  standing,
  whatNext,
  withdrawalFrom,
  withdrawalMail,
  type Bought,
  type Withdrawal,
} from '../src/withdraw';

const DAY = 86_400;
/** 24 December 2026, 12:31 am in India: still the 23rd in UTC. */
const T = Date.UTC(2026, 11, 23, 19, 1) / 1000;

const bought = (over: Partial<Bought> = {}): Bought => ({
  lic: '0123456789abcdef',
  product: 'windows',
  payment: 'pay_Constructed0001',
  paid: T - 2 * DAY,
  amount: 10_000,
  currency: 'USD',
  days: 14,
  until: T + 12 * DAY,
  free: false,
  refunded: null,
  known: true,
  billed: 'lena@example.test',
  plan: null,
  ...over,
});
const withdrawal = (over: Partial<Withdrawal> = {}): Withdrawal => ({
  number: 'WDR/26-27/00001',
  at: T,
  name: 'Lena Vogt',
  email: 'lena@example.test',
  purchase: 'CLX/26-27/00007',
  bought: bought(),
  mailed: null,
  tries: 0,
  closed: null,
  closing: null,
  ...over,
});

describe('a withdrawal as the page sends it', () => {
  it('names its purchase by its key, one of Razorpay’s ids or its invoice’s number, however typed', () => {
    expect(purchaseNamed(' clkx abcde-fghjk mnpqr stvwx ')).toBe('CLKX-ABCDE-FGHJK-MNPQR-STVWX');
    expect(purchaseNamed('  pay_QxYz12abCD34ef ')).toBe('pay_QxYz12abCD34ef');
    expect(purchaseNamed('order_AbC123')).toBe('order_AbC123');
    expect(purchaseNamed('sub_AbC123')).toBe('sub_AbC123');
    for (const typed of ['CLX/26-27/00007', 'clx/26-27/00007', ' CLX / 26-27 / 00007 ', 'CLX-26-27-00007', 'CLX-26-27-00007.pdf']) {
      expect(purchaseNamed(typed), typed).toBe('CLX/26-27/00007');
    }
    expect(purchaseNamed('GIV/26-27/00002')).toBe('GIV/26-27/00002');
    // Copied from an email, with characters that are not seen.
    expect(purchaseNamed('\u200bpay_QxYz12abCD34ef\u00a0\ufeff')).toBe('pay_QxYz12abCD34ef');
    for (const typed of ['', 'Clokrix Pro', 'pay_', 'pay_a b', 'CLX/26-27/7', 'CRN/26-27/00001', 'CLKX-ABCDE', 'x'.repeat(200), 42, null]) {
      expect(purchaseNamed(typed), String(typed)).toBeNull();
    }
    // Only an invoice's number can be guessed from another's.
    expect(['CLX/26-27/00007', 'TEST/26-27/00001'].every(guessable)).toBe(true);
    expect(['CLKX-ABCDE-FGHJK-MNPQR-STVWX', 'pay_QxYz12abCD34ef'].some(guessable)).toBe(false);
  });

  it('is cleaned, or says which field to fix', () => {
    const good = { name: '  Lena\tVogt ', purchase: 'clx/26-27/00007', email: ' lena@example.test ' };
    expect(withdrawalFrom(good)).toEqual({ name: 'Lena Vogt', purchase: 'CLX/26-27/00007', email: 'lena@example.test' });
    expect(withdrawalFrom({ ...good, name: 'J. R. O’Neil-Smith' })).toMatchObject({ name: 'J. R. O’Neil-Smith' });
    expect(withdrawalFrom({ ...good, name: ' ' })).toEqual({ error: 'name' });
    // A name goes into an email: none that holds a web or email address.
    for (const name of ['Win at https://example.test', 'www.example.test', 'a@example.test', '<b>Lena</b>']) {
      expect(withdrawalFrom({ ...good, name }), name).toEqual({ error: 'name' });
    }
    expect(withdrawalFrom({ ...good, purchase: 'my last order' })).toEqual({ error: 'purchase' });
    expect(withdrawalFrom({ ...good, email: 'lena' })).toEqual({ error: 'email' });
    // The first of them, in the page's order.
    expect(withdrawalFrom({ name: '', purchase: '', email: '' })).toEqual({ error: 'purchase' });
    expect(withdrawalFrom({ ...good, name: '', email: '' })).toEqual({ error: 'name' });
    expect(cleanReference('WDR/26-27/00001')).toBe('WDR/26-27/00001');
    for (const n of ['WDR/26-27/1', 'GRV/26-27/00001', 'WDR/26-27/00001 ', 7]) expect(cleanReference(n)).toBeNull();
  });
});

describe('how a withdrawal stands', () => {
  it('has its days to the end of the last one, in India, the day of buying not counted', () => {
    const ist = (day: number, h: number, m = 0) => (Date.UTC(2026, 11, day, h, m) - 5.5 * 3_600_000) / 1000;
    // Bought at any time on the 23rd: to midnight after the 26th.
    for (const [h, m] of [[0, 0], [10, 30], [23, 59]] as const) expect(daysEnd(ist(23, h, m), 3, false)).toBe(ist(27, 0));
    expect(daysEnd(ist(24, 0), 3, false)).toBe(ist(28, 0));
    // So never under 3 whole days, nor over 4.
    for (let q = 0; q < 96; q++) {
      const paid = ist(23, 0, q * 15);
      const has = daysEnd(paid, 3, false) - paid;
      expect(has > 3 * DAY && has <= 4 * DAY, `${q * 15} minutes into the day`).toBe(true);
    }
  });

  it('has, in the EU and the UK, no less than the calendar gives wherever the buyer is', () => {
    for (let h = 0; h < 24; h++) {
      const paid = Date.UTC(2026, 11, 23, h, 17) / 1000;
      for (let zone = -12; zone <= 14; zone++) {
        // The end of the last day, on a calendar `zone` hours from UTC.
        const today = Math.floor((paid + zone * 3600) / DAY);
        expect(daysEnd(paid, 14, true), `${h}:17, UTC${zone}`).toBeGreaterThanOrEqual((today + 15) * DAY - zone * 3600);
      }
      expect(daysEnd(paid, 14, true)).toBe(paid + 15 * DAY);
    }
  });

  it('is to refund, late, refunded, of a key given free, or of no purchase known', () => {
    expect(standing(withdrawal())).toBe('refund');
    expect(standing(withdrawal({ bought: bought({ until: T }) }))).toBe('late');
    expect(standing(withdrawal({ bought: bought({ until: T + 1 }) }))).toBe('refund');
    expect(standing(withdrawal({ bought: bought({ refunded: T }) }))).toBe('refunded');
    expect(standing(withdrawal({ bought: bought({ free: true }) }))).toBe('free');
    expect(standing(withdrawal({ bought: null }))).toBe('unknown');
    // Settled once refunded or closed, whatever it was before.
    expect(isSettled(withdrawal())).toBe(false);
    expect(isSettled(withdrawal({ closed: T }))).toBe(true);
    expect(isSettled(withdrawal({ bought: bought({ refunded: T }) }))).toBe(true);
    expect(refundBy(T) - T).toBe(14 * DAY);
  });

  it('says what happens next', () => {
    const said = (w: Withdrawal) => whatNext(w).join(' ');
    expect(said(withdrawal())).toBe(
      'You sent it within the 14 days your purchase has, so we refund the full price you paid, USD 100.00, to the way you paid, through Razorpay, by 7 Jan 2027. ' +
        'The key of that purchase then stops turning Pro on, and the PC goes back to Clokrix Free.',
    );
    // With an email that is not the buyer's, nothing is promised before asking them, and they are
    // not named.
    const other = said(withdrawal({ email: 'someone@example.test', bought: bought({ known: false }) }));
    expect(other).toContain('within the 14 days your purchase has. This is not the email we have for it, so we first make sure that it is yours; then we refund the full price you paid, USD 100.00,');
    expect(other).not.toContain('lena@example.test');
    const month = bought({ product: 'mac', amount: 29_900, currency: 'INR', days: 3, paid: T - DAY, until: T + 2 * DAY, plan: { until: T + 30 * DAY, ending: true } });
    expect(said(withdrawal({ bought: month }))).toContain('INR 299.00');
    expect(said(withdrawal({ bought: month }))).toContain('That is your plan’s first month: the plan ends, and nothing more is charged.');
    expect(said(withdrawal({ bought: month }))).toContain('the Mac goes back to Clokrix Free');
    const late = said(withdrawal({ bought: { ...month, until: T - DAY } }));
    expect(late).toContain('after the 3 days your purchase has for a change of mind. We look at it and write to you at lena@example.test within 2 working days.');
    expect(late).toContain('Your monthly plan is cancelled: nothing more is charged, and Pro stays on until 23 Jan 2027.');
    expect(late).not.toContain('we refund the full price');
    // A plan not cancelled is not said to be.
    expect(said(withdrawal({ bought: { ...month, until: T - DAY, plan: { until: T, ending: false } } }))).not.toContain('is cancelled');
    expect(said(withdrawal({ bought: bought({ refunded: T }) }))).toBe('That purchase was refunded on 24 Dec 2026.');
    expect(said(withdrawal({ bought: bought({ free: true }) }))).toContain('nothing to refund');
    expect(said(withdrawal({ bought: null }))).toContain('We could not find that purchase yet.');
    // A price not known is not made up.
    expect(said(withdrawal({ bought: bought({ amount: null, currency: null }) }))).toContain('we refund the full price you paid, to the way you paid');
  });
});

describe('its confirmation', () => {
  it('repeats what was sent, with the date and time, and what happens next', () => {
    expect(bothTimes(T)).toBe('24 Dec 2026, 12:31 am IST (23 Dec 2026, 19:01 UTC)');
    const m = withdrawalMail(withdrawal(), { name: 'Test Seller', email: 'help@example.test', phone: '+91 00000 00000' });
    expect(m.subject).toBe('Your withdrawal: WDR/26-27/00001');
    expect(m.text).toBe(
      [
        'Hello Lena Vogt,',
        '',
        'We have received your withdrawal from your purchase of Clokrix Pro. This email confirms it: please keep it.',
        '',
        'Your withdrawal, as you sent it:',
        '',
        'Reference: WDR/26-27/00001',
        'Sent: 24 Dec 2026, 12:31 am IST (23 Dec 2026, 19:01 UTC)',
        'Name: Lena Vogt',
        'Purchase: CLX/26-27/00007',
        'Confirmation to: lena@example.test',
        '',
        'You sent it within the 14 days your purchase has, so we refund the full price you paid, USD 100.00, to the way you paid, through Razorpay, by 7 Jan 2027.',
        '',
        'The key of that purchase then stops turning Pro on, and the PC goes back to Clokrix Free.',
        '',
        'Questions: reply to this email.',
        '',
        'Test Seller',
        'Email: help@example.test · Phone: +91 00000 00000',
      ].join('\n'),
    );
    // In HTML, all of it, escaped, under the moving logo when there is one.
    const art = 'https://shop.example.test/mail/clokrix-1.gif';
    const html = withdrawalMail(withdrawal({ name: 'Lena & Co' }), { name: 'Test Seller' }, art).html;
    expect(html).toContain('Hello Lena &amp; Co,');
    expect(html).toContain('Purchase: CLX/26-27/00007<br>');
    expect(html).toContain(`<img src="${art}"`);
    // One of no purchase known greets nobody by name: anyone may have typed it.
    const unknown = withdrawalMail(withdrawal({ bought: null }), { name: 'Test Seller' });
    expect(unknown.text.startsWith('Hello,\n')).toBe(true);
    expect(unknown.text).toContain('Name: Lena Vogt');
    expect(withdrawalMail(withdrawal({ bought: bought({ product: 'mac' }) }), { name: 'Test Seller' }).text).toContain('your purchase of Clokrix Pro for Mac.');
  });
});
