<script lang="ts">
  // Power (3.0, System tab): Windows 11's power mode, the power plan, when the screen turns off
  // and the PC sleeps, and what the lid and power button do, plugged in and on battery.
  import { onMount } from 'svelte';
  import Card from '../Card.svelte';
  import Dropdown from '../Dropdown.svelte';
  import Outcome from './Outcome.svelte';
  import { lens } from '../../lens-action';
  import { MINUTE_CHOICES, minutesWords, MODE_LABEL, openWindowsSettings, powerSettings } from '../../controls';
  import { change, outcome } from '../../windows-change.svelte';
  import type { ButtonAction, PowerMode, PowerSettings, PowerSource, Timeout, Button } from '../../types';

  let st = $state.raw<PowerSettings | null>(null);
  let failed = $state(false);
  const o = $state(outcome());

  async function load(): Promise<void> {
    try {
      st = await powerSettings();
    } catch {
      failed = true;
    }
  }
  onMount(() => void load());

  const MODES: PowerMode[] = ['efficiency', 'balanced', 'performance'];
  const minuteOptions = MINUTE_CHOICES.map((m) => ({ value: m, label: minutesWords(m) }));
  const ACTIONS: Array<{ value: ButtonAction; label: string }> = [
    { value: 'nothing', label: 'Do nothing' },
    { value: 'sleep', label: 'Sleep' },
    { value: 'hibernate', label: 'Hibernate' },
    { value: 'shutDown', label: 'Shut down' },
  ];
  const buttonActions = [...ACTIONS, { value: 'displayOff' as ButtonAction, label: 'Turn off the display' }];

  async function setMode(mode: PowerMode): Promise<void> {
    if (await change(o, { kind: 'powerMode', mode })) await load();
  }
  async function setPlan(plan: string): Promise<void> {
    const name = st?.plans.find((p) => p.guid === plan)?.name;
    if (await change(o, { kind: 'powerPlan', plan }, name)) await load();
  }
  async function setTime(what: Timeout, on: PowerSource, minutes: number): Promise<void> {
    if (await change(o, { kind: 'powerTimeout', what, on, minutes })) await load();
  }
  async function setAction(button: Button, on: PowerSource, action: ButtonAction): Promise<void> {
    if (await change(o, { kind: 'powerButton', button, on, action })) await load();
  }
</script>

<Card title="Power" id="sys-power-settings" subtitle={st ? (st.mode ? MODE_LABEL[st.mode] : (st.plans.find((p) => p.active)?.name ?? null)) : null}>
  {#if failed}
    <p class="muted">Windows did not give its power settings.</p>
  {:else if !st}
    <p class="muted">Loading…</p>
  {:else}
    {@const s = st}
    <div class="field">
      <span class="label" id="power-mode-label">Power mode</span>
      {#if s.modes}
        <div class="segmented" role="group" aria-labelledby="power-mode-label" use:lens>
          {#each MODES as m (m)}
            <button type="button" aria-pressed={s.mode === m} disabled={o.busy} onclick={() => void setMode(m)}>{MODE_LABEL[m]}</button>
          {/each}
        </div>
      {:else}
        <button type="button" onclick={() => void openWindowsSettings('ms-settings:powersleep')}>Open Windows Settings</button>
      {/if}
    </div>
    <div class="grid">
      <label for="power-plan">Power plan</label>
      <div class="both">
        <Dropdown id="power-plan" value={s.plans.find((p) => p.active)?.guid ?? ''} options={s.plans.map((p) => ({ value: p.guid, label: p.name }))} onchange={(v) => void setPlan(v)} disabled={o.busy} />
      </div>
      {#if s.battery}
        <span></span><span class="head">Plugged in</span><span class="head">On battery</span>
      {/if}
      {#each [['screen', 'Turn the screen off after', s.screen], ['sleep', 'Sleep after', s.sleep]] as const as [what, label, t] (what)}
        <span class="row-label">{label}</span>
        <Dropdown label="{label}, plugged in" value={t.ac} options={minuteOptions} onchange={(v) => void setTime(what, 'ac', v)} disabled={o.busy} />
        {#if t.dc != null}
          <Dropdown label="{label}, on battery" value={t.dc} options={minuteOptions} onchange={(v) => void setTime(what, 'dc', v)} disabled={o.busy} />
        {:else}
          <span></span>
        {/if}
      {/each}
      {#if s.lid}
        <span class="row-label">Closing the lid</span>
        <Dropdown label="Closing the lid, plugged in" value={s.lid.ac} options={ACTIONS} onchange={(v) => void setAction('lid', 'ac', v)} disabled={o.busy} />
        {#if s.lid.dc}
          <Dropdown label="Closing the lid, on battery" value={s.lid.dc} options={ACTIONS} onchange={(v) => void setAction('lid', 'dc', v)} disabled={o.busy} />
        {:else}<span></span>{/if}
      {/if}
      <span class="row-label">The power button</span>
      <Dropdown label="The power button, plugged in" value={s.button.ac} options={buttonActions} onchange={(v) => void setAction('power', 'ac', v)} disabled={o.busy} />
      {#if s.button.dc}
        <Dropdown label="The power button, on battery" value={s.button.dc} options={buttonActions} onchange={(v) => void setAction('power', 'dc', v)} disabled={o.busy} />
      {:else}<span></span>{/if}
    </div>
    <Outcome {o} />
  {/if}
</Card>

<style>
  .field {
    display: grid;
    gap: 0.45rem;
    margin-bottom: 0.9rem;
  }
  .label,
  .row-label,
  .grid > label {
    color: var(--muted);
    font-size: 0.82rem;
  }
  .grid {
    display: grid;
    grid-template-columns: minmax(8rem, 1.2fr) minmax(0, 1fr) minmax(0, 1fr);
    align-items: center;
    gap: 0.5rem 0.75rem;
  }
  .both {
    grid-column: span 2;
  }
  .head {
    color: var(--muted);
    font-size: 0.72rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .muted {
    color: var(--muted);
    font-size: 0.85rem;
  }
  @container (max-width: 26rem) {
    .grid {
      grid-template-columns: 1fr;
    }
    .both {
      grid-column: auto;
    }
  }
</style>
