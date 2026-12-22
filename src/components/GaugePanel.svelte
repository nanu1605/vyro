<script lang="ts">
  import { onMount } from 'svelte';
  import { onRestored } from '../canvas';
  import { FACE, GAUGE_ASPECT, Gauge } from '../gauge';
  import { Tween, animator } from '../anim';
  import { Ring, drawSparkline } from '../sparkline';
  import { fmt } from '../format';
  import { onTheme } from '../themes';

  interface Props {
    label: string;
    /** Snapshot timestamp; a new value marks a new sample even if readings repeat. */
    ts: number;
    usage: number | null;
    mhz: number | null;
    detail?: string | null;
  }
  let { label, ts, usage, mhz, detail = null }: Props = $props();

  const SPARK_POINTS = 60;
  let dial: HTMLCanvasElement;
  let spark: HTMLCanvasElement;
  let gauge: Gauge | null = null;
  const tUsage = new Tween(0);
  const tMhz = new Tween(0);
  const recent = new Ring(SPARK_POINTS);

  function frame(dt: number): boolean {
    // Hidden tab: skip drawing and let the loop sleep; the resize observer wakes it on show.
    if (dial.offsetParent === null) return false;
    const snap = animator.snap;
    const a = tUsage.step(dt, snap, animator.tau);
    const b = tMhz.step(dt, snap, animator.tau);
    gauge?.draw(usage == null ? null : tUsage.cur, mhz == null ? null : tMhz.cur);
    return a || b;
  }

  function redrawSpark(): void {
    const ctx = spark?.getContext('2d');
    if (!ctx) return;
    const { width, height } = spark.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    if (spark.width !== Math.round(width * dpr)) {
      spark.width = Math.round(width * dpr);
      spark.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const color = getComputedStyle(spark).getPropertyValue('--accent-fill').trim() || '#4cc9f0';
    drawSparkline(ctx, width, height, recent.values(), SPARK_POINTS, { color, min: 0, max: 100 });
  }

  onMount(() => {
    gauge = new Gauge(dial, { label });
    const ro = new ResizeObserver(() => {
      gauge?.resize();
      frame(0);
      redrawSpark();
      animator.wake();
    });
    ro.observe(dial);
    ro.observe(spark);
    const off = animator.add(frame);
    const offDial = onRestored(dial, () => frame(0));
    const offSpark = onRestored(spark, redrawSpark);
    // The dial caches its colours; a new theme reads them again.
    const offTheme = onTheme(() => {
      gauge?.resize();
      frame(0);
      redrawSpark();
      animator.wake();
    });
    return () => {
      ro.disconnect();
      off();
      offDial();
      offSpark();
      offTheme();
    };
  });

  $effect(() => {
    void ts;
    if (usage != null) tUsage.set(usage);
    if (mhz != null) tMhz.set(mhz);
    recent.push(usage);
    redrawSpark();
    animator.wake();
  });
</script>

<section class="panel gauge-panel" aria-label="{label} utilization">
  <div class="dial" style:aspect-ratio="1 / {GAUGE_ASPECT}" role="img" aria-label="{label} {fmt(usage)}% at {fmt(mhz)} MHz">
    <svg class="face" viewBox={FACE.viewBox} aria-hidden="true">
      <path class="track" d={FACE.track} stroke-width={FACE.width} />
      <path class="tick" d={FACE.minor} />
      <path class="tick major" d={FACE.major} />
      {#each FACE.labels as l (l.text)}<text x={l.x} y={l.y}>{l.text}</text>{/each}
    </svg>
    <canvas bind:this={dial} aria-hidden="true"></canvas>
  </div>
  <div class="spark-row">
    <span class="spark-label">60 s</span>
    <canvas class="spark" bind:this={spark} aria-hidden="true"></canvas>
  </div>
  {#if detail}<p class="detail" title={detail}>{detail}</p>{/if}
</section>

<style>
  .gauge-panel {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
  }
  .dial {
    position: relative;
    width: 100%;
    max-width: 22rem;
  }
  .dial canvas,
  .face {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
  }
  .face {
    fill: none;
  }
  .track {
    stroke: var(--gauge-track);
    stroke-linecap: round;
  }
  .tick {
    stroke: var(--gauge-tick);
    stroke-width: 1px;
    vector-effect: non-scaling-stroke;
  }
  .major {
    stroke-width: 2px;
  }
  .face text {
    fill: var(--muted);
    font: 500 4.2px var(--font-num);
    text-anchor: middle;
    dominant-baseline: central;
  }
  .spark-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
  }
  .spark-label {
    color: var(--muted);
    font-size: 0.7rem;
  }
  .spark {
    flex: 1;
    height: 2.5rem;
    min-width: 0;
  }
  /* One line (1.2), so the two gauges side by side stay one height. */
  .detail {
    max-width: 100%;
    margin: 0;
    overflow: hidden;
    color: var(--muted);
    font-size: 0.8rem;
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
