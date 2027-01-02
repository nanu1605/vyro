import { describe, expect, it } from 'vitest';
import { bloatware, canRemove, doing, headline, outcomes, safe, stopBloatware, subline } from './bloat';
import { changesMade, undoChange } from './controls';
import type { Bloat, BloatItem } from './types';

/** Constructed. */
const item = (p: Partial<BloatItem>): BloatItem => ({
  id: 'news',
  name: 'Microsoft News',
  group: 'windows',
  care: 'fine',
  what: 'News.',
  without: 'It goes.',
  running: true,
  processes: 2,
  ramMB: 150,
  services: [],
  atSignIn: 0,
  canStop: true,
  store: true,
  uninstaller: false,
  ...p,
});
const bloat = (items: BloatItem[]): Bloat => ({
  items,
  running: items.filter((i) => i.running).length,
  ramMB: items.reduce((s, i) => s + i.ramMB, 0),
});
const idle = item({ id: 'tips', name: 'Tips', running: false, processes: 0, ramMB: 0, canStop: false });

describe('the Bloatware view’s words', () => {
  it('says how many run, and what they use', () => {
    const b = bloat([item({}), item({ id: 'x' }), idle]);
    expect(headline(b)).toBe('2 bloatware programs are running now');
    expect(subline(b)).toBe('They use 300 MB of memory. 1 more is installed but not running.');
    const one = bloat([item({})]);
    expect(headline(one)).toBe('1 bloatware program is running now');
    expect(subline(one)).toBe('It uses 150 MB of memory. Nothing else on Clokrix’s list is installed.');
  });

  it('says so when none runs, or none is there', () => {
    expect(headline(bloat([idle]))).toBe('No bloatware is running now');
    expect(subline(bloat([idle]))).toBe('1 more is installed but not running.');
    expect(headline(bloat([]))).toBe('No bloatware found on this PC');
  });

  it('says what one does now', () => {
    expect(doing(item({}))).toBe('2 processes, 150 MB');
    expect(doing(idle)).toBe('not running');
    const service = item({ processes: 0, ramMB: 0, services: [{ name: 'DiagTrack', start: 'automatic', running: true }] });
    expect(doing(service)).toBe('1 service running · starts with Windows');
    expect(doing(item({ atSignIn: 1, processes: 1, ramMB: 60 }))).toBe('1 process, 60 MB · starts with Windows');
  });

  it('chooses only what runs and is not missed', () => {
    const b = bloat([item({}), item({ id: 'phone-link', care: 'check' }), idle]);
    expect(safe(b)).toEqual(['news']);
    expect(canRemove(idle)).toBe(true);
    expect(canRemove(item({ store: false }))).toBe(false);
  });

  it('says how each went', () => {
    const o = outcomes([
      { id: 'a', name: 'A', did: ['no longer starts at sign-in', 'DiagTrack service off', 'closed'], opened: false, errors: [] },
      { id: 'b', name: 'B', did: [], opened: true, errors: [] },
      { id: 'c', name: 'C', did: ['removed'], opened: false, errors: [{ kind: 'failed', detail: 'in use' }] },
      { id: 'd', name: 'D', did: [], opened: false, errors: [] },
    ]);
    expect(o.map((x) => x.text)).toEqual([
      'No longer starts at sign-in, DiagTrack service off and closed.',
      'Its uninstaller is open: finish there.',
      'Removed. Windows refused it: in use.',
      'Nothing to do.',
    ]);
    expect(o.map((x) => x.error)).toEqual([false, false, true, false]);
  });

  it('is one line with one Undo in Changes Clokrix made, for two services (the owner, 2027-01-02)', async () => {
    const telemetry = async () => (await bloatware()).items.find((i) => i.id === 'telemetry');
    const services = (await telemetry())!.services;
    expect(services).toHaveLength(2);
    const before = (await changesMade()).changes.length;
    await stopBloatware(['telemetry']);
    expect(await telemetry()).toBeUndefined();
    const made = await changesMade();
    expect(made.changes).toHaveLength(before + 1);
    expect(made.changes[0]!.what).toBe('Windows telemetry service: off');
    await undoChange(made.changes[0]!.id);
    expect((await telemetry())!.services).toEqual(services);
    expect((await changesMade()).undoable).not.toContain(made.changes[0]!.id);
  });
});
