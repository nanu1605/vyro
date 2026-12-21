<script lang="ts">
  // Game sessions in a table (3.0: the Gaming tab's recent sessions, a game's window and the
  // window with every session): when, how long, the frame rates, what limited them, the hottest
  // the CPU and GPU got, and a replay where one was kept.
  import { fmt, fmtDateTime, fmtDuration, NA } from '../../format';
  import { BOUND_TITLES } from '../../games';
  import { fmtTemp } from '../../prefs.svelte';
  import { scrollable } from '../../scrollable';
  import type { GameSession } from '../../types';

  interface Props {
    sessions: readonly GameSession[];
    /** A column with the game's name (not in a game's own window). */
    showGame?: boolean;
    label: string;
    onreplay: (id: number) => void;
  }
  let { sessions, showGame = true, label, onreplay }: Props = $props();
</script>

<div class="table-wrap" use:scrollable role="region" aria-label={label}>
  <table>
    <thead>
      <tr>
        {#if showGame}<th scope="col">Game</th>{/if}
        <th scope="col">Played</th>
        <th scope="col" class="num">Avg FPS</th>
        <th scope="col" class="num">1% low</th>
        <th scope="col" class="num extra">0.1% low</th>
        <th scope="col" class="extra">Limited by</th>
        <th scope="col" class="num temps">CPU max</th>
        <th scope="col" class="num temps">GPU max</th>
        <th scope="col"><span class="sr-only">Replay</span></th>
      </tr>
    </thead>
    <tbody>
      {#each sessions as s (s.id || s.started + s.app)}
        <tr>
          {#if showGame}<td><b>{s.app}</b><small>{s.runtime ?? ''}</small></td>{/if}
          <td>{fmtDateTime(s.started)}<small>{fmtDuration(s.secs)}</small></td>
          <td class="num">{fmt(s.avgFps)}</td>
          <td class="num">{fmt(s.low1Fps)}</td>
          <td class="num extra">{fmt(s.low01Fps)}</td>
          <td class="extra">{s.bound ? BOUND_TITLES[s.bound] : NA}</td>
          <td class="num temps">{fmtTemp(s.cpuTempMax) ?? NA}</td>
          <td class="num temps">{fmtTemp(s.gpuTempMax) ?? NA}</td>
          <td>
            {#if s.hasTimeline}
              <button type="button" class="replay" data-replay={s.id} aria-label="Replay {s.app}, {fmtDateTime(s.started)}" onclick={() => onreplay(s.id)}
                >Replay</button
              >
            {:else}
              <small>Summary only</small>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .table-wrap {
    position: relative;
    overflow-x: clip;
    container-type: inline-size;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.82rem;
  }
  th,
  td {
    padding: 0.5rem 0.55rem;
    text-align: left;
    vertical-align: top;
  }
  thead th {
    color: var(--muted);
    font-size: 0.72rem;
    font-weight: 500;
  }
  tbody td {
    border-top: 1px solid var(--glass-line, var(--line));
  }
  td small {
    display: block;
    color: var(--muted);
    font-size: 0.72rem;
  }
  .num {
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .replay {
    padding: 0.25rem 0.7rem;
    border: 1px solid var(--glass-line, var(--line));
    border-radius: 999px;
    background: color-mix(in srgb, var(--text) 5%, transparent);
    color: var(--text);
    font-size: 0.78rem;
    white-space: nowrap;
    cursor: pointer;
  }
  .replay:hover {
    border-color: var(--accent-line);
  }
  /* Never wider than the window (2.0.2): as the table narrows, the temperatures step out first,
     then the 0.1 % low and what held the frame rate back. */
  @container (max-width: 56rem) {
    .temps {
      display: none;
    }
  }
  @container (max-width: 42rem) {
    .extra {
      display: none;
    }
  }
  /* The narrowest window: closer cells, a size smaller. */
  @container (max-width: 30rem) {
    table {
      font-size: 0.76rem;
    }
    th,
    td {
      padding-inline: 0.3rem;
    }
  }
</style>
