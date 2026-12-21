<script lang="ts">
  // Wi-Fi, Bluetooth and DNS (3.0, Network tab): the radios on and off, the Wi-Fi networks in
  // range (a saved one joined from here), each adapter's DNS servers (through the service), and
  // flushing Windows' DNS cache. Airplane mode only Windows changes. On a Mac (3.2): Wi-Fi on or
  // off, each network service's DNS and flushing the cache (both after macOS's password window);
  // Bluetooth, and choosing a network (its name needs Location access), are System Settings'.
  import { onMount } from 'svelte';
  import Card from '../Card.svelte';
  import Dropdown from '../Dropdown.svelte';
  import Outcome from './Outcome.svelte';
  import { connectWifi, dnsAdapters, flushDns, MAC_PAGE, openWindowsSettings, radioStates, wifiNetworks } from '../../controls';
  import { isMac } from '../../platform';
  import { attempt, change, outcome } from '../../windows-change.svelte';
  import type { DnsAdapter, DnsChoice, RadioState, WifiNetwork } from '../../types';

  let radios = $state.raw<RadioState[]>([]);
  let wifi = $state.raw<WifiNetwork[]>([]);
  let dns = $state.raw<DnsAdapter[]>([]);
  let loaded = $state(false);
  const o = $state(outcome());
  let custom = $state<Record<string, string>>({});

  async function load(): Promise<void> {
    const [r, w, d] = await Promise.all([radioStates().catch(() => []), wifiNetworks().catch(() => []), dnsAdapters().catch(() => [])]);
    radios = r;
    wifi = w;
    dns = d;
    loaded = true;
  }
  onMount(() => void load());

  const RADIO = { wifi: 'Wi-Fi', bluetooth: 'Bluetooth' } as const;
  type Kind = DnsChoice['kind'];
  const DNS: Array<{ value: Kind; label: string }> = [
    { value: 'automatic', label: 'Automatic (from the network)' },
    { value: 'cloudflare', label: 'Cloudflare (1.1.1.1)' },
    { value: 'google', label: 'Google (8.8.8.8)' },
    { value: 'custom', label: 'Your own…' },
  ];

  async function setDns(a: DnsAdapter, kind: Kind): Promise<void> {
    if (kind === 'custom') {
      custom[a.adapter] = a.dns.kind === 'custom' ? a.dns.servers.join(', ') : '';
      return;
    }
    delete custom[a.adapter];
    await change(o, { kind: 'dns', adapter: a.adapter, dns: { kind } as DnsChoice }, a.name);
    await load();
  }
  async function saveCustom(a: DnsAdapter): Promise<void> {
    const servers = (custom[a.adapter] ?? '').split(/[\s,]+/).filter(Boolean);
    if (await change(o, { kind: 'dns', adapter: a.adapter, dns: { kind: 'custom', servers } }, a.name)) delete custom[a.adapter];
    await load();
  }
  const bars = (signal: number) => (signal >= 75 ? 'Strong' : signal >= 45 ? 'Good' : 'Weak');
</script>

<Card title="Wi-Fi, Bluetooth and DNS" id="net-controls" subtitle={wifi.find((n) => n.connected)?.ssid ?? null}>
  {#if !loaded}
    <p class="muted">Loading…</p>
  {:else}
    <div class="rows">
      {#each radios as r (r.radio)}
        {#if isMac && r.radio === 'bluetooth'}
          <div class="row">
            <span class="what">Bluetooth<small>{r.on ? 'On' : 'Off'}</small></span>
            <button type="button" onclick={() => void openWindowsSettings(MAC_PAGE.bluetooth)}>Change in System Settings…</button>
          </div>
        {:else}
        <label class="row" for="radio-{r.radio}">
          <span class="what">{RADIO[r.radio]}{#if r.held}<small>Off by a switch on the PC, or Airplane mode</small>{/if}</span>
          <input id="radio-{r.radio}" type="checkbox" class="switch" role="switch" checked={r.on} disabled={o.busy || r.held} onchange={async (e) => { await change(o, { kind: 'radio', radio: r.radio, on: e.currentTarget.checked }); await load(); }} />
        </label>
        {/if}
      {/each}
    </div>
    {#if isMac}
      <p class="muted">Choose a Wi-Fi network from the menu bar or in <button type="button" class="link" onclick={() => void openWindowsSettings(MAC_PAGE.wifi)}>System Settings → Wi-Fi</button>: macOS gives network names only to apps with Location access.</p>
    {/if}

    {#if wifi.length}
      <h3 class="group-title" id="wifi-title">Wi-Fi networks</h3>
      <ul class="networks" aria-labelledby="wifi-title">
        {#each wifi.slice(0, 8) as n (n.ssid)}
          <li>
            <span class="what">{n.ssid}<small>{bars(n.signal)} signal{n.secure ? '' : ' · open network'}{n.profile ? ' · saved' : ''}</small></span>
            {#if n.connected}
              <span class="tag">Connected</span>
            {:else if n.profile}
              <button type="button" disabled={o.busy} onclick={async () => { await attempt(o, () => connectWifi(n.profile!), `Connecting to ${n.ssid}…`); await load(); }}>Connect</button>
            {/if}
          </li>
        {/each}
      </ul>
      <p class="muted">A network not saved yet is joined from <button type="button" class="link" onclick={() => void openWindowsSettings('ms-availablenetworks:')}>Windows' list</button>, where its password goes.</p>
    {/if}

    {#if dns.length}
      <h3 class="group-title">DNS</h3>
      {#if isMac}
        <p class="muted">macOS asks for an administrator's password to change these.</p>
      {/if}
      <div class="rows">
        {#each dns as a, i (a.adapter)}
          <div class="row">
            <span class="what">{a.name}</span>
            <Dropdown label="DNS servers for {a.name}" value={a.adapter in custom ? 'custom' : a.dns.kind} options={DNS} onchange={(v) => void setDns(a, v)} disabled={o.busy} />
          </div>
          {#if a.adapter in custom}
            <div class="row custom">
              <label class="what" for="dns-{i}">One or two addresses</label>
              <span class="pair">
                <input id="dns-{i}" type="text" inputmode="decimal" placeholder="9.9.9.9, 149.112.112.112" bind:value={custom[a.adapter]} />
                <button type="button" disabled={o.busy} onclick={() => void saveCustom(a)}>Save</button>
              </span>
            </div>
          {/if}
        {/each}
      </div>
    {/if}

    <div class="actions">
      <button type="button" disabled={o.busy} onclick={() => void attempt(o, flushDns, `${isMac ? 'macOS' : 'Windows'} forgot the names it had looked up.`)}>Flush DNS</button>
      {#if !isMac}
        <button type="button" onclick={() => void openWindowsSettings('ms-settings:network-airplanemode')}>Airplane mode…</button>
      {/if}
    </div>
    <Outcome {o} />
  {/if}
</Card>

<style>
  .rows,
  .networks {
    display: grid;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .row,
  .networks li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem 1rem;
    padding: 0.5rem 0;
    border-top: 1px solid var(--glass-line, var(--line));
    font-size: 0.86rem;
  }
  .row:first-child,
  .networks li:first-child {
    border-top: 0;
  }
  label.row {
    cursor: pointer;
  }
  .custom {
    border-top: 0;
    padding-top: 0;
  }
  .what small {
    display: block;
    color: var(--muted);
    font-size: 0.76rem;
  }
  .pair {
    display: flex;
    gap: 0.4rem;
  }
  .pair input {
    min-width: 0;
    width: 14rem;
    max-width: 100%;
    padding: 0.35rem 0.6rem;
    border: 1px solid var(--glass-line, var(--line));
    border-radius: 10px;
    background: transparent;
    color: var(--text);
    font: inherit;
  }
  .tag {
    padding: 0.05rem 0.55rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--accent) 18%, transparent);
    font-size: 0.74rem;
  }
  .group-title {
    margin: 1rem 0 0.3rem;
    color: var(--muted);
    font-size: 0.72rem;
    font-weight: 500;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.9rem;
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
    margin: 0.4rem 0 0;
    color: var(--muted);
    font-size: 0.8rem;
  }
</style>
