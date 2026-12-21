// The apps macOS has let Clokrix control (3.2): System Events for the login items, Finder for the
// Trash. macOS asks before the first time, so Clokrix asks for these only on a click; once one has
// answered, its card reads it on opening. That is kept for this version only: a build signed ad
// hoc has a signature of its own, so after an update macOS asks again (docs/signing.md), and then
// too only on a click.
import { version } from '../package.json';

export type Controlled = 'systemEvents' | 'finder';

const key = (app: Controlled): string => `clokrix.mac.${app}Allowed`;

/** Whether `app` answered this version of Clokrix before, so macOS has no question to ask. */
export function answeredBefore(app: Controlled): boolean {
  try {
    return localStorage.getItem(key(app)) === version;
  } catch {
    return false;
  }
}

export function keepAnswered(app: Controlled): void {
  try {
    localStorage.setItem(key(app), version);
  } catch {
    // Nothing is kept here: Clokrix asks again next time.
  }
}
