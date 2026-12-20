<script lang="ts">
  // Windows' own gaming settings (3.0, Gaming tab): Game Mode, hardware-accelerated GPU scheduling
  // (through the service; Windows uses it from the next restart), and the graphics defaults for
  // every game: optimisations for windowed games and variable refresh rate.
  import { onMount } from 'svelte';
  import Card from '../Card.svelte';
  import Outcome from './Outcome.svelte';
  import { windowsGaming } from '../../controls';
  import { change, outcome } from '../../windows-change.svelte';
  import type { Setting, WindowsGaming } from '../../types';

  let st = $state.raw<WindowsGaming | null>(null);
  const o = $state(outcome());

  async function load(): Promise<void> {
    st = await windowsGaming().catch(() => null);
  }
  onMount(() => void load());

  async function set(s: Setting): Promise<void> {
    await change(o, s);
    await load();
  }
</script>

<Card title="Windows gaming settings" id="game-windows" subtitle={st ? (st.gameMode ? 'Game Mode on' : 'Game Mode off') : null}>
  {#if !st}
    <p class="muted">Loading…</p>
  {:else}
    {@const s = st}
    <div class="rows">
      <label class="row" for="win-game-mode">
        <span>Game Mode<small>Windows puts the game first and holds back updates and notifications while it runs.</small></span>
        <input id="win-game-mode" type="checkbox" class="switch" role="switch" checked={s.gameMode} disabled={o.busy} onchange={(e) => void set({ kind: 'gameMode', on: e.currentTarget.checked })} />
      </label>
      {#if s.scheduling}
        <label class="row" for="win-hags">
          <span>
            Hardware-accelerated GPU scheduling
            <small>
              The graphics card schedules its own work.
              {#if s.scheduling.on !== s.scheduling.active}<b>Windows uses this from the next restart.</b>{/if}
            </small>
          </span>
          <input id="win-hags" type="checkbox" class="switch" role="switch" checked={s.scheduling.on} disabled={o.busy} onchange={(e) => void set({ kind: 'gpuScheduling', on: e.currentTarget.checked })} />
        </label>
      {/if}
      <label class="row" for="win-windowed">
        <span>Optimisations for windowed games<small>Lower latency for games in a window or borderless, unless a game has its own setting.</small></span>
        <input id="win-windowed" type="checkbox" class="switch" role="switch" checked={s.windowed} disabled={o.busy} onchange={(e) => void set({ kind: 'graphicsDefaults', windowed: e.currentTarget.checked, vrr: s.vrr })} />
      </label>
      <label class="row" for="win-vrr">
        <span>Variable refresh rate<small>For games that do not ask for it themselves, on a display with G-SYNC or FreeSync.</small></span>
        <input id="win-vrr" type="checkbox" class="switch" role="switch" checked={s.vrr} disabled={o.busy} onchange={(e) => void set({ kind: 'graphicsDefaults', windowed: s.windowed, vrr: e.currentTarget.checked })} />
      </label>
    </div>
    <Outcome {o} />
  {/if}
</Card>

<style>
  .rows {
    display: grid;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.6rem 0;
    border-top: 1px solid var(--glass-line, var(--line));
    font-size: 0.86rem;
    cursor: pointer;
  }
  .row:first-child {
    border-top: 0;
  }
  .row > span {
    flex: 1;
    min-width: 0;
  }
  small {
    display: block;
    margin-top: 0.15rem;
    color: var(--muted);
    font-size: 0.76rem;
  }
  small b {
    color: var(--text);
    font-weight: 600;
  }
  .muted {
    color: var(--muted);
    font-size: 0.85rem;
  }
</style>
