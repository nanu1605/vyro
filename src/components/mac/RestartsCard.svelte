<script lang="ts">
  // Restarts and updates on a Mac (3.2, Health): each start of the Mac `last` remembers, and
  // whether a shutdown came before it (asked for) or not (unexpected), and the updates Software
  // Update offers, looked for when you ask (it asks Apple, so it takes a while).
  import { onMount } from 'svelte';
  import { bytes, errorWords, MAC_PAGE, macUpdates, openWindowsSettings, restarts } from '../../controls';
  import { fmtDateTime } from '../../format';
  import type { MacUpdate, Restart } from '../../types';

  let list = $state.raw<Restart[] | null>(null);
  let updates = $state.raw<MacUpdate[] | null>(null);
  let looking = $state(false);
  let error = $state('');

  onMount(() => {
    restarts()
      .then((r) => (list = r))
      .catch(() => (list = []));
  });

  async function look(): Promise<void> {
    looking = true;
    error = '';
    try {
      updates = await macUpdates();
    } catch (e) {
      error = errorWords(e);
    } finally {
      looking = false;
    }
  }

  function headline(r: Restart): string {
    if (r.why.kind === 'asked') return r.why.restart ? 'Restarted' : 'Started after a shutdown';
    return 'Started again without shutting down';
  }
  function detail(r: Restart): string {
    if (r.why.kind === 'asked') return '';
    return 'The Mac froze, lost power, or restarted after a problem. If it keeps happening, Console → Crash Reports has what macOS kept.';
  }
</script>

<section class="restarts" aria-labelledby="restarts-title">
  <h2 id="restarts-title">Restarts and updates</h2>

  <h3 class="group-title" id="updates-title">macOS updates</h3>
  <div class="row">
    {#if looking}
      <span class="muted" role="status">Asking Software Update…</span>
    {:else if error}
      <span class="muted" role="status">{error}</span>
    {:else if updates}
      <span class="muted" role="status">{updates.length ? `${updates.length} ${updates.length === 1 ? 'update' : 'updates'} offered` : 'This Mac is up to date.'}</span>
    {:else}
      <span class="muted">Software Update asks Apple, so it takes a little while.</span>
    {/if}
    <span class="actions">
      <button type="button" disabled={looking} onclick={() => void look()}>{updates ? 'Look again' : 'Look for updates'}</button>
      <button type="button" onclick={() => void openWindowsSettings(MAC_PAGE.softwareUpdate)}>Software Update…</button>
    </span>
  </div>
  {#if updates?.length}
    <ul class="list" aria-labelledby="updates-title">
      {#each updates as u (u.title + (u.version ?? ''))}
        <li>
          <b>{u.title}{u.version ? ` ${u.version}` : ''}</b>
          <span>{u.sizeMb != null ? bytes(u.sizeMb * 1e6) : 'Size unknown'}{u.restart ? ' · restarts the Mac' : ''}{u.recommended ? ' · recommended' : ''}</span>
        </li>
      {/each}
    </ul>
  {/if}

  <h3 class="group-title" id="why-title">When the Mac started</h3>
  {#if !list}
    <p class="muted">Reading what macOS kept…</p>
  {:else if list.length === 0}
    <p class="muted">macOS kept no starts of the Mac.</p>
  {:else}
    <ol class="list" aria-labelledby="why-title">
      {#each list as r (r.at)}
        <li class={r.why.kind}>
          <time datetime={new Date(r.at * 1000).toISOString()}>{fmtDateTime(r.at)}</time>
          <b>{headline(r)}</b>
          {#if detail(r)}<span>{detail(r)}</span>{/if}
        </li>
      {/each}
    </ol>
  {/if}
</section>

<style>
  h2 {
    margin: 0 0 0.6rem;
    font-size: 1rem;
  }
  .group-title {
    margin: 1rem 0 0.35rem;
    color: var(--muted);
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .list {
    display: grid;
    gap: 0.45rem;
    margin: 0.4rem 0 0;
    padding: 0;
    list-style: none;
  }
  .list li {
    display: grid;
    gap: 0.1rem;
    padding: 0.5rem 0.7rem;
    border-radius: var(--radius-sm, 8px);
    background: var(--glass-tint, var(--bg-2));
    font-size: 0.86rem;
  }
  .list li.unexpected {
    box-shadow: inset 3px 0 0 var(--warn, #c80);
  }
  .list span,
  time,
  .muted {
    color: var(--muted);
    font-size: 0.8rem;
  }
  .muted {
    margin: 0;
  }
</style>
