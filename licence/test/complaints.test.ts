import { describe, expect, it } from 'vitest';
import { ackBy, ackMail, cleanNumber, cleanText, complaintFrom, istTime, resolveBy, ticketNumber, type Complaint } from '../src/complaints';

/** 16 December 2026, 7:45 pm in India. */
const T = Date.UTC(2026, 11, 16, 14, 15) / 1000;

const complaint = (over: Partial<Complaint> = {}): Complaint => ({
  number: 'GRV/26-27/00001',
  received: T,
  recorded: T + 600,
  name: 'Asha <Verma>',
  email: 'asha@example.test',
  about: 'CLX/26-27/00007',
  text: 'Pro turned off after a week.\n\nThe key says it is <in use>.',
  acked: null,
  ackedBy: null,
  resolved: null,
  resolution: null,
  ...over,
});

describe('a complaint as the dashboard sends it', () => {
  it('is cleaned, its lines kept, and came in now unless said', () => {
    const c = complaintFrom({ name: '  Asha\tVerma ', email: ' asha@example.test ', about: ' CLX/26-27/00007 ', text: '\r\n Line one  \r\n\r\n\r\n\r\nLine two\u0007 \n' }, T);
    expect(c).toEqual({ name: 'Asha Verma', email: 'asha@example.test', about: 'CLX/26-27/00007', text: ' Line one\n\nLine two', received: T });
    expect(complaintFrom({ name: 'A', email: 'a@example.test', text: 'x', received: T - 3600 }, T)).toMatchObject({ received: T - 3600, about: null });
    // A clock a little fast is now; anything else out of range is refused.
    expect(complaintFrom({ name: 'A', email: 'a@example.test', text: 'x', received: T + 30 }, T)).toMatchObject({ received: T });
    for (const received of [T + 3600, T - 367 * 86400, 1.5, '1765894500']) {
      expect(complaintFrom({ name: 'A', email: 'a@example.test', text: 'x', received }, T)).toEqual({ error: 'received' });
    }
  });

  it('says which field to fix', () => {
    expect(complaintFrom({ email: 'a@example.test', text: 'x' }, T)).toEqual({ error: 'name' });
    expect(complaintFrom({ name: 'A', email: 'not an email', text: 'x' }, T)).toEqual({ error: 'email' });
    expect(complaintFrom({ name: 'A', email: 'a@example.test', text: ' \n\t\n ' }, T)).toEqual({ error: 'text' });
  });

  it('keeps at most 5,000 characters and 200 lines, and ticket numbers only as made', () => {
    expect([...cleanText('é'.repeat(6000))!].length).toBe(5000);
    expect(cleanText('x\n'.repeat(300))!.split('\n').length).toBe(200);
    expect(cleanText(42)).toBeNull();
    expect(cleanNumber('GRV/26-27/00001')).toBe('GRV/26-27/00001');
    for (const n of ['GRV/26-27/1', 'CLX/26-27/00001', 'GRV/26-27/00001 ', 7]) expect(cleanNumber(n)).toBeNull();
  });
});

describe('a ticket and when it is due', () => {
  it('is numbered in its financial year, by India\'s date', () => {
    expect(ticketNumber(T, 1)).toBe('GRV/26-27/00001');
    // 31 March 2027, 11:50 pm in India: still 2026-27; ten minutes later, 2027-28.
    const lastOfYear = Date.UTC(2027, 2, 31, 18, 20) / 1000;
    expect(ticketNumber(lastOfYear, 12)).toBe('GRV/26-27/00012');
    expect(ticketNumber(lastOfYear + 600, 1)).toBe('GRV/27-28/00001');
  });

  it('is acknowledged within 48 hours and resolved within a month, by India\'s calendar', () => {
    expect(ackBy(T)).toBe(T + 48 * 3600);
    expect(istTime(resolveBy(T))).toBe('16 Jan 2027, 7:45 pm IST');
    // 31 January: the end of February. 30 November, 11 pm in India (17:30 UTC): 30 December.
    expect(istTime(resolveBy(Date.UTC(2027, 0, 31, 6) / 1000))).toBe('28 Feb 2027, 11:30 am IST');
    expect(istTime(resolveBy(Date.UTC(2026, 10, 30, 17, 30) / 1000))).toBe('30 Dec 2026, 11:00 pm IST');
    // 31 December, 11 pm in India: 31 January.
    expect(istTime(resolveBy(Date.UTC(2026, 11, 31, 17, 30) / 1000))).toBe('31 Jan 2027, 11:00 pm IST');
    expect(istTime(Date.UTC(2026, 11, 16, 18, 35) / 1000)).toBe('17 Dec 2026, 12:05 am IST');
  });
});

describe('the acknowledgement', () => {
  it('gives the ticket number, when it will be resolved, and the complaint as recorded', () => {
    const m = ackMail(complaint(), { name: 'Test Seller', officer: 'A. Tester, Director', email: 'help@example.test', phone: '+91 00000 00000' });
    expect(m.subject).toBe('Your complaint: ticket GRV/26-27/00001');
    expect(m.text).toBe(
      [
        'Hello Asha <Verma>,',
        '',
        'We have received your complaint and recorded it as ticket GRV/26-27/00001. To ask about it, reply to this email with that number.',
        '',
        'We will resolve it within one month of receiving it: by 16 Jan 2027.',
        '',
        'Your complaint, as we recorded it:',
        '',
        'Ticket: GRV/26-27/00001',
        'Received: 16 Dec 2026, 7:45 pm IST',
        'About: CLX/26-27/00007',
        '',
        'Pro turned off after a week.',
        '',
        'The key says it is <in use>.',
        '',
        'Test Seller',
        'Grievance Officer: A. Tester, Director',
        'Email: help@example.test · Phone: +91 00000 00000',
      ].join('\n'),
    );
    // In HTML, everything they wrote is escaped.
    expect(m.html).toContain('Hello Asha &lt;Verma&gt;,');
    expect(m.html).toContain('The key says it is &lt;in use&gt;.');
    expect(m.html).not.toContain('<Verma>');
    expect(m.html).not.toContain('<in use>');
    // Without an officer, a phone or what it is about, those lines are left out.
    const bare = ackMail(complaint({ about: null }), { name: 'Test Seller', email: 'help@example.test' });
    expect(bare.text).not.toContain('About:');
    expect(bare.text).not.toContain('Grievance Officer');
    expect(bare.text.endsWith('Test Seller\nEmail: help@example.test')).toBe(true);
    // Centred, under the moving logo when there is one; what they wrote kept to the left.
    const art = 'https://shop.example.test/mail/clokrix-1.gif';
    const logo = ackMail(complaint(), { name: 'Test Seller' }, art).html;
    expect(logo).toContain(`<img src="${art}"`);
    expect(logo).toMatch(/<td align="center"[^>]*text-align: center;">/);
    expect(logo).toContain('background: #f6f7fb; text-align: left;');
    expect(bare.html).not.toContain('<img');
  });
});
