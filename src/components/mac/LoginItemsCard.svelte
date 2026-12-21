<script lang="ts">
  // Open at Login (3.2, System tab): the apps that open when you log in, as System Events lists
  // them (macOS asks once before Clokrix controls System Events, so Clokrix asks only when you
  // do), and your launch agents, what System Settings calls "Allow in the Background". A login
  // item turned off is removed, and its Undo adds it back; an agent is turned off or on for you,
  // from your next login.
  import { untrack } from 'svelte';
  import Card from '../Card.svelte';
  import Outcome from '../windows/Outcome.svelte';
  import { errorWords, MAC_PAGE, macStartup, openWindowsSettings } from '../../controls';
  import { change, changes, outcome } from '../../windows-change.svelte';
  import type { MacStartup } from '../../types';

  /** Once System Events has answered on this Mac, the list is read without asking first. */
  const ASKED = 'clokrix.mac.systemEventsAllowed';
  const remembered = (): boolean => {
    try {
      return localStorage.getItem(ASKED) === '1';
    } catch {
      return false;
    }
  };

  let st = $state.raw<MacStartup | null>(null);
  let asked = $state(false);
  let failed = $state(false);
  const o = $state(outcome());

  async function load(items = asked): Promise<void> {
    try {
      st = await macStartup(items);
      asked = items;
      if (items && !st.itemsError) {
        try {
          localStorage.setItem(ASKED, '1');
        } catch {
          // A private window keeps nothing: Clokrix asks again next time.
        }
      }
    } catch {
      failed = true;
    }
  }
  // Read again after every change, an Undo in "Changes Clokrix made" too; at first, the login
  // items only if System Events answered here before.
  let first = true;
  $effect(() => {
    void changes.n;
    const items = untrack(() => asked) || (first && remembered());
    first = false;
    void load(items);
  });

  async function itemOff(path: string, name: string): Promise<void> {
    await change(o, { kind: 'loginItem', path, on: false }, name);
  }
  async function agent(label: string, on: boolean): Promise<void> {
    await change(o, { kind: 'launchAgent', label, on }, label);
  }
</script>

<Card title="Open at Login" id="sys-login" subtitle={st ? `${st.agents.filter((a) => a.on).length + st.items.length} on` : null}>
  {#if failed}
    <p class="muted">macOS did not say what opens at login.</p>
  {:else if !st}
    <p class="muted">Loading…</p>
  {:else}
    {@const s = st}
    <h3 class="group-title" id="login-items-title">Apps</h3>
    {#if !asked}
      <div class="row">
        <span class="what">The apps that open when you log in<small>macOS asks once before Clokrix reads them from System Events.</small></span>
        <button type="button" disabled={o.busy} onclick={() => void load(true)}>Show them</button>
      </div>
    {:else if s.itemsError}
      <div class="row">
        <span class="what">Not listed<small>{errorWords(s.itemsError)}</small></span>
        {#if s.itemsError.kind === 'notAllowed'}
          <button type="button" onclick={() => void openWindowsSettings(MAC_PAGE.automation)}>Allow in System Settings…</button>
        {/if}
      </div>
    {:else if s.items.length === 0}
      <p class="muted">No apps open at login.</p>
    {:else}
      <ul class="list" aria-labelledby="login-items-title">
        {#each s.items as i (i.path)}
          <li>
            <span class="what">{i.name}<small>{i.path}{i.hidden ? ' · opens hidden' : ''}</small></span>
            <button type="button" disabled={o.busy} onclick={() => void itemOff(i.path, i.name)} aria-label="Stop {i.name} opening at login">Turn off</button>
          </li>
        {/each}
      </ul>
    {/if}

    <h3 class="group-title" id="agents-title">Allowed in the background</h3>
    {#if s.agents.length === 0}
      <p class="muted">No launch agents of your apps.</p>
    {:else}
      <ul class="list" aria-labelledby="agents-title">
        {#each s.agents as a, n (a.label)}
          <li>
            <label class="what" for="agent-{n}">{a.label}<small>{a.program ?? 'No program named'}{a.forAll ? ' · installed for every user, changed here for you' : ''}</small></label>
            <input id="agent-{n}" type="checkbox" class="switch" role="switch" checked={a.on} disabled={o.busy} onchange={(e) => void agent(a.label, e.currentTarget.checked)} />
          </li>
        {/each}
      </ul>
    {/if}
    <Outcome {o} />
    <p class="muted">
      An agent turned on or off takes effect from your next login. Clokrix's own is in Settings → General. The rest is in
      <button type="button" class="link" onclick={() => void openWindowsSettings(MAC_PAGE.loginItems)}>System Settings → Login Items</button>.
    </p>
  {/if}
</Card>

<style>
  .list {
    display: grid;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .row,
  .list li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem 1rem;
    padding: 0.5rem 0;
    border-top: 1px solid var(--glass-line, var(--line));
    font-size: 0.86rem;
  }
  .list li:first-child {
    border-top: 0;
  }
  .what {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .what small {
    display: block;
    color: var(--muted);
    font-size: 0.76rem;
  }
  .group-title {
    margin: 0.9rem 0 0.2rem;
    color: var(--muted);
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .group-title:first-child {
    margin-top: 0;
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
</style>
