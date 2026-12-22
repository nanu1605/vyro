import { describe, expect, it } from 'vitest';
import { proSays, trialDays } from './edition.svelte';
import { fmtDate } from './format';
import type { Edition } from './types';

const base: Edition = { tier: 'trial', trialEnds: 1_000_000, key: null, note: null, buying: false, canBuy: true, endedUnseen: false, price: '$100', priceMonthly: '$5.99', month: null };

describe('the Pro trial', () => {
  it('counts the days left, rounded up, only during the trial', () => {
    expect(trialDays(base, 1_000_000 - 7 * 86_400)).toBe(7);
    expect(trialDays(base, 1_000_000 - 86_400 - 1)).toBe(2);
    expect(trialDays(base, 1_000_000 - 60)).toBe(1);
    expect(trialDays(base, 1_000_000 + 60)).toBe(0);
    expect(trialDays({ ...base, tier: 'pro' }, 0)).toBeNull();
    expect(trialDays({ ...base, tier: 'free' }, 0)).toBeNull();
    expect(trialDays({ ...base, trialEnds: null }, 0)).toBeNull();
    expect(trialDays(null)).toBeNull();
  });
});

describe('what a key that turns Pro on says', () => {
  const renews = 1_800_000_000;
  const day = fmtDate(renews);
  it('for life, or until when, with what happens then', () => {
    expect(proSays(null)).toBe('Pro is on for this PC, for life.');
    expect(proSays({ renews, ending: false }, renews - 86_400)).toBe(`Pro is on for this PC, month by month. It is charged again on ${day}.`);
    // The charge failed, or is on its way: Pro stays on for the days Razorpay tries again in.
    expect(proSays({ renews, ending: false }, renews + 86_400)).toContain(`The charge of ${day} has not gone through yet`);
    expect(proSays({ renews, ending: true }, renews - 86_400)).toBe(
      `Pro is on for this PC until ${day}, when your monthly plan ends. Nothing more is charged.`,
    );
  });
});
