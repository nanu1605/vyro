<script lang="ts">
  // A clip's own picture, as Explorer shows it (3.6); a colour of its game's where Windows has none.
  // Asked for once the tile nears the window: a folder can hold hundreds.
  import { clipPicture } from '../../clips';
  import { hue } from '../../library';
  import type { Clip } from '../../types';

  let { clip }: { clip: Clip } = $props();
  let src = $state<string | null>(null);

  function near(el: HTMLElement): () => void {
    const see = new IntersectionObserver(
      (e) => {
        if (!e.some((x) => x.isIntersecting)) return;
        see.disconnect();
        void clipPicture(clip).then((p) => (src = p));
      },
      { rootMargin: '200px' },
    );
    see.observe(el);
    return () => see.disconnect();
  }
</script>

<span class="picture" style:--h={hue(clip.game)} {@attach near}>
  {#if src}<img {src} alt="" />{/if}
</span>

<style>
  .picture {
    display: block;
    width: 100%;
    height: 100%;
    background: linear-gradient(160deg, hsl(var(--h) 45% 34%), hsl(calc(var(--h) + 50) 45% 16%));
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
</style>
