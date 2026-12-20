// The accent shown in place of the one picked (3.0): Windows' own accent colour, or the colour
// glowing most in the window behind Clokrix. Each is `null` until known, and the window behind's
// goes back to `null` when nothing behind has a strong colour; the picked accent shows then.

import { getWindowsAccent, onAccentBehind, onWindowsAccent } from './ipc';
import type { AccentFrom } from './themes';

export const liveAccent = $state<{ windows: string | null; behind: string | null }>({ windows: null, behind: null });

/** The colour to show for where the accent comes from, or `null` for the picked one. */
export function liveFor(from: AccentFrom): string | null {
  if (from === 'windows') return liveAccent.windows;
  if (from === 'behind') return liveAccent.behind;
  return null;
}

let started = false;

/** Follows both colours, once. */
export async function followLiveAccent(): Promise<void> {
  if (started) return;
  started = true;
  await onWindowsAccent((c) => (liveAccent.windows = c));
  await onAccentBehind((c) => (liveAccent.behind = c));
  liveAccent.windows = await getWindowsAccent();
}
