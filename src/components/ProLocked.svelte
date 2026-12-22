<script lang="ts">
  // What a Free PC shows in place of a Pro view or Settings section (2.5): what it is, and the ways
  // to Pro (BuyPro.svelte). A key bought before goes in at Settings → Clokrix Pro.
  import Lock from '@lucide/svelte/icons/lock';
  import BuyPro from './BuyPro.svelte';
  import { isMac } from '../platform';

  interface Props {
    /** What is locked: a view's name or a section's. */
    title: string;
    /** What it does, in a few words. */
    blurb?: string;
    /** Smaller, inside a Settings section. */
    compact?: boolean;
    /** Opens Settings → Clokrix Pro, where a key goes in. */
    onkey: () => void;
  }
  let { title, blurb, compact = false, onkey }: Props = $props();
</script>

<div class="pro" class:compact>
  {#if !compact}
    <span class="badge" aria-hidden="true"><Lock size={22} /></span>
    <h2>{title} is part of Clokrix Pro</h2>
    {#if blurb}<p class="blurb">{blurb}.</p>{/if}
    <p>
      {#if isMac}
        Clokrix Free keeps the Dashboard. Pro opens every view: Health and alerts, History, Insights and the Benchmark,
        every part of this Mac, desktop widgets and the phone app.
      {:else}
        Clokrix Free keeps the Dashboard. Pro opens every view: Health and alerts, fan control and GPU tuning, History,
        Insights and the Benchmark, every part of this PC, desktop widgets, the game overlay and the phone app.
      {/if}
    </p>
  {:else}
    <p class="lock"><Lock size={15} aria-hidden="true" /> Part of Clokrix Pro.</p>
  {/if}
  <BuyPro />
  <button type="button" onclick={onkey}>Enter a key</button>
</div>

<style>
  .pro {
    display: grid;
    justify-items: center;
    gap: 0.2rem;
    max-width: 34rem;
    margin: 3rem auto;
    padding: 2rem 1.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    text-align: center;
  }
  .pro.compact {
    justify-items: start;
    max-width: none;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
  }
  .badge {
    display: grid;
    width: 3rem;
    height: 3rem;
    margin-bottom: 0.5rem;
    place-items: center;
    border-radius: 50%;
    background: color-mix(in srgb, var(--accent) 18%, transparent);
    color: var(--accent);
  }
  h2 {
    margin: 0 0 0.3rem;
    font-size: 1.15rem;
  }
  p {
    margin: 0 0 0.5rem;
    font-size: 0.86rem;
    line-height: 1.45;
  }
  .blurb {
    color: var(--muted);
  }
  .lock {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-weight: 600;
  }
  button {
    padding: 0.45rem 1rem;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--bg);
    color: var(--text);
    font: inherit;
    font-size: 0.85rem;
    cursor: pointer;
  }
</style>
