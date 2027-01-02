<script lang="ts">
  // "Changes Clokrix made" (3.0, System tab): every Windows setting Clokrix changed (from 3.2 a
  // Mac's too), newest first, with Undo on the latest of each; and what it did that cannot be
  // undone, on record too.
  import Card from '../Card.svelte';
  import Outcome from './Outcome.svelte';
  import { changesMade, OS, undoChange, type ChangeList } from '../../controls';
  import { attempt, changes, outcome } from '../../windows-change.svelte';
  import { fmtDateTime } from '../../format';

  let list = $state.raw<ChangeList | null>(null);
  let all = $state(false);
  const o = $state(outcome());

  $effect(() => {
    void changes.n;
    changesMade()
      .then((l) => (list = l))
      .catch(() => (list = { changes: [], undoable: [] }));
  });

  const shown = $derived(list ? (all ? list.changes : list.changes.slice(0, 8)) : []);

  async function undo(id: number, what: string): Promise<void> {
    await attempt(o, () => undoChange(id), `Undone: ${what}.`);
  }
</script>

<Card title="Changes Clokrix made" id="sys-changes" subtitle={list?.changes.length ? `${list.changes.length}` : 'None yet'}>
  {#if !list || list.changes.length === 0}
    <p class="muted">{OS} settings you change from Clokrix are listed here, each with an Undo.</p>
  {:else}
    <ol class="changes">
      {#each shown as c (c.id)}
        <li class:undone={c.undone != null}>
          <span class="what">
            {c.what}
            <small>
              {[
                fmtDateTime(c.at),
                c.admin && 'as administrator',
                c.undone != null ? 'undone' : !c.undo && !c.also.some((p) => p.undo) && 'cannot be undone',
              ].filter(Boolean).join(' · ')}
            </small>
          </span>
          {#if list.undoable.includes(c.id)}
            <button type="button" disabled={o.busy} onclick={() => void undo(c.id, c.what)} aria-label="Undo: {c.what}">Undo</button>
          {/if}
        </li>
      {/each}
    </ol>
    {#if list.changes.length > 8}
      <button type="button" class="more" onclick={() => (all = !all)}>{all ? 'Show fewer' : `Show all ${list.changes.length}`}</button>
    {/if}
  {/if}
  <Outcome {o} />
</Card>

<style>
  .changes {
    display: grid;
    gap: 0;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .changes li {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.55rem 0;
    border-top: 1px solid var(--glass-line, var(--line));
    font-size: 0.84rem;
  }
  .changes li:first-child {
    border-top: 0;
  }
  .what {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .what small {
    display: block;
    color: var(--muted);
    font-size: 0.74rem;
  }
  .undone .what {
    color: var(--muted);
  }
  .more {
    margin-top: 0.5rem;
  }
  .muted {
    color: var(--muted);
    font-size: 0.85rem;
  }
</style>
