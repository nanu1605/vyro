<script lang="ts">
  // macOS appearance (3.2, System tab): Light or Dark for all of macOS, through System Events
  // (macOS asks once before Clokrix controls it). Auto, which changes through the day, is set in
  // System Settings; choosing Light or Dark here may turn it off.
  import Card from '../Card.svelte';
  import Outcome from '../windows/Outcome.svelte';
  import { lens } from '../../lens-action';
  import { MAC_PAGE, macAppearance, openWindowsSettings } from '../../controls';
  import { change, changes, outcome } from '../../windows-change.svelte';
  import type { MacAppearance } from '../../types';

  let st = $state.raw<MacAppearance | null>(null);
  let failed = $state(false);
  const o = $state(outcome());

  async function load(): Promise<void> {
    try {
      st = await macAppearance();
    } catch {
      failed = true;
    }
  }
  // Read again after every change, an Undo in "Changes Clokrix made" too.
  $effect(() => {
    void changes.n;
    void load();
  });

  async function set(dark: boolean): Promise<void> {
    await change(o, { kind: 'appearance', dark });
  }
</script>

<Card title="macOS appearance" id="sys-look" subtitle={st ? (st.look === 'auto' ? `Auto (${st.dark ? 'Dark' : 'Light'} now)` : st.dark ? 'Dark' : 'Light') : null}>
  {#if failed}
    <p class="muted">macOS did not say how it looks.</p>
  {:else if !st}
    <p class="muted">Loading…</p>
  {:else}
    {@const s = st}
    <div class="segmented" role="group" aria-label="macOS appearance" use:lens>
      <button type="button" aria-pressed={s.look !== 'auto' && !s.dark} disabled={o.busy} onclick={() => void set(false)}>Light</button>
      <button type="button" aria-pressed={s.look !== 'auto' && s.dark} disabled={o.busy} onclick={() => void set(true)}>Dark</button>
    </div>
    <Outcome {o} />
    <p class="muted">
      {#if s.look === 'auto'}macOS changes it through the day (Auto).{/if}
      Clokrix's own look is in Settings → Appearance. Auto and the accent colour are in
      <button type="button" class="link" onclick={() => void openWindowsSettings(MAC_PAGE.appearance)}>System Settings → Appearance</button>.
    </p>
  {/if}
</Card>

<style>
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
