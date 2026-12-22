<script lang="ts">
  // The two ways to pay for Pro (2.5; the monthly plan is the owner's, 2026-12-22): month by month
  // until cancelled, or once for life. Each opens the checkout in the browser with that choice made;
  // once paid, Pro turns on by itself. Shown on a Pro view of a Free PC, in Settings → Clokrix Pro
  // and when the trial ends.
  import { buyPro } from '../ipc';
  import { edition } from '../edition.svelte';
  import { computer } from '../platform';
  import type { Plan } from '../types';

  interface Props {
    /** Only the lifetime key: a monthly plan runs already. */
    lifeOnly?: boolean;
    /** Runs before the checkout opens, as a dialog closing. */
    before?: () => Promise<void>;
  }
  let { lifeOnly = false, before }: Props = $props();

  const e = $derived(edition.e);
  /** The checkout offers the plan, and none runs here. */
  const monthly = $derived(lifeOnly ? null : (e?.priceMonthly ?? null));
  let error = $state<string | null>(null);

  async function buy(plan: Plan): Promise<void> {
    try {
      await before?.();
      edition.e = await buyPro(plan);
      error = null;
    } catch (x) {
      error = String(x);
    }
  }
</script>

{#if e}
  <div class="ways">
    {#if monthly}
      <button type="button" disabled={!e.canBuy} onclick={() => void buy('monthly')}>
        <span class="what">Monthly</span>
        <span class="price"><b>{monthly}</b> a month</span>
        <span class="how">Cancel at any time</span>
      </button>
    {/if}
    <button type="button" disabled={!e.canBuy} onclick={() => void buy('lifetime')}>
      <span class="what">For life</span>
      <span class="price"><b>{e.price}</b> once</span>
      <span class="how">Every update, on one {computer}</span>
    </button>
  </div>
  {#if e.buying}
    <p class="status" role="status">
      Waiting for your payment in the browser; Pro turns on by itself once it is paid. Closed the page? The same button
      opens it again.
    </p>
  {/if}
{/if}
{#if error}<p class="err" role="alert">{error}</p>{/if}

<style>
  .ways {
    display: grid;
    width: 100%;
    grid-template-columns: repeat(auto-fit, minmax(min(11rem, 100%), 1fr));
    gap: 0.6rem;
    margin: 0.4rem 0 0.7rem;
  }
  button {
    display: grid;
    gap: 0.1rem;
    padding: 0.7rem 0.9rem;
    border: 1px solid color-mix(in srgb, var(--accent) 45%, var(--line));
    border-radius: 10px;
    background: color-mix(in srgb, var(--accent) 10%, var(--bg));
    color: var(--text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  button:hover:not(:disabled) {
    background: color-mix(in srgb, var(--accent) 20%, var(--bg));
  }
  button:disabled {
    cursor: default;
    opacity: 0.55;
  }
  .what {
    font-size: 0.82rem;
    font-weight: 600;
  }
  .price {
    font-size: 0.86rem;
  }
  .price b {
    font-size: 1.25rem;
    font-variant-numeric: tabular-nums;
  }
  .how {
    color: var(--muted);
    font-size: 0.78rem;
  }
  .status {
    margin: 0 0 0.5rem;
    color: var(--muted);
    font-size: 0.8rem;
  }
  .err {
    margin: 0 0 0.5rem;
    color: var(--hot);
    font-size: 0.82rem;
  }
</style>
