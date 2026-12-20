<script lang="ts">
  // A Settings group in its own window (2.5): since 3.0 the general Sheet, as a "section", whose
  // groups of rows app.css draws.
  import type { Snippet } from 'svelte';
  import Sheet from './glass/Sheet.svelte';

  interface Props {
    title: string;
    /** Its state in a line, as its tile says it. */
    line?: string | null;
    /** Its width, in rem. */
    width?: number;
    /** Where it grows from: a point in the window, or null for its middle. */
    from: { x: number; y: number } | null;
    /** A row inside to show and ring: a setting found by search, or a part named by a link. */
    at?: string | null;
    /** Once it has gone, however it was closed. */
    onclosed: () => void;
    children: Snippet;
  }
  let { title, line = null, width = 36, from, at = null, onclosed, children }: Props = $props();
</script>

<Sheet {title} {line} {width} {from} {at} kind="section" {onclosed}>{@render children()}</Sheet>
