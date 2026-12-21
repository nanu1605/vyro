import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { version } from '../package.json';
import { answeredBefore, keepAnswered } from './mac-permission';

describe("macOS's permission to control another app (3.2)", () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is asked for on a click until that app has answered', () => {
    expect(answeredBefore('systemEvents')).toBe(false);
    keepAnswered('systemEvents');
    expect(answeredBefore('systemEvents')).toBe(true);
    expect(answeredBefore('finder')).toBe(false);
  });

  it('is asked for on a click again after an update, as macOS asks an ad hoc build again', () => {
    keepAnswered('finder');
    expect([...kept.values()]).toEqual([version]);
    kept.set('clokrix.mac.finderAllowed', '3.1.9');
    expect(answeredBefore('finder')).toBe(false);
  });

  it('asks each time where nothing can be kept', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });
    keepAnswered('finder');
    expect(answeredBefore('finder')).toBe(false);
  });
});
