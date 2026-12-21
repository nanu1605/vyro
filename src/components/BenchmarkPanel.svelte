<script lang="ts">
  import BenchResult from './bench/BenchResult.svelte';
  import { isMac } from '../platform';
  import Sheet from './glass/Sheet.svelte';
  import {
    deleteBenchmark,
    getBenchmarkPreflight,
    getBenchmarkProgress,
    getBenchmarkRun,
    getBenchmarkRuns,
    onBenchDone,
    onBenchProgress,
    startBenchmark,
    stopBenchmark,
  } from '../ipc';
  import { AREAS, MODES, fmtDuration, fmtMetric, fmtValue, headline } from '../bench';
  import { scrollable } from '../scrollable';
  import { tempText } from '../prefs.svelte';
  import type { BenchMode, BenchProgress, BenchRun, Preflight, RunSummary } from '../types';

  interface Props {
    active: boolean;
  }
  let { active }: Props = $props();

  let mode = $state<BenchMode>('quick');
  let pre = $state.raw<Preflight | null>(null);
  let progress = $state.raw<BenchProgress | null>(null);
  let runs = $state.raw<RunSummary[]>([]);
  let selected = $state<number | null>(null);
  let run = $state.raw<BenchRun | null>(null);
  let error = $state<string | null>(null);
  let starting = $state(false);
  let confirmDelete = $state<number | null>(null);

  async function loadRuns(pick?: number): Promise<void> {
    try {
      runs = await getBenchmarkRuns();
      if (pick != null) selected = pick;
      else if (selected == null || !runs.some((r) => r.id === selected)) selected = runs[0]?.id ?? null;
    } catch (e) {
      error = String(e);
    }
  }

  function refresh(): void {
    getBenchmarkPreflight()
      .then((p) => (pre = p))
      .catch((e: unknown) => (error = String(e)));
  }

  $effect(() => {
    if (!active) return;
    refresh();
    void loadRuns();
    void getBenchmarkProgress().then((p) => p && (progress = p));
    // The start checks follow the PC (a game starting, temperatures) while nothing runs.
    const t = setInterval(() => {
      if (!progress) refresh();
    }, 5000);
    const offs = [
      onBenchProgress((p) => (progress = p)),
      onBenchDone((r) => {
        progress = null;
        void loadRuns(r.id || undefined);
        refresh();
      }),
    ];
    return () => {
      clearInterval(t);
      for (const o of offs) void o.then((off) => off());
    };
  });

  $effect(() => {
    const id = selected;
    if (id == null) {
      run = null;
      return;
    }
    let gone = false;
    void getBenchmarkRun(id).then((r) => {
      if (!gone) run = r;
    });
    return () => {
      gone = true;
    };
  });

  // A run from the list in a window of its own (3.0), grown out of its row.
  let opened = $state<{ id: number; from: { x: number; y: number } } | null>(null);
  let openedRun = $state.raw<BenchRun | null>(null);
  function openRun(id: number, e: MouseEvent): void {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    opened = { id, from: { x: r.left + r.width / 2, y: r.top + r.height / 2 } };
  }
  $effect(() => {
    const id = opened?.id;
    openedRun = null;
    if (id == null) return;
    let gone = false;
    void getBenchmarkRun(id).then((r) => {
      if (!gone) openedRun = r;
    });
    return () => {
      gone = true;
    };
  });

  async function start(): Promise<void> {
    starting = true;
    error = null;
    try {
      await startBenchmark(mode);
      progress = (await getBenchmarkProgress()) ?? {
        mode,
        area: null,
        step: 'Settling',
        done: 0,
        elapsed: 0,
        planned: mode === 'quick' ? (pre?.quickSecs ?? 0) : (pre?.fullSecs ?? 0),
        finished: [],
      };
    } catch (e) {
      error = String(e);
      refresh();
    } finally {
      starting = false;
    }
  }

  async function remove(id: number): Promise<void> {
    if (confirmDelete !== id) {
      confirmDelete = id;
      return;
    }
    confirmDelete = null;
    try {
      await deleteBenchmark(id);
      if (selected === id) selected = null;
      if (opened?.id === id) opened = null;
      await loadRuns();
    } catch (e) {
      error = String(e);
    }
  }

  function when(ts: number): string {
    const d = new Date(ts * 1000);
    const today = new Date().toDateString() === d.toDateString();
    return d.toLocaleString(
      undefined,
      today ? { hour: '2-digit', minute: '2-digit' } : { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' },
    );
  }

  const MODE_IDS: BenchMode[] = ['quick', 'full'];
  const statusOf = (r: RunSummary) => (r.status === 'completed' ? (r.busy ? 'Busy PC' : 'Completed') : 'Stopped');
</script>

<section class="bench" aria-labelledby="bench-title">
  <header class="intro on-page">
    <h2 id="bench-title">Benchmark</h2>
    <p class="fine">
      Runs Clokrix's own workloads and compares the result with this PC's earlier runs. Each area runs three passes; a
      difference counts only beyond their spread. The numbers are not comparable with other tools or other PCs.
    </p>
  </header>

  {#if progress}
    <div class="card running" role="region" aria-labelledby="run-title">
      <div class="row">
        <div>
          <h3 id="run-title">
            {MODES[progress.mode].label} run · {progress.area ? AREAS[progress.area].label : progress.step || 'Finishing'}
          </h3>
          <p class="fine" aria-live="polite">
            {progress.step || 'Working out the results'} · {fmtDuration(progress.elapsed)} of about {fmtDuration(progress.planned)}
          </p>
        </div>
        <button type="button" class="danger" onclick={() => void stopBenchmark()}>Stop</button>
      </div>
      <div
        class="bar"
        role="progressbar"
        aria-label="Benchmark progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress.done * 100)}
      >
        <span style="transform: scaleX({Math.max(0, Math.min(1, progress.done))})"></span>
      </div>
      <p class="fine">
        {isMac ? 'The CPU runs' : 'The CPU and GPU run'} at full load. Closing the Clokrix window or quitting stops the run; so does any temperature
        reaching Health's problem limit.
      </p>
      {#if progress.finished.length}
        <ul class="done">
          {#each progress.finished as a (a.area)}
            <li>
              <b>{AREAS[a.area].label}</b>
              <span>{a.missing ? tempText(a.missing) : a.metrics.filter((m) => m.better !== 'shown').map(fmtMetric).join(' · ')}</span>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {:else}
    <div class="card start">
      <fieldset class="modes">
        <legend>Mode</legend>
        {#each MODE_IDS as m (m)}
          <label class="mode" class:on={mode === m}>
            <input type="radio" name="bench-mode" value={m} bind:group={mode} />
            <span class="what">
              <b>{MODES[m].label}</b>
              {#if pre}<span class="time">about {fmtDuration(m === 'quick' ? pre.quickSecs : pre.fullSecs)}</span>{/if}
              <small>{MODES[m].what}</small>
            </span>
          </label>
        {/each}
      </fieldset>
      <p class="fine">
        {#if isMac}
          Uses {pre?.drive ?? 'the drive with the temporary folder'} (about 3 GiB written) and loads the CPU fully. The
          GPU test is Windows' only for now (it draws with Direct3D).
        {:else}
          Uses {pre?.gpu ?? 'no Direct3D 11 GPU'} and {pre?.drive ?? 'the drive with the temporary folder'} (about 3 GiB
          written). Loads the CPU and GPU fully; the Benchmark profile is in force meanwhile.
        {/if}
      </p>
      {#each pre?.blockers ?? [] as b (b)}<p class="blocker" role="alert">{tempText(b)}</p>{/each}
      {#each pre?.notes ?? [] as n (n)}<p class="note">{n}</p>{/each}
      <div class="row actions">
        <button type="button" class="primary" disabled={!pre || pre.blockers.length > 0 || starting} onclick={start}>
          Start {MODES[mode].label.toLowerCase()} run
        </button>
      </div>
    </div>
  {/if}
  {#if error}<p class="blocker" role="alert">{error}</p>{/if}

  {#if run}
    <BenchResult {run} {runs} />
  {/if}

  <section class="card list" aria-labelledby="runs-title">
    <h3 id="runs-title">Runs on this PC</h3>
    {#if !runs.length}
      <p class="fine">No runs yet. The first one becomes the baseline later runs compare with.</p>
    {:else}
      <div class="table-wrap" use:scrollable role="region" aria-label="Runs, table">
      <table class="runs">
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col" class="wide">Mode</th>
            <th scope="col" class="num">CPU multi</th>
            <th scope="col" class="num wide">Graphics</th>
            <th scope="col">Result</th>
            <th scope="col"><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {#each runs as r (r.id)}
            {@const cpu = headline(r, 'cpu.multi')}
            {@const fps = headline(r, 'gfx.fps')}
            <tr class:sel={r.id === opened?.id}>
              <td>
                <button
                  type="button"
                  class="link"
                  aria-haspopup="dialog"
                  aria-label="The run of {when(r.ts)}: its results"
                  onclick={(e) => openRun(r.id, e)}>{when(r.ts)}</button
                >
              </td>
              <td class="wide">{MODES[r.mode].label}</td>
              <td class="num">{cpu == null ? '—' : fmtValue(cpu, 'pts')}</td>
              <td class="num wide">{fps == null ? '—' : `${fmtValue(fps, 'fps')} fps`}</td>
              <td>
                <span class="state {r.status} " class:busy={r.busy}>{statusOf(r)}</span>{#if r.errors}<span class="chip fail small"
                    >{r.errors} err</span
                  >{/if}
              </td>
              <td class="act">
                <button
                  type="button"
                  class="ghost"
                  class:danger={confirmDelete === r.id}
                  aria-label={confirmDelete === r.id ? `Confirm deleting the run of ${when(r.ts)}` : `Delete the run of ${when(r.ts)}`}
                  onclick={() => remove(r.id)}
                  onblur={() => confirmDelete === r.id && (confirmDelete = null)}>{confirmDelete === r.id ? 'Confirm' : 'Delete'}</button
                >
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      </div>
    {/if}
  </section>
</section>

{#if opened}
  <Sheet
    title={openedRun ? `${MODES[openedRun.mode].label} run · ${when(openedRun.ts)}` : 'Benchmark run'}
    line={openedRun ? (openedRun.status === 'completed' ? (openedRun.busy ? 'Completed on a busy PC' : 'Completed') : 'Stopped') : null}
    width={64}
    from={opened.from}
    onclosed={() => (opened = null)}
  >
    <div class="sheet-body">
      {#if openedRun}
        <BenchResult run={openedRun} {runs} bare />
        <div class="sheet-actions">
          <button
            type="button"
            class:danger={confirmDelete === openedRun.id}
            onclick={() => openedRun && void remove(openedRun.id)}
            onblur={() => openedRun && confirmDelete === openedRun.id && (confirmDelete = null)}
            >{confirmDelete === openedRun.id ? 'Confirm: delete this run' : 'Delete this run'}</button
          >
        </div>
      {:else}
        <p class="fine" role="status">Loading the run…</p>
      {/if}
    </div>
  </Sheet>
{/if}

<style>
  /* A run in a window of its own (3.0). */
  .sheet-body {
    display: grid;
    gap: 0.8rem;
    padding: 1rem 1.25rem 1.25rem;
  }
  .sheet-actions {
    display: flex;
    justify-content: flex-end;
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
  h2 {
    margin: 0;
    font-size: 1.1rem;
  }
  h3 {
    margin: 0;
    font-size: 0.95rem;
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
  button {
    padding: 0.32rem 0.65rem;
    border: 1px solid var(--line);
    border-radius: 7px;
    background: var(--bg);
    color: var(--text);
    font: inherit;
    font-size: 0.8rem;
    cursor: pointer;
  }
  button:hover:not(:disabled) {
    border-color: var(--muted);
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  button.primary {
    border-color: color-mix(in srgb, var(--accent) 55%, var(--line));
    background: color-mix(in srgb, var(--accent) 16%, var(--bg));
  }
  button.danger {
    border-color: var(--hot);
    color: var(--hot);
  }
  button.ghost {
    padding: 0.15rem 0.45rem;
    font-size: 0.74rem;
  }
  button.link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .modes {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
    gap: 0.6rem;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 0.4rem;
    color: var(--muted);
    font-size: 0.74rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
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
  .mode input {
    margin-top: 0.2rem;
  }
  .what {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 0.5rem;
    align-items: baseline;
    min-width: 0;
  }
  .what small {
    flex-basis: 100%;
    color: var(--muted);
    font-size: 0.76rem;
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
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent);
    transform-origin: left;
    transition: transform 0.25s linear;
  }
  .done {
    display: grid;
    gap: 0.2rem;
    margin: 0.6rem 0 0;
    padding: 0;
    list-style: none;
    font-size: 0.8rem;
  }
  .done li {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 0.6rem;
  }
  .done span {
    color: var(--muted);
    font-family: var(--font-num);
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
  .summary {
    margin: 0;
    font-size: 0.85rem;
    font-weight: 600;
  }
  .between {
    margin-top: 0.6rem;
    font-size: 0.8rem;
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
  .setup {
    display: grid;
    grid-template-columns: minmax(8rem, max-content) 1fr;
    gap: 0.2rem 1rem;
    margin: 0.5rem 0 0;
    font-size: 0.78rem;
  }
  .runs {
    margin-top: 0.5rem;
  }
  .runs th + th,
  .runs td + td {
    padding-left: 0.8rem;
  }
  .runs thead th {
    color: var(--muted);
    font-size: 0.72rem;
    font-weight: 600;
    border-bottom: 1px solid var(--line);
  }
  .runs td {
    border-bottom: 1px solid color-mix(in srgb, var(--line) 50%, transparent);
  }
  .runs tr.sel td {
    background: color-mix(in srgb, var(--accent) 7%, transparent);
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
  }
</style>
