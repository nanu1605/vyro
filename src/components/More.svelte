<script lang="ts">
  // The rest of what a setting does (2.5; an (i) since 3.0): its one line shows, and this small
  // button opens the longer word in a pane of glass beside it, over the page, so nothing below
  // moves (the owner, 2026-12-20, on Settings: "the content inside doesn't look user-friendly").
  // It sits beside the setting's label, never in it, so opening it never flips the switch. A
  // click elsewhere, Escape or the button again closes it.
  import Info from '@lucide/svelte/icons/info';
  import type { Snippet } from 'svelte';

  interface Props {
    /** The setting it tells more about, for screen readers. */
    about: string;
    children: Snippet;
  }
  let { about, children }: Props = $props();
  const id = $props.id();
  let open = $state(false);
  let button = $state<HTMLButtonElement | undefined>();
  let pane = $state<HTMLElement | undefined>();

  /** Beside the button: below it, or above when there is no room below; inside the window. */
  function place(): void {
    if (!button || !pane) return;
    const b = button.getBoundingClientRect();
    const w = Math.min(pane.offsetWidth || 320, innerWidth - 16);
    const h = pane.offsetHeight;
    const left = Math.min(Math.max(8, b.right - w), innerWidth - w - 8);
    const below = b.bottom + 6;
    const top = below + h > innerHeight - 8 && b.top - 6 - h > 8 ? b.top - 6 - h : below;
    pane.style.left = `${left}px`;
    pane.style.top = `${top}px`;
  }

  // `beforetoggle` comes at once, so aria-expanded follows the click without waiting for
  // `toggle`, which comes a task later (on a busy page, after a check reads it: CI, 2026-12-20).
  function toggling(e: Event): void {
    open = (e as ToggleEvent).newState === 'open';
  }
  /** Placed once it shows, when it has a size. */
  function toggled(e: Event): void {
    open = (e as ToggleEvent).newState === 'open';
    if (open) place();
  }
</script>

<button
  type="button"
  class="more-toggle"
  bind:this={button}
  aria-expanded={open}
  aria-controls={id}
  aria-label="More about {about}"
  title="More about {about}"
  popovertarget={id}
>
  <Info size={15} aria-hidden="true" />
</button>
<div {id} class="more-text glass-float" popover="auto" bind:this={pane} onbeforetoggle={toggling} ontoggle={toggled}>{@render children()}</div>

<style>
  .more-toggle {
    display: inline-grid;
    flex: none;
    align-self: center;
    place-items: center;
    width: 1.7rem;
    height: 1.7rem;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 50%;
    background: transparent;
    color: var(--muted);
    cursor: pointer;
  }
  .more-toggle:hover,
  .more-toggle[aria-expanded='true'] {
    border-color: var(--glass-line, var(--line));
    background: color-mix(in srgb, var(--text) 7%, transparent);
    color: var(--text);
  }
  .more-text {
    position: fixed;
    inset: auto;
    width: min(22rem, calc(100vw - 1rem));
    margin: 0;
    padding: 0.75rem 0.9rem;
    border: 1px solid var(--glass-line, var(--line));
    border-radius: 14px;
    background: var(--panel);
    color: var(--text);
    font-size: 0.8rem;
    line-height: 1.5;
    box-shadow: 0 18px 40px -16px rgb(0 0 0 / 55%);
  }
  .more-text:popover-open {
    animation: more-in var(--dur-2) var(--ease-out);
  }
  @keyframes more-in {
    from {
      opacity: 0;
      transform: translateY(-4px) scale(0.98);
    }
  }
</style>
