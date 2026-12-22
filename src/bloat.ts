// The Bloatware view (3.3; the owner, 2026-12-22: "Clokrix should say how many bloatware's are
// currently running on Windows, and if user want to clean those bloatware's, they should be able
// to select which one they want to remove or stop if it is a service"): what the app finds of
// Clokrix's own list (`clokrix_core::bloat`), and the page's words for it. Windows only.

import { call, errorWords } from './controls';
import { fmtMB } from './format';
import type { Bloat, BloatItem, ControlError } from './types';

/** How it went for one of the extras chosen. */
export interface BloatDone {
  id: string;
  name: string;
  /** What was done, in words. */
  did: string[];
  /** Its own uninstaller is open: the rest happens there. */
  opened: boolean;
  errors: ControlError[];
}

export const bloatware = (): Promise<Bloat> => call('bloatware');
export const stopBloatware = (ids: string[]): Promise<BloatDone[]> => call('stop_bloatware', { ids });
export const removeBloatware = (ids: string[]): Promise<BloatDone[]> => call('remove_bloatware', { ids });

const n = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;

/** "7 bloatware programs are running now", or that none is. */
export function headline(b: Bloat): string {
  if (!b.items.length) return 'No bloatware found on this PC';
  if (!b.running) return 'No bloatware is running now';
  return `${b.running} bloatware ${b.running === 1 ? 'program is' : 'programs are'} running now`;
}

export function subline(b: Bloat): string {
  if (!b.items.length) return 'None of the extras Clokrix knows is installed here.';
  const idle = b.items.length - b.running;
  const uses = b.ramMB >= 1 ? `They use ${fmtMB(b.ramMB)} of memory. ` : '';
  const rest = idle ? `${n(idle, 'more is', 'more are')} installed but not running.` : 'Nothing else on Clokrix’s list is installed.';
  return b.running === 1 ? uses.replace('They use', 'It uses') + rest : uses + rest;
}

/** "A, B and C". */
export function listed(names: string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '');
}

/** What one does now: "3 processes, 214 MB · starts with Windows". */
export function doing(i: BloatItem): string {
  const parts: string[] = [];
  if (i.processes) parts.push(`${n(i.processes, 'process', 'processes')}, ${fmtMB(i.ramMB)}`);
  const services = i.services.filter((s) => s.running).length;
  if (services) parts.push(`${n(services, 'service')} running`);
  if (!parts.length) parts.push('not running');
  const starts = i.atSignIn > 0 || i.services.some((s) => s.start === 'automatic' || s.start === 'delayed');
  if (starts) parts.push('starts with Windows');
  return parts.join(' · ');
}

export const canRemove = (i: BloatItem): boolean => i.store || i.uninstaller;

/** The ones "Choose the safe ones" ticks: running, and most people miss nothing. */
export const safe = (b: Bloat): string[] => b.items.filter((i) => i.running && i.care === 'fine').map((i) => i.id);

/** What happened, one line for each. */
export function outcomes(done: BloatDone[]): Array<{ id: string; name: string; text: string; error: boolean }> {
  return done.map((d) => {
    const said = d.did.length ? sentence(d.did) : '';
    const opened = d.opened ? 'Its uninstaller is open: finish there.' : '';
    const errors = d.errors.map((e) => errorWords(e)).join(' ');
    return { id: d.id, name: d.name, text: [said, opened, errors].filter(Boolean).join(' ') || 'Nothing to do.', error: d.errors.length > 0 };
  });
}

function sentence(parts: string[]): string {
  const s = listed(parts);
  return `${s[0]!.toUpperCase()}${s.slice(1)}.`;
}
