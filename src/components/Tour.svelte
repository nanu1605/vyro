<script lang="ts">
  // The tour of the new look (3.0; the owner, 2026-12-20, among the extras: "Tour of the new
  // look"): three cards of glass, shown once after updating from a version before 3.0, before
  // What's new. Skip ends it for good; What's new opens it again.
  import { onMount, type Component } from 'svelte';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import LayoutGrid from '@lucide/svelte/icons/layout-grid';
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
  import Laptop from '@lucide/svelte/icons/laptop';
  import { refract } from '../glass';
  import { isMac } from '../platform';

  let { onclose }: { onclose: () => void } = $props();

  type Card = { icon: Component; title: string; text: string[] };
  const GLASS: Card = {
    icon: Sparkles,
    title: 'A new look, made of glass',
    text: [
      'The apps behind Clokrix show through its window: choose how much, and Frosted or Clear, in Settings → Appearance.',
      isMac
        ? 'Pick any accent colour on the circle, or let it follow macOS’s accent, or the video playing behind the window.'
        : 'Pick any accent colour on the circle, or let it follow Windows’ accent, or the video playing behind the window.',
      isMac
        ? 'The selection slides and stretches like glass: drag it, or use the arrow keys.'
        : 'The selection slides and stretches like glass: drag it, or use the arrow keys as before.',
    ],
  };
  // A Mac's Clokrix is new there (3.1): what it reads and where it lives, in place of what moved
  // and Windows' settings.
  const MAC: Card[] = [
    GLASS,
    {
      icon: Laptop,
      title: 'Clokrix on a Mac',
      text: [
        'The chip’s load, clocks, temperatures and power, its fans where it has them, memory, storage and network, as macOS gives them, each with its history.',
        'Battery health on a MacBook, the score and how to raise it in Insights, and a weekly report on Monday mornings.',
        'Clokrix lives in the menu bar: close the window and it keeps reading. Settings → Start at login opens it there when you log in.',
      ],
    },
  ];
  const WINDOWS: Card[] = [
    GLASS,
    {
      icon: LayoutGrid,
      title: 'What moved',
      text: [
        'Settings’ windows show one part at a time, each setting in one row; the (i) explains it.',
        'Gaming shows a card per game, and its own window holds its settings and sessions; all sessions are a click away.',
        'A past benchmark run opens in its own window. Health shows one part at a time. Insights says how to raise your score.',
      ],
    },
    {
      icon: SlidersHorizontal,
      title: 'Windows, from Clokrix',
      text: [
        'Power mode and plans, the screen and sleep times, displays, startup apps, sound, Wi-Fi, DNS and clean-up: change them where you read them.',
        'Every change is listed in System, under Changes Clokrix made, with an Undo.',
        'Battery health on a laptop, why the PC restarted in Health, and a weekly report on Monday mornings.',
      ],
    },
  ];
  const CARDS = isMac ? MAC : WINDOWS;

  let at = $state(0);
  let dialog = $state<HTMLDialogElement | null>(null);
  onMount(() => dialog?.showModal());
  const card = $derived(CARDS[at]!);
  const Icon = $derived(card.icon);
</script>

<dialog bind:this={dialog} class="tour glass-float" aria-labelledby="tour-title" aria-describedby="tour-step" {onclose} use:refract={{ radius: 22 }}>
  <p class="step" id="tour-step">{at + 1} of {CARDS.length}</p>
  {#key at}
    <div class="card">
      <span class="badge" aria-hidden="true"><Icon size={24} /></span>
      <h2 id="tour-title">{card.title}</h2>
      <ul>
        {#each card.text as t, i (i)}<li style:--i={i}>{t}</li>{/each}
      </ul>
    </div>
  {/key}
  <div class="dots" aria-hidden="true">
    {#each CARDS as _c, i (i)}<span class:on={i === at}></span>{/each}
  </div>
  <div class="actions">
    <button type="button" class="skip" onclick={() => dialog?.close()}>{at === CARDS.length - 1 ? 'Close' : 'Skip the tour'}</button>
    <span class="nav">
      {#if at > 0}<button type="button" onclick={() => at--}>Back</button>{/if}
      {#if at < CARDS.length - 1}
        <!-- svelte-ignore a11y_autofocus -->
        <button type="button" class="primary" autofocus onclick={() => at++}>Next</button>
      {:else}
        <button type="button" class="primary" onclick={() => dialog?.close()}>Done</button>
      {/if}
    </span>
  </div>
</dialog>

<style>
  .tour {
    width: min(30rem, calc(100vw - 2rem));
    padding: 1.4rem 1.5rem 1.1rem;
    border: 1px solid var(--glass-line, var(--line));
    border-radius: 22px;
    color: var(--text);
    box-shadow: var(--shadow-lift);
  }
  .tour::backdrop {
    background: rgb(0 0 0 / 45%);
  }
  .tour[open] {
    animation: rise var(--dur-3) var(--ease-out);
  }
  .step {
    margin: 0 0 0.6rem;
    color: var(--muted);
    font-size: 0.74rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .card {
    animation: fade var(--dur-2) var(--ease-out);
  }
  .badge {
    display: grid;
    width: 3rem;
    height: 3rem;
    place-items: center;
    border-radius: 50%;
    background: color-mix(in srgb, var(--accent) 20%, transparent);
    color: var(--accent-text, var(--accent));
  }
  h2 {
    margin: 0.8rem 0 0.6rem;
    font-size: 1.15rem;
  }
  ul {
    display: grid;
    gap: 0.55rem;
    margin: 0;
    padding-left: 1.1rem;
    font-size: 0.88rem;
    line-height: 1.45;
  }
  .dots {
    display: flex;
    justify-content: center;
    gap: 0.4rem;
    margin: 1.1rem 0 0.9rem;
  }
  .dots span {
    width: 0.45rem;
    height: 0.45rem;
    border-radius: 50%;
    background: color-mix(in srgb, var(--text) 25%, transparent);
    transition: width var(--dur-2) var(--ease-out);
  }
  .dots .on {
    width: 1.3rem;
    border-radius: 999px;
    background: var(--accent);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .nav {
    display: flex;
    gap: 0.5rem;
  }
  @keyframes fade {
    from {
      opacity: 0;
      transform: translateX(0.6rem);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .card,
    .tour[open] {
      animation: none;
    }
  }
</style>
