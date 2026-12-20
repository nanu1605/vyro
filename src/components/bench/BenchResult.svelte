<script lang="ts">
  // One benchmark run's full results (3.0, out of BenchmarkPanel): on the page for the newest
  // run, and in a window of its own for any run in "Runs on this PC" (the owner, 2026-12-20: "if
  // I click on the previous run builds, there should be a pop-up animation, and all the data
  // regarding that should appear in a separate pop-up window"). Each area's results against the
  // run it is compared with, what changed in between, and the setup.
  import Dropdown from '../Dropdown.svelte';
  import { getBenchmarkRun, getHardwareChanges } from '../../ipc';
  import {
    AREAS,
    MODES,
    baselineFor,
    compare,
    fmtChange,
    fmtDuration,
    fmtMetric,
    fmtSpread,
    fmtValue,
    setupChanges,
    setupRows,
    stabilityLabel,
    summaryText,
    verdictText,
  } from '../../bench';
  import { describe } from '../../changes';
  import { scrollable } from '../../scrollable';
  import { fmtTemp, tempText } from '../../prefs.svelte';
  import type { BenchRun, HardwareChange, RunSummary, SustainLoop, Watch } from '../../types';

  interface Props {
    run: BenchRun;
    /** Every run on this PC, for what it is compared with. */
    runs: readonly RunSummary[];
    /** In a window of its own: no card around it. */
    bare?: boolean;
  }
  let { run, runs, bare = false }: Props = $props();
  const titleId = $props.id();

  /** "auto" (the newest earlier completed run) or a run id. */
  let baseChoice = $state('auto');
  let base = $state.raw<BenchRun | null>(null);
  let changes = $state.raw<HardwareChange[]>([]);

  const autoBase = $derived(baselineFor(run, [...runs]));
  const baseSummary = $derived(baseChoice === 'auto' ? autoBase : (runs.find((r) => String(r.id) === baseChoice) ?? null));
  // Sustained compares with the last Full run when the baseline was a Quick one.
  const sustainBase = $derived(
    baseChoice === 'auto' && baseSummary && baseSummary.mode !== 'full' ? baselineFor(run, [...runs], 'full') : baseSummary,
  );
  $effect(() => {
    const id = baseSummary?.id;
    if (id == null) {
      base = null;
      return;
    }
    let gone = false;
    void getBenchmarkRun(id).then((r) => {
      if (!gone) base = r;
    });
    return () => {
      gone = true;
    };
  });
  // Hardware changes logged between the two runs (P19).
  $effect(() => {
    const from = base?.ts;
    const to = run.ts;
    if (from == null) {
      changes = [];
      return;
    }
    let gone = false;
    void getHardwareChanges(200)
      .then((all) => {
        if (!gone) changes = all.filter((c) => c.ts > Math.min(from, to) && c.ts <= Math.max(from, to) && c.kind !== 'tracking');
      })
      .catch(() => (changes = []));
    return () => {
      gone = true;
    };
  });

  const rows = $derived(base ? compare(run, base, sustainBase) : []);
  const setupDiff = $derived(base ? setupChanges(run.setup, base.setup) : []);
  const errors = $derived(run.errors.calc + run.errors.storage + (run.errors.hardware ?? 0) + run.errors.gpuResets);
  const others = $derived(runs.filter((r) => r.id !== run.id));

  function when(ts: number): string {
    const d = new Date(ts * 1000);
    const today = new Date().toDateString() === d.toDateString();
    return d.toLocaleString(
      undefined,
      today ? { hour: '2-digit', minute: '2-digit' } : { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' },
    );
  }

  const W = (v: number | null, unit: string) => (v == null ? null : `${fmtValue(v, unit)} ${unit}`);

  /** "CPU 81 °C · 92 W peak · 5,180 MHz · GPU 66 °C · 186 W · throttled 0 s". */
  function watchText(w: Watch): string {
    const cpu = [fmtTemp(w.cpuTempMax), W(w.cpuPowerMax, 'W'), W(w.cpuMhzAvg, 'MHz')].filter(Boolean);
    const gpu = [fmtTemp(w.gpuTempMax), W(w.gpuPowerMax, 'W'), W(w.gpuMhzAvg, 'MHz')].filter(Boolean);
    const parts = [];
    if (cpu.length) parts.push(`CPU ${cpu.join(', ')}`);
    if (gpu.length) parts.push(`GPU ${gpu.join(', ')}`);
    if (w.throttledSecs != null) parts.push(`throttled ${fmtDuration(w.throttledSecs)}`);
    if (w.fullSpeedSecs > 0) parts.push(`fans at full speed ${fmtDuration(w.fullSpeedSecs)}`);
    return parts.join(' · ');
  }

  function loopBars(loops: SustainLoop[], pick: (l: SustainLoop) => number | null): number[] {
    const v = loops.map(pick).filter((x): x is number => x != null);
    const hi = Math.max(...v, 0);
    return hi > 0 ? v.map((x) => x / hi) : [];
  }

  const rowFor = (key: string) => rows.find((r) => r.key === key);
</script>

  <section class="card result" class:bare aria-labelledby={titleId}>
    <div class="row">
      <div>
        <h3 id={titleId}>{MODES[run.mode].label} run · {when(run.ts)}</h3>
        <p class="fine">
          {run.status === 'completed' ? 'Completed' : 'Stopped'} after {fmtDuration(run.secs)}{#if run.reason}: {tempText(
              run.reason,
            )}{/if} · method {run.method}
        </p>
      </div>
      <div class="chips">
        {#if run.busy}<span class="chip warn">Busy PC</span>{/if}
        {#if errors}<span class="chip fail">{errors} error{errors === 1 ? '' : 's'}</span>{/if}
      </div>
    </div>

    <div class="compare">
      <label>
        <span>Compared with</span>
        <Dropdown
          bind:value={baseChoice}
          options={[
            { value: 'auto', label: autoBase ? `The last completed run (${when(autoBase.ts)})` : 'No earlier completed run' },
            ...others.map((r) => ({
              value: String(r.id),
              label: `${when(r.ts)} · ${MODES[r.mode].label}${r.status === 'stopped' ? ' (stopped)' : ''}`,
            })),
          ]}
        />
      </label>
      <p class="summary">
        {#if base}{summaryText(rows)}{:else if baseSummary}…{:else}The first run here: later runs compare with it.{/if}
      </p>
    </div>
    {#if setupDiff.length || changes.length}
      <div class="between">
        <h4>What changed in between</h4>
        <ul>
          {#each setupDiff as c (c.label)}<li>{c.label}: {c.from} → {c.to}</li>{/each}
          {#each changes as c (c.id)}
            {@const d = describe(c)}
            <li>{d.title}{d.device ? `: ${d.device}` : ''}{d.from && d.to ? ` (${d.from} → ${d.to})` : ''}</li>
          {/each}
        </ul>
      </div>
    {/if}
    {#each run.notes as n (n)}<p class="note">{tempText(n)}</p>{/each}

    <div class="areas">
      {#each run.areas as a (a.area)}
        <article class="area" class:missing={a.missing != null}>
          <header>
            <h4>{AREAS[a.area].label}</h4>
            <small>{a.detail ?? AREAS[a.area].hint}</small>
          </header>
          {#if a.missing}
            <p class="fine">{tempText(a.missing)}</p>
          {:else}
            <div class="table-wrap" use:scrollable role="region" aria-label="{AREAS[a.area].label} results">
            <table>
              <tbody>
                {#each a.metrics as m (m.key)}
                  {@const row = rowFor(m.key)}
                  <tr>
                    <th scope="row">{m.label}</th>
                    <td class="num">
                      {fmtMetric(m)}
                      {#if m.key === 'sustain.stability'}<span class="tag">{stabilityLabel(m.value)}</span>{/if}
                    </td>
                    <td class="spread">{fmtSpread(m.spread) ?? ''}</td>
                    <td class="cmp">
                      {#if row}<span class="verdict {row.verdict}">{verdictText(row)} {fmtChange(row.change)}</span>{/if}
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
            </div>
            {#if a.area === 'sustained' && a.loops.length}
              {@const cpu = loopBars(a.loops, (l) => l.cpu)}
              {@const gpu = loopBars(a.loops, (l) => l.gpu)}
              <div class="loops">
                {#each [{ name: 'CPU', bars: cpu }, { name: 'GPU', bars: gpu }] as s (s.name)}
                  {#if s.bars.length}
                    <div class="loop-row">
                      <span>{s.name} per loop</span>
                      <svg
                        viewBox="0 0 100 24"
                        preserveAspectRatio="none"
                        role="img"
                        aria-label="{s.name} work in each of {s.bars.length} loops, from {Math.round(
                          Math.min(...s.bars) * 100,
                        )}% to 100% of the best"
                      >
                        {#each s.bars as h, i (i)}
                          <rect x={i * (100 / s.bars.length) + 1} width={100 / s.bars.length - 2} y={24 - h * 24} height={h * 24} />
                        {/each}
                      </svg>
                    </div>
                  {/if}
                {/each}
              </div>
            {/if}
          {/if}
          {#if a.watch}<p class="watch">{watchText(a.watch)}</p>{/if}
        </article>
      {/each}
    </div>

    <details>
      <summary>Setup</summary>
      <dl class="setup">
        {#each setupRows(run.setup) as r (r.label)}<dt>{r.label}</dt><dd>{r.value}</dd>{/each}
      </dl>
    </details>
  </section>

<style>
  /* In a window of its own (3.0): the window is the card. */
  .card.bare {
    padding: 0;
    border: 0;
    background: none;
    box-shadow: none;
  }
  /* The window's own title names the run: its heading stays for screen readers only. */
  .card.bare h3 {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .table-wrap {
    max-width: 100%;
    overflow-x: auto;
  }
  .bench {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1rem;
  }
  h3 {
    margin: 0;
    font-size: 0.95rem;
  }
  h4 {
    margin: 0;
    font-size: 0.85rem;
  }
  .fine {
    margin: 0.3rem 0 0;
    color: var(--muted);
    font-size: 0.78rem;
  }
  .card {
    padding: 0.85rem 1rem;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--panel);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.5rem 1rem;
  }
  .row > div {
    min-width: 0;
  }
  .actions {
    margin-top: 0.7rem;
  }
  .modes {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
    gap: 0.6rem;
    margin: 0;
    padding: 0;
    border: 0;
  }
  .mode {
    display: flex;
    gap: 0.55rem;
    align-items: flex-start;
    padding: 0.6rem 0.7rem;
    border: 1px solid var(--line);
    border-radius: 8px;
    cursor: pointer;
  }
  .mode.on {
    border-color: color-mix(in srgb, var(--accent) 60%, var(--line));
    background: color-mix(in srgb, var(--accent) 8%, transparent);
  }
  .what {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 0.5rem;
    align-items: baseline;
    min-width: 0;
  }
  .time {
    color: var(--muted);
    font-size: 0.78rem;
  }
  .blocker {
    margin: 0.5rem 0 0;
    padding: 0.4rem 0.6rem;
    border-left: 3px solid var(--warn);
    background: color-mix(in srgb, var(--warn) 9%, transparent);
    font-size: 0.8rem;
  }
  .note {
    margin: 0.5rem 0 0;
    color: var(--muted);
    font-size: 0.78rem;
  }
  .running {
    border-left: 3px solid var(--accent);
  }
  .bar {
    height: 0.5rem;
    margin-top: 0.7rem;
    border-radius: 999px;
    background: var(--gauge-track);
    overflow: hidden;
  }
  .done {
    display: grid;
    gap: 0.2rem;
    margin: 0.6rem 0 0;
    padding: 0;
    list-style: none;
    font-size: 0.8rem;
  }
  .chips {
    display: flex;
    gap: 0.4rem;
  }
  .chip {
    padding: 0.05rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: 999px;
    font-size: 0.74rem;
    font-weight: 600;
    white-space: nowrap;
  }
  .chip.warn {
    border-color: var(--warn);
  }
  .chip.fail {
    border-color: var(--hot);
  }
  .chip.small {
    margin-left: 0.35rem;
    padding: 0 0.35rem;
    font-size: 0.68rem;
  }
  .compare {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 1rem;
    margin-top: 0.7rem;
    --dd-padding: 0.25rem 0.4rem;
    --dd-radius: 6px;
    --dd-size: 0.8rem;
  }
  .compare label {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
    min-width: 0;
    font-size: 0.8rem;
  }
  .summary {
    margin: 0;
    font-size: 0.85rem;
    font-weight: 600;
  }
  .between {
    margin-top: 0.6rem;
    font-size: 0.8rem;
  }
  .between ul {
    margin: 0.3rem 0 0;
    padding-left: 1.1rem;
  }
  .areas {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
    gap: 0.7rem;
    margin-top: 0.8rem;
  }
  .area {
    min-width: 0;
    padding: 0.6rem 0.7rem;
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  .area header {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 0.6rem;
    align-items: baseline;
    margin-bottom: 0.35rem;
  }
  .area header small {
    min-width: 0;
    color: var(--muted);
    font-size: 0.72rem;
    overflow-wrap: anywhere;
  }
  .area.missing h4 {
    color: var(--muted);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.8rem;
  }
  th,
  td {
    padding: 0.2rem 0.3rem 0.2rem 0;
    text-align: left;
    vertical-align: baseline;
  }
  .area th {
    color: var(--muted);
    font-weight: 400;
  }
  .num {
    font-family: var(--font-num);
    text-align: right;
    white-space: nowrap;
  }
  .spread {
    color: var(--muted);
    font-size: 0.72rem;
    white-space: nowrap;
  }
  .cmp {
    text-align: right;
  }
  .verdict {
    font-size: 0.72rem;
    white-space: nowrap;
  }
  .verdict.same {
    color: var(--muted);
  }
  .verdict.faster {
    color: var(--ok);
  }
  .verdict.slower {
    color: var(--warn);
  }
  .tag {
    margin-left: 0.35rem;
    color: var(--muted);
    font-family: var(--font-ui);
    font-size: 0.72rem;
  }
  .watch {
    margin: 0.4rem 0 0;
    color: var(--muted);
    font-size: 0.72rem;
  }
  .loops {
    display: grid;
    gap: 0.3rem;
    margin-top: 0.4rem;
  }
  .loop-row {
    display: grid;
    grid-template-columns: 6.5rem 1fr;
    gap: 0.5rem;
    align-items: center;
    font-size: 0.72rem;
    color: var(--muted);
  }
  .loop-row svg {
    width: 100%;
    height: 1.5rem;
  }
  .loop-row rect {
    fill: var(--accent);
    opacity: 0.8;
  }
  details {
    margin-top: 0.8rem;
  }
  summary {
    color: var(--muted);
    font-size: 0.8rem;
    cursor: pointer;
  }
  .setup {
    display: grid;
    grid-template-columns: minmax(8rem, max-content) 1fr;
    gap: 0.2rem 1rem;
    margin: 0.5rem 0 0;
    font-size: 0.78rem;
  }
  .setup dt {
    color: var(--muted);
  }
  .setup dd {
    margin: 0;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .runs {
    margin-top: 0.5rem;
  }
  .act {
    text-align: right;
  }
  .state.stopped,
  .state.busy {
    color: var(--warn);
  }
  @media (max-width: 560px) {
    .wide {
      display: none;
    }
    .setup {
      grid-template-columns: 1fr;
    }
    .setup dd {
      margin-bottom: 0.3rem;
    }
  }
</style>
