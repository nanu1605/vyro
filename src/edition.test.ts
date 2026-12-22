import { describe, expect, it } from 'vitest';
import { countdown, proSays, timeLeft } from './edition.svelte';
import { fmtDate } from './format';
import type { Edition } from './types';

const base: Edition = { tier: 'trial', trialEnds: 1_000_000, key: null, note: null, buying: false, canBuy: true, endedUnseen: false, price: '$100', priceMonthly: '$5.99', month: null };

describe('what is left of Pro', () => {
  const end = 2_000_000;
  const DAY = 86_400;
  const cancelled: Edition = { ...base, tier: 'pro', month: { renews: end, ending: true } };

  it('counts down the days, rounded up, then the hours of the last one', () => {
    for (const e of [cancelled, { ...base, trialEnds: end }]) {
      expect(timeLeft(e, end - 30 * DAY)).toBe('30 days left');
      expect(timeLeft(e, end - 30 * DAY + 1)).toBe('30 days left');
      expect(timeLeft(e, end - 29 * DAY)).toBe('29 days left');
      expect(timeLeft(e, end - DAY - 1)).toBe('2 days left');
      expect(timeLeft(e, end - DAY)).toBe('24 hours left');
      expect(timeLeft(e, end - 3601)).toBe('2 hours left');
      expect(timeLeft(e, end - 60)).toBe('1 hour left');
      expect(timeLeft(e, end + 60)).toBe('0 hours left');
    }
  });

  it('says in the top bar whether it is the trial', () => {
    expect(countdown({ ...base, trialEnds: end }, end - 5 * DAY)).toBe('Pro trial · 5 days left');
    expect(countdown(cancelled, end - 5 * DAY)).toBe('Pro · 5 days left');
  });

  it('says nothing while nothing ends: Pro for life, a plan that goes on, Free', () => {
    const none: Array<Edition | null> = [
      null,
      { ...base, tier: 'pro' },
      { ...base, tier: 'pro', month: { renews: end, ending: false } },
      { ...base, tier: 'free' },
      { ...base, tier: 'free', month: { renews: end, ending: true } },
      { ...base, trialEnds: null },
    ];
    for (const e of none) {
      expect(timeLeft(e, 0)).toBeNull();
      expect(countdown(e, 0)).toBeNull();
    }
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
