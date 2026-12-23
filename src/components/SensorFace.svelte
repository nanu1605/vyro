<script lang="ts">
  // What the sensor screen (3.5) shows, at whatever size it is given: a dial for each reading, the
  // time, and a game's frame rate while one is measured. Drawn by its own window, and small, as
  // the preview on Widgets.
  import { untrack } from 'svelte';
  import { NOT_REPORTED, readingDef, readingView } from '../dashboard';
  import { fmt } from '../format';
  import { prefs } from '../prefs.svelte';
  import { drift, gridFor, tilesOf } from '../sensor-screen';
  import type { SensorScreen, SensorSnapshot } from '../types';

  interface Props {
    screen: SensorScreen;
    snap: SensorSnapshot | null;
  }
  let { screen, snap }: Props = $props();

  /** It does not ask PawnIO: a missing reading is just not reported. */
  const QUIET = { cpu: NOT_REPORTED, board: NOT_REPORTED };
  let w = $state(0);
  let h = $state(0);

  let now = $state(new Date());
  $effect(() => {
    const t = setInterval(() => (now = new Date()), 1000);
    return () => clearInterval(t);
  });
  /** "09:26", with "AM" apart where the clock has 12 hours. */
  const time = $derived.by(() => {
    const parts = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).formatToParts(now);
    const half = parts.find((p) => p.type === 'dayPeriod')?.value ?? '';
    return { half, text: parts.filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim() };
  });
  const date = $derived(now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }));
  const moved = $derived(drift(Math.floor(now.getTime() / 60_000)));

  /** A line no wider than its tile, as the longest dates would be ("Wednesday, September 30",
   * "quarta-feira, 23 de dezembro"). Scaled, so that its own width stays the one measured. */
  function fits(line: HTMLElement) {
    const tile = line.closest<HTMLElement>('.tile');
    if (!tile) return;
    const ro = new ResizeObserver(() => {
      const k = tile.clientWidth / line.offsetWidth;
      line.style.transform = k < 1 ? `scale(${k})` : '';
    });
    ro.observe(line);
    ro.observe(tile);
    return { destroy: () => ro.disconnect() };
  }

  const game = $derived(snap?.game && snap.game.state === 'capturing' ? snap.game : null);
  const tiles = $derived(tilesOf(screen, game !== null));
  const grid = $derived(gridFor(tiles.length, w || 1920, h || 480));

  const R = 82;
  const ARC = (270 / 360) * 2 * Math.PI * R;
  /** The most each has shown, for the ones without a fixed top. */
  let peaks = $state<Record<string, number>>({});
  $effect(() => {
    const at = snap;
    if (!at) return;
    const seen = screen.readings.map((id) => [id, readingDef(id, at)?.value(at) ?? 0] as const);
    untrack(() => {
      for (const [id, v] of seen) if (v > (peaks[id] ?? 0)) peaks[id] = v;
    });
  });
  function reading(id: string) {
    const r = readingDef(id, snap);
    if (!r) return null;
    const v = readingView(r, snap, QUIET, prefs.temperatureUnit);
    const top = v.unit === '%' ? 100 : v.hot != null ? v.hot * 1.1 : Math.max(1, (peaks[id] ?? 1) * 1.15);
    const level = v.value == null ? 'na' : v.hot != null && v.value >= v.hot ? 'hot' : v.warn != null && v.value >= v.warn ? 'warn' : 'ok';
    const text = fmt(v.value, r.digits);
    return { label: r.label, unit: v.unit, text, level, part: v.value == null ? 0 : Math.max(0, Math.min(1, v.value / top)), px: text.length <= 4 ? 58 : Math.round((58 * 4) / text.length) };
  }
</script>

<div
  class="face"
  bind:clientWidth={w}
  bind:clientHeight={h}
  style:--cols={grid.cols}
  style:--rows={grid.rows}
  style:opacity={screen.brightness / 100}
  style:transform="translate({moved.x}px, {moved.y}px)"
>
  {#each tiles as t (t.kind === 'reading' ? t.id : '')}
    <div class="tile">
      {#if t.kind === 'words'}
        <div class="words" class:both={t.clock && t.game}>
          {#if t.clock}
            <b class="time" use:fits>{time.text}{#if time.half}<small>{time.half}</small>{/if}</b>
            <span class="date" use:fits>{date}</span>
          {/if}
          {#if t.game}
            <b class="time fps" use:fits>{fmt(game?.fps)}</b>
            <span class="date" use:fits>FPS{game?.low1Fps != null ? ` · 1% low ${fmt(game.low1Fps)}` : ''}</span>
          {/if}
        </div>
      {:else}
        {@const r = reading(t.id)}
        {#if r}
          <svg viewBox="0 0 200 200" role="img" aria-label="{r.label}: {r.text} {r.unit}">
            <circle cx="100" cy="104" r={R} class="track" stroke-dasharray="{ARC} 999" transform="rotate(135 100 104)" />
            <circle cx="100" cy="104" r={R} class="value {r.level}" stroke-dasharray="{ARC * r.part} 999" transform="rotate(135 100 104)" />
            <text x="100" y="112" class="big" style:font-size="{r.px}px">{r.text}</text>
            <text x="100" y="140" class="unit">{r.unit}</text>
            <text x="100" y="186" class="label">{r.label}</text>
          </svg>
        {:else}
          <p class="date">A reading this version of Clokrix does not know</p>
        {/if}
      {/if}
    </div>
  {:else}
    <p class="date">Choose readings on Widgets.</p>
  {/each}
</div>

<style>
  .face {
    display: grid;
    width: 100%;
    height: 100%;
    box-sizing: border-box;
    padding: 1.5%;
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
    grid-template-rows: repeat(var(--rows), minmax(0, 1fr));
    gap: 1%;
    color: var(--text);
    place-items: stretch;
  }
  .tile {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
    min-height: 0;
    container-type: size;
    place-items: center;
  }
  svg {
    width: min(100cqw, 100cqh);
    height: min(100cqw, 100cqh);
  }
  circle {
    fill: none;
    stroke-linecap: round;
    stroke-width: 13;
  }
  .track {
    stroke: color-mix(in srgb, var(--text) 12%, transparent);
  }
  .value {
    stroke: var(--accent-fill);
    transition: stroke-dasharray var(--dur-3, 0.5s) var(--ease-out, ease-out);
  }
  .value.warn {
    stroke: var(--warn);
  }
  .value.hot {
    stroke: var(--hot);
  }
  .value.na {
    stroke: transparent;
  }
  text {
    fill: var(--text);
    text-anchor: middle;
  }
  .big {
    font-family: var(--font-num);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .unit,
  .label {
    fill: var(--muted);
    font-size: 18px;
  }
  .words {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
    gap: 0.2em;
    max-width: 100%;
    font-size: min(8.4cqw, 20cqh);
    text-align: center;
    white-space: nowrap;
  }
  .words.both {
    font-size: min(8.4cqw, 9.5cqh);
  }
  .time {
    font-family: var(--font-num);
    font-size: 3.1em;
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }
  .time small {
    margin-left: 0.2em;
    color: var(--muted);
    font-size: 0.35em;
    font-weight: 600;
  }
  .fps {
    margin-top: 0.12em;
    color: var(--accent-gpu);
    font-size: 4em;
  }
  .date {
    margin: 0;
    color: var(--muted);
    font-size: 0.95em;
  }
</style>
