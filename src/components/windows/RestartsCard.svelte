<script lang="ts">
  // Restarts and updates (3.0, Health): why the PC restarted (the event log's own records, in
  // plain words), what woke it, whether Windows Update waits for a restart, and how old the
  // graphics driver is, with its maker's driver page.
  import { onMount } from 'svelte';
  import { restarts, updateRestart, openWindowsSettings } from '../../controls';
  import { getHardwareId, getSystemInfo } from '../../ipc';
  import { fmtDateTime } from '../../format';
  import type { GpuId, PowerEvent, Restart } from '../../types';

  let list = $state.raw<Restart[] | null>(null);
  let wakes = $state.raw<PowerEvent[]>([]);
  let waiting = $state(false);
  let gpus = $state.raw<GpuId[]>([]);

  onMount(() => {
    restarts()
      .then((r) => (list = r))
      .catch(() => (list = []));
    updateRestart()
      .then((w) => (waiting = w))
      .catch(() => {});
    getSystemInfo()
      .then((s) => (wakes = s.powerEvents.filter((e) => e.kind === 'wake' && e.detail)))
      .catch(() => {});
    getHardwareId()
      .then((h) => (gpus = h.gpus))
      .catch(() => {});
  });

  function headline(r: Restart): string {
    switch (r.why.kind) {
      case 'stopCode':
        return `Blue screen: ${r.why.name || `stop code 0x${r.why.code.toString(16).toUpperCase()}`}`;
      case 'powerLost':
        return 'Started again without shutting down';
      case 'asked':
        return `${r.why.restart ? 'Restarted' : 'Shut down'} by ${r.why.by}`;
      default:
        return 'The last shutdown was unexpected';
    }
  }
  function detail(r: Restart): string {
    switch (r.why.kind) {
      case 'stopCode':
        return r.why.words;
      case 'powerLost':
        return 'The power was cut, the power button held, or the PC froze and was reset. If it keeps happening: the power supply, heat, or an unstable overclock.';
      case 'asked':
        return r.why.reason;
      default:
        return 'Windows recorded nothing more about it.';
    }
  }
  /** Months since a driver date ("2026-09-14" or "9/14/2026"). */
  function age(date: string | null): number | null {
    if (!date) return null;
    const t = Date.parse(date);
    if (Number.isNaN(t)) return null;
    return Math.max(0, Math.floor((Date.now() - t) / (30.44 * 86_400_000)));
  }
  const DRIVER_PAGE: Record<string, string> = {
    nvidia: 'https://www.nvidia.com/en-us/drivers/',
    amd: 'https://www.amd.com/en/support/download/drivers.html',
    intel: 'https://www.intel.com/content/www/us/en/download-center/home.html',
  };
</script>

<section class="restarts" aria-labelledby="restarts-title">
  <h2 id="restarts-title">Restarts and updates</h2>

  {#if waiting}
    <div class="banner" role="status">
      <span>Windows Update has installed updates and waits for a restart.</span>
      <button type="button" onclick={() => void openWindowsSettings('ms-settings:windowsupdate')}>Open Windows Update</button>
    </div>
  {/if}

  <h3 class="group-title" id="why-title">Why the PC restarted</h3>
  {#if !list}
    <p class="muted">Reading the event log…</p>
  {:else if list.length === 0}
    <p class="muted">No unplanned restarts in the event log.</p>
  {:else}
    <ol class="list" aria-labelledby="why-title">
      {#each list as r (r.at)}
        <li class={r.why.kind}>
          <time datetime={new Date(r.at * 1000).toISOString()}>{fmtDateTime(r.at)}</time>
          <b>{headline(r)}</b>
          <span>{detail(r)}</span>
        </li>
      {/each}
    </ol>
  {/if}

  {#if wakes.length}
    <h3 class="group-title" id="wake-title">What woke the PC</h3>
    <ol class="list" aria-labelledby="wake-title">
      {#each wakes.slice(0, 5) as w (w.ts)}
        <li>
          <time datetime={new Date(w.ts * 1000).toISOString()}>{fmtDateTime(w.ts)}</time>
          <span>{w.detail?.replace(/^wake source:\s*/i, '')}</span>
        </li>
      {/each}
    </ol>
  {/if}

  {#if gpus.length}
    <h3 class="group-title">Graphics driver</h3>
    <ul class="list">
      {#each gpus as g (g.name)}
        {@const months = age(g.driverDate)}
        {@const page = DRIVER_PAGE[(g.vendor ?? '').toLowerCase().split(' ')[0] ?? '']}
        <li>
          <b>{g.name}</b>
          <span>
            {g.vendorDriverVersion ?? g.driverVersion ?? 'Version unknown'}{#if g.driverDate}, from {g.driverDate}{/if}{#if months != null && months >= 6} · {months} months old: a newer one may fix crashes and add speed{/if}
          </span>
          {#if page}<a href={page} target="_blank" rel="noreferrer">The maker's drivers</a>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  h2 {
    margin: 0 0 0.6rem;
    font-size: 1rem;
  }
  .banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    margin-bottom: 0.8rem;
    padding: 0.7rem 0.9rem;
    border-radius: 12px;
    background: color-mix(in srgb, var(--accent) 14%, transparent);
    font-size: 0.86rem;
  }
  .group-title {
    margin: 1rem 0 0.4rem;
    color: var(--muted);
    font-size: 0.72rem;
    font-weight: 500;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .list {
    display: grid;
    gap: 0;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .list li {
    display: grid;
    gap: 0.15rem;
    padding: 0.55rem 0;
    border-top: 1px solid var(--glass-line, var(--line));
    font-size: 0.85rem;
  }
  .list li:first-child {
    border-top: 0;
  }
  .list span {
    color: var(--muted);
    font-size: 0.8rem;
  }
  time {
    color: var(--muted);
    font-size: 0.74rem;
  }
  a {
    color: var(--accent-text, var(--accent));
    font-size: 0.8rem;
  }
  .muted {
    color: var(--muted);
    font-size: 0.82rem;
  }
</style>
