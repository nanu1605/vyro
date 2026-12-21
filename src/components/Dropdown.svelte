<script lang="ts" generics="T">
  // Clokrix's own dropdown (2.6.5), in place of <select>. The owner: "The dropdown in the monitor
  // select does not work, can't select second monitor", and every other dropdown failed too:
  // WebView2 draws a <select>'s list in a window of its own, which would not stay open. This list
  // is part of the page, in its top layer (`popover`), so nothing outside can close it.
  //
  // The keys are a <select>'s, as ARIA's select-only combobox has them: the arrows, Home, End,
  // Page Up and Down move; Enter, Space or Tab pick; Escape closes; letters find an option. The
  // focus stays on the button, which names the option the keys are on (aria-activedescendant).
  // A <label> round it names it, as it did the <select>; `label` names one without. Where it sits
  // sets its size: --dd-width, --dd-max-width, --dd-flex, --dd-padding, --dd-bg, --dd-radius and
  // --dd-size (its text's), each with a default here.
  import { tick } from 'svelte';
  import { edge, place, step, typed, type DropdownOption } from '../dropdown';

  interface Props {
    value: T;
    options: DropdownOption<T>[];
    /** Called with the option picked, when it is not the one there already. */
    onchange?: (value: T) => void;
    disabled?: boolean;
    /** Its name, where no <label> round it gives one. */
    label?: string;
    /** Shown while the value is none of the options. */
    placeholder?: string;
    /** An action, not a setting ("Copy to…"): a pick goes to `onchange`, the value stays. */
    action?: boolean;
    id?: string;
  }
  let { value = $bindable(), options, onchange, disabled = false, label, placeholder = '', action = false, id }: Props = $props();

  const uid = $props.id();
  const listId = `${uid}-list`;
  const optId = (i: number) => `${uid}-o${i}`;
  let button = $state<HTMLButtonElement>();
  let list = $state<HTMLElement>();
  let open = $state(false);
  let active = $state(-1);
  // Letters typed close together find an option by its first word.
  let search = '';
  let searched = 0;

  const chosen = $derived(options.findIndex((o) => Object.is(o.value, value)));
  const shown = $derived(chosen >= 0 ? options[chosen]!.label : placeholder);
  // The options in runs of one group each, for the group's name over them.
  const runs = $derived.by(() => {
    const out: Array<{ group: string | undefined; items: Array<{ o: DropdownOption<T>; i: number }> }> = [];
    options.forEach((o, i) => {
      const last = out.at(-1);
      if (last && last.group === o.group) last.items.push({ o, i });
      else out.push({ group: o.group, items: [{ o, i }] });
    });
    return out;
  });

  // The list's name: `label`, or the words of the <label> round the button, without its own.
  function nameOf(): string {
    if (label) return label;
    const l = button?.labels?.[0];
    if (!l) return '';
    const copy = l.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('button, input, select, textarea').forEach((n) => n.remove());
    return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
  }
  let listName = $state('');

  function position(): void {
    if (!list || !button) return;
    list.style.width = 'max-content';
    list.style.maxHeight = 'none';
    // Its widest option, rounded up: a fraction less would wrap it.
    const natural = Math.ceil(list.getBoundingClientRect().width);
    const p = place(button.getBoundingClientRect(), list.scrollHeight, natural, window.innerWidth, window.innerHeight);
    list.style.left = `${p.left}px`;
    list.style.width = `${p.width}px`;
    list.style.top = p.top === null ? 'auto' : `${p.top}px`;
    list.style.bottom = p.bottom === null ? 'auto' : `${p.bottom}px`;
    list.style.maxHeight = `${p.maxHeight}px`;
  }

  function reveal(): void {
    if (!list || active < 0) return;
    list.querySelector(`#${CSS.escape(optId(active))}`)?.scrollIntoView({ block: 'nearest' });
  }

  // The page scrolled: the list follows its button, and closes once the button is out of sight.
  function onScroll(e: Event): void {
    if (list && e.target instanceof Node && list.contains(e.target)) return;
    const r = button?.getBoundingClientRect();
    if (!r || r.bottom < 0 || r.top > window.innerHeight) hide();
    else position();
  }
  // A press anywhere else closes it; on its button or label, their click does.
  function onOutside(e: PointerEvent): void {
    const t = e.target;
    if (!(t instanceof Node)) return;
    const mine = [button, list, ...(button?.labels ?? [])].some((n) => n?.contains(t));
    if (!mine) hide();
  }
  // Its label pressed while open: the focus stays on the button, whose click then closes it.
  function onLabelPress(e: MouseEvent): void {
    const t = e.target;
    if (!(t instanceof Node) || button?.contains(t)) return;
    if ([...(button?.labels ?? [])].some((l) => l.contains(t))) e.preventDefault();
  }

  async function show(at?: number): Promise<void> {
    if (disabled || open || options.length === 0) return;
    listName = nameOf();
    active = at ?? (chosen >= 0 ? chosen : edge(options, 'first'));
    open = true;
    await tick();
    if (!list) return;
    // Out of the <label> round the button, whose words would name it and whose clicks would go
    // to the button; still inside what holds it (a Settings window keeps the rest out of reach).
    const l = button?.closest('label');
    if (l && list.parentElement === l) l.after(list);
    try {
      list.showPopover?.();
    } catch {
      // Shown already, or no top layer: it is fixed in place over the page all the same.
    }
    position();
    reveal();
    window.addEventListener('resize', position);
    window.addEventListener('scroll', onScroll, true);
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('mousedown', onLabelPress, true);
  }

  function hide(): void {
    if (!open) return;
    window.removeEventListener('resize', position);
    window.removeEventListener('scroll', onScroll, true);
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('mousedown', onLabelPress, true);
    try {
      list?.hidePopover?.();
    } catch {
      // Hidden already.
    }
    open = false;
  }

  function choose(i: number): void {
    const o = options[i];
    if (!o || o.disabled) return;
    hide();
    button?.focus();
    pick(o.value);
  }

  function pick(v: T): void {
    if (action) {
      onchange?.(v);
      return;
    }
    if (Object.is(v, value)) return;
    value = v;
    onchange?.(v);
  }

  function find(letter: string): boolean {
    const now = Date.now();
    search = now - searched > 700 ? letter : search + letter;
    searched = now;
    const i = typed(options, open ? active : chosen, search);
    if (i < 0) return false;
    if (open) {
      active = i;
      reveal();
    } else {
      void show(i);
    }
    return true;
  }

  function onkeydown(e: KeyboardEvent): void {
    if (disabled || e.ctrlKey || e.metaKey) return;
    const k = e.key;
    const letter = k.length === 1 && !e.altKey;
    // Space goes on a word being typed; otherwise it picks, as Enter does.
    if (letter && (k !== ' ' || Date.now() - searched < 700)) {
      if (find(k)) e.preventDefault();
      return;
    }
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' ', 'Home', 'End'].includes(k)) {
        e.preventDefault();
        void show(k === 'Home' ? edge(options, 'first') : k === 'End' ? edge(options, 'last') : undefined);
      }
      return;
    }
    const move: Record<string, () => number> = {
      ArrowDown: () => step(options, active, 1),
      ArrowUp: () => step(options, active, -1),
      PageDown: () => step(options, active, 10),
      PageUp: () => step(options, active, -10),
      Home: () => edge(options, 'first'),
      End: () => edge(options, 'last'),
    };
    if (e.altKey && k === 'ArrowUp') {
      e.preventDefault();
      choose(active);
    } else if (move[k]) {
      e.preventDefault();
      active = move[k]();
      reveal();
    } else if (k === 'Enter' || k === ' ') {
      e.preventDefault();
      choose(active);
    } else if (k === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      hide();
    } else if (k === 'Tab') {
      // Picks the option the keys are on, and the focus moves on as usual.
      const o = options[active];
      hide();
      if (o && !o.disabled) pick(o.value);
    }
  }

  // Options gone while open (a device unplugged): the keys stay on one that is there.
  $effect(() => {
    if (open && active >= options.length) active = edge(options, 'last');
  });
  // Disabled while open: it closes.
  $effect(() => {
    if (disabled && open) hide();
  });
  // Taken out of the page while open: what it listens to goes with it.
  $effect(() => () => hide());
</script>

<button
  bind:this={button}
  type="button"
  role="combobox"
  class="dropdown"
  {id}
  aria-label={label}
  aria-haspopup="listbox"
  aria-expanded={open}
  aria-controls={open ? listId : undefined}
  aria-activedescendant={open && active >= 0 ? optId(active) : undefined}
  {disabled}
  onclick={() => (open ? hide() : void show())}
  {onkeydown}
  onblur={() => hide()}
>
  <span class="text" class:placeholder={chosen < 0}>{shown}</span>
  <svg class="chev" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
</button>
{#if open}
  <!-- Pressed, it keeps the focus on the button: the keys and the names stay with it. -->
  <div
    bind:this={list}
    class="dropdown-list"
    id={listId}
    role="listbox"
    aria-label={listName || undefined}
    popover="manual"
    tabindex="-1"
    onmousedown={(e) => e.preventDefault()}
  >
    {#each runs as run, r (r)}
      {#if run.group}
        <div role="group" aria-labelledby="{uid}-g{r}">
          <div class="group" id="{uid}-g{r}" role="presentation">{run.group}</div>
          {#each run.items as { o, i } (i)}
            {@render option(o, i)}
          {/each}
        </div>
      {:else}
        {#each run.items as { o, i } (i)}
          {@render option(o, i)}
        {/each}
      {/if}
    {/each}
  </div>
{/if}

{#snippet option(o: DropdownOption<T>, i: number)}
  <div
    class="option"
    class:active={i === active}
    id={optId(i)}
    role="option"
    tabindex="-1"
    aria-selected={i === chosen}
    aria-disabled={o.disabled ? 'true' : undefined}
    onpointermove={() => {
      if (!o.disabled && active !== i) active = i;
    }}
    onclick={() => choose(i)}
    onkeydown={onkeydown}
  >
    <span class="tick" aria-hidden="true">{i === chosen ? '✓' : ''}</span>{o.label}
  </div>
{/snippet}

<style>
  .dropdown {
    display: inline-flex;
    flex: var(--dd-flex, 0 1 auto);
    align-items: center;
    justify-content: space-between;
    gap: 0.45rem;
    box-sizing: border-box;
    width: var(--dd-width, auto);
    max-width: var(--dd-max-width, 100%);
    min-width: 0;
    padding: var(--dd-padding, 0.25rem 0.45rem);
    border: 1px solid var(--line);
    border-radius: var(--dd-radius, 7px);
    background: var(--dd-bg, var(--bg));
    color: var(--text);
    font: inherit;
    font-size: var(--dd-size, inherit);
    text-align: left;
    cursor: pointer;
  }
  .dropdown:disabled {
    opacity: 0.6;
    cursor: default;
  }
  .dropdown[aria-expanded='true'] {
    border-color: var(--accent-line);
  }
  .text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .placeholder {
    color: var(--muted);
  }
  .chev {
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
    opacity: 0.75;
  }
  .dropdown-list {
    position: fixed;
    inset: auto;
    margin: 0;
    z-index: 1000;
    box-sizing: border-box;
    overflow: hidden auto;
    overscroll-behavior: contain;
    /* Room for a long list's scroll bar from the start, so it never narrows the options. */
    scrollbar-gutter: stable;
    padding: 0.25rem;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--panel);
    color: var(--text);
    box-shadow: var(--shadow);
    font: inherit;
    font-size: var(--dd-size, inherit);
  }
  .group {
    padding: 0.35rem 0.5rem 0.15rem;
    color: var(--muted);
    font-size: 0.75em;
    font-weight: 600;
  }
  /* On one line where the window has room (the list is as wide as its widest), wrapped where
     it hasn't. */
  .option {
    display: flex;
    gap: 0.35rem;
    padding: 0.3rem 0.5rem 0.3rem 0.3rem;
    border-radius: 5px;
    overflow-wrap: anywhere;
    cursor: pointer;
  }
  .option.active {
    background: var(--accent-soft);
  }
  .option[aria-disabled='true'] {
    color: var(--muted);
    cursor: default;
  }
  .tick {
    flex: none;
    width: 1em;
    color: var(--accent);
    text-align: center;
  }
  @media (forced-colors: active) {
    .option.active {
      outline: 2px solid Highlight;
    }
  }
</style>
