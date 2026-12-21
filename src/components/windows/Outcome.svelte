<script lang="ts">
  // A card's line after a change: what was done, or why not, with the settings page (Windows
  // Settings', or a Mac's System Settings') where only it changes this.
  import { openWindowsSettings, SETTINGS_APP } from '../../controls';
  import type { Outcome } from '../../windows-change.svelte';

  let { o }: { o: Outcome } = $props();
</script>

<p class="outcome" class:error={o.error} role="status">
  {o.note}
  {#if o.page}
    <button type="button" class="link" onclick={() => void openWindowsSettings(o.page!)}>Open {SETTINGS_APP}</button>
  {/if}
</p>

<style>
  .outcome {
    min-height: 1.2em;
    margin: 0.6rem 0 0;
    color: var(--muted);
    font-size: 0.8rem;
  }
  .outcome:empty {
    display: none;
  }
  .error {
    color: var(--warn-text, var(--text));
  }
  .link {
    margin-left: 0.4rem;
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent-text, var(--accent));
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
</style>
