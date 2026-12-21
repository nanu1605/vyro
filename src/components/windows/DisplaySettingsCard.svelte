<script lang="ts">
  // Display settings (3.0, Displays tab): each display's resolution and refresh rate (kept only
  // once you say so: after 15 s the old mode comes back), HDR, brightness and which is the main
  // display. Scale and Night light only Windows Settings changes. On a Mac (3.2) the sizes are
  // what System Settings calls "looks like"; brightness, Night Shift and True Tone only System
  // Settings changes.
  import { onMount } from 'svelte';
  import Card from '../Card.svelte';
  import Dropdown from '../Dropdown.svelte';
  import Outcome from './Outcome.svelte';
  import { displayControls, MAC_PAGE, openWindowsSettings, OS, undoChange } from '../../controls';
  import { isMac } from '../../platform';
  import { attempt, change, outcome } from '../../windows-change.svelte';
  import type { DisplayControls, DisplayMode } from '../../types';

  let { names = {} }: { names?: Record<string, string> } = $props();

  let list = $state.raw<DisplayControls[] | null>(null);
  const o = $state(outcome());
  let picked = $state<Record<string, string>>({});
  /** A new mode on trial: its change, and the seconds left before it goes back. */
  let trial = $state<{ change: number; display: string; left: number } | null>(null);
  let dialog = $state<HTMLDialogElement | undefined>();
  let timer: ReturnType<typeof setInterval> | undefined;

  const key = (m: DisplayMode) => `${m.width}x${m.height}@${m.hz}`;
  // A Mac's built-in screen gives its modes no rate (0).
  const words = (m: DisplayMode) => `${isMac ? 'Looks like ' : ''}${m.width} × ${m.height}${m.hz ? `, ${m.hz} Hz` : ''}`;
  const nameOf = (d: DisplayControls, i: number) => names[d.display] ?? `Display ${i + 1}`;

  async function load(): Promise<void> {
    list = await displayControls().catch(() => []);
  }
  onMount(() => {
    void load();
    return () => clearInterval(timer);
  });

  async function applyMode(d: DisplayControls, name: string): Promise<void> {
    const m = d.modes.find((x) => key(x) === picked[d.display]);
    if (!m) return;
    const done = await change(o, { kind: 'displayMode', display: d.display, ...m }, name);
    await load();
    if (!done) return;
    trial = { change: done.change, display: d.display, left: 15 };
    dialog?.showModal();
    clearInterval(timer);
    timer = setInterval(() => {
      if (!trial) return clearInterval(timer);
      trial.left -= 1;
      if (trial.left <= 0) void revert();
    }, 1000);
  }
  function keep(): void {
    clearInterval(timer);
    trial = null;
    dialog?.close();
    o.note = 'Kept. Undo it in System, under Changes Clokrix made.';
  }
  async function revert(): Promise<void> {
    clearInterval(timer);
    const t = trial;
    trial = null;
    dialog?.close();
    if (t) await attempt(o, () => undoChange(t.change), 'The old mode is back.');
    picked = {};
    await load();
  }
</script>

<Card title="Display settings" id="disp-settings" subtitle={list ? `${list.length} ${list.length === 1 ? 'display' : 'displays'}` : null}>
  {#if !list}
    <p class="muted">Loading…</p>
  {:else if list.length === 0}
    <p class="muted">{OS} gave no display settings.</p>
  {:else}
    <div class="displays">
      {#each list as d, i (d.display)}
        {@const name = nameOf(d, i)}
        <section class="display" aria-labelledby="ds-{i}">
          <h3 id="ds-{i}">{name}{#if d.main}<span class="tag">Main display</span>{/if}</h3>
          <div class="row">
            <span class="what">Resolution and refresh rate</span>
            <div class="mode">
              <Dropdown
                label="Resolution and refresh rate, {name}"
                value={picked[d.display] ?? key(d.mode)}
                options={d.modes.map((m) => ({ value: key(m), label: words(m) }))}
                onchange={(v) => (picked[d.display] = v)}
                disabled={o.busy}
              />
              {#if picked[d.display] && picked[d.display] !== key(d.mode)}
                <button type="button" disabled={o.busy} onclick={() => void applyMode(d, name)}>Apply</button>
              {/if}
            </div>
          </div>
          {#if d.hdr != null}
            <label class="row" for="ds-hdr-{i}">
              <span class="what">HDR</span>
              <input id="ds-hdr-{i}" type="checkbox" class="switch" role="switch" checked={d.hdr} disabled={o.busy} onchange={async (e) => { await change(o, { kind: 'hdr', display: d.display, on: e.currentTarget.checked }, name); await load(); }} />
            </label>
          {/if}
          {#if d.brightness != null}
            <div class="row">
              <label class="what" for="ds-bright-{i}">Brightness</label>
              <span class="slider">
                <input id="ds-bright-{i}" type="range" min="0" max="100" step="1" value={d.brightness} disabled={o.busy} onchange={async (e) => { await change(o, { kind: 'brightness', display: d.display, percent: Number(e.currentTarget.value) }, name); await load(); }} />
                <output for="ds-bright-{i}">{d.brightness}%</output>
              </span>
            </div>
          {/if}
          {#if !d.main && list.length > 1}
            <div class="row">
              <span class="what">Main display<small>{isMac ? 'Where the menu bar and new windows go' : "Where the taskbar's clock and new windows go"}</small></span>
              <button type="button" disabled={o.busy} onclick={async () => { await change(o, { kind: 'mainDisplay', display: d.display }, name); await load(); }}>Make this the main display</button>
            </div>
          {/if}
        </section>
      {/each}
    </div>
    <Outcome {o} />
    {#if isMac}
      <p class="muted links">
        Brightness, Night Shift and True Tone only System Settings changes:
        <button type="button" class="link" onclick={() => void openWindowsSettings(MAC_PAGE.displays)}>Displays</button>
      </p>
    {:else}
      <p class="muted links">
        Scale and Night light only Windows Settings changes:
        <button type="button" class="link" onclick={() => void openWindowsSettings('ms-settings:display')}>Display</button>
        ·
        <button type="button" class="link" onclick={() => void openWindowsSettings('ms-settings:nightlight')}>Night light</button>
      </p>
    {/if}
  {/if}
</Card>

<dialog bind:this={dialog} class="keep glass-float" aria-labelledby="keep-title" aria-describedby="keep-line" oncancel={(e) => { e.preventDefault(); void revert(); }}>
  <h2 id="keep-title">Keep this display mode?</h2>
  <p id="keep-line" role="timer" aria-live="off">The old one comes back in {trial?.left ?? 0} s.</p>
  <div class="actions">
    <!-- svelte-ignore a11y_autofocus -->
    <button type="button" class="primary" autofocus onclick={keep}>Keep</button>
    <button type="button" onclick={() => void revert()}>Go back</button>
  </div>
</dialog>

<style>
  .displays {
    display: grid;
    gap: 1rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
  }
  .display {
    padding: 0.8rem 0.9rem;
    border-radius: 14px;
    background: var(--group-bg, transparent);
  }
  h3 {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin: 0 0 0.4rem;
    font-size: 0.9rem;
  }
  .tag {
    padding: 0.05rem 0.5rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--accent) 18%, transparent);
    color: var(--text);
    font-size: 0.7rem;
    font-weight: 500;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem 0.8rem;
    padding: 0.45rem 0;
    font-size: 0.84rem;
  }
  .what {
    color: var(--muted);
  }
  .what small {
    display: block;
    font-size: 0.74rem;
  }
  .mode,
  .slider {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  output {
    min-width: 3ch;
    font-variant-numeric: tabular-nums;
  }
  .links {
    margin-top: 0.6rem;
  }
  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent-text, var(--accent));
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
  .muted {
    color: var(--muted);
    font-size: 0.82rem;
  }
  .keep {
    max-width: min(24rem, calc(100vw - 2rem));
    padding: 1.2rem 1.3rem;
    border: 1px solid var(--glass-line, var(--line));
    border-radius: 18px;
    color: var(--text);
  }
  .keep h2 {
    margin: 0 0 0.4rem;
    font-size: 1rem;
  }
  .keep p {
    margin: 0 0 1rem;
    color: var(--muted);
    font-size: 0.86rem;
  }
  .actions {
    display: flex;
    gap: 0.5rem;
  }
</style>
