<script lang="ts">
  // Health (3.0; the owner, 2026-12-20: "In the Insights tab and health tab, the data provided is
  // okay, but how the data is provided doesn't look too good"): a summary of how the PC is, a
  // card for each part of it with its state in an icon and a word, and below, its recent events,
  // diagnostics or alerts, one at a time under a lens of glass.
  import AlertsPanel from './AlertsPanel.svelte';
  import { isMac } from '../platform';
  import Cpu from '@lucide/svelte/icons/cpu';
  import Gpu from '@lucide/svelte/icons/gpu';
  import MemoryStick from '@lucide/svelte/icons/memory-stick';
  import HardDrive from '@lucide/svelte/icons/hard-drive';
  import Thermometer from '@lucide/svelte/icons/thermometer';
  import Fan from '@lucide/svelte/icons/fan';
  import Zap from '@lucide/svelte/icons/zap';
  import Battery from '@lucide/svelte/icons/battery-medium';
  import Activity from '@lucide/svelte/icons/activity';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import CircleX from '@lucide/svelte/icons/circle-x';
  import CircleDashed from '@lucide/svelte/icons/circle-dashed';
  import { lens } from '../lens-action';
  import { healthPart, type HealthPart } from '../health-part.svelte';
  import { bloatware } from '../bloat';
  import { getHealthEvents } from '../ipc';
  import { eventCategories, moreLabel, newestEvents, preview } from '../listing';
  import { fmtTemp, tempText } from '../prefs.svelte';
  import type { HealthEvent, SensorSnapshot, Status } from '../types';

  interface Props {
    snap: SensorSnapshot | null;
    active: boolean;
    /** Opens the Insights tab. */
    oninsights?: () => void;
    /** Opens Bloatware (3.3, Windows). */
    onbloat?: () => void;
    /** Opens a sensor in History (diagnostics citations). */
    onhistory?: (id: string, at: number | null) => void;
  }
  let { snap, active, oninsights, onbloat, onhistory }: Props = $props();

  const worth = $derived(snap?.insights?.attention.length ?? 0);
  const health = $derived(snap?.health ?? null);
  const ts = $derived(snap?.ts ?? 0);

  let events = $state.raw<HealthEvent[]>([]);
  let busy = false;

  $effect(() => {
    if (!active || !ts || busy) return;
    busy = true;
    getHealthEvents()
      .then((e) => (events = e))
      .catch(() => {})
      .finally(() => (busy = false));
  });

  // How many of the extras that came with the PC run now (3.3), counted when the view opens.
  let extras = $state(0);
  $effect(() => {
    if (!active || isMac || !onbloat) return;
    bloatware()
      .then((b) => (extras = b.running))
      .catch(() => {});
  });

  const LABEL: Record<Status, string> = { ok: 'OK', warn: 'Warning', fail: 'Problem', unknown: 'Not monitored' };
  // The newest few of one part of the PC, or of all, then the rest on asking (2.5).
  const RECENT = 5;
  let category = $state<string | null>(null);
  let allEvents = $state(false);
  const categories = $derived(eventCategories(events));
  // A part whose events have all aged out of the list shows all again.
  const chosen = $derived(categories.some((c) => c.id === category) ? category : null);
  const newest = $derived(newestEvents(events, chosen));
  const moreEvents = $derived(moreLabel(newest.length, RECENT, allEvents, 'events'));
  function pick(id: string | null): void {
    category = id;
    allEvents = false;
  }
  const when = (t: number) => {
    const d = new Date(t * 1000);
    const today = new Date().toDateString() === d.toDateString();
    return d.toLocaleString('en-US', {
      weekday: today ? undefined : 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  };
  const summary = $derived.by(() => {
    const subs = health?.subsystems ?? [];
    const bad = subs.filter((s) => s.status === 'warn' || s.status === 'fail');
    if (!subs.length) return 'Waiting for data…';
    if (!bad.length) return 'Everything Clokrix monitors is within normal limits.';
    return `${bad.length} ${bad.length === 1 ? 'area needs' : 'areas need'} attention: ${bad.map((s) => s.name).join(', ')}.`;
  });
  /** Each part of the PC's icon, by its name. */
  const ICON: Array<[RegExp, typeof Cpu]> = [
    [/^CPU/i, Cpu],
    [/^GPU/i, Gpu],
    [/memory|ram/i, MemoryStick],
    [/storage|drive/i, HardDrive],
    [/thermal|temperature/i, Thermometer],
    [/fan|pump/i, Fan],
    [/volt|power|rail/i, Zap],
    [/battery/i, Battery],
  ];
  const iconOf = (name: string) => ICON.find(([re]) => re.test(name))?.[1] ?? Activity;
  const STATE_ICON: Record<Status, typeof Cpu> = { ok: CircleCheck, warn: TriangleAlert, fail: CircleX, unknown: CircleDashed };
  const counts = $derived.by(() => {
    const subs = health?.subsystems ?? [];
    return {
      ok: subs.filter((s) => s.status === 'ok').length,
      warn: subs.filter((s) => s.status === 'warn').length,
      fail: subs.filter((s) => s.status === 'fail').length,
    };
  });
  // Restarts and updates: Windows' own logs, or on a Mac (3.2) what `last` kept and the updates
  // Software Update offers.
  const PARTS: Array<{ id: HealthPart; label: string }> = [
    { id: 'events', label: 'Recent events' },
    { id: 'diagnostics', label: 'Diagnostics' },
    { id: 'alerts', label: 'Alerts' },
    { id: 'windows', label: 'Restarts and updates' },
  ];
  function partKey(e: KeyboardEvent): void {
    const i = PARTS.findIndex((p) => p.id === healthPart.shown);
    const n = PARTS.length;
    const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (to == null) return;
    e.preventDefault();
    healthPart.shown = PARTS[to]!.id;
    queueMicrotask(() => document.getElementById(`health-tab-${PARTS[to]!.id}`)?.focus());
  }
  const Overall = $derived(STATE_ICON[health?.overall ?? 'unknown']);
  /** "85 °C / 92 °C" in the chosen unit. */
  const lim = (warn: number, problem: number): string => `${fmtTemp(warn)} / ${fmtTemp(problem)}`;
</script>

<section class="health">
  <div class="panel hero tone-{health?.overall ?? 'unknown'}">
    <span class="big" aria-hidden="true"><Overall size={30} strokeWidth={2} /></span>
    <div class="hero-words">
      <p class="summary">{summary}</p>
      <p class="counts">
        <span class="count ok"><CircleCheck size={14} aria-hidden="true" /> {counts.ok} OK</span>
        <span class="count warn"><TriangleAlert size={14} aria-hidden="true" /> {counts.warn} {counts.warn === 1 ? 'warning' : 'warnings'}</span>
        <span class="count fail"><CircleX size={14} aria-hidden="true" /> {counts.fail} {counts.fail === 1 ? 'problem' : 'problems'}</span>
      </p>
    </div>
    <p class="insights-line">
      <span class="dot tone-{worth ? 'warn' : 'ok'}" aria-hidden="true"></span>
      <span>
        {worth
          ? `Insights: ${worth} ${worth === 1 ? 'finding' : 'findings'} worth a look.`
          : 'Insights: nothing unusual against this PC’s own history.'}
      </span>
      {#if oninsights}<button type="button" class="link" onclick={oninsights}>Open Insights</button>{/if}
    </p>
    {#if extras && onbloat}
      <p class="insights-line">
        <span class="dot tone-warn" aria-hidden="true"></span>
        <span>Bloatware: {extras} of the extras that came with the PC {extras === 1 ? 'is' : 'are'} running.</span>
        <button type="button" class="link" onclick={onbloat}>Open Bloatware</button>
      </p>
    {/if}
  </div>

  <div class="grid">
    {#each health?.subsystems ?? [] as s (s.name)}
      {@const Icon = iconOf(s.name)}
      {@const State = STATE_ICON[s.status]}
      <article class="panel sub tone-{s.status}">
        <header>
          <span class="part-icon" aria-hidden="true"><Icon size={18} /></span>
          <h2>{s.name}</h2>
          <span class="status"><State size={14} aria-hidden="true" />{LABEL[s.status]}</span>
        </header>
        {#if s.messages.length}
          <ul>
            {#each s.messages as m (m)}<li>{tempText(m)}</li>{/each}
          </ul>
        {:else if s.status === 'ok'}
          <p class="fine">Within normal limits.</p>
        {/if}
        {#each s.notes as n (n)}<p class="fine">{n}</p>{/each}
      </article>
    {/each}
  </div>

  <div class="segmented lower-tabs" role="tablist" aria-label="Health" use:lens>
    {#each PARTS as p (p.id)}
      <button
        type="button"
        role="tab"
        id="health-tab-{p.id}"
        aria-selected={healthPart.shown === p.id}
        aria-controls="health-part"
        tabindex={healthPart.shown === p.id ? 0 : -1}
        onclick={() => (healthPart.shown = p.id)}
        onkeydown={partKey}>{p.label}</button
      >
    {/each}
  </div>

  <div class="lower" role="tabpanel" id="health-part" aria-labelledby="health-tab-{healthPart.shown}">
    {#if healthPart.shown === 'diagnostics'}
      <!-- Diagnostics (P21), loaded on first showing. -->
      {#await import('./DiagnosticsCard.svelte') then { default: DiagnosticsCard }}
        <div class="panel"><DiagnosticsCard {active} {onhistory} /></div>
      {/await}
    {:else if healthPart.shown === 'alerts'}
      <div class="panel"><AlertsPanel {snap} {active} /></div>
    {:else if healthPart.shown === 'windows'}
      {#if isMac}
        <div class="panel">{#await import('./mac/RestartsCard.svelte') then { default: MacRestartsCard }}<MacRestartsCard />{/await}</div>
      {:else}
        <div class="panel">{#await import('./windows/RestartsCard.svelte') then { default: RestartsCard }}<RestartsCard />{/await}</div>
      {/if}
    {:else}
      <div class="panel events-card">
        <h2 class="events-title" id="events-title">Recent events</h2>
        {#if categories.length > 2}
          <div class="filters" role="group" aria-label="Show events about">
            {#each categories as c (c.id ?? '')}
              <button type="button" class="chip" aria-pressed={chosen === c.id} onclick={() => pick(c.id)}>
                {c.label} <span class="count">{c.count}</span>
              </button>
            {/each}
          </div>
        {/if}
        {#if newest.length}
          <ol class="events" aria-labelledby="events-title">
            {#each preview(newest, RECENT, allEvents) as e, i (i)}
              {@const State = STATE_ICON[e.status]}
              <li class="tone-{e.status}">
                <span class="tick" aria-hidden="true"><State size={14} /></span>
                <time>{when(e.ts)}</time>
                <span class="what"><span class="sr-only">{LABEL[e.status]}:</span> <b>{e.subsystem}</b> {tempText(e.message)}</span>
              </li>
            {/each}
          </ol>
          {#if moreEvents}
            <button type="button" class="more" aria-expanded={allEvents} onclick={() => (allEvents = !allEvents)}>{moreEvents}</button>
          {/if}
        {:else}
          <p class="fine">No thermal limits, throttling, stopped fans or rail problems since Clokrix started.</p>
        {/if}
        <p class="note">
          Limits (warning / problem): CPU {lim(90, 99)} (Ryzen 7000/9000 run at {fmtTemp(95)} under full load by design), GPU
          {lim(85, 92)}, hotspot {lim(100, 108)}, NVMe {lim(75, 85)}, VRM {lim(95, 105)}, DIMM {lim(75, 85)}, supply rails ±5 % / ±10 %. A fan that was spinning and reads 0 RPM counts as stopped.
        </p>
      </div>
    {/if}
  </div>
</section>

<style>
  .tone-ok {
    --tone: var(--ok);
  }
  .tone-warn {
    --tone: var(--warn);
  }
  .tone-fail {
    --tone: var(--hot);
  }
  .tone-unknown {
    --tone: var(--muted);
  }
  .health {
    display: grid;
    gap: 1rem;
  }
  .dot {
    display: inline-block;
    flex: none;
    width: 0.6rem;
    height: 0.6rem;
    border-radius: 50%;
    background: var(--tone);
  }
  /* How the PC is, in a word, an icon and counts (3.0). */
  .hero {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 0.4rem 1rem;
  }
  .big {
    display: grid;
    place-items: center;
    width: 3.4rem;
    height: 3.4rem;
    border-radius: 50%;
    background: color-mix(in srgb, var(--tone) 16%, transparent);
    color: var(--tone);
  }
  .summary {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 600;
  }
  .counts {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.9rem;
    margin: 0.35rem 0 0;
    font-size: 0.82rem;
  }
  .count {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }
  .count.ok :global(svg) {
    color: var(--ok);
  }
  .count.warn :global(svg) {
    color: var(--warn);
  }
  .count.fail :global(svg) {
    color: var(--hot);
  }
  .insights-line {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin: 0.4rem 0 0;
    padding-top: 0.7rem;
    border-top: 1px solid var(--glass-line, var(--line));
    font-size: 0.82rem;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
    gap: 0.7rem;
  }
  .sub {
    padding: 0.8rem 0.9rem;
  }
  .sub header {
    display: flex;
    align-items: center;
    gap: 0.55rem;
  }
  .part-icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border-radius: 10px;
    background: color-mix(in srgb, var(--tone) 14%, transparent);
    color: var(--tone);
  }
  h2 {
    flex: 1;
    min-width: 0;
    margin: 0;
    font-size: 0.92rem;
  }
  .status {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.1rem 0.5rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--tone) 14%, transparent);
    color: var(--text);
    font-size: 0.74rem;
    font-weight: 600;
    white-space: nowrap;
  }
  .status :global(svg) {
    color: var(--tone);
  }
  ul {
    margin: 0.5rem 0 0;
    padding-left: 1rem;
    font-size: 0.8rem;
  }
  li + li {
    margin-top: 0.2rem;
  }
  .fine {
    margin: 0.45rem 0 0;
    color: var(--muted);
    font-size: 0.8rem;
  }
  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--text);
    font: inherit;
    font-size: 0.8rem;
    text-decoration: underline dotted var(--muted);
    text-underline-offset: 3px;
    cursor: pointer;
  }
  /* Events, diagnostics or alerts (3.0): one at a time. */
  .lower-tabs {
    justify-self: start;
  }
  .lower > :global(.panel) {
    padding: 1rem 1.1rem;
  }
  .events-title {
    margin: 0 0 0.6rem;
    font-size: 0.95rem;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0 0 0.7rem;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.2rem 0.65rem;
    border: 1px solid var(--glass-line, var(--line));
    border-radius: 999px;
    background: transparent;
    color: var(--muted);
    font: inherit;
    font-size: 0.78rem;
    cursor: pointer;
  }
  .chip:hover {
    color: var(--text);
  }
  .chip[aria-pressed='true'] {
    border-color: var(--accent-line);
    background: var(--accent-soft);
    color: var(--text);
  }
  .chip .count {
    font-variant-numeric: tabular-nums;
    opacity: 0.8;
  }
  .more {
    margin-top: 0.7rem;
  }
  /* A timeline: a line down the left, each event's state on it. */
  .events {
    position: relative;
    margin: 0;
    padding: 0.2rem 0;
    list-style: none;
  }
  .events::before {
    position: absolute;
    top: 0.8rem;
    bottom: 0.8rem;
    left: 0.7rem;
    width: 2px;
    border-radius: 2px;
    background: var(--glass-line, var(--line));
    content: '';
  }
  .events li {
    position: relative;
    display: grid;
    grid-template-columns: 1.4rem 5.5rem minmax(0, 1fr);
    align-items: baseline;
    gap: 0.6rem;
    margin: 0;
    padding: 0.45rem 0;
    font-size: 0.82rem;
  }
  .tick {
    display: grid;
    align-self: center;
    place-items: center;
    width: 1.4rem;
    height: 1.4rem;
    border-radius: 50%;
    background: var(--panel);
    color: var(--tone);
  }
  time {
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .what b {
    margin-right: 0.3rem;
  }
  .note {
    margin: 0.9rem 0 0;
    color: var(--muted);
    font-size: 0.75rem;
  }
  @media (max-width: 560px) {
    .events li {
      grid-template-columns: 1.4rem minmax(0, 1fr);
    }
    .events time {
      grid-column: 2;
    }
    .events .what {
      grid-column: 2;
    }
  }
</style>
