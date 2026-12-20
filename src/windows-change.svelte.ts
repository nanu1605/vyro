// One way every Windows setting card changes something (3.0): the change goes through the app,
// its result (or why not) shows in the card's own line, and "Changes Clokrix made" hears of it.

import { applySetting, errorWords, settingsPageOf, type Applied } from './controls';
import type { Setting } from './types';

/** Bumped after every change, so "Changes Clokrix made" reads its list again. */
export const changes = $state({ n: 0 });

export interface Outcome {
  /** The card's line: what was done, or why not. */
  note: string;
  error: boolean;
  /** A Windows Settings page to offer, when only it changes this. */
  page: string | null;
  busy: boolean;
}

export function outcome(): Outcome {
  return { note: '', error: false, page: null, busy: false };
}

/** Runs `job`, then tells `o` how it went; `done` is the line for success. */
export async function attempt<T>(o: Outcome, job: () => Promise<T>, done: string | ((v: T) => string)): Promise<T | null> {
  o.busy = true;
  try {
    const v = await job();
    o.note = typeof done === 'string' ? done : done(v);
    o.error = false;
    o.page = null;
    changes.n++;
    return v;
  } catch (e) {
    o.note = errorWords(e);
    o.error = true;
    o.page = settingsPageOf(e);
    return null;
  } finally {
    o.busy = false;
  }
}

/** Changes `setting` and says so; `name` is what the page calls the thing changed. */
export function change(o: Outcome, setting: Setting, name?: string): Promise<Applied | null> {
  return attempt(o, () => applySetting(setting, name), 'Changed. Undo it in System, under Changes Clokrix made.');
}
