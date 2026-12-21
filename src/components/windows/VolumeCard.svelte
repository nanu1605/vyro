<script lang="ts">
  // Volume (3.0, Devices tab): each speaker's and microphone's volume and mute. Which one is the
  // default only Windows Settings changes; on a Mac (3.2) Clokrix changes it too.
  import { onMount } from 'svelte';
  import Card from '../Card.svelte';
  import Outcome from './Outcome.svelte';
  import { MAC_PAGE, openWindowsSettings, soundDevices } from '../../controls';
  import { isMac } from '../../platform';
  import { change, outcome } from '../../windows-change.svelte';
  import type { SoundDevice } from '../../types';

  let list = $state.raw<SoundDevice[] | null>(null);
  const o = $state(outcome());

  async function load(): Promise<void> {
    list = await soundDevices().catch(() => []);
  }
  onMount(() => void load());

  async function volume(d: SoundDevice, percent: number): Promise<void> {
    await change(o, { kind: 'volume', device: d.id, percent }, d.name);
    await load();
  }
  async function mute(d: SoundDevice): Promise<void> {
    await change(o, { kind: 'mute', device: d.id, on: !d.muted }, d.name);
    await load();
  }
  async function makeDefault(d: SoundDevice): Promise<void> {
    await change(o, { kind: 'defaultSound', device: d.id }, d.name);
    await load();
  }
</script>

<Card title="Volume" id="dev-volume" subtitle={list ? `${list.length} ${list.length === 1 ? 'device' : 'devices'}` : null}>
  {#if !list}
    <p class="muted">Loading…</p>
  {:else if list.length === 0}
    <p class="muted">No speakers or microphones are on.</p>
  {:else}
    <ul class="devices">
      {#each list as d, i (d.id)}
        <li>
          <label class="name" for="vol-{i}">
            {d.name}
            <small>{d.output ? (isMac ? 'Output' : 'Playback') : isMac ? 'Input' : 'Recording'}{d.default ? ' · default' : ''}{d.fixed ? ' · volume set on the device' : ''}</small>
          </label>
          <span class="level">
            {#if isMac && !d.default}
              <button type="button" disabled={o.busy} onclick={() => void makeDefault(d)} aria-label="Make {d.name} the default {d.output ? 'output' : 'input'}">Make default</button>
            {/if}
            <button type="button" class="mute" aria-pressed={d.muted} disabled={o.busy} onclick={() => void mute(d)}>{d.muted ? 'Muted' : 'Mute'}</button>
            {#if !d.fixed}
              <input id="vol-{i}" type="range" min="0" max="100" step="1" value={d.volume} disabled={o.busy} onchange={(e) => void volume(d, Number(e.currentTarget.value))} />
              <output for="vol-{i}">{d.volume}%</output>
            {/if}
          </span>
        </li>
      {/each}
    </ul>
    <Outcome {o} />
    {#if isMac}
      <p class="muted">Alert sounds and their volume are in <button type="button" class="link" onclick={() => void openWindowsSettings(MAC_PAGE.sound)}>System Settings → Sound</button>.</p>
    {:else}
      <p class="muted">The default speaker and microphone are set in <button type="button" class="link" onclick={() => void openWindowsSettings('ms-settings:sound')}>Windows Settings</button>.</p>
    {/if}
  {/if}
</Card>

<style>
  .devices {
    display: grid;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .devices li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem 1rem;
    padding: 0.55rem 0;
    border-top: 1px solid var(--glass-line, var(--line));
    font-size: 0.86rem;
  }
  .devices li:first-child {
    border-top: 0;
  }
  .name small {
    display: block;
    color: var(--muted);
    font-size: 0.76rem;
  }
  .level {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 0.6rem;
  }
  .level input {
    width: 10rem;
    max-width: 40vw;
  }
  output {
    min-width: 4ch;
    font-variant-numeric: tabular-nums;
    text-align: right;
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
