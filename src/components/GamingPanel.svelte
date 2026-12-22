<script lang="ts">
  import { tick, untrack } from 'svelte';
  import Zap from '@lucide/svelte/icons/zap';
  import Card from './Card.svelte';
  import CardGrid, { type CardItem } from './CardGrid.svelte';
  import KV from './KV.svelte';
  import Meter from './Meter.svelte';
  import FrameTimeGraph from './FrameTimeGraph.svelte';
  import LoadState from './LoadState.svelte';
  import SessionTable from './gaming/SessionTable.svelte';
  import Dropdown from './Dropdown.svelte';
  import { fmt, fmtDate, fmtDuration, NA } from '../format';
  import { byGame, gameRows, newRule, pollLabel, ruleFor, withRule, type GameRow } from '../games';
  import { getGameSessions, keepProfile } from '../ipc';
  import { lowGames } from '../tuning';
  import { fmtTemp, game as automation, prefs, profiles, savePrefs } from '../prefs.svelte';
  import type { Profile } from '../types';
  import type { BackendStatus, Bound, GameSession, SensorSnapshot } from '../types';

  interface Props {
    snap: SensorSnapshot | null;
    backend: BackendStatus | null;
    active: boolean;
    onsettings?: () => void;
    /** Opens another view (3.3: Displays, for a slow one). */
    onselect?: (view: 'displays') => void;
  }
  let { snap, backend, active, onsettings, onselect }: Props = $props();

  const game = $derived(snap?.game ?? null);
  const live = $derived(game?.state === 'capturing');

  let sessions = $state.raw<GameSession[] | null>(null);
  let error = $state<string | null>(null);
  /** The games under their FPS goal (3.3), by file name. */
  let low = $state.raw<string[]>([]);
  function loadLow(): void {
    lowGames()
      .then((l) => (low = l))
      .catch(() => {});
  }
  function load(): void {
    loadLow();
    getGameSessions()
      .then((s) => {
        sessions = s;
        error = null;
      })
      .catch((e: unknown) => (error = String(e)));
  }
  // On first show, and whenever a capture ends (its session may have been logged).
  const pid = $derived(game?.pid ?? null);
  $effect(() => {
    if (!active) return;
    void pid;
    untrack(load);
  });

  const BOUND: Record<Bound, { title: string; text: string }> = {
    gpu: {
      title: 'Graphics card limited',
      text: 'The GPU is busy for nearly the whole frame. Lower resolution or graphics settings (or enable upscaling) for more FPS.',
    },
    cpu: {
      title: 'Processor limited',
      text: 'The game’s CPU work takes nearly the whole frame and the GPU waits. Settings that load the CPU (view distance, crowds, simulation) matter most.',
    },
    capped: {
      title: 'Capped',
      text: 'Neither side is busy the whole frame: V-Sync, a frame limiter or the display’s refresh rate holds the frame rate.',
    },
  };
  const share = (busy: number | null | undefined, frame: number | null | undefined) =>
    busy != null && frame ? Math.min(100, (busy / frame) * 100) : null;
  /** Exclusive fullscreen: the game owns the display ("Hardware: Legacy Flip" / "…Copy to front
   * buffer"), so desktop windows such as the overlay cannot appear over it. */
  const exclusive = $derived(game?.presentMode?.startsWith('Hardware: Legacy') ?? false);
  const running = $derived(game && snap ? Math.max(0, snap.ts - game.started) : null);
  const boundLabel = (b: Bound | null) => (b ? BOUND[b].title : NA);

  // Automatic game profiles (P13).
  const auto = $derived(automation.state);
  const nameOf = (p: Profile) => profiles.list.find((x) => x.id === p)?.name ?? p;
  const pollOf = (p: Profile) => profiles.list.find((x) => x.id === p)?.pollMs ?? 1000;
  let autoError = $state<string | null>(null);
  async function act(run: () => Promise<void>): Promise<void> {
    try {
      await run();
      autoError = null;
    } catch (e) {
      autoError = String(e);
    }
  }
  // Session replay (P15): opens in place of the tab (its code loads on first use); closing it
  // returns focus to its row, or to the tab's recent sessions.
  let replay = $state<number | null>(null);
  const loadReplay = () => import('./SessionReplay.svelte');
  let list = $state<HTMLElement | null>(null);
  async function closeReplay(): Promise<void> {
    const id = replay;
    replay = null;
    await tick();
    (list?.querySelector<HTMLButtonElement>(`[data-replay="${id}"]`) ?? list?.querySelector<HTMLButtonElement>('button'))?.focus();
  }

  // Your games and their windows (3.0): a card per game, from its sessions and its settings.
  const RECENT = 5;
  const playingExe = $derived(auto?.game ? (game?.app ?? auto.game) : null);
  const stats = $derived(byGame(sessions ?? []));
  const games = $derived.by(() => {
    const rows = gameRows(prefs.games, sessions ?? [], playingExe, 60);
    const of = new Map(stats.map((g) => [g.exe, g]));
    return rows.map((row) => ({ row, stats: of.get(row.exe) ?? null }));
  });
  let opened = $state<{ row: GameRow; from: { x: number; y: number } } | null>(null);
  let allFrom = $state<{ x: number; y: number } | null>(null);
  const middle = (e: MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  /** A replay from a window: the window goes, the replay opens in place of the tab. */
  function replayFrom(id: number): void {
    opened = null;
    allFrom = null;
    replay = id;
  }
  /** A sparkline of a game's recent average FPS, in a 64 × 20 box. */
  function spark(values: number[]): string {
    if (values.length < 2) return '';
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const span = hi - lo || 1;
    return values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * 64).toFixed(1)} ${(18 - ((v - lo) / span) * 16).toFixed(1)}`).join(' ');
  }
  const lowNow = (row: GameRow): boolean => !row.rule.ignore && low.includes(row.exe);
  const nameOfProfile = (row: GameRow) =>
    row.rule.ignore ? 'Not a game' : row.rule.keep ? "Doesn't switch" : row.rule.profile ? `${nameOf(row.rule.profile)} profile` : null;

  /** Opens the game being played, at its tuning. */
  function tunePlaying(e: MouseEvent): void {
    const row = games.find((g) => g.row.exe === playingExe?.toLowerCase())?.row;
    if (row) opened = { row, from: middle(e) };
  }

  function notAGame(exe: string): Promise<void> {
    const rule = ruleFor(prefs.games, exe) ?? newRule(exe, game?.app ?? exe);
    return savePrefs({ games: withRule(prefs.games, { ...rule, ignore: true }) });
  }
  // The game's cards, in Clokrix's order or the owner's (2.0.2).
  const CARDS: CardItem[] = [
    { id: 'game-frames', title: 'Frame times', w: 2 },
    { id: 'game-limits', title: 'What limits the frame rate' },
    { id: 'game-session', title: 'This session' },
  ];
</script>

{#if replay != null}
  {#await loadReplay()}
    <p class="note" role="status">Opening the replay…</p>
  {:then { default: SessionReplay }}
    <SessionReplay id={replay} {snap} onclose={() => void closeReplay()} />
  {:catch e}
    <LoadState what="the replay" error={String(e)} retry={() => (replay = null)} />
  {/await}
{:else}
<section class="panel-wrap">
  {#if !game}
    <div class="empty panel" role="status">
      <h2>No game running</h2>
      {#if !prefs.gameCapture}
        <p>
          Frame rate measurement is off.
          {#if onsettings}<button type="button" class="link" onclick={onsettings}>Turn it on in Settings</button>{/if}
        </p>
      {:else}
        <p>
          Start a game in fullscreen or borderless mode and Clokrix measures it automatically: FPS, 1% and 0.1% lows, frame
          times, what limits the frame rate, and a summary when you stop playing.
        </p>
        {#if backend?.mode === 'local'}
          <p class="note">Measuring needs the Clokrix sensor service, which is not running.</p>
        {/if}
      {/if}
    </div>
  {:else if game.state === 'unavailable'}
    <div class="empty panel" role="alert">
      <h2>{game.app}: frame rate not available</h2>
      <p>{game.detail ?? 'Frame capture did not start.'}</p>
      <p class="note">
        Clokrix measures frames with Intel PresentMon, run by the Clokrix sensor service.
        {backend?.mode === 'local'
          ? 'The service is not running, so capture lacks the rights it needs: reinstall Clokrix or start “Clokrix Sensor Service” in Services.'
          : 'If this persists, reinstalling Clokrix restores PresentMon.'}
      </p>
    </div>
  {:else}
    <div class="head">
      <div>
        <h2>{game.app}</h2>
        <p class="sub">
          {[game.runtime, game.presentMode].filter(Boolean).join(' · ') || 'Waiting for frames…'}
          {#if running != null}· playing for {fmtDuration(running)}{/if}
        </p>
      </div>
      {#if game.state === 'idle'}
        <span class="badge" role="status">Paused: no frames (menu, loading or minimized)</span>
      {:else if game.state === 'starting'}
        <span class="badge" role="status">Starting capture…</span>
      {/if}
    </div>

    {#if auto?.game && (auto.auto || auto.suppressed || auto.alert)}
      <div class="auto" role="status">
        {#if auto.alert}
          <p><b>{nameOf(auto.profile)} profile</b> while the alert “{auto.alert}” holds.</p>
        {:else if auto.suppressed}
          <p>Your <b>{nameOf(auto.base)}</b> profile stays while {game.app} runs.</p>
        {:else}
          <p>
            <b>{nameOf(auto.profile)} profile</b> while {game.app} runs{auto.fans !== auto.profile
              ? `, with ${nameOf(auto.fans)}'s fan settings`
              : ''}{auto.pollMs !== pollOf(auto.profile) ? `, readings every ${pollLabel(auto.pollMs)}` : ''}.
            {nameOf(auto.base)} comes back when it closes.
          </p>
          <div class="auto-actions">
            <button type="button" onclick={() => void act(keepProfile)}>Keep {nameOf(auto.base)}</button>
            <button type="button" onclick={() => void act(() => notAGame(auto.game!))}>Not a game</button>
          </div>
        {/if}
        {#if autoError}<p class="error" role="alert">{autoError}</p>{/if}
      </div>
    {/if}

    {#if exclusive && prefs.overlay.enabled}
      <p class="notice" role="status">
        {game.app} runs in exclusive fullscreen ({game.presentMode}), which no window can draw over, so the overlay
        cannot show. Choose borderless (or windowed fullscreen) in the game’s display settings to see it.
      </p>
    {/if}

    <div class="tiles">
      <div class="panel tile big">
        <span class="label">FPS</span>
        <span class="value">{fmt(game.fps)}</span>
        <span class="hint">last second</span>
      </div>
      <div class="panel tile">
        <span class="label">1% low</span>
        <span class="value">{fmt(game.low1Fps)}</span>
        <span class="hint">last 10 s</span>
      </div>
      <div class="panel tile">
        <span class="label">0.1% low</span>
        <span class="value">{fmt(game.low01Fps)}</span>
        <span class="hint">last 10 s</span>
      </div>
      <div class="panel tile">
        <span class="label">Frame time</span>
        <span class="value">{fmt(game.frameMs, 1)}<small>{game.frameMs != null ? 'ms' : ''}</small></span>
        <span class="hint">average</span>
      </div>
      <div class="panel tile">
        <span class="label">Latency</span>
        <span class="value">{fmt(game.latencyMs, 1)}<small>{game.latencyMs != null ? 'ms' : ''}</small></span>
        <span class="hint">frame start to screen</span>
      </div>
    </div>

    {@const run = game}
    <div class="cards">
      <CardGrid view="gaming" items={CARDS}>
        {#snippet card(id)}
          {#if id === 'game-frames'}
            <Card title="Frame times" id="game-frames">
              <FrameTimeGraph points={run.timeline} span={100} height={140} />
              <p class="note">
                Last 10 seconds: the line is the average frame time per 0.1 s, the shaded band reaches the slowest frame, so
                stutters show as spikes.
              </p>
            </Card>
          {:else if id === 'game-limits'}
            <Card title="What limits the frame rate" id="game-limits" subtitle={live ? boundLabel(run.bound) : null}>
              <div class="meters">
                <Meter label="CPU busy" value={share(run.cpuBusyMs, run.frameMs)} />
                <Meter label="GPU busy" value={share(run.gpuBusyMs, run.frameMs)} />
              </div>
              <p class="note">
                {run.bound && live ? BOUND[run.bound].text : 'Shares of each frame the processor and graphics card spend working.'}
              </p>
              {#if playingExe}
                <button type="button" class="tune-now" onclick={tunePlaying}><Zap size={15} aria-hidden="true" /> Tune this game</button>
              {/if}
            </Card>
          {:else if id === 'game-session'}
            <Card title="This session" id="game-session">
              <KV
                rows={[
                  ['Average FPS', fmt(run.sessionFps, 1)],
                  ['1% low', fmt(run.sessionLow1Fps, 1)],
                  ['Frames', fmt(run.frames)],
                  ['Displayed', run.displayedFps != null ? `${fmt(run.displayedFps)} FPS` : null],
                  ['CPU busy', run.cpuBusyMs != null ? `${fmt(run.cpuBusyMs, 1)} ms` : null],
                  ['GPU busy', run.gpuBusyMs != null ? `${fmt(run.gpuBusyMs, 1)} ms` : null],
                ]}
              />
            </Card>
          {/if}
        {/snippet}
      </CardGrid>
    </div>
  {/if}

  {#if error || !sessions}
    <LoadState what="game sessions" {error} loading={!sessions} retry={load} />
  {:else}
    <Card title="Your games" subtitle={games.length ? `${games.length} ${games.length === 1 ? 'game' : 'games'}` : null} id="game-library">
      <div class="library-tools">
        <span class="status">
          {prefs.games.enabled ? 'Profiles switch for games.' : 'Switching profiles for games is off (Settings → Gaming and overlay).'}
        </span>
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
      {#if games.length === 0}
        <p class="note">Games you play for at least 30 seconds appear here, each with its time played, its frame rates and its own settings.</p>
      {:else}
        <ul class="games">
          {#each games as g (g.row.exe)}
            {@const playing = g.row.exe === playingExe?.toLowerCase()}
            {@const profile = nameOfProfile(g.row)}
            <li>
              <button
                type="button"
                class="game"
                class:ignored={g.row.rule.ignore}
                aria-label="{g.row.name}: {g.stats ? `${fmtDuration(g.stats.secs)} played, ${g.stats.sessions} sessions` : 'not played yet'}{playing ? ', playing now' : ''}{lowNow(g.row) ? ', under its FPS goal' : ''}. Its tuning, settings and sessions"
                onclick={(e) => (opened = { row: g.row, from: middle(e) })}
              >
                <span class="top">
                  <b class="name">{g.row.name}</b>
                  {#if playing}<span class="tag live">Playing</span>{/if}
                </span>
                {#if g.stats}
                  <span class="fps">
                    <span><b>{fmt(g.stats.avgFps)}</b> FPS</span>
                    {#if g.stats.recentFps.length > 1}
                      <svg viewBox="0 0 64 20" aria-hidden="true"><path d={spark(g.stats.recentFps)} /></svg>
                    {/if}
                  </span>
                  <span class="meta">{fmtDuration(g.stats.secs)} · {g.stats.sessions} {g.stats.sessions === 1 ? 'session' : 'sessions'} · {fmtDate(g.stats.last)}</span>
                {:else}
                  <span class="meta">Not played yet</span>
                {/if}
                {#if profile || lowNow(g.row)}
                  <span class="tags">
                    {#if lowNow(g.row)}<span class="tag low">Low FPS</span>{/if}
                    {#if profile}<span class="tag">{profile}</span>{/if}
                  </span>
                {/if}
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </Card>

    {#await import('./gaming/SlowdownsCard.svelte') then { default: SlowdownsCard }}<SlowdownsCard {active} {onselect} />{/await}

    {#await import('./windows/WindowsGamingCard.svelte') then { default: WindowsGamingCard }}<WindowsGamingCard />{/await}

    <Card title="Recent sessions" subtitle={sessions.length ? null : 'None yet'} id="game-sessions">
      {#if sessions.length === 0}
        <p class="note">Games you play for at least 30 seconds are listed here with their frame rates and temperatures, and a replay of each.</p>
      {:else}
        <div bind:this={list}>
          <SessionTable sessions={sessions.slice(0, RECENT)} label="Recent game sessions" onreplay={(id) => (replay = id)} />
        </div>
        {#if sessions.length > RECENT}
          <div class="all">
            <button type="button" onclick={(e) => (allFrom = middle(e))}>All sessions ({sessions.length})</button>
          </div>
        {/if}
      {/if}
    </Card>
  {/if}
</section>
{/if}

{#if opened && sessions}
  {#await import('./gaming/GameSheet.svelte') then { default: GameSheet }}
  <GameSheet
    row={games.find((g) => g.row.exe === opened?.row.exe)?.row ?? opened.row}
    stats={stats.find((g) => g.exe === opened?.row.exe) ?? null}
    {sessions}
    playing={opened.row.exe === playingExe?.toLowerCase()}
    from={opened.from}
    onreplay={replayFrom}
    onclosed={() => (opened = null)}
    ontuned={loadLow}
  />
  {/await}
{/if}
{#if allFrom && sessions}
  {#await import('./gaming/SessionsSheet.svelte') then { default: SessionsSheet }}
    <SessionsSheet {sessions} from={allFrom} onreplay={replayFrom} onclosed={() => (allFrom = null)} />
  {/await}
{/if}


<style>
  .empty {
    margin-bottom: 1rem;
  }
  .empty h2,
  .head h2 {
    margin: 0 0 0.35rem;
    font-size: 1rem;
  }
  .empty p {
    max-width: 44rem;
    margin: 0 0 0.4rem;
    font-size: 0.88rem;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    margin-bottom: 0.9rem;
  }
  .sub {
    margin: 0;
    color: var(--muted);
    font-size: 0.82rem;
  }
  .badge {
    padding: 0.25rem 0.6rem;
    border: 1px solid color-mix(in srgb, var(--warn) 50%, var(--line));
    border-radius: 999px;
    color: var(--warn);
    font-size: 0.78rem;
  }
  .auto {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    margin: 0 0 0.9rem;
    padding: 0.55rem 0.85rem;
    border: 1px solid color-mix(in srgb, var(--accent) 40%, var(--line));
    border-radius: 10px;
    background: color-mix(in srgb, var(--accent) 7%, var(--panel));
    font-size: 0.85rem;
  }
  .auto p {
    margin: 0;
  }
  .auto-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .auto button {
    padding: 0.3rem 0.7rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--bg);
    color: var(--text);
    font: inherit;
    font-size: 0.8rem;
    cursor: pointer;
  }
  .auto .error {
    flex-basis: 100%;
    color: var(--hot);
  }
  .notice {
    margin: 0 0 0.9rem;
    padding: 0.55rem 0.85rem;
    border: 1px solid color-mix(in srgb, var(--warn) 45%, var(--line));
    border-radius: 10px;
    background: color-mix(in srgb, var(--warn) 8%, var(--panel));
    font-size: 0.85rem;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 9rem), 1fr));
    gap: 0.75rem;
  }
  .tile {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    padding: 0.75rem 0.9rem;
  }
  .label {
    color: var(--muted);
    font-size: 0.72rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .value {
    font-family: var(--font-num);
    font-size: 1.6rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .big .value {
    color: var(--accent-gpu);
    font-size: 2.2rem;
    line-height: 1.1;
  }
  .value small {
    margin-left: 0.2em;
    color: var(--muted);
    font-size: 0.55em;
    font-weight: 500;
  }
  .hint {
    color: var(--muted);
    font-size: 0.72rem;
  }
  .cards {
    margin-top: 1rem;
  }
  .meters {
    display: grid;
    gap: 0.5rem;
  }
  .note {
    margin: 0.6rem 0 0;
    color: var(--muted);
    font-size: 0.8rem;
  }
  /* Your games (3.0): a card per game, its window a click away. */
  :global(#game-library),
  :global(#game-slowdowns),
  :global(#game-windows),
  :global(#game-sessions) {
    margin-top: 1rem;
  }
  .library-tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    margin-bottom: 0.8rem;
    font-size: 0.82rem;
  }
  .library-tools .status {
    color: var(--muted);
  }
  .fallback {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .games {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
    gap: 0.65rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .game {
    display: grid;
    align-content: start;
    gap: 0.35rem;
    width: 100%;
    height: 100%;
    padding: 0.85rem 0.95rem;
    border: 1px solid var(--glass-line, var(--line));
    border-radius: 16px;
    background:
      linear-gradient(180deg, var(--glass-sheen, transparent) 0, transparent 2.5rem),
      color-mix(in srgb, var(--text) 4%, transparent);
    box-shadow: inset 0 1px 0 var(--glass-rim-low, transparent);
    color: var(--text);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition:
      border-color var(--dur-2),
      transform var(--dur-2) var(--ease-out);
  }
  .game:hover {
    border-color: var(--accent-line);
    transform: translateY(-2px);
  }
  .game.ignored {
    opacity: 0.7;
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
  .tag {
    justify-self: start;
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
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .tag.low {
    border-color: color-mix(in srgb, var(--warn) 45%, transparent);
    color: var(--warn);
  }
  .tune-now {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    margin-top: 0.7rem;
  }
  .all {
    display: flex;
    justify-content: center;
    margin-top: 0.6rem;
  }
</style>
