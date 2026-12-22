<script lang="ts">
  // Bloatware (3.3, Windows; the owner, 2026-12-22: "Clokrix should say how many bloatware's are
  // currently running on Windows … they should be able to select which one they want to remove or
  // stop if it is a service"): how many of the extras Clokrix knows run now, then each with what
  // it is and what goes with it, to choose and stop or remove. Nothing is chosen beforehand.
  import BrushCleaning from '@lucide/svelte/icons/brush-cleaning';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import LoadState from './LoadState.svelte';
  import { bloatware, canRemove, doing, headline, listed, outcomes, removeBloatware, safe, stopBloatware, subline, type BloatDone } from '../bloat';
  import { errorWords } from '../controls';
  import { changes } from '../windows-change.svelte';
  import type { Bloat, BloatItem } from '../types';

  let { active, onchanges }: { active: boolean; onchanges?: () => void } = $props();

  let b = $state.raw<Bloat | null>(null);
  let error = $state<string | null>(null);
  let chosen = $state<string[]>([]);
  let asking = $state<'stop' | 'remove' | null>(null);
  let busy = $state<'stop' | 'remove' | null>(null);
  let done = $state.raw<ReturnType<typeof outcomes>>([]);

  async function load(): Promise<void> {
    try {
      const found = await bloatware();
      b = found;
      error = null;
      chosen = chosen.filter((id) => found.items.some((i) => i.id === id));
    } catch (e) {
      error = errorWords(e);
    }
  }
  // Read when the view shows, and again when its window is come back to: an uninstaller works in
  // a window of its own.
  $effect(() => {
    if (!active) return;
    void load();
    const again = (): void => void (busy || load());
    window.addEventListener('focus', again);
    return () => window.removeEventListener('focus', again);
  });

  const picked = $derived((b?.items ?? []).filter((i) => chosen.includes(i.id)));
  const toStop = $derived(picked.filter((i) => i.canStop));
  const toRemove = $derived(picked.filter(canRemove));
  const groups = $derived([
    { id: 'running', title: 'Running now', items: (b?.items ?? []).filter((i) => i.running) },
    { id: 'idle', title: 'Installed, not running', items: (b?.items ?? []).filter((i) => !i.running) },
  ]);
  const fine = $derived(b ? safe(b) : []);

  function toggle(id: string, on: boolean): void {
    chosen = on ? [...chosen, id] : chosen.filter((c) => c !== id);
    asking = null;
  }
  const names = (list: BloatItem[]): string => listed(list.map((i) => i.name));

  async function run(what: 'stop' | 'remove'): Promise<void> {
    const ids = (what === 'stop' ? toStop : toRemove).map((i) => i.id);
    asking = null;
    busy = what;
    done = [];
    try {
      const d: BloatDone[] = await (what === 'stop' ? stopBloatware(ids) : removeBloatware(ids));
      done = outcomes(d);
      const went = d.filter((x) => !x.errors.length && !x.opened).map((x) => x.id);
      chosen = chosen.filter((id) => !went.includes(id));
      changes.n++;
    } catch (e) {
      done = [{ id: 'all', name: what === 'stop' ? 'Stop' : 'Remove', text: errorWords(e), error: true }];
    } finally {
      busy = null;
      await load();
    }
  }
</script>

{#if !b}
  <LoadState what="this PC's extras" {error} loading={!error} retry={() => void load()} />
{:else}
  {@const found = b}
  <section class="bloat">
    <div class="panel hero" class:clean={!found.running}>
      <span class="big" aria-hidden="true">
        {#if found.running}{found.running}{:else}<CircleCheck size={30} strokeWidth={2} />{/if}
      </span>
      <div class="words">
        <p class="summary">{headline(found)}</p>
        <p class="sub">{subline(found)}</p>
      </div>
      {#if fine.length}
        <button type="button" class="pick" disabled={!!busy} onclick={() => { chosen = [...new Set([...chosen, ...fine])]; asking = null; }}>
          <BrushCleaning size={16} aria-hidden="true" /> Choose the safe ones
        </button>
      {/if}
    </div>

    {#if found.items.length}
      <div class="panel bar">
        <span class="count" role="status">
          {#if busy === 'stop'}Stopping…{:else if busy === 'remove'}Removing…{:else}{chosen.length ? `${chosen.length} chosen` : 'Choose what you don’t want'}{/if}
        </span>
        <button type="button" disabled={!!busy || !toStop.length} onclick={() => (asking = 'stop')}>Stop{toStop.length ? ` ${toStop.length}` : ''}</button>
        <button type="button" class="danger" disabled={!!busy || !toRemove.length} onclick={() => (asking = 'remove')}>Remove{toRemove.length ? ` ${toRemove.length}` : ''}</button>
        {#if asking}
          {@const what = asking}
          <div class="ask" role="group" aria-label={what === 'stop' ? 'Stop the ones chosen' : 'Remove the ones chosen'}>
            {#if what === 'stop'}
              <p><b>Stop {names(toStop)}?</b> Clokrix closes them now and keeps them from starting with Windows. You can turn them on again in System, under Changes Clokrix made.</p>
            {:else}
              <p><b>Remove {names(toRemove)}?</b> Clokrix cannot undo this. To have one again, install it from the Microsoft Store or its maker.</p>
              {#if toRemove.some((i) => i.uninstaller)}
                <p class="fine">{names(toRemove.filter((i) => i.uninstaller))}: its own uninstaller opens, and you finish there.</p>
              {/if}
            {/if}
            <span class="answers">
              <button type="button" class:danger={what === 'remove'} onclick={() => void run(what)}>{what === 'stop' ? 'Stop them' : 'Remove them'}</button>
              <button type="button" onclick={() => (asking = null)}>Cancel</button>
            </span>
          </div>
        {/if}
      </div>
    {/if}

    {#if done.length}
      <div class="panel done">
        <div role="status">
          <ul aria-label="What happened">
            {#each done as d (d.id)}
              <li class:error={d.error}><b>{d.name}</b> {d.text}</li>
            {/each}
          </ul>
        </div>
        {#if onchanges}<button type="button" onclick={onchanges}>See Changes Clokrix made</button>{/if}
      </div>
    {/if}

    {#each groups as g (g.id)}
      {#if g.items.length}
        <h2 class="section" id="bloat-{g.id}">{g.title} <span>{g.items.length}</span></h2>
        <ul class="list" aria-labelledby="bloat-{g.id}">
          {#each g.items as i (i.id)}
            <li class="panel item" class:chosen={chosen.includes(i.id)}>
              <label>
                <input type="checkbox" checked={chosen.includes(i.id)} disabled={!!busy} onchange={(e) => toggle(i.id, e.currentTarget.checked)} />
                <span class="text">
                  <span class="name">{i.name}{#if i.care === 'check'}<em>Often used</em>{/if}</span>
                  <span class="doing">{doing(i)}</span>
                  <span class="what">{i.what}</span>
                  <span class="without"><b>Without it:</b> {i.without}</span>
                </span>
              </label>
            </li>
          {/each}
        </ul>
      {/if}
    {/each}
    <p class="note">Clokrix lists only extras it knows, never your own programs. Windows Security, drivers, the Microsoft Store and Windows Update are never offered.</p>
  </section>
{/if}

<style>
  .bloat {
    display: grid;
    gap: 1rem;
  }
  .hero {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.6rem 1rem;
    --tone: var(--warn);
  }
  .hero.clean {
    --tone: var(--ok);
  }
  .big {
    display: grid;
    place-items: center;
    min-width: 3.4rem;
    height: 3.4rem;
    padding: 0 0.5rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--tone) 16%, transparent);
    color: var(--tone);
    font-family: var(--font-num);
    font-size: 1.6rem;
    font-weight: 700;
  }
  .summary {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 600;
  }
  .sub {
    margin: 0.2rem 0 0;
    color: var(--muted);
    font-size: 0.84rem;
  }
  .pick {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .bar {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem;
    padding: 0.7rem 0.9rem;
  }
  .count {
    flex: 1;
    min-width: 5rem;
    font-size: 0.86rem;
  }
  .ask {
    flex-basis: 100%;
    padding-top: 0.6rem;
    border-top: 1px solid var(--glass-line, var(--line));
    font-size: 0.86rem;
  }
  .ask p {
    margin: 0 0 0.5rem;
    overflow-wrap: anywhere;
  }
  .answers {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .danger:not(:disabled) {
    border-color: color-mix(in srgb, var(--hot) 55%, transparent);
  }
  .fine,
  .note {
    margin: 0;
    color: var(--muted);
    font-size: 0.8rem;
  }
  .done {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem 1rem;
    padding: 0.8rem 0.9rem;
    font-size: 0.84rem;
  }
  .done > div {
    flex: 1;
    min-width: 12rem;
  }
  .done ul {
    display: grid;
    gap: 0.35rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .done li {
    overflow-wrap: anywhere;
  }
  .done .error {
    color: var(--warn-text, var(--text));
  }
  .section {
    margin: 0.4rem 0 -0.4rem;
    font-size: 0.95rem;
    font-weight: 600;
  }
  .section span {
    margin-left: 0.3rem;
    color: var(--muted);
    font-weight: 500;
  }
  .list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
    gap: 0.7rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .item {
    padding: 0;
  }
  .item.chosen {
    border-color: var(--accent);
  }
  .item label {
    display: flex;
    gap: 0.75rem;
    height: 100%;
    padding: 0.8rem 0.9rem;
    cursor: pointer;
  }
  .item input {
    flex: none;
    width: 1.1rem;
    height: 1.1rem;
    margin: 0.1rem 0 0;
    accent-color: var(--accent);
  }
  .text {
    display: grid;
    align-content: start;
    gap: 0.25rem;
    min-width: 0;
    font-size: 0.82rem;
  }
  .name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.2rem 0.5rem;
    font-size: 0.92rem;
    font-weight: 600;
  }
  em {
    padding: 0.05rem 0.5rem;
    border: 1px solid color-mix(in srgb, var(--warn) 45%, transparent);
    border-radius: 999px;
    color: var(--warn);
    font-size: 0.7rem;
    font-style: normal;
  }
  .doing,
  .without {
    color: var(--muted);
  }
  .doing {
    font-variant-numeric: tabular-nums;
  }
  @media (max-width: 40rem) {
    .hero {
      grid-template-columns: auto minmax(0, 1fr);
    }
    .pick {
      grid-column: 1 / -1;
      justify-content: center;
    }
  }
</style>
