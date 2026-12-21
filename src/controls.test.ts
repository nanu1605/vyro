import { describe, expect, it } from 'vitest';
import { bytes, errorWords, MINUTE_CHOICES, minutesWords, settingsPageOf } from './controls';

describe('Windows settings words', () => {
  it('says sizes and times as the pages do', () => {
    expect(bytes(0)).toBe('0 B');
    expect(bytes(1_240_000_000)).toBe('1.2 GB');
    expect(minutesWords(0)).toBe('Never');
    expect(minutesWords(1)).toBe('1 minute');
    expect(minutesWords(45)).toBe('45 minutes');
    expect(minutesWords(60)).toBe('1 hour');
    expect(minutesWords(300)).toBe('5 hours');
    // The times Windows Settings offers, never past the core's limit of 5 hours.
    expect(Math.max(...MINUTE_CHOICES)).toBe(300);
  });

  it('words each refusal, and offers Windows Settings only where it is the way', () => {
    expect(errorWords({ kind: 'refused', detail: 'at most 5 hours' })).toBe('Not changed: at most 5 hours.');
    expect(errorWords({ kind: 'notKept', detail: 'x' })).toBe('Windows did not keep the change.');
    expect(errorWords({ kind: 'notHere', detail: 'HDR on this display' })).toBe('This PC has no HDR on this display.');
    expect(errorWords('only the Clokrix service changes this')).toBe('only the Clokrix service changes this');
    expect(settingsPageOf({ kind: 'onlyInSettings', detail: 'ms-settings:powersleep' })).toBe('ms-settings:powersleep');
    expect(settingsPageOf({ kind: 'failed', detail: 'x' })).toBeNull();
  });

  it("points a Mac's permission refusal at System Settings' Automation page (3.2)", () => {
    const page = 'x-apple.systempreferences:com.apple.preference.security?Privacy_Automation';
    expect(settingsPageOf({ kind: 'notAllowed', detail: page })).toBe(page);
    expect(errorWords({ kind: 'notAllowed', detail: page })).toContain('Privacy & Security → Automation');
  });
});
