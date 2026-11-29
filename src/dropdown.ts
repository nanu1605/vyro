// What Clokrix's own dropdown (Dropdown.svelte, 2.6.5) needs worked out: which option the keys
// move to, which one typed letters find, and where its list goes. The owner, 2026-11-29: "The
// dropdown in the monitor select does not work, can't select second monitor", and every other
// dropdown failed the same way: Windows' list for a <select> (WebView2 draws it in a window of
// its own) would not stay open. Clokrix's list is part of the page, so nothing can close it.

/** One choice, as the dropdown lists it. Options with the same `group` come under its name. */
export interface DropdownOption<T> {
  value: T;
  label: string;
  disabled?: boolean;
  group?: string;
}

/** Options listed as `value` and `label` pairs, from `[value, label]` pairs. */
export const choices = <T>(pairs: ReadonlyArray<readonly [T, string]>): DropdownOption<T>[] =>
  pairs.map(([value, label]) => ({ value, label }));

/** The option `n` places on from `from` (-1: none yet) that can be picked, stopping at the ends. */
export function step<T>(options: readonly DropdownOption<T>[], from: number, n: number): number {
  const dir = Math.sign(n);
  if (dir === 0) return from;
  // From nothing, the first or last that can be picked.
  if (from < 0 || from >= options.length) return edge(options, dir > 0 ? 'first' : 'last');
  let found = from;
  let left = Math.abs(n);
  for (let i = from + dir; i >= 0 && i < options.length && left > 0; i += dir) {
    if (!options[i]!.disabled) {
      found = i;
      left--;
    }
  }
  return found;
}

/** The first or last option that can be picked; -1 when none can. */
export function edge<T>(options: readonly DropdownOption<T>[], end: 'first' | 'last'): number {
  if (end === 'first') return options.findIndex((o) => !o.disabled);
  for (let i = options.length - 1; i >= 0; i--) if (!options[i]!.disabled) return i;
  return -1;
}

/**
 * The option typed letters find: the next after `from` whose label starts with them (the search
 * wraps round), or, for one letter typed again and again, the next starting with that letter.
 * -1 when none.
 */
export function typed<T>(
  options: readonly DropdownOption<T>[],
  from: number,
  text: string,
): number {
  const t = text.toLocaleLowerCase();
  if (!t) return -1;
  const same = [...t].every((c) => c === t[0]);
  const want = same ? t[0]! : t;
  const n = options.length;
  // Typing on in a word looks from the option found so far; one letter again looks past it.
  const start = same || t.length === 1 ? from + 1 : Math.max(from, 0);
  for (let k = 0; k < n; k++) {
    const i = (((start + k) % n) + n) % n;
    const o = options[i]!;
    if (!o.disabled && o.label.toLocaleLowerCase().startsWith(want)) return i;
  }
  return -1;
}

/** Where the list goes: under its button, or over it when there is more room there. */
export interface Placement {
  left: number;
  width: number;
  /** From the window's top (under) or bottom (over). */
  top: number | null;
  bottom: number | null;
  maxHeight: number;
}

/** The space kept between the list and the window's edges, in px. */
export const MARGIN = 8;
/** The list's tallest, in px, and the least it is under its button before going over it. */
export const TALLEST = 320;
const LEAST = 160;

/**
 * The list's place for a button at `r` in a window `w` by `h`, the list `wanted` tall and at
 * least as wide as `natural` (its widest option).
 */
export function place(
  r: { left: number; top: number; bottom: number; width: number },
  wanted: number,
  natural: number,
  w: number,
  h: number,
): Placement {
  const gap = 4;
  const below = h - r.bottom - gap - MARGIN;
  const above = r.top - gap - MARGIN;
  const tall = Math.min(wanted, TALLEST);
  const over = below < Math.min(tall, LEAST) && above > below;
  const room = Math.max(0, over ? above : below);
  const width = Math.min(Math.max(r.width, natural), Math.max(0, w - 2 * MARGIN));
  const left = Math.min(Math.max(r.left, MARGIN), Math.max(MARGIN, w - MARGIN - width));
  return {
    left,
    width,
    top: over ? null : r.bottom + gap,
    bottom: over ? h - r.top + gap : null,
    maxHeight: Math.min(TALLEST, room),
  };
}
