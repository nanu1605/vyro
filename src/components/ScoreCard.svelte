<script lang="ts">
  // The Performance Score (P17; 3.0: a ring, and how to raise it). The ring shows the score and
  // its band in words; "How to raise your score" lists what the core worked out would raise it
  // (score/tips.rs), most points first, each with the view that helps.
  import { computer } from '../platform';
  import { getDrives, getPerformanceScore } from '../ipc';
  import { BANDS, INPUTS, coverageText, fmtPart, freeToReach, tipPoints, tipWords, trendPath, trendText } from '../score';
  import { prefs } from '../prefs.svelte';
  import type { Tab } from '../nav';
  import type { DriveInfo, ScoreReport } from '../types';

  interface Props {
    active: boolean;
    /** Opens a view a suggestion points to. */
    onselect?: (t: Tab) => void;
  }
  let { active, onselect }: Props = $props();

  // Worked out from the past week; once a minute is plenty while Insights shows.
  let report = $state.raw<ScoreReport | null>(null);
  let error = $state<string | null>(null);
  $effect(() => {
    if (!active) return;
    const load = () =>
      getPerformanceScore()
        .then((r) => {
          report = r;
          error = null;
        })
        .catch((e: unknown) => (error = String(e)));
    void load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  });

  const s = $derived(report?.latest ?? null);
  const band = $derived(s?.band ? BANDS[s.band] : null);
  const unit = $derived(prefs.temperatureUnit);
  const W = 240;
  const H = 48;
  const path = $derived(report ? trendPath(report.history, W, H) : '');
  const trend = $derived(report && s ? trendText(report.history, s.ts) : null);
  const round = (v: number) => Math.round(v);

  // The suggestions worth a point or part of one; the drive's size, for how much to free.
  const tips = $derived((s?.tips ?? []).filter((t) => t.points > 0.05).slice(0, 6));
  let drives = $state.raw<DriveInfo[] | null>(null);
  $effect(() => {
    if (!active || drives || !tips.some((t) => t.kind === 'freeSpace')) return;
    void getDrives()
      .then((d) => (drives = d))
      .catch(() => (drives = []));
  });
  const free = $derived.by(() => {
    const t = tips.find((x) => x.kind === 'freeSpace');
    return t?.target != null && drives ? freeToReach(drives, t.target) : null;
  });
  // The ring: its arc is the score's share of the circle.
  const R = 46;
  const C = 2 * Math.PI * R;
</script>

<section class="score tone-{band?.tone ?? 'unknown'}" aria-labelledby="score-title">
  <div class="hero">
    <div class="ring" aria-hidden="true">
      <svg viewBox="0 0 120 120">
        <circle class="track" cx="60" cy="60" r={R} />
        {#if s?.score != null}
          <circle class="arc" cx="60" cy="60" r={R} stroke-dasharray="{(C * s.score) / 100} {C}" transform="rotate(-90 60 60)" />
        {/if}
      </svg>
      <span class="in">
        {#if s?.score != null}<b>{s.score}</b><small>/100</small>{:else}<b>—</b>{/if}
      </span>
    </div>
    <div class="words">
      <h2 id="score-title">Performance Score</h2>
      {#if error}
        <p class="fine" role="alert">Score unavailable: {error}</p>
      {:else if !s}
        <p class="fine" role="status">Working out the score…</p>
      {:else if s.score != null}
        <p class="value">
          <span class="sr-only">{s.score} out of 100,</span>
          <span class="band">{band?.label}</span>
          {#if trend}<span class="trend-word">{trend}</span>{/if}
        </p>
      {:else}
        <p class="value none">Not enough data yet</p>
      {/if}
      <p class="fine about">
        How well this {computer} runs against its own limits and its own history over the past week, not how fast its hardware is.
      </p>
      {#if s}<p class="fine">{coverageText(s)} · formula {s.formula}</p>{/if}
    </div>
    {#if path}
      <figure class="trend">
        <svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" role="img" aria-label="Daily score over the past year{trend ? `: ${trend.toLowerCase()}` : ''}">
          <line x1="0" x2={W} y1={H * 0.25} y2={H * 0.25} class="grid" />
          <line x1="0" x2={W} y1={H * 0.5} y2={H * 0.5} class="grid" />
          <path d={path} />
        </svg>
        <figcaption>Daily score, past year</figcaption>
      </figure>
    {/if}
  </div>

  {#if s?.score != null}
    <div class="raise">
      <h3>How to raise your score</h3>
      {#if tips.length}
        <ol class="tips">
          {#each tips as t (t.input + t.label)}
            {@const w = tipWords(t, unit, t.kind === 'freeSpace' ? free : null)}
            <li class="tip">
              <span class="points" title="Points the score gains">{tipPoints(t.points)}<span class="sr-only"> points</span></span>
              <div class="tip-words">
                <b>{w.title}</b>
                <p>{w.text}</p>
              </div>
              {#if w.go && onselect}
                {@const go = w.go}
                <button type="button" class="go" onclick={() => onselect(go.view)}>{go.label}</button>
              {/if}
            </li>
          {/each}
        </ol>
        <p class="fine">The score is worked out from the past week, so it rises over the days after a fix, not at once.</p>
      {:else}
        <p class="fine">Nothing to raise: every input with data scores full marks.</p>
      {/if}
    </div>
  {/if}

  {#if s}
    <details>
      <summary>What it is made of</summary>
      <ul class="inputs">
        {#each s.inputs as i (i.id)}
          <li class:missing={i.score == null}>
            <div class="name">
              <b>{INPUTS[i.id].label}</b>
              <small>{INPUTS[i.id].hint}</small>
            </div>
            <div class="bar" aria-hidden="true"><span style="width: {i.score ?? 0}%"></span></div>
            <span class="sub">{#if i.score != null}{round(i.score)}<span class="sr-only"> out of 100</span>{:else}—<span class="sr-only"> no data</span>{/if}</span>
            <span class="weight">weight {i.weight}</span>
            <span class="basis {i.basis}"><span class="mark" aria-hidden="true">{i.basis === 'measured' ? '●' : '◌'}</span>{i.basis === 'measured' ? 'Measured' : 'Inferred'}</span>
            <p class="parts">
              {#if i.missing}
                {i.missing}
              {:else}
                {#each i.parts as p, j (j)}<span>{p.label}: <b>{fmtPart(p, unit)}</b> → {round(p.score)}</span>{/each}
              {/if}
            </p>
          </li>
        {/each}
      </ul>
      <p class="fine">
        Each input scores 0–100 on fixed breakpoints; the score is their weighted average over the inputs with data (none
        below 60% of the weight). Stored once a day for a year; a new formula version keeps older scores as they were.
      </p>
    </details>
  {/if}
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
  .score {
    margin-bottom: 1.2rem;
  }
  .hero {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) minmax(0, 15rem);
    align-items: center;
    gap: 1rem 1.5rem;
  }
  .ring {
    position: relative;
    width: 8.5rem;
    height: 8.5rem;
  }
  .ring svg {
    width: 100%;
    height: 100%;
  }
  .ring circle {
    fill: none;
    stroke-width: 10;
  }
  .ring .track {
    stroke: var(--gauge-track);
  }
  .ring .arc {
    stroke: var(--tone);
    stroke-linecap: round;
    filter: drop-shadow(0 0 6px color-mix(in srgb, var(--tone) 45%, transparent));
    transition: stroke-dasharray var(--dur-3) var(--ease-out);
  }
  .ring .in {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: baseline;
    justify-content: center;
    padding-top: 2.6rem;
    gap: 0.1rem;
  }
  .ring b {
    font-family: var(--font-num);
    font-size: 2.4rem;
    line-height: 1;
  }
  .ring small {
    color: var(--muted);
    font-size: 0.8rem;
  }
  h2 {
    margin: 0;
    color: var(--muted);
    font-size: 0.72rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .value {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin: 0.35rem 0 0;
  }
  .value .band {
    padding: 0.1rem 0.6rem;
    border: 1px solid var(--tone);
    border-radius: 999px;
    color: var(--text);
    font-size: 1rem;
    font-weight: 600;
  }
  .trend-word {
    color: var(--muted);
    font-size: 0.82rem;
  }
  .value.none {
    font-size: 1.05rem;
    font-weight: 600;
  }
  .fine {
    margin: 0.3rem 0 0;
    color: var(--muted);
    font-size: 0.76rem;
  }
  .about {
    margin-top: 0.5rem;
  }
  /* How to raise it (3.0). */
  .raise {
    margin-top: 1.1rem;
  }
  h3 {
    margin: 0 0 0.5rem;
    font-size: 0.95rem;
  }
  .tips {
    display: grid;
    gap: 0;
    margin: 0;
    padding: 0;
    border-radius: 14px;
    background: var(--group-bg);
    list-style: none;
  }
  .tip {
    display: grid;
    grid-template-columns: 3.2rem minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.4rem 0.9rem;
    padding: 0.75rem 0.95rem;
  }
  .tip + .tip {
    border-top: 1px solid var(--glass-line, var(--line));
  }
  .points {
    display: grid;
    place-items: center;
    height: 2.2rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--ok) 16%, transparent);
    color: var(--ok);
    font-family: var(--font-num);
    font-weight: 700;
  }
  .tip-words p {
    margin: 0.2rem 0 0;
    color: var(--muted);
    font-size: 0.8rem;
    line-height: 1.45;
  }
  .go {
    white-space: nowrap;
  }
  @media (max-width: 720px) {
    .hero {
      grid-template-columns: auto minmax(0, 1fr);
    }
    .trend {
      grid-column: 1 / -1;
    }
    .tip {
      grid-template-columns: 3.2rem minmax(0, 1fr);
    }
    .go {
      grid-column: 2;
      justify-self: start;
    }
  }
  .trend {
    flex: 0 1 15rem;
    min-width: 0;
    margin: 0;
  }
  .trend svg {
    display: block;
    width: 100%;
    height: 3rem;
    overflow: visible;
  }
  .trend path {
    fill: none;
    stroke: var(--accent);
    stroke-width: 1.5;
    vector-effect: non-scaling-stroke;
  }
  .trend .grid {
    stroke: var(--line);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }
  figcaption {
    margin-top: 0.2rem;
    color: var(--muted);
    font-size: 0.74rem;
    text-align: right;
  }
  details {
    margin-top: 0.6rem;
  }
  summary {
    color: var(--muted);
    font-size: 0.8rem;
    cursor: pointer;
  }
  .inputs {
    display: grid;
    gap: 0.1rem;
    margin: 0.5rem 0 0;
    padding: 0;
    list-style: none;
  }
  .inputs li {
    display: grid;
    grid-template-columns: minmax(9rem, 1.3fr) minmax(min(100%, 4rem), 1fr) 2.2rem 4.4rem 5.8rem;
    align-items: center;
    gap: 0.15rem 0.7rem;
    padding: 0.4rem 0;
    border-top: 1px solid var(--line);
    font-size: 0.82rem;
  }
  .name {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .name small {
    color: var(--muted);
    font-size: 0.72rem;
  }
  .bar {
    height: 0.45rem;
    border-radius: 999px;
    background: var(--gauge-track);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    border-radius: 999px;
    background: var(--tone);
  }
  .sub {
    font-family: var(--font-num);
    font-weight: 600;
    text-align: right;
  }
  .weight {
    color: var(--muted);
    font-size: 0.74rem;
  }
  .basis {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    justify-self: start;
    padding: 0.02rem 0.45rem;
    border-radius: 999px;
    color: var(--text);
    font-size: 0.7rem;
    font-weight: 600;
    white-space: nowrap;
  }
  .basis.measured {
    border: 1px solid var(--muted);
    background: color-mix(in srgb, var(--text) 14%, transparent);
  }
  .basis.inferred {
    border: 1px dashed var(--muted);
    font-style: italic;
  }
  .mark {
    font-style: normal;
    font-size: 0.65rem;
  }
  .parts {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 1.1rem;
    margin: 0;
    color: var(--muted);
    font-size: 0.76rem;
  }
  .parts b {
    color: var(--text);
    font-family: var(--font-num);
    font-weight: 500;
  }
  li.missing .name b {
    color: var(--muted);
  }
  @media (max-width: 560px) {
    .inputs li {
      grid-template-columns: 1fr auto auto auto;
    }
    .name {
      grid-column: 1 / -1;
    }
  }
</style>
