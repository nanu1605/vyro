<script lang="ts">
  // Your games (3.0) and, on Windows, every game its stores have installed (3.4): each a card
  // with its cover, its frame rates and time played, its window a click away, and Play, or Tune
  // and play, which tunes it and then starts it through its own store.
  import Play from '@lucide/svelte/icons/play';
  import Zap from '@lucide/svelte/icons/zap';
  import Card from '../Card.svelte';
  import Dropdown from '../Dropdown.svelte';
  import GameCover from './GameCover.svelte';
  import { errorWords } from '../../controls';
  import { fmt, fmtDate, fmtDuration } from '../../format';
  import type { GameRow, GameStats } from '../../games';
  import { findGames, installedGames, playedWords, playGame, STORES, withLibrary, type GameEntry, type ListedGame } from '../../library';
  import { prefs, profiles, savePrefs } from '../../prefs.svelte';
  import type { Profile } from '../../types';
  import { changes } from '../../windows-change.svelte';

  interface Props {
    known: Array<{ row: GameRow; stats: GameStats | null }>;
    playingExe: string | null;
    active: boolean;
    isLow: (row: GameRow) => boolean;
    profileOf: (row: GameRow) => string | null;
    onopen: (row: GameRow, from: { x: number; y: number }) => void;
  }
  let { known, playingExe, active, isLow, profileOf, onopen }: Props = $props();

  /** Shown before "Show all". */
  const FIRST = 12;

  let installed = $state.raw<ListedGame[]>([]);
  let find = $state('');
  let all = $state(false);
  let starting = $state<string | null>(null);
  let said = $state<string | null>(null);
  let failed = $state<string | null>(null);

  function load(): void {
    installedGames()
      .then((g) => (installed = g))
      .catch(() => {});
  }
  // On first show, and after a tuning is made or undone.
  $effect(() => {
    void changes.n;
    if (active) load();
  });

  const entries = $derived(withLibrary(known, installed));
  const found = $derived(findGames(entries, find));
  const shown = $derived(all || find.trim() ? found : found.slice(0, FIRST));

  async function play(e: GameEntry, tune: boolean): Promise<void> {
    starting = e.key;
    said = null;
    failed = null;
    try {
      const p = await playGame(e.game!.id, tune);
      said = playedWords(p);
      if (p.errors.length) failed = p.errors.map((x) => errorWords(x)).join(' ');
      if (p.did.length) changes.n++;
    } catch (x) {
      failed = errorWords(x);
    }
    starting = null;
  }

  const middle = (e: MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  /** A sparkline of a game's recent average FPS, in a 64 × 20 box. */
  function spark(values: number[]): string {
    if (values.length < 2) return '';
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const span = hi - lo || 1;
    return values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * 64).toFixed(1)} ${(18 - ((v - lo) / span) * 16).toFixed(1)}`).join(' ');
  }
  const isPlaying = (e: GameEntry): boolean => e.row !== null && e.row.exe === playingExe?.toLowerCase();
  function label(e: GameEntry): string {
    const played = e.stats ? `${fmtDuration(e.stats.secs)} played, ${e.stats.sessions} sessions` : 'not played yet';
    const low = e.row && isLow(e.row) ? ', under its FPS goal' : '';
    return `${e.name}: ${played}${isPlaying(e) ? ', playing now' : ''}${low}. Its tuning, settings and sessions`;
  }
</script>

{#snippet about(e: GameEntry)}
  <GameCover name={e.name} game={e.game} />
  <span class="words">
    <span class="top">
      <b class="name">{e.name}</b>
      {#if isPlaying(e)}<span class="tag live">Playing</span>{/if}
    </span>
    {#if e.stats}
      <span class="fps">
        <span><b>{fmt(e.stats.avgFps)}</b> FPS</span>
        {#if e.stats.recentFps.length > 1}
          <svg viewBox="0 0 64 20" aria-hidden="true"><path d={spark(e.stats.recentFps)} /></svg>
        {/if}
      </span>
      <span class="meta">{fmtDuration(e.stats.secs)} · {e.stats.sessions} {e.stats.sessions === 1 ? 'session' : 'sessions'} · {fmtDate(e.stats.last)}</span>
    {:else}
      <span class="meta">{e.game ? STORES[e.game.store] : 'Not played yet'}{e.game?.played ? ` · played ${fmtDate(e.game.played)}` : ''}</span>
    {/if}
    {#if e.row}
      {@const profile = profileOf(e.row)}
      {@const low = isLow(e.row)}
      {#if profile || low || e.game?.tuned}
        <span class="tags">
          {#if low}<span class="tag low">Low FPS</span>{/if}
          {#if e.game?.tuned}<span class="tag">Tuned</span>{/if}
          {#if profile}<span class="tag">{profile}</span>{/if}
        </span>
      {/if}
    {/if}
  </span>
{/snippet}

<Card title="Your games" subtitle={entries.length ? `${entries.length} ${entries.length === 1 ? 'game' : 'games'}` : null} id="game-library">
  <div class="library-tools">
    {#if entries.length > FIRST}
      <input type="search" bind:value={find} placeholder="Find a game" aria-label="Find a game" autocomplete="off" spellcheck="false" />
    {:else}
      <span class="status">
        {prefs.games.enabled ? 'Profiles switch for games.' : 'Switching profiles for games is off (Settings → Gaming and overlay).'}
      </span>
    {/if}
    {#if prefs.games.enabled}
      <label class="fallback">
        <span>Games without their own settings</span>
        <Dropdown
          value={prefs.games.defaultProfile ?? null}
          options={[
            ...profiles.list.map((p): { value: Profile | null; label: string } => ({ value: p.id, label: `${p.name} profile` })),
            { value: null, label: 'Leave the profile as it is' },
          ]}
          onchange={(defaultProfile) => void savePrefs({ games: { ...prefs.games, defaultProfile } })}
        />
      </label>
    {/if}
  </div>
  <p class="said" role="status">{said ?? ''}</p>
  {#if failed}<p class="err" role="alert">{failed}</p>{/if}
  {#if entries.length === 0}
    <p class="note">Games you play for at least 30 seconds appear here, each with its time played, its frame rates and its own settings.</p>
  {:else if found.length === 0}
    <p class="note">No game here has “{find.trim()}” in its name.</p>
  {:else}
    <ul class="games">
      {#each shown as e (e.key)}
        <li class="tile" class:ignored={e.row?.rule.ignore}>
          {#if e.row}
            {@const row = e.row}
            <button type="button" class="game" aria-label={label(e)} onclick={(ev) => onopen(row, middle(ev))}>{@render about(e)}</button>
          {:else}
            <div class="game">{@render about(e)}</div>
          {/if}
          {#if e.game && !isPlaying(e)}
            <div class="play">
              {#if e.row && !e.game.tuned && !e.row.rule.ignore}
                <button type="button" class="primary" disabled={starting !== null} onclick={() => void play(e, true)}><Zap size={14} aria-hidden="true" />Tune and play</button>
              {/if}
              <button type="button" disabled={starting !== null} aria-label="Play {e.name}" onclick={() => void play(e, false)}><Play size={14} aria-hidden="true" />Play</button>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    {#if shown.length < found.length || (all && !find.trim() && found.length > FIRST)}
      <div class="more">
        <button type="button" onclick={() => (all = !all)}>{all ? 'Show fewer' : `Show all ${found.length} games`}</button>
      </div>
    {/if}
  {/if}
</Card>

<style>
  .library-tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    margin-bottom: 0.8rem;
    font-size: 0.82rem;
  }
  .library-tools .status,
  .note {
    color: var(--muted);
  }
  .note {
    font-size: 0.82rem;
  }
  input {
    flex: 0 1 16rem;
    min-width: 0;
    padding: 0.4rem 0.75rem;
    border: 1px solid var(--glass-line, var(--line));
    border-radius: 999px;
    background: color-mix(in srgb, var(--text) 4%, transparent);
    color: var(--text);
    font: inherit;
  }
  .fallback {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .said,
  .err {
    margin: 0 0 0.7rem;
    font-size: 0.82rem;
  }
  .said:empty {
    margin: 0;
  }
  .err {
    color: var(--hot);
  }
  .games {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
    gap: 0.65rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .tile {
    display: flex;
    min-width: 0;
    flex-direction: column;
    border: 1px solid var(--glass-line, var(--line));
    border-radius: 16px;
    background:
      linear-gradient(180deg, var(--glass-sheen, transparent) 0, transparent 2.5rem),
      color-mix(in srgb, var(--text) 4%, transparent);
    box-shadow: inset 0 1px 0 var(--glass-rim-low, transparent);
    transition:
      border-color var(--dur-2),
      transform var(--dur-2) var(--ease-out);
  }
  .tile:hover {
    border-color: var(--accent-line);
    transform: translateY(-2px);
  }
  .tile.ignored {
    opacity: 0.7;
  }
  .game {
    display: grid;
    flex: 1;
    grid-template-columns: auto minmax(0, 1fr);
    align-content: start;
    gap: 0.8rem;
    width: 100%;
    padding: 0.85rem 0.95rem;
    border: 0;
    border-radius: 16px;
    background: none;
    color: var(--text);
    font: inherit;
    text-align: left;
  }
  button.game {
    cursor: pointer;
  }
  .words {
    display: grid;
    min-width: 0;
    align-content: start;
    gap: 0.35rem;
  }
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    min-width: 0;
  }
  .name {
    overflow: hidden;
    font-size: 0.95rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .fps {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.8rem;
  }
  .fps b {
    font-family: var(--font-num);
    font-size: 1.5rem;
    font-variant-numeric: tabular-nums;
  }
  .fps svg {
    width: 4.5rem;
    height: 1.3rem;
    overflow: visible;
  }
  .fps path {
    fill: none;
    stroke: var(--accent-gpu-fill);
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .meta {
    color: var(--muted);
    font-size: 0.76rem;
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .tag {
    padding: 0.1rem 0.5rem;
    border: 1px solid var(--glass-line, var(--line));
    border-radius: 999px;
    color: var(--muted);
    font-size: 0.7rem;
    white-space: nowrap;
  }
  .tag.live {
    border-color: color-mix(in srgb, var(--accent-gpu) 55%, transparent);
    color: var(--accent-gpu);
  }
  .tag.low {
    border-color: color-mix(in srgb, var(--warn) 45%, transparent);
    color: var(--warn);
  }
  .play {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    padding: 0 0.95rem 0.85rem;
  }
  .play button,
  .more button {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.35rem 0.75rem;
    border: 1px solid var(--glass-line, var(--line));
    border-radius: 999px;
    background: color-mix(in srgb, var(--text) 5%, transparent);
    color: var(--text);
    font: inherit;
    font-size: 0.8rem;
    cursor: pointer;
  }
  .play .primary {
    border-color: color-mix(in srgb, var(--accent) 60%, var(--line));
    background: color-mix(in srgb, var(--accent) 18%, transparent);
    font-weight: 600;
  }
  .play button:disabled {
    cursor: default;
    opacity: 0.55;
  }
  .more {
    display: flex;
    justify-content: center;
    margin-top: 0.7rem;
  }
</style>
