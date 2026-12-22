<script lang="ts">
  // One game's window (3.0; the owner, 2026-12-20: "In the gaming tab, all the sessions are shown
  // which makes the tab too scrollable"): it grows out of the game's card, with what applies
  // while the game runs (its profile, fans, overlay and update rate, moved here from the table
  // the tab had), "Not a game", and the game's own sessions, 20 at a time.
  import Dropdown from '../Dropdown.svelte';
  import Sheet from '../glass/Sheet.svelte';
  import GameTune from './GameTune.svelte';
  import SessionTable from './SessionTable.svelte';
  import { fmt, fmtDateTime, fmtDuration } from '../../format';
  import { newRule, pageOf, pickSessions, pollLabel, POLL_CHOICES, withRule, type GameRow, type GameStats } from '../../games';
  import { MODES } from '../../overlay';
  import { prefs, profiles, savePrefs } from '../../prefs.svelte';
  import type { GameRule, GameSession, GpuChoice, OverlayMode, Profile } from '../../types';
  import Outcome from '../windows/Outcome.svelte';
  import { gameGraphics, GPU_LABEL, type GameGraphics } from '../../controls';
  import { change as changeSetting, outcome } from '../../windows-change.svelte';

  interface Props {
    row: GameRow;
    stats: GameStats | null;
    sessions: readonly GameSession[];
    playing: boolean;
    from: { x: number; y: number } | null;
    onreplay: (id: number) => void;
    onclosed: () => void;
    /** Its goal or its tuning changed. */
    ontuned?: () => void;
  }
  let { row, stats, sessions, playing, from, onreplay, onclosed, ontuned }: Props = $props();

  const PAGE = 20;
  let page = $state(0);
  const mine = $derived(pageOf(pickSessions(sessions, row.exe, 'newest'), page, PAGE));
  let error = $state<string | null>(null);

  const nameOf = (p: Profile) => profiles.list.find((x) => x.id === p)?.name ?? p;
  const fallback = $derived(prefs.games.defaultProfile ? nameOf(prefs.games.defaultProfile) : 'no change');

  async function change(patch: Partial<GameRule>): Promise<void> {
    try {
      await savePrefs({ games: withRule(prefs.games, { ...row.rule, name: row.name, ...patch }) });
      error = null;
    } catch (e) {
      error = String(e);
    }
  }
  function setProfile(v: string): void {
    if (v === 'default') void change({ profile: null, keep: false });
    else if (v === 'keep') void change({ profile: null, keep: true });
    else void change({ profile: v as Profile, keep: false });
  }
  const profileValue = (r: GameRule) => (r.keep ? 'keep' : (r.profile ?? 'default'));
  const overlayValue = (r: GameRule) => (r.overlay === false ? 'off' : (r.overlayMode ?? (r.overlay ? 'on' : 'default')));
  function setOverlay(v: string): void {
    if (v === 'default') void change({ overlay: null, overlayMode: null });
    else if (v === 'off') void change({ overlay: false, overlayMode: null });
    else if (v === 'on') void change({ overlay: true, overlayMode: null });
    else void change({ overlay: true, overlayMode: v as OverlayMode });
  }
  // Its graphics settings, as Windows keeps them (3.0): by the game's full path, found while it
  // runs or once Windows has it listed.
  let graphics = $state.raw<GameGraphics | null>(null);
  const gfx = $state(outcome());
  async function loadGraphics(): Promise<void> {
    graphics = await gameGraphics(row.exe).catch(() => null);
  }
  $effect(() => {
    void row.exe;
    void loadGraphics();
  });
  const TRI = [
    { value: null, label: 'As the default' },
    { value: true, label: 'On' },
    { value: false, label: 'Off' },
  ];
  async function setGraphics(patch: Partial<Pick<GameGraphics, 'gpu' | 'windowed' | 'vrr'>>): Promise<void> {
    if (!graphics?.path) return;
    const g = { ...graphics, ...patch };
    await changeSetting(gfx, { kind: 'gameGraphics', exe: graphics.path, gpu: g.gpu, windowed: g.windowed, vrr: g.vrr }, row.name);
    await loadGraphics();
  }

  const line = $derived(
    [playing ? 'Playing now' : stats ? `Last played ${fmtDateTime(stats.last)}` : 'Not played yet', row.rule.ignore ? 'not a game' : null]
      .filter(Boolean)
      .join(' · '),
  );
</script>

<Sheet title={row.name} {line} width={52} {from} {onclosed}>
  <div class="inside">
    {#if stats}
      <dl class="sums">
        <div><dt>Played</dt><dd>{fmtDuration(stats.secs)}</dd></div>
        <div><dt>Sessions</dt><dd>{fmt(stats.sessions)}</dd></div>
        <div><dt>Average FPS</dt><dd>{fmt(stats.avgFps)}<small>last {stats.recentFps.length}</small></dd></div>
      </dl>
    {/if}

    {#if !row.rule.ignore}
      <h3 class="group-title">Tuning</h3>
      <GameTune exe={row.exe} name={row.name} onchanged={ontuned} />
    {/if}

    <h3 class="group-title">While it runs</h3>
    {#if !prefs.games.enabled}
      <p class="note">Switching profiles for games is off in Settings → Gaming and overlay; what you set here applies once it is on.</p>
    {/if}
    {#if row.rule.ignore}
      <div class="rows">
        <div class="row">
          <span class="what">Not a game: never detected, switches nothing.</span>
          <button type="button" onclick={() => void change({ ignore: false })}>It's a game</button>
        </div>
      </div>
    {:else}
      <div class="rows">
        <div class="row">
          <span class="what">Profile</span>
          <Dropdown
            label="Profile for {row.name}"
            value={profileValue(row.rule)}
            options={[
              { value: 'default', label: `Default (${fallback})` },
              ...profiles.list.map((p): { value: string; label: string } => ({ value: p.id, label: p.name })),
              { value: 'keep', label: "Don't switch" },
            ]}
            onchange={setProfile}
          />
        </div>
        <div class="row">
          <span class="what">Fans<small>Whose fan settings apply (each profile's are in Cooling)</small></span>
          <Dropdown
            label="Fan settings for {row.name}"
            value={row.rule.fans ?? 'follow'}
            options={[{ value: 'follow' as const, label: "The profile's" }, ...profiles.list.map((p) => ({ value: p.id, label: `${p.name}'s` }))]}
            onchange={(v) => void change({ fans: v === 'follow' ? null : (v as Profile) })}
          />
        </div>
        <div class="row">
          <span class="what">Overlay</span>
          <Dropdown
            label="Overlay for {row.name}"
            value={overlayValue(row.rule)}
            options={[
              { value: 'default', label: `Default (${prefs.overlay.enabled ? 'on' : 'off'})` },
              { value: 'on', label: 'On' },
              ...MODES.map((m): { value: string; label: string } => ({ value: m.id, label: `On: ${m.label}` })),
              { value: 'off', label: 'Off' },
            ]}
            onchange={setOverlay}
          />
        </div>
        <div class="row">
          <span class="what">Update rate<small>How often Clokrix reads sensors and refreshes the overlay</small></span>
          <Dropdown
            label="Update rate for {row.name}"
            value={row.rule.pollMs ?? null}
            options={[{ value: null, label: "The profile's" }, ...POLL_CHOICES.map((ms) => ({ value: ms, label: `Every ${pollLabel(ms)}` }))]}
            onchange={(pollMs) => void change({ pollMs })}
          />
        </div>
      </div>
      <div class="actions">
        <button type="button" onclick={() => void change({ ignore: true })}>Not a game</button>
        {#if row.saved}
          <button type="button" onclick={() => void change({ ...newRule(row.exe, row.name) })}>Reset to the defaults</button>
        {/if}
      </div>
    {/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}

    {#if !row.rule.ignore}
      <h3 class="group-title">Graphics</h3>
      {#if !graphics}
        <p class="note">Loading…</p>
      {:else if !graphics.path}
        <p class="note">Windows keeps graphics settings by the game's file. Start {row.name} once while Clokrix is open and they show here.</p>
      {:else}
        {@const g = graphics}
        <div class="rows">
          <div class="row">
            <span class="what">Graphics card<small>Which card the game runs on, on a PC with two</small></span>
            <Dropdown
              label="Graphics card for {row.name}"
              value={g.gpu}
              options={(['auto', 'saving', 'performance'] as GpuChoice[]).map((v) => ({ value: v, label: GPU_LABEL[v] }))}
              onchange={(gpu) => void setGraphics({ gpu })}
              disabled={gfx.busy}
            />
          </div>
          <div class="row">
            <span class="what">Optimisations for windowed games</span>
            <Dropdown label="Optimisations for windowed games, {row.name}" value={g.windowed} options={TRI} onchange={(windowed) => void setGraphics({ windowed })} disabled={gfx.busy} />
          </div>
          <div class="row">
            <span class="what">Variable refresh rate</span>
            <Dropdown label="Variable refresh rate, {row.name}" value={g.vrr} options={TRI} onchange={(vrr) => void setGraphics({ vrr })} disabled={gfx.busy} />
          </div>
        </div>
        <Outcome o={gfx} />
      {/if}
    {/if}

    <h3 class="group-title">Sessions</h3>
    {#if !mine.items.length}
      <p class="note">No sessions yet: games played for at least 30 seconds are listed here.</p>
    {:else}
      <div class="rows table">
        <SessionTable sessions={mine.items} showGame={false} label="Sessions of {row.name}" {onreplay} />
      </div>
      {#if mine.pages > 1}
        <nav class="pages" aria-label="Pages of sessions">
          <button type="button" disabled={mine.page === 0} onclick={() => (page = mine.page - 1)}>Newer</button>
          <span role="status">Page {mine.page + 1} of {mine.pages}</span>
          <button type="button" disabled={mine.page >= mine.pages - 1} onclick={() => (page = mine.page + 1)}>Older</button>
        </nav>
      {/if}
    {/if}
  </div>
</Sheet>

<style>
  .inside {
    display: grid;
    gap: 0.6rem;
    padding: 1rem 1.25rem 1.25rem;
  }
  .sums {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.5rem;
    margin: 0;
  }
  .sums div {
    padding: 0.7rem 0.85rem;
    border-radius: 14px;
    background: var(--group-bg);
  }
  .sums dt {
    color: var(--muted);
    font-size: 0.72rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .sums dd {
    margin: 0.2rem 0 0;
    font-size: 1.25rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .sums small {
    margin-left: 0.35rem;
    color: var(--muted);
    font-size: 0.72rem;
    font-weight: 400;
  }
  .group-title {
    margin: 0.6rem 0 0;
    color: var(--muted);
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .rows {
    border-radius: 14px;
    background: var(--group-bg);
  }
  .rows.table {
    padding: 0.25rem 0.5rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    padding: 0.7rem 0.95rem;
    font-size: 0.86rem;
  }
  .row + .row {
    border-top: 1px solid var(--glass-line, var(--line));
  }
  .what small {
    display: block;
    color: var(--muted);
    font-size: 0.74rem;
  }
  .actions,
  .pages {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  .pages {
    justify-content: center;
    font-size: 0.82rem;
  }
  .note {
    margin: 0;
    color: var(--muted);
    font-size: 0.8rem;
  }
  .error {
    margin: 0;
    color: var(--hot);
    font-size: 0.82rem;
  }
  @media (max-width: 560px) {
    .sums {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
