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

/** Goes on each minute, so that what is left counts down while Clokrix stays open. */
const minutes = $state({ gone: 0 });
/** The time (Unix seconds), read anew each minute and with each change of the edition: a time kept
 * for a minute would show a plan cancelled just now a day too long. */
function now(): number {
  void minutes.gone;
  return Date.now() / 1000;
}

/** What is left of Pro that ends by itself, the trial or a cancelled monthly plan: days, rounded up,
 * and hours in the last day. Null while nothing ends. */
export function timeLeft(e: Edition | null, at = now()): string | null {
  const end = e?.tier === 'trial' ? e.trialEnds : e?.tier === 'pro' && e.month?.ending ? e.month.renews : null;
  if (end === null) return null;
  const s = Math.max(0, end - at);
  const [n, unit] = s > 86_400 ? [Math.ceil(s / 86_400), 'day'] : [Math.ceil(s / 3600), 'hour'];
  return `${n} ${unit}${n === 1 ? '' : 's'} left`;
}

/** The same for the top bar, on every view. */
export function countdown(e: Edition | null, at = now()): string | null {
  const left = timeLeft(e, at);
  return left && `${e?.tier === 'trial' ? 'Pro trial' : 'Pro'} · ${left}`;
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
  setInterval(() => minutes.gone++, 60_000);
}
