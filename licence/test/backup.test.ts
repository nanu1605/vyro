import { describe, expect, it } from 'vitest';
import { backupName, counted, countsOf, FORM, openBackup, pack, reminderMail, TABLE_NAMES, WHAT, type Counts, type Rows } from '../src/backup';

/** 24 December 2026, 11:59:59 pm in India. */
const T = Date.UTC(2026, 11, 24, 18, 29, 59) / 1000;

/** Records of one sale (constructed). */
const rows = (): Rows => ({
  ...(Object.fromEntries(TABLE_NAMES.map((t) => [t, []])) as unknown as Rows),
  orders: [{ id: 'order_1', claim: null, created: T - 100, lic: 'a'.repeat(16), collected: 0, bill: null }],
  licences: [{ lic: 'a'.repeat(16), key: 'CLKX-AAAAA-BBBBB-CCCCC-DDDDD', payment: 'pay_1', issued: T - 90, pc: null, label: 'Zoë “Z” \ud83d\ude00' }],
  invoices: [{ number: 'CLX/26-27/00001', lic: 'a'.repeat(16), doc: '{"number":"CLX/26-27/00001"}', tries: 0 }],
  subs: [
    { id: 'sub_1', lic: 'a'.repeat(16) },
    { id: 'sub_2', lic: null },
  ],
});
const none: Counts = { keys: 0, invoices: 0, credits: 0, plans: 0, complaints: 0, withdrawals: 0 };

describe('a backup file', () => {
  it('opens as it was saved, spaced out or not', async () => {
    const b = await pack(rows(), T, 'clokrix.example.test');
    expect(b).toMatchObject({ what: WHAT, form: FORM, saved: T, site: 'clokrix.example.test' });
    expect(b.sum).toMatch(/^[0-9a-f]{64}$/);
    for (const spaces of [undefined, 1, 4]) expect(await openBackup(JSON.parse(JSON.stringify(b, null, spaces)))).toEqual(b);
  });

  it('is found out when anything in it was changed or lost', async () => {
    const b = await pack(rows(), T, null);
    const changed = structuredClone(b);
    changed.tables.licences[0]!.key = 'CLKX-AAAAA-BBBBB-CCCCC-DDDDE';
    expect(await openBackup(changed)).toEqual({ error: 'damaged' });
    const short = structuredClone(b);
    short.tables.invoices = [];
    expect(await openBackup(short)).toEqual({ error: 'damaged' });
    expect(await openBackup({ ...b, sum: undefined })).toEqual({ error: 'damaged' });
    expect(await openBackup({ ...b, saved: 'today' })).toEqual({ error: 'damaged' });
    // Whole by its sum, but not rows of the ledger's.
    for (const bad of [{ lic: 7 }, { key: 'no name' }, { lic: 'a', doc: { deep: true } }, 'a row', null]) {
      const tables = { ...rows(), licences: [bad] } as unknown as Rows;
      expect(await openBackup(await pack(tables, T, null)), JSON.stringify(bad)).toEqual({ error: 'damaged' });
    }
  });

  it('is told from another file, and from one a later checkout made', async () => {
    for (const other of [null, [], 'text', 42, {}, { what: 'something else' }]) expect(await openBackup(other)).toEqual({ error: 'not-one' });
    const b = await pack(rows(), T, null);
    expect(await openBackup({ ...b, form: FORM + 1 })).toEqual({ error: 'newer' });
    expect(await openBackup(await pack({ ...rows(), later: [] } as unknown as Rows, T, null))).toEqual({ error: 'newer' });
    // One from before a table was added to backups has none of it.
    const { withdrawals: _w, ...before } = rows();
    const old = await openBackup(await pack(before as unknown as Rows, T, null));
    expect('error' in old ? old : old.tables.withdrawals).toEqual([]);
  });

  it('is named by the day in India', () => {
    expect(backupName(T)).toBe('clokrix-backup-2026-12-24.json');
    expect(backupName(T + 1)).toBe('clokrix-backup-2026-12-25.json');
  });

  it('says what it holds: a plan begun and never paid is none', () => {
    expect(countsOf(rows())).toEqual({ ...none, keys: 1, invoices: 1, plans: 1 });
    expect(counted(countsOf(rows()))).toBe('1 key, 1 invoice and 1 monthly plan');
    expect(counted({ ...none, keys: 2, credits: 1 })).toBe('2 keys and 1 credit note');
    expect(counted({ ...none, withdrawals: 3 })).toBe('3 withdrawals');
    expect(counted(none)).toBe('');
  });
});

describe('the reminder', () => {
  const site = 'https://clokrix.example.test';

  it('says when the last backup was, what is new since, and where to save one', () => {
    const m = reminderMail(T - 30 * 86400, { ...none, keys: 3, invoices: 3 }, site, 'Test & Seller', `${site}/mail/clokrix-1.gif`);
    expect(m.subject).toBe('Time to back up your Clokrix sales records');
    expect(m.text).toContain('Your last backup was saved on 24 Nov 2026. New since then: 3 keys and 3 invoices.');
    expect(m.text).toContain(`${site}/dashboard#backup`);
    expect(m.html).toContain(`href="${site}/dashboard#backup"`);
    expect(m.html).toContain('Test &amp; Seller');
    expect(m.html).toContain('clokrix-1.gif');
  });

  it('says so when none was saved yet, and goes without a link when the website has no address', () => {
    const m = reminderMail(null, { ...none, keys: 1 }, null, 'Test Seller');
    expect(m.text).toContain('No backup of your sales records has been saved yet. They hold 1 key.');
    expect(m.text + m.html).not.toContain('/dashboard');
  });
});
