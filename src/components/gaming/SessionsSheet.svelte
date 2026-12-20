<script lang="ts">
  // Every game session, in a window (3.0): the Gaming tab itself shows the last few. One game or
  // all, newest, longest or highest FPS first, 25 a page, each with its replay.
  import Dropdown from '../Dropdown.svelte';
  import Sheet from '../glass/Sheet.svelte';
  import SessionTable from './SessionTable.svelte';
  import { lens } from '../../lens-action';
  import { byGame, pageOf, pickSessions, type SessionOrder } from '../../games';
  import type { GameSession } from '../../types';

  interface Props {
    sessions: readonly GameSession[];
    from: { x: number; y: number } | null;
    onreplay: (id: number) => void;
    onclosed: () => void;
  }
  let { sessions, from, onreplay, onclosed }: Props = $props();

  const PAGE = 25;
  let exe = $state<string | null>(null);
  let order = $state<SessionOrder>('newest');
  let page = $state(0);
  const games = $derived(byGame(sessions));
  const shown = $derived(pageOf(pickSessions(sessions, exe, order), page, PAGE));
  const ORDERS: Array<{ id: SessionOrder; label: string }> = [
    { id: 'newest', label: 'Newest' },
    { id: 'longest', label: 'Longest' },
    { id: 'fps', label: 'Highest FPS' },
  ];
</script>

<Sheet title="All game sessions" line="{sessions.length} sessions of {games.length} games" width={64} {from} {onclosed}>
  <div class="inside">
    <div class="tools">
      <label class="pick">
        <span>Game</span>
        <Dropdown
          label="Which game"
          value={exe}
          options={[{ value: null, label: 'Every game' }, ...games.map((g) => ({ value: g.exe as string | null, label: `${g.name} (${g.sessions})` }))]}
          onchange={(v) => {
            exe = v;
            page = 0;
          }}
        />
      </label>
      <div class="segmented" role="group" aria-label="Order" use:lens>
        {#each ORDERS as o (o.id)}
          <button
            type="button"
            aria-pressed={order === o.id}
            onclick={() => {
              order = o.id;
              page = 0;
            }}>{o.label}</button
          >
        {/each}
      </div>
    </div>
    <div class="rows">
      <SessionTable sessions={shown.items} label="Game sessions" {onreplay} />
    </div>
    {#if shown.pages > 1}
      <nav class="pages" aria-label="Pages of sessions">
        <button type="button" disabled={shown.page === 0} onclick={() => (page = shown.page - 1)}>Previous</button>
        <span role="status">Page {shown.page + 1} of {shown.pages}</span>
        <button type="button" disabled={shown.page >= shown.pages - 1} onclick={() => (page = shown.page + 1)}>Next</button>
      </nav>
    {/if}
  </div>
</Sheet>

<style>
  .inside {
    display: grid;
    gap: 0.75rem;
    padding: 1rem 1.25rem 1.25rem;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem 1rem;
  }
  .pick {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.85rem;
  }
  .rows {
    padding: 0.25rem 0.5rem;
    border-radius: 14px;
    background: var(--group-bg);
  }
  .pages {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
    font-size: 0.82rem;
  }
</style>
