<script lang="ts">
  // Battery health (3.0, Devices tab, on a PC with a battery): what it still holds of its first
  // capacity, its charge cycles, the rate it charges or drains at, the time left, and its
  // capacity week by week (kept by the service).
  import { onMount } from 'svelte';
  import Card from '../Card.svelte';
  import { batteryHistory, batteryInfo, openWindowsSettings } from '../../controls';
  import { fmtDate } from '../../format';
  import { isMac } from '../../platform';
  import type { BatteryHealth, CapacityPoint } from '../../types';

  let list = $state.raw<BatteryHealth[] | null>(null);
  let weeks = $state.raw<CapacityPoint[]>([]);
  let hover = $state<number | null>(null);

  onMount(() => {
    batteryInfo()
      .then((b) => (list = b))
      .catch(() => (list = []));
    batteryHistory()
      .then((h) => (weeks = h))
      .catch(() => {});
  });

  const wh = (b: BatteryHealth, v: number | null) =>
    v == null ? '—' : b.relative ? `${v}` : b.mah ? `${v.toLocaleString()} mAh` : `${(v / 1000).toFixed(1)} Wh`;
  const time = (m: number | null) => (m == null ? null : m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);
  function verdict(h: number | null): string {
    if (h == null) return 'Its driver gives no capacities';
    if (h >= 80) return 'Good: it holds most of what it did new';
    if (h >= 60) return 'Worn: it runs out noticeably sooner than new';
    return 'Very worn: worth replacing';
  }

  // The weekly chart: full capacity as a share of the design, one line.
  const W = 320;
  const H = 96;
  const pts = $derived(weeks.map((p) => ({ ts: p.ts, pct: (p.full / p.designed) * 100, cycles: p.cycles })));
  const lo = $derived(Math.min(...pts.map((p) => p.pct), 100) - 2);
  const hi = $derived(Math.max(...pts.map((p) => p.pct), lo + 4) + 1);
  const x = (i: number) => (pts.length < 2 ? W / 2 : 8 + (i * (W - 16)) / (pts.length - 1));
  const y = (pct: number) => 6 + ((hi - pct) * (H - 18)) / (hi - lo);
  const path = $derived(pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.pct).toFixed(1)}`).join(' '));
</script>

{#if list && list.length}
  {#each list as b, n (n)}
    <Card title="Battery health" id={n ? `dev-battery-${n}` : 'dev-battery'} subtitle={b.health != null ? `${b.health}% of its first capacity` : (b.name ?? null)}>
      <p class="verdict">{verdict(b.health)}</p>
      <dl class="facts">
        <div><dt>Holds now</dt><dd>{wh(b, b.full)}<small>of {wh(b, b.designed)} new</small></dd></div>
        <div><dt>Charge cycles</dt><dd>{b.cycles ?? '—'}</dd></div>
        <div>
          <dt>{b.charging ? 'Charging at' : b.plugged ? 'Plugged in' : 'Draining at'}</dt>
          <dd>{b.rate != null && b.rate !== 0 ? `${(Math.abs(b.rate) / 1000).toFixed(1)} W` : '—'}{#if time(b.minutes)}<small>{b.charging ? `full in ${time(b.minutes)}` : `${time(b.minutes)} left`}</small>{/if}</dd>
        </div>
        <div><dt>Charge</dt><dd>{wh(b, b.now)}</dd></div>
      </dl>
      {#if pts.length >= 2}
        <h3 class="group-title" id="battery-weeks">Capacity, week by week</h3>
        <figure class="chart" aria-labelledby="battery-weeks">
          <svg viewBox="0 0 {W} {H}" role="img" aria-label="Capacity from {pts[0]!.pct.toFixed(0)}% to {pts.at(-1)!.pct.toFixed(0)}% of new over {pts.length} weeks" onpointerleave={() => (hover = null)}>
            <line class="grid" x1="0" x2={W} y1={y(hi - 1)} y2={y(hi - 1)} />
            <line class="grid" x1="0" x2={W} y1={y(lo + 2)} y2={y(lo + 2)} />
            <path d={path} class="line" />
            {#each pts as p, i (p.ts)}
              <rect class="hit" x={x(i) - (W / pts.length) / 2} y="0" width={W / pts.length} height={H} onpointerenter={() => (hover = i)} role="presentation" />
            {/each}
            {#if hover != null}
              {@const p = pts[hover]!}
              <line class="cross" x1={x(hover)} x2={x(hover)} y1="0" y2={H - 12} />
              <circle cx={x(hover)} cy={y(p.pct)} r="4" class="dot" />
            {/if}
          </svg>
          <figcaption class="axis">
            <span>{fmtDate(pts[0]!.ts)}</span>
            {#if hover != null}<span class="tip">{fmtDate(pts[hover]!.ts)}: {pts[hover]!.pct.toFixed(1)}%{pts[hover]!.cycles != null ? `, ${pts[hover]!.cycles} cycles` : ''}</span>{/if}
            <span>{fmtDate(pts.at(-1)!.ts)}</span>
          </figcaption>
        </figure>
        <details class="table">
          <summary>As a table</summary>
          <table>
            <thead><tr><th scope="col">Week of</th><th scope="col">Holds</th><th scope="col">Cycles</th></tr></thead>
            <tbody>
              {#each pts as p (p.ts)}<tr><td>{fmtDate(p.ts)}</td><td>{p.pct.toFixed(1)}%</td><td>{p.cycles ?? '—'}</td></tr>{/each}
            </tbody>
          </table>
        </details>
      {:else}
        <p class="muted">Its capacity is kept once a week; the change shows here over the weeks.</p>
      {/if}
      {#if isMac}
        <p class="muted">Low Power Mode and Optimised Battery Charging are in System Settings, under Battery.</p>
      {:else}
        <p class="muted">Battery saver and charge limits are in <button type="button" class="link" onclick={() => void openWindowsSettings('ms-settings:batterysaver')}>Windows Settings</button> or the laptop maker's app.</p>
      {/if}
    </Card>
  {/each}
{/if}

<style>
  .verdict {
    margin: 0 0 0.6rem;
    font-size: 0.9rem;
  }
  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
    gap: 0.6rem 1rem;
    margin: 0;
  }
  .facts dt {
    color: var(--muted);
    font-size: 0.74rem;
  }
  .facts dd {
    margin: 0.1rem 0 0;
    font-size: 1.05rem;
    font-variant-numeric: tabular-nums;
  }
  .facts small {
    display: block;
    color: var(--muted);
    font-size: 0.74rem;
  }
  .group-title {
    margin: 1rem 0 0.4rem;
    color: var(--muted);
    font-size: 0.72rem;
    font-weight: 500;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .chart {
    margin: 0;
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
  }
  .grid {
    stroke: var(--glass-line, var(--line));
    stroke-width: 1;
  }
  .line {
    fill: none;
    stroke: var(--accent);
    stroke-width: 2;
    stroke-linejoin: round;
  }
  .hit {
    fill: transparent;
  }
  .cross {
    stroke: var(--muted);
    stroke-dasharray: 2 3;
  }
  .dot {
    fill: var(--accent);
    stroke: var(--surface, var(--bg));
    stroke-width: 2;
  }
  .axis {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    color: var(--muted);
    font-size: 0.72rem;
  }
  .tip {
    color: var(--text);
  }
  .table summary {
    margin-top: 0.4rem;
    color: var(--muted);
    font-size: 0.78rem;
    cursor: pointer;
  }
  table {
    width: 100%;
    margin-top: 0.4rem;
    border-collapse: collapse;
    font-size: 0.78rem;
  }
  th,
  td {
    padding: 0.25rem 0.4rem;
    text-align: left;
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
    margin: 0.6rem 0 0;
    color: var(--muted);
    font-size: 0.8rem;
  }
</style>
