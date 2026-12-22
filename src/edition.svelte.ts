// Clokrix Free and Pro in the page (2.5): what this PC is, kept current. Until it is known, as
// Pro, so nothing flickers shut at start.

import { getEdition, onEdition } from './ipc';
import { FREE_VIEWS, PRO_SECTIONS, type Tab } from './nav';
import { fmtDate } from './format';
import { computer } from './platform';
import type { Edition, Month } from './types';

export const edition = $state<{ e: Edition | null }>({ e: null });

/** Everything is open: Pro, or the trial. */
export function full(): boolean {
  return edition.e?.tier !== 'free';
}

/** The view shows a Pro screen instead. */
export function locked(t: Tab): boolean {
  return !full() && !FREE_VIEWS.includes(t);
}

/** Settings' section shows a Pro screen instead. */
export function lockedSection(id: string): boolean {
  return !full() && PRO_SECTIONS.includes(id);
}

/** Days left in the trial, rounded up; null outside it. */
export function trialDays(e: Edition | null, now = Date.now() / 1000): number | null {
  if (e?.tier !== 'trial' || e.trialEnds === null) return null;
  return Math.max(0, Math.ceil((e.trialEnds - now) / 86_400));
}

/** What Settings → Clokrix Pro says of a key that turns Pro on: for life, or its month. */
export function proSays(month: Month | null, now = Date.now() / 1000): string {
  if (!month) return `Pro is on for this ${computer}, for life.`;
  const day = fmtDate(month.renews);
  if (month.ending) return `Pro is on for this ${computer} until ${day}, when your monthly plan ends. Nothing more is charged.`;
  if (now >= month.renews) {
    return `Pro is on for this ${computer}. The charge of ${day} has not gone through yet: Razorpay tries again for a few days, and Pro stays on meanwhile.`;
  }
  return `Pro is on for this ${computer}, month by month. It is charged again on ${day}.`;
}

let started = false;
export async function loadEdition(): Promise<void> {
  if (started) return;
  started = true;
  await onEdition((e) => (edition.e = e));
  edition.e = await getEdition().catch(() => null);
}
