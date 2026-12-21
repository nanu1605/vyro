<script lang="ts">
  // Battery, or Energy on a desktop Mac (3.2, System tab): Low Power Mode (or the energy mode
  // where a Mac has High Power too), when the display turns off and the Mac sleeps, and Wake for
  // network access, on battery and on the power adapter. macOS takes these only from an
  // administrator, so each change comes after its password window.
  import Card from '../Card.svelte';
  import Dropdown from '../Dropdown.svelte';
  import Outcome from '../windows/Outcome.svelte';
  import { MAC_PAGE, macEnergy, minutesWords, openWindowsSettings } from '../../controls';
  import { change, changes, outcome } from '../../windows-change.svelte';
  import type { MacEnergy, MacEnergySource, PowerSource } from '../../types';

  let list = $state.raw<MacEnergySource[] | null>(null);
  let failed = $state(false);
  const o = $state(outcome());

  async function load(): Promise<void> {
    try {
      list = await macEnergy();
    } catch {
      failed = true;
    }
  }
  // Read again after every change, an Undo in "Changes Clokrix made" too.
  $effect(() => {
    void changes.n;
    void load();
  });

  /** What System Settings offers, with Never first. */
  const MINUTES = [0, 1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180];
  const minuteOptions = MINUTES.map((m) => ({ value: m, label: minutesWords(m) }));
  const MODES = [
    { value: 0, label: 'Automatic' },
    { value: 1, label: 'Low Power' },
    { value: 2, label: 'High Power' },
  ];
  const HEAD: Record<PowerSource, string> = { dc: 'On battery', ac: 'On the power adapter' };

  const battery = $derived(list?.some((s) => s.on === 'dc') ?? false);
  const sources = $derived((list ?? []).filter((s): s is MacEnergySource & { on: PowerSource } => s.on != null));

  async function set(what: MacEnergy, on: PowerSource, value: number): Promise<void> {
    await change(o, { kind: 'macEnergy', what, on, value });
  }
</script>

<Card title={battery ? 'Battery' : 'Energy'} id="sys-power-settings" subtitle={sources.some((s) => s.lowPower || s.powerMode === 1) ? 'Low Power Mode on' : null}>
  {#if failed}
    <p class="muted">macOS did not give its energy settings.</p>
  {:else if !list}
    <p class="muted">Loading…</p>
  {:else if sources.length === 0}
    <p class="muted">macOS gave no energy settings here.</p>
  {:else}
    <div class="grid" style="--cols: {sources.length}">
      {#if sources.length > 1}
        <span></span>
        {#each sources as s (s.on)}<span class="head">{HEAD[s.on]}</span>{/each}
      {/if}
      {#if sources.some((s) => s.powerMode != null)}
        <span class="row-label">Energy mode</span>
        {#each sources as s (s.on)}
          {#if s.powerMode != null}
            <Dropdown label="Energy mode, {HEAD[s.on].toLowerCase()}" value={s.powerMode} options={MODES} onchange={(v) => void set('powerMode', s.on, v)} disabled={o.busy} />
          {:else}<span></span>{/if}
        {/each}
      {:else if sources.some((s) => s.lowPower != null)}
        <span class="row-label">Low Power Mode</span>
        {#each sources as s (s.on)}
          {#if s.lowPower != null}
            <input type="checkbox" class="switch" role="switch" aria-label="Low Power Mode, {HEAD[s.on].toLowerCase()}" checked={s.lowPower} disabled={o.busy} onchange={(e) => void set('lowPower', s.on, e.currentTarget.checked ? 1 : 0)} />
          {:else}<span></span>{/if}
        {/each}
      {/if}
      {#each [['displaySleep', 'Turn the display off after'], ['sleep', 'Sleep after']] as const as [what, label] (what)}
        {#if sources.some((s) => s[what] != null)}
          <span class="row-label">{label}</span>
          {#each sources as s (s.on)}
            {@const v = s[what]}
            {#if v != null}
              <Dropdown label="{label}, {HEAD[s.on].toLowerCase()}" value={v} options={MINUTES.includes(v) ? minuteOptions : [...minuteOptions, { value: v, label: minutesWords(v) }]} onchange={(m) => void set(what, s.on, m)} disabled={o.busy} />
            {:else}<span></span>{/if}
          {/each}
        {/if}
      {/each}
      {#if sources.some((s) => s.wakeForNetwork != null)}
        <span class="row-label">Wake for network access</span>
        {#each sources as s (s.on)}
          {#if s.wakeForNetwork != null}
            <input type="checkbox" class="switch" role="switch" aria-label="Wake for network access, {HEAD[s.on].toLowerCase()}" checked={s.wakeForNetwork} disabled={o.busy} onchange={(e) => void set('wakeForNetwork', s.on, e.currentTarget.checked ? 1 : 0)} />
          {:else}<span></span>{/if}
        {/each}
      {/if}
    </div>
    <Outcome {o} />
    <p class="muted">
      macOS asks for an administrator's password to change these. The rest is in
      <button type="button" class="link" onclick={() => void openWindowsSettings(battery ? MAC_PAGE.battery : MAC_PAGE.lockScreen)}>System Settings</button>.
    </p>
  {/if}
</Card>

<style>
  .grid {
    display: grid;
    grid-template-columns: minmax(8rem, 1.2fr) repeat(var(--cols), minmax(0, 1fr));
    align-items: center;
    gap: 0.5rem 0.75rem;
  }
  .row-label {
    color: var(--muted);
    font-size: 0.82rem;
  }
  .head {
    color: var(--muted);
    font-size: 0.72rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .muted {
    margin: 0.6rem 0 0;
    color: var(--muted);
    font-size: 0.82rem;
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
  @container (max-width: 26rem) {
    .grid {
      grid-template-columns: 1fr;
    }
  }
</style>
