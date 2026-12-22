<script lang="ts">
  // A game's cover (3.4): Steam's own picture where this PC has it, asked for once the card is
  // near the window; else its letters on a colour of its own.
  import { gameCover, hue, initials, type ListedGame } from '../../library';

  interface Props {
    name: string;
    game: ListedGame | null;
  }
  let { name, game }: Props = $props();

  let box = $state<HTMLElement | null>(null);
  let near = $state(false);
  let picture = $state<string | null>(null);
  $effect(() => {
    if (!box || near) return;
    const seen = new IntersectionObserver((e) => (near = near || e.some((x) => x.isIntersecting)), { rootMargin: '300px' });
    seen.observe(box);
    return () => seen.disconnect();
  });
  $effect(() => {
    if (!near || !game) return;
    let gone = false;
    void gameCover(game).then((p) => {
      if (!gone) picture = p;
    });
    return () => (gone = true);
  });
</script>

<span class="cover" bind:this={box} style:--h={hue(name)} aria-hidden="true">
  {#if picture}
    <img src={picture} alt="" decoding="async" onerror={() => (picture = null)} />
  {:else}
    <span>{initials(name)}</span>
  {/if}
</span>

<style>
  .cover {
    display: grid;
    overflow: hidden;
    width: 3.6rem;
    aspect-ratio: 2 / 3;
    place-items: center;
    border-radius: 8px;
    background: linear-gradient(160deg, hsl(var(--h) 45% 34%), hsl(calc(var(--h) + 40) 50% 16%));
    color: #fff;
    font-size: 1.25rem;
    font-weight: 700;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
</style>
