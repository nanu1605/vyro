<script lang="ts">
  // Widgets → Sensor screen (3.5): which display it fills, what it shows, and a preview in that
  // display's own shape. Its window is the app's (src-tauri/src/sensor_screen.rs).
  import { onMount } from 'svelte';
  import X from '@lucide/svelte/icons/x';
  import Card from './Card.svelte';
  import Dropdown from './Dropdown.svelte';
  import SensorFace from './SensorFace.svelte';
  import { readingDef } from '../dashboard';
  import { readingIds } from '../dashboard-edit';
  import { getSensorScreen, onSensorScreen, setSensorScreen } from '../ipc';
  import { DIMMEST, displayLabel, isAt, likely, MOST, type SensorScreenView } from '../sensor-screen';
  import type { SensorScreen, SensorSnapshot } from '../types';

  interface Props {
    snap: SensorSnapshot | null;
  }
  let { snap }: Props = $props();

  let v = $state.raw<SensorScreenView | null>(null);
  let failed = $state<string | null>(null);

  function read(): void {
    getSensorScreen()
      .then((x) => (v = x))
      .catch((e: unknown) => (failed = String(e)));
  }
  onMount(() => {
    read();
    let stop: (() => void) | undefined;
    let disposed = false;
    void onSensorScreen((x) => (v = x)).then((fn) => (disposed ? fn() : (stop = fn)));
    return () => {
      disposed = true;
      stop?.();
    };
  });

  async function save(patch: Partial<SensorScreen>): Promise<void> {
    if (!v) return;
    try {
      v = await setSensorScreen({ ...v.screen, ...patch });
      failed = null;
    } catch (e) {
      failed = String(e);
    }
  }

  const s = $derived(v?.screen ?? null);
  /** Where it is, or would go. */
  const chosen = $derived(s?.display ?? (v ? likely(v.displays) : null));
  const options = $derived.by(() => {
    const all = (v?.displays ?? []).map((d, i) => ({ value: d.name, label: displayLabel(d, i) }));
    // The one kept, while it is not connected.
    const kept = s?.display;
    if (kept && !v!.displays.some((d) => isAt(kept, d))) all.push({ value: kept.name, label: `${displayLabel(kept, 0)}${v!.connected ? '' : ' · not connected'}` });
    return all;
  });
  const onMain = $derived(v?.displays.some((d) => d.main && isAt(chosen, d)) ?? false);

  function choose(name: string): void {
    const d = v?.displays.find((x) => x.name === name);
    if (d) void save({ display: { name: d.name, width: d.width, height: d.height } });
  }
  function turn(on: boolean): void {
    if (!on) return void save({ on: false });
    if (chosen) void save({ on: true, display: { name: chosen.name, width: chosen.width, height: chosen.height } });
  }

  const free = $derived(readingIds(snap).filter((id) => s && !s.readings.includes(id) && !id.startsWith('game.')));
  const label = (id: string): string => readingDef(id, snap)?.label ?? id;
</script>

<Card title="Sensor screen" id="sensor-screen" subtitle={!s ? null : !s.on ? 'Off' : v?.connected ? 'On' : 'On, when its display is connected'}>
  <p class="note">Fills a small display in your case, or a second one, with the readings you choose. It starts with Clokrix, and goes and comes back with its display.</p>
  {#if v && s}
    {#if v.displays.length < 2 && !s.display}
      <p>Connect a second display to use it. With one display, it would cover your desktop.</p>
    {/if}
    <div class="two">
      <div class="shape" style:aspect-ratio="{chosen?.width ?? 1920} / {chosen?.height ?? 480}" class:tall={(chosen?.height ?? 0) > (chosen?.width ?? 1)}>
        <SensorFace screen={s} {snap} />
      </div>
      <div class="form">
        <label class="row">
          <span>Display</span>
          <Dropdown value={chosen?.name ?? null} {options} onchange={(name) => name && choose(name)} />
        </label>
        {#if onMain}<p class="warn">This is your main display: it would cover your desktop. Esc or a double click turns it off.</p>{/if}
        <label class="row tick"><input type="checkbox" checked={s.clock} onchange={(e) => void save({ clock: e.currentTarget.checked })} /> The time and date</label>
        <label class="row tick"><input type="checkbox" checked={s.game} onchange={(e) => void save({ game: e.currentTarget.checked })} /> The frame rate, while a game runs</label>
        <label class="row tick"><input type="checkbox" checked={s.onTop} onchange={(e) => void save({ onTop: e.currentTarget.checked })} /> In front of other windows on that display</label>
        <label class="row">
          <span>Brightness</span>
          <input type="range" min={DIMMEST} max="100" step="5" value={s.brightness} oninput={(e) => (v = { ...v!, screen: { ...s, brightness: Number(e.currentTarget.value) } })} onchange={(e) => void save({ brightness: Number(e.currentTarget.value) })} />
          <span class="pct">{s.brightness}%</span>
        </label>
        <ul class="picked" aria-label="Readings on the sensor screen">
          {#each s.readings as id (id)}
            <li>{label(id)}<button type="button" aria-label="Remove {label(id)}" onclick={() => void save({ readings: s.readings.filter((r) => r !== id) })}><X size={13} aria-hidden="true" /></button></li>
          {/each}
        </ul>
        {#if s.readings.length < MOST && free.length}
          <label class="row">
            <span>Add a reading</span>
            <Dropdown value={null} options={[{ value: null, label: 'Choose one' }, ...free.map((id): { value: string | null; label: string } => ({ value: id, label: label(id) }))]} onchange={(id) => id && void save({ readings: [...s.readings, id] })} />
          </label>
        {/if}
      </div>
    </div>
    <div class="actions">
      <button type="button" class:primary={!s.on} disabled={!s.on && !chosen} onclick={() => turn(!s.on)}>{s.on ? 'Turn it off' : 'Show it on that display'}</button>
    </div>
  {:else if !failed}
    <p class="note" role="status">Finding your displays…</p>
  {/if}
  {#if failed}<p class="err" role="alert">{failed}</p>{/if}
</Card>

<style>
  p {
    margin: 0 0 0.7rem;
    font-size: 0.85rem;
  }
  .note {
    color: var(--muted);
  }
  .warn {
    color: var(--warn);
  }
  .err {
    margin-top: 0.7rem;
    color: var(--hot);
  }
  .two {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    align-items: start;
    gap: 1rem 1.4rem;
  }
  .shape {
    overflow: hidden;
    width: 100%;
    border: 1px solid var(--glass-line, var(--line));
    border-radius: 10px;
    background: var(--bg);
  }
  .shape.tall {
    width: auto;
    max-width: 100%;
    height: 24rem;
    justify-self: center;
  }
  .form {
    display: grid;
    gap: 0.6rem;
    font-size: 0.85rem;
  }
  .form p {
    margin: 0;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.55rem;
  }
  .tick {
    flex-wrap: nowrap;
  }
  input[type='range'] {
    flex: 1;
    min-width: 6rem;
    max-width: 14rem;
    accent-color: var(--accent);
  }
  .pct {
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .picked {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .picked li {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.2rem 0.3rem 0.2rem 0.7rem;
    border: 1px solid var(--glass-line, var(--line));
    border-radius: 999px;
    font-size: 0.8rem;
  }
  .picked button {
    display: grid;
    width: 1.5rem;
    height: 1.5rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--muted);
    cursor: pointer;
    place-items: center;
  }
  .picked button:hover {
    color: var(--hot);
  }
  .actions {
    margin-top: 0.9rem;
  }
  .actions button {
    padding: 0.45rem 1rem;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--bg);
    color: var(--text);
    font: inherit;
    font-size: 0.85rem;
    cursor: pointer;
  }
  .actions .primary {
    border-color: color-mix(in srgb, var(--accent) 60%, var(--line));
    background: color-mix(in srgb, var(--accent) 16%, var(--bg));
    font-weight: 600;
  }
  .actions button:disabled {
    cursor: default;
    opacity: 0.55;
  }
</style>
