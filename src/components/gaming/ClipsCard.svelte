<script lang="ts">
  // Game clips (3.6, Gaming tab): whether the last moments of a game are kept, how, how it goes,
  // and the clips saved, each to watch, share or delete. Off until the owner turns it on.
  import ClipboardCopy from '@lucide/svelte/icons/clipboard-copy';
  import FolderOpen from '@lucide/svelte/icons/folder-open';
  import Play from '@lucide/svelte/icons/play';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Card from '../Card.svelte';
  import Dropdown from '../Dropdown.svelte';
  import ClipPicture from './ClipPicture.svelte';
  import {
    canSave, clipAction, clipLength, clipLine, getClips, HEIGHTS, keyLabel, KEYS, LENGTHS, nowWords, openClipsFolder, RATES, saveClip, savedClips, setClips, span,
    type ClipDeed, type ClipsView,
  } from '../../clips';
  import { errorWords } from '../../controls';
  import { onClips, onClipSaved } from '../../ipc';
  import type { Clip, ClipSettings } from '../../types';

  let { active }: { active: boolean } = $props();

  /** Clips shown before "Show all". */
  const FIRST = 6;

  let v = $state.raw<ClipsView | null>(null);
  let clips = $state.raw<Clip[]>([]);
  let said = $state<string | null>(null);
  let failed = $state<string | null>(null);
  let saving = $state(false);
  let asking = $state<string | null>(null);
  let all = $state(false);

  async function load(): Promise<void> {
    try {
      [v, clips] = await Promise.all([getClips(), savedClips()]);
    } catch (e) {
      failed = errorWords(e);
    }
  }
  // Read when the tab shows, and again when its window is come back to: clips are files, which
  // may be renamed or deleted in Explorer.
  $effect(() => {
    if (!active) return;
    void load();
    const again = (): void => void load();
    window.addEventListener('focus', again);
    const stops: (() => void)[] = [];
    let gone = false;
    const keep = (fn: () => void): void => void (gone ? fn() : stops.push(fn));
    void onClips((x) => (v = x)).then(keep);
    void onClipSaved((s) => {
      saving = false;
      failed = s.why ? `Not saved: ${s.why}.` : null;
      said = s.why ? null : 'Clip saved.';
      void load();
    }).then(keep);
    return () => {
      gone = true;
      window.removeEventListener('focus', again);
      for (const s of stops) s();
    };
  });

  async function set(patch: Partial<ClipSettings>): Promise<void> {
    if (!v) return;
    try {
      v = await setClips({ ...v.settings, ...patch });
      failed = said = null;
    } catch (e) {
      failed = errorWords(e);
    }
  }
  async function save(): Promise<void> {
    saving = true;
    said = failed = null;
    try {
      await saveClip();
    } catch (e) {
      saving = false;
      failed = errorWords(e);
    }
  }
  const DID: Record<ClipDeed, string | null> = { play: null, show: null, copy: 'Copied. Paste it into a chat or a folder.', delete: 'Moved to the Recycle Bin.' };
  async function act(c: Clip, deed: ClipDeed): Promise<void> {
    asking = null;
    try {
      await clipAction(c.file, deed);
      said = DID[deed];
      failed = null;
      if (deed === 'delete') await load();
    } catch (e) {
      failed = errorWords(e);
    }
  }
  async function folder(): Promise<void> {
    try {
      await openClipsFolder();
    } catch (e) {
      failed = errorWords(e);
    }
  }

  const s = $derived(v?.settings ?? null);
  const words = $derived(v ? nowWords(v) : null);
  const shown = $derived(all ? clips : clips.slice(0, FIRST));
</script>

<Card title="Game clips" id="game-clips" subtitle={!s ? null : s.on ? 'On' : 'Off'}>
  {#if v && s}
    <label class="turn">
      <input type="checkbox" class="switch" role="switch" checked={s.on} onchange={(e) => void set({ on: e.currentTarget.checked })} />
      <span>
        <b>Keep the last moments of the game you’re playing</b>
        <span class="muted">
          {s.key ? `Press ${keyLabel(s.key)} in the game to save the last ${span(s.secs)} as a video. A sound tells you it worked.` : `Save the last ${span(s.secs)} as a video with the button here.`}
          Until then they are only in memory, and nothing leaves this PC.
        </span>
      </span>
    </label>

    {#if s.on}
      {#if words}<p class="now" class:warn={words.warn} role="status">{words.text}</p>{/if}
      {#if v.keyTaken}<p class="now warn">Another program already uses {keyLabel(s.key)}. Choose another key, or save with the button.</p>{/if}
      <div class="form">
        <label><span>Length</span><Dropdown value={s.secs} options={LENGTHS} onchange={(secs) => void set({ secs })} /></label>
        <label><span>Quality</span><Dropdown value={s.height} options={HEIGHTS} onchange={(height) => void set({ height })} /></label>
        <label><span>Smoothness</span><Dropdown value={s.fps} options={RATES} onchange={(fps) => void set({ fps })} /></label>
        <label><span>Key</span><Dropdown value={s.key} options={KEYS} onchange={(key) => void set({ key })} /></label>
        <label class="tick"><input type="checkbox" checked={s.sound} onchange={(e) => void set({ sound: e.currentTarget.checked })} /> With the sound you hear</label>
      </div>
      <p class="muted">
        Takes up to {v.memory} MB of memory while you play. Only the game’s window is recorded, only while it’s in front, and never your microphone.
      </p>
    {/if}
    {#if s.on || clips.length}
      <div class="actions">
        {#if s.on}
          <button type="button" class="primary" disabled={saving || !canSave(v)} onclick={() => void save()}>{saving ? 'Saving…' : `Save the last ${span(s.secs)}`}</button>
        {/if}
        <button type="button" onclick={() => void folder()}><FolderOpen size={14} aria-hidden="true" />Open the clips’ folder</button>
      </div>
    {/if}
    <p class="said" role="status">{said ?? ''}</p>

    {#if clips.length}
      <ul class="clips" aria-label="Saved clips">
        {#each shown as c (c.file)}
          <li>
            <button type="button" class="watch" aria-label="Watch {c.game}, {clipLine(c)}" onclick={() => void act(c, 'play')}>
              <ClipPicture clip={c} />
              <span class="go" aria-hidden="true"><Play size={20} /></span>
              {#if clipLength(c.secs)}<span class="long">{clipLength(c.secs)}</span>{/if}
            </button>
            <div class="about">
              <b title={c.game}>{c.game}</b>
              <span class="muted">{clipLine(c)}</span>
            </div>
            {#if asking === c.file}
              <div class="ask" role="group" aria-label="Delete this clip">
                <span>To the Recycle Bin?</span>
                <button type="button" class="danger" onclick={() => void act(c, 'delete')}>Delete</button>
                <button type="button" onclick={() => (asking = null)}>Cancel</button>
              </div>
            {:else}
              <div class="deeds">
                <button type="button" onclick={() => void act(c, 'copy')}><ClipboardCopy size={14} aria-hidden="true" />Copy</button>
                <button type="button" class="icon" aria-label="Show {c.game}, {clipLine(c)} in its folder" title="Show in folder" onclick={() => void act(c, 'show')}><FolderOpen size={15} aria-hidden="true" /></button>
                <button type="button" class="icon" aria-label="Delete {c.game}, {clipLine(c)}" title="Delete" onclick={() => (asking = c.file)}><Trash2 size={15} aria-hidden="true" /></button>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
      {#if clips.length > FIRST}
        <div class="more"><button type="button" onclick={() => (all = !all)}>{all ? 'Show fewer' : `Show all ${clips.length} clips`}</button></div>
      {/if}
    {:else if s.on}
      <p class="muted">Clips you save appear here.</p>
    {/if}
  {:else if !failed}
    <p class="muted" role="status">Looking for your clips…</p>
  {/if}
  {#if failed}<p class="err" role="alert">{failed}</p>{/if}
</Card>

<style>
  p {
    margin: 0 0 0.7rem;
    font-size: 0.83rem;
  }
  .muted {
    color: var(--muted);
    font-size: 0.8rem;
  }
  .turn {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: start;
    gap: 0.8rem;
    margin-bottom: 0.8rem;
    cursor: pointer;
  }
  .turn > span {
    display: grid;
    gap: 0.25rem;
    font-size: 0.88rem;
  }
  .now {
    padding: 0.55rem 0.85rem;
    border: 1px solid color-mix(in srgb, var(--accent) 40%, var(--line));
    border-radius: 10px;
    background: color-mix(in srgb, var(--accent) 7%, transparent);
  }
  .now.warn {
    border-color: color-mix(in srgb, var(--warn) 45%, var(--line));
    background: color-mix(in srgb, var(--warn) 8%, transparent);
  }
  .form {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 0.7rem 1rem;
    margin-bottom: 0.7rem;
    font-size: 0.82rem;
  }
  .form label {
    display: grid;
    min-width: 0;
    gap: 0.3rem;
  }
  .form label > span {
    color: var(--muted);
    font-size: 0.76rem;
  }
  .form .tick {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.1rem;
  }
  .actions,
  .deeds,
  .ask {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  .actions,
  .said {
    margin-bottom: 0.8rem;
  }
  .said:empty {
    margin: 0;
  }
  .err {
    margin: 0.7rem 0 0;
    color: var(--hot);
  }
  .actions button,
  .deeds button,
  .ask button,
  .more button {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.35rem 0.75rem;
    border: 1px solid var(--glass-line, var(--line));
    border-radius: 999px;
    background: color-mix(in srgb, var(--text) 5%, transparent);
    color: var(--text);
    font: inherit;
    font-size: 0.8rem;
    cursor: pointer;
  }
  .actions .primary {
    border-color: color-mix(in srgb, var(--accent) 60%, var(--line));
    background: color-mix(in srgb, var(--accent) 18%, transparent);
    font-weight: 600;
  }
  .actions button:disabled {
    cursor: default;
    opacity: 0.55;
  }
  .ask .danger {
    border-color: color-mix(in srgb, var(--hot) 55%, var(--line));
    color: var(--hot);
  }
  .deeds .icon {
    padding: 0.4rem;
  }
  .clips {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
    gap: 0.8rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .clips li {
    display: grid;
    min-width: 0;
    align-content: start;
    gap: 0.55rem;
  }
  .watch {
    position: relative;
    display: block;
    overflow: hidden;
    width: 100%;
    aspect-ratio: 16 / 9;
    padding: 0;
    border: 1px solid var(--glass-line, var(--line));
    border-radius: 14px;
    background: var(--bg);
    color: #fff;
    cursor: pointer;
    transition:
      border-color var(--dur-2),
      transform var(--dur-2) var(--ease-out);
  }
  .watch:hover {
    border-color: var(--accent-line);
    transform: translateY(-2px);
  }
  .go {
    position: absolute;
    inset: 0;
    display: grid;
    width: 2.9rem;
    height: 2.9rem;
    margin: auto;
    border-radius: 50%;
    background: rgb(0 0 0 / 0.62);
    place-items: center;
  }
  .long {
    position: absolute;
    right: 0.5rem;
    bottom: 0.5rem;
    padding: 0.05rem 0.45rem;
    border-radius: 6px;
    background: rgb(0 0 0 / 0.78);
    font-family: var(--font-num);
    font-size: 0.76rem;
    font-variant-numeric: tabular-nums;
  }
  .about {
    display: grid;
    min-width: 0;
    gap: 0.1rem;
  }
  .about b {
    overflow: hidden;
    font-size: 0.9rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ask {
    font-size: 0.8rem;
  }
  .more {
    display: flex;
    justify-content: center;
    margin-top: 0.8rem;
  }
</style>
