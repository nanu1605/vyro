<script lang="ts">
  // Settings → Clokrix Pro (2.5): what this PC is (Pro, the trial and its days, or Free), buying,
  // a key entered by hand, moving Pro here from another PC, freeing this one, and a monthly plan:
  // when it is charged next, cancelling it, and Pro for life in its place.
  import BuyPro from './BuyPro.svelte';
  import Card from './Card.svelte';
  import { cancelPlan, enterKey, releasePro } from '../ipc';
  import { edition, proSays, trialDays } from '../edition.svelte';
  import { fmtDate } from '../format';
  import { computer, isMac } from '../platform';

  const e = $derived(edition.e);
  const days = $derived(trialDays(e));
  const subtitle = $derived(
    !e ? null : e.tier === 'pro' ? 'Pro' : e.tier === 'trial' ? `Trial: ${days} ${days === 1 ? 'day' : 'days'} left` : 'Free',
  );

  let key = $state('');
  let busy = $state(false);
  let error = $state<string | null>(null);
  /** The key is Pro on another PC: offer to move it here. */
  let elsewhere = $state(false);
  let freeing = $state(false);
  /** Cancel the monthly plan, asked first. */
  let cancelling = $state(false);
  /** A monthly plan that goes on. */
  const running = $derived(e?.month != null && !e.month.ending);

  async function run(f: () => Promise<void>): Promise<void> {
    busy = true;
    try {
      await f();
      error = null;
    } catch (x) {
      error = String(x);
    }
    busy = false;
  }
  async function turnOn(moveHere: boolean): Promise<void> {
    await run(async () => {
      edition.e = await enterKey(key, moveHere);
      key = '';
      elsewhere = false;
    });
    if (error && /another (PC|Mac)/.test(error) && !moveHere) elsewhere = true;
  }
  const cancel = () =>
    run(async () => {
      edition.e = await cancelPlan();
      cancelling = false;
    });
  const free = () =>
    run(async () => {
      edition.e = await releasePro();
      freeing = false;
    });
</script>

<Card title="Clokrix Pro" id="pro" {subtitle}>
  {#if !e}
    <p class="note">Finding out…</p>
  {:else if e.tier === 'pro' && !e.key}
    <p>Every part of Clokrix is open in this build.</p>
  {:else}
    {#if e.tier === 'pro'}
      <p>{proSays(e.month)}</p>
      <p>Key: <code>{e.key}</code></p>
    {:else if e.tier === 'trial'}
      <p>
        Every part of Clokrix is open until {e.trialEnds ? fmtDate(e.trialEnds) : 'the trial ends'}. After that Clokrix Free
        keeps the Dashboard; Pro keeps everything.
      </p>
    {:else}
      <p>Clokrix Free: the Dashboard and these settings. Pro opens every view, the phone app, widgets and the overlay.</p>
    {/if}
    {#if e.note}<p class="note" role="status">{e.note}</p>{/if}

    {#if e.tier !== 'pro' || e.month}
      {#if e.month}
        <p>Or pay once, for life{running ? '; your monthly plan is then cancelled' : ''}:</p>
      {/if}
      <BuyPro lifeOnly={e.month !== null} />
      <form
        class="key"
        onsubmit={(ev) => {
          ev.preventDefault();
          void turnOn(false);
        }}
      >
        <label for="pro-key">{e.month ? 'Have a key for life?' : 'Already have a key?'}</label>
        <div class="row">
          <input id="pro-key" bind:value={key} placeholder="CLKX-XXXXX-XXXXX-XXXXX-XXXXX" autocomplete="off" spellcheck="false" />
          <button type="submit" disabled={busy || key.trim().length < 20}>Turn Pro on</button>
        </div>
      </form>
      {#if elsewhere}
        <p class="note">
          Move Pro here if the other {computer} is gone or {isMac ? 'macOS' : 'Windows'} was reinstalled. It can move once every
          30 days, and the other {computer} turns Free.
        </p>
        <div class="actions">
          <button type="button" disabled={busy} onclick={() => void turnOn(true)}>Move Pro here</button>
        </div>
      {/if}
    {/if}
    {#if e.tier !== 'pro'}
      <!-- Nothing to free or cancel. -->
    {:else if cancelling}
      <p>
        Cancel the monthly plan? Nothing more is charged, and Pro stays on until {fmtDate(e.month?.renews)}. The key cannot be
        charged again after that: to come back, start a new plan.
      </p>
      <div class="actions">
        <button type="button" disabled={busy} onclick={() => void cancel()}>Cancel the plan</button>
        <button type="button" disabled={busy} onclick={() => (cancelling = false)}>Keep it</button>
      </div>
    {:else if freeing}
      <p>
        This {computer} turns Free, and the key can then turn Pro on on another {computer}.{running
          ? ' Its monthly plan goes on: cancel it first if you no longer want it.'
          : ''}
      </p>
      <div class="actions">
        <button type="button" disabled={busy} onclick={() => void free()}>Free this {computer}</button>
        <button type="button" disabled={busy} onclick={() => (freeing = false)}>Cancel</button>
      </div>
    {:else}
      <p class="note">Moving to a new {computer}? Free this one first, then enter the key there.</p>
      <div class="actions">
        {#if running}
          <button type="button" disabled={busy} onclick={() => (cancelling = true)}>Cancel the monthly plan…</button>
        {/if}
        <button type="button" disabled={busy} onclick={() => (freeing = true)}>Free this {computer}…</button>
      </div>
    {/if}
    {#if error}<p class="err" role="alert">{error}</p>{/if}
    <p class="note">
      {#if isMac}
        With a key, Clokrix tells its checkout this Mac's name, chip, graphics, and macOS and Clokrix versions, with the key
        and a one-way code for the Mac. Nothing else about it is sent.
      {:else}
        With a key, Clokrix tells its checkout this PC's name, processor, graphics card, and Windows and Clokrix
        versions, with the key and a one-way code for the PC. Nothing else about it is sent.
      {/if}
    </p>
  {/if}
</Card>

<style>
  p {
    margin: 0 0 0.5rem;
    font-size: 0.85rem;
  }
  .note {
    color: var(--muted);
    font-size: 0.8rem;
  }
  code {
    font-size: 0.8rem;
    overflow-wrap: anywhere;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-bottom: 0.6rem;
  }
  button {
    padding: 0.35rem 0.8rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--bg);
    color: var(--text);
    font: inherit;
    font-size: 0.82rem;
    cursor: pointer;
  }
  button:disabled {
    cursor: default;
    opacity: 0.55;
  }
  .key {
    display: grid;
    gap: 0.3rem;
    margin-bottom: 0.6rem;
    font-size: 0.82rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  input {
    flex: 1;
    min-width: 0;
    padding: 0.35rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--bg);
    color: var(--text);
    font: 0.82rem ui-monospace, 'Cascadia Mono', Consolas, monospace;
  }
  .err {
    color: var(--hot);
    font-size: 0.82rem;
  }
</style>
