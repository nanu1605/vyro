<script lang="ts">
  // Clean up (3.0, Storage tab): the Recycle Bin, temporary files a week old or more (yours, and
  // through the service Windows' own), and the biggest folders on a drive. On a Mac (3.2): the
  // Trash, through Finder (macOS asks once before Clokrix controls it), your temporary files, and
  // the biggest folders in your home folder or Applications.
  import { onMount } from 'svelte';
  import Card from '../Card.svelte';
  import Dropdown from '../Dropdown.svelte';
  import Outcome from './Outcome.svelte';
  import { biggestFolders, bytes, cleanupState, clearTempFiles, emptyRecycleBin, errorWords, MAC_PAGE, macCleanup, macEmptyTrash, openWindowsSettings, stopFolderScan } from '../../controls';
  import { isMac } from '../../platform';
  import { attempt, outcome } from '../../windows-change.svelte';
  import type { Cleanup, FolderSize, MacCleanup } from '../../types';

  let { roots = ['C:\\'], rootNames = {} }: { roots?: string[]; rootNames?: Record<string, string> } = $props();

  let st = $state.raw<Cleanup | null>(null);
  let mac = $state.raw<MacCleanup | null>(null);
  const o = $state(outcome());
  let confirm = $state<'recycle' | 'trash' | null>(null);

  let root = $state('');
  let path = $state<string[]>([]);
  let folders = $state.raw<FolderSize[] | null>(null);
  let scanning = $state(false);

  /** Once Finder has answered on this Mac, the Trash is counted without asking first. */
  const ASKED = 'clokrix.mac.finderAllowed';
  let askTrash = $state(false);
  try {
    askTrash = localStorage.getItem(ASKED) === '1';
  } catch {
    // Not kept here: Clokrix asks when you do.
  }
  async function load(): Promise<void> {
    if (!isMac) {
      st = await cleanupState().catch(() => null);
      return;
    }
    mac = await macCleanup(askTrash).catch(() => null);
    if (askTrash && mac?.trashItems != null) {
      try {
        localStorage.setItem(ASKED, '1');
      } catch {
        // As above.
      }
    }
  }
  async function countTrash(): Promise<void> {
    askTrash = true;
    await load();
  }
  const rootName = (r: string) => rootNames[r] ?? r;
  async function emptyTrash(): Promise<void> {
    confirm = null;
    await attempt(o, macEmptyTrash, 'Emptied the Trash.');
    await load();
  }
  onMount(() => void load());
  $effect(() => {
    if (!root && roots.length) root = roots[0]!;
  });

  const tally = (t: { bytes: number; files: number }) => `${bytes(t.bytes)} in ${t.files.toLocaleString()} ${t.files === 1 ? 'item' : 'items'}`;

  async function empty(): Promise<void> {
    confirm = null;
    await attempt(o, emptyRecycleBin, (t) => `Emptied the Recycle Bin: ${bytes(t.bytes)} freed.`);
    await load();
  }
  async function clear(windows: boolean): Promise<void> {
    await attempt(o, () => clearTempFiles(windows), (t) => `Cleared ${bytes(t.bytes)}${t.skipped ? `; ${t.skipped} files in use were left` : ''}.`);
    await load();
  }
  async function scan(at: string[]): Promise<void> {
    path = at;
    scanning = true;
    folders = null;
    const where = at.length ? at[at.length - 1]! : root;
    folders = await biggestFolders(where).catch(() => []);
    scanning = false;
  }
  const largest = $derived(folders?.[0]?.bytes || 1);
</script>

<Card title="Clean up" id="stor-cleanup" subtitle={isMac ? (mac?.trashItems != null ? `Trash: ${mac.trashItems.toLocaleString()} ${mac.trashItems === 1 ? 'item' : 'items'}` : null) : st?.recycle ? `Recycle Bin ${bytes(st.recycle.bytes)}` : null}>
  {#if isMac ? !mac : !st}
    <p class="muted">Loading…</p>
  {:else}
    {#if mac}
      {@const m = mac}
      <div class="rows">
        <div class="row">
          <span class="what"
            >Trash<small
              >{#if m.trashItems != null}{m.trashItems.toLocaleString()} {m.trashItems === 1 ? 'item' : 'items'}, as Finder counts them{:else if m.trashError}{errorWords(m.trashError)}{:else if !askTrash}macOS asks once before Clokrix asks Finder{:else}Finder did not say{/if}</small
            ></span
          >
          {#if !askTrash}
            <button type="button" disabled={o.busy} onclick={() => void countTrash()}>Count it</button>
          {:else if m.trashError?.kind === 'notAllowed'}
            <button type="button" onclick={() => void openWindowsSettings(MAC_PAGE.automation)}>Allow in System Settings…</button>
          {:else if confirm === 'trash'}
            <span class="confirm" role="group" aria-label="Empty the Trash">
              <span>It cannot be undone.</span>
              <button type="button" class="danger" onclick={() => void emptyTrash()}>Empty it</button>
              <button type="button" onclick={() => (confirm = null)}>Cancel</button>
            </span>
          {:else}
            <button type="button" disabled={o.busy || !m.trashItems} onclick={() => (confirm = 'trash')}>Empty…</button>
          {/if}
        </div>
        <div class="row">
          <span class="what">Your temporary files<small>A week old or more: {tally(m.temp)}</small></span>
          <button type="button" disabled={o.busy || !m.temp.files} onclick={() => void clear(false)}>Clear</button>
        </div>
      </div>
    {:else if st}
    {@const s = st}
    <div class="rows">
      <div class="row">
        <span class="what">Recycle Bin<small>{s.recycle ? tally(s.recycle) : 'Windows did not say'}</small></span>
        {#if confirm === 'recycle'}
          <span class="confirm" role="group" aria-label="Empty the Recycle Bin">
            <span>It cannot be undone.</span>
            <button type="button" class="danger" onclick={() => void empty()}>Empty it</button>
            <button type="button" onclick={() => (confirm = null)}>Cancel</button>
          </span>
        {:else}
          <button type="button" disabled={o.busy || !s.recycle?.files} onclick={() => (confirm = 'recycle')}>Empty…</button>
        {/if}
      </div>
      <div class="row">
        <span class="what">Your temporary files<small>A week old or more: {tally(s.temp)}</small></span>
        <button type="button" disabled={o.busy || !s.temp.files} onclick={() => void clear(false)}>Clear</button>
      </div>
      <div class="row">
        <span class="what">Windows' temporary files<small>{s.windowsTemp ? `A week old or more: ${tally(s.windowsTemp)}` : 'Needs the Clokrix service'}</small></span>
        <button type="button" disabled={o.busy || !s.windowsTemp?.files} onclick={() => void clear(true)}>Clear</button>
      </div>
    </div>
    {/if}
    <Outcome {o} />

    <h3 class="group-title" id="biggest-title">Biggest folders</h3>
    <div class="tools">
      {#if roots.length > 1}
        <Dropdown label={isMac ? 'Folder to look through' : 'Drive to look through'} value={root} options={roots.map((r) => ({ value: r, label: rootName(r) }))} onchange={(v) => { root = v; folders = null; path = []; }} disabled={scanning} />
      {/if}
      {#if scanning}
        <button type="button" onclick={() => void stopFolderScan()}>Stop</button>
        <span class="muted" role="status">Adding up {path.at(-1) ?? rootName(root)}…</span>
      {:else}
        <button type="button" onclick={() => void scan([])}>{folders ? 'Look again' : `Look through ${rootName(root)}`}</button>
      {/if}
    </div>
    {#if path.length}
      <nav class="crumbs" aria-label="Folder">
        <button type="button" class="link" onclick={() => void scan([])}>{rootName(root)}</button>
        {#each path as p, i (p)}
          › <button type="button" class="link" onclick={() => void scan(path.slice(0, i + 1))}>{p.split(/[\\/]/).pop()}</button>
        {/each}
      </nav>
    {/if}
    {#if folders}
      {#if folders.length === 0}
        <p class="muted">No folders here.</p>
      {:else}
        <ul class="folders" aria-labelledby="biggest-title">
          {#each folders.slice(0, 12) as f (f.path)}
            <li>
              <button type="button" class="folder" onclick={() => void scan([...path, f.path])} aria-label="{f.name}: {bytes(f.bytes)}. Look inside">
                <span class="name">{f.name}</span>
                <span class="size">{bytes(f.bytes)}</span>
                <span class="bar" aria-hidden="true"><span style="width: {Math.max(1, (f.bytes / largest) * 100)}%"></span></span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
    {#if isMac}
      <p class="muted">
        macOS may ask once before Clokrix looks in Desktop, Documents and Downloads. Its own suggestions, such as emptying the Trash on its own, are in
        <button type="button" class="link" onclick={() => void openWindowsSettings(MAC_PAGE.storage)}>System Settings → Storage</button>.
      </p>
    {:else}
      <p class="muted">
        Storage Sense, which clears files on a schedule, is in
        <button type="button" class="link" onclick={() => void openWindowsSettings('ms-settings:storagesense')}>Windows Settings</button>.
      </p>
    {/if}
  {/if}
</Card>

<style>
  .rows {
    display: grid;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem 1rem;
    padding: 0.55rem 0;
    border-top: 1px solid var(--glass-line, var(--line));
    font-size: 0.86rem;
  }
  .row:first-child {
    border-top: 0;
  }
  .what small {
    display: block;
    color: var(--muted);
    font-size: 0.76rem;
  }
  .confirm {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.8rem;
  }
  .group-title {
    margin: 1rem 0 0.5rem;
    color: var(--muted);
    font-size: 0.72rem;
    font-weight: 500;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  .crumbs {
    margin: 0.5rem 0 0;
    font-size: 0.8rem;
    overflow-wrap: anywhere;
  }
  .folders {
    display: grid;
    gap: 0.25rem;
    margin: 0.6rem 0 0;
    padding: 0;
    list-style: none;
  }
  .folder {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.2rem 0.75rem;
    width: 100%;
    padding: 0.45rem 0.6rem;
    border: 1px solid transparent;
    border-radius: 10px;
    background: transparent;
    color: var(--text);
    font-size: 0.84rem;
    text-align: left;
  }
  .folder:hover {
    border-color: var(--glass-line, var(--line));
    background: color-mix(in srgb, var(--text) 5%, transparent);
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .size {
    font-variant-numeric: tabular-nums;
  }
  .bar {
    grid-column: 1 / -1;
    height: 4px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--text) 8%, transparent);
  }
  .bar span {
    display: block;
    height: 100%;
    border-radius: 4px;
    background: var(--accent);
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
  .muted {
    margin: 0.6rem 0 0;
    color: var(--muted);
    font-size: 0.8rem;
  }
</style>
