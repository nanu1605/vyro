<script lang="ts">
  // Hidden slowdowns (3.3, Gaming tab): what quietly costs every game speed on this PC, each with
  // how to put it right (`slowdowns.ts`). Read when the tab opens, and again when Clokrix's
  // window is come back to.
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import Card from '../Card.svelte';
  import Outcome from '../windows/Outcome.svelte';
  import { displayControls, powerSettings } from '../../controls';
  import { getHardwareId } from '../../ipc';
  import { slowdowns, type Slowdown } from '../../slowdowns';
  import { change, outcome } from '../../windows-change.svelte';

  let { active, onselect }: { active: boolean; onselect?: (view: 'displays') => void } = $props();

  let list = $state.raw<Slowdown[] | null>(null);
  const o = $state(outcome());

  async function load(): Promise<void> {
    const none = (): null => null;
    const [hardware, displays, power] = await Promise.all([getHardwareId().catch(none), displayControls().catch(none), powerSettings().catch(none)]);
    list = slowdowns({ hardware, displays, power });
  }
  $effect(() => {
    if (!active) return;
    void load();
    const again = (): void => void load();
    window.addEventListener('focus', again);
    return () => window.removeEventListener('focus', again);
  });

  async function set(s: Slowdown): Promise<void> {
    if (!s.set) return;
    await change(o, s.set.setting);
    await load();
  }
</script>

<Card title="Hidden slowdowns" id="game-slowdowns" subtitle={list ? (list.length ? `${list.length} found` : 'None found') : null}>
  {#if !list}
    <p class="note">Looking…</p>
  {:else if !list.length}
    <p class="ok"><CircleCheck size={16} aria-hidden="true" /> Memory, displays, graphics driver and power mode are all as fast as they can be.</p>
  {:else}
    <ul>
      {#each list as s (s.id)}
        <li>
          <span class="icon" aria-hidden="true"><TriangleAlert size={16} /></span>
          <div class="text">
            <b>{s.title}</b>
            <p>{s.detail}</p>
            {#if s.fix.length === 1}
              <p class="fix">{s.fix[0]}</p>
            {:else}
              <ol>
                {#each s.fix as step (step)}<li>{step}</li>{/each}
              </ol>
            {/if}
          </div>
          {#if s.set}
            <button type="button" disabled={o.busy} onclick={() => void set(s)}>{s.set.label}</button>
          {:else if s.go && onselect}
            {@const go = s.go}
            <button type="button" onclick={() => onselect(go.view)}>{go.label}</button>
          {:else if s.link}
            <a href={s.link.href} target="_blank" rel="noreferrer">{s.link.label}</a>
          {/if}
        </li>
      {/each}
    </ul>
    <Outcome {o} />
  {/if}
</Card>

<style>
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  ul > li {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 0.4rem 0.75rem;
    padding: 0.7rem 0;
    border-top: 1px solid var(--glass-line, var(--line));
    font-size: 0.86rem;
  }
  ul > li:first-child {
    border-top: 0;
  }
  .icon {
    flex: none;
    margin-top: 0.1rem;
    color: var(--warn);
  }
  .text {
    flex: 1;
    min-width: 12rem;
  }
  p,
  ol {
    margin: 0.2rem 0 0;
    color: var(--muted);
    font-size: 0.8rem;
  }
  .fix,
  ol {
    color: var(--text);
  }
  ol {
    padding-left: 1.2rem;
  }
  a {
    color: var(--accent-text, var(--accent));
    font-size: 0.84rem;
  }
  .ok {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
  }
  .ok :global(svg) {
    flex: none;
    color: var(--ok);
  }
</style>
