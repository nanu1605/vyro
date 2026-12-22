<script lang="ts">
  // A game's tuning (3.3), at the top of its window: how it runs against its goal and what holds
  // it back, the button that tunes it with what it will do, what tuning did and its Undo, and
  // the settings to change in the game's own menu, most frame rate first.
  import Zap from '@lucide/svelte/icons/zap';
  import Dropdown from '../Dropdown.svelte';
  import { errorWords } from '../../controls';
  import { fmtDate } from '../../format';
  import { changes } from '../../windows-change.svelte';
  import { gained, GAIN, gameTuning, GOALS, setGameGoal, tuneGame, untuneGame, verdictWords, type TuneView } from '../../tuning';
  import type { TuneStepId } from '../../types';

  interface Props {
    exe: string;
    name: string;
    /** A window of its own shows after a change: the page reads its list of low games again. */
    onchanged?: () => void;
  }
  let { exe, name, onchanged }: Props = $props();

  let v = $state.raw<TuneView | null>(null);
  let failed = $state<string | null>(null);
  let busy = $state(false);
  let said = $state<string | null>(null);
  /** The steps turned the other way from Clokrix's own choice. */
  let flipped = $state<TuneStepId[]>([]);

  async function run(job: () => Promise<TuneView>, done?: (t: TuneView) => string): Promise<void> {
    busy = true;
    try {
      const t = await job();
      v = t;
      failed = t.errors.length ? t.errors.map((e) => errorWords(e)).join(' ') : null;
      if (done) {
        said = done(t);
        flipped = [];
        changes.n++;
        onchanged?.();
      }
    } catch (e) {
      failed = errorWords(e);
    } finally {
      busy = false;
    }
  }
  $effect(() => {
    const of = exe;
    said = null;
    void run(() => gameTuning(of));
  });

  /** The game's name without `.exe`, for its sentences. */
  const game = $derived(name.replace(/\.exe$/i, ''));
  const on = (id: TuneStepId, def: boolean): boolean => def !== flipped.includes(id);
  const chosen = $derived((v?.steps ?? []).filter((s) => on(s.id, s.on)).map((s) => s.id));
  function flip(id: TuneStepId): void {
    flipped = flipped.includes(id) ? flipped.filter((f) => f !== id) : [...flipped, id];
  }

  const tune = (): Promise<void> =>
    run(
      () => tuneGame(exe, chosen),
      (t) => (t.tuned?.waiting ? `Tuned. Close ${game} once, and its own settings change too.` : t.tuned ? `Tuned. Play ${game}, and Clokrix shows the difference here.` : 'Nothing was changed.'),
    );
  const untune = (): Promise<void> => run(() => untuneGame(exe), (t) => (t.tuned ? 'Not everything went back.' : 'Put back as it was.'));
</script>

<section class="tune" aria-label="Tune {name}">
  {#if !v}
    <p class="note" role="status">{failed ?? 'Looking at how it runs…'}</p>
  {:else}
    {@const t = v}
    {@const words = verdictWords(t.look)}
    <div class="verdict {t.look.verdict}">
      <div>
        <p class="title">{words.title}</p>
        {#if words.text}<p class="text">{words.text}</p>{/if}
      </div>
      <Dropdown
        label="FPS goal for {name}"
        value={t.look.goal}
        options={GOALS.map((g) => ({ value: g as number, label: `Goal: ${g} FPS` }))}
        onchange={(g) => void run(() => setGameGoal(exe, g)).then(() => onchanged?.())}
        disabled={busy}
      />
    </div>

    {#if t.tuned}
      {@const d = t.tuned}
      <div class="done">
        <div>
          <p><b>Tuned {fmtDate(d.at)}</b>{#if gained(d)}: <span class="effect">{gained(d)}</span>{:else if !d.waiting}. Play it, and the difference shows here.{/if}</p>
          {#if d.waiting}<p class="text">Its own settings change once you close it.</p>{/if}
          <ul>
            {#each d.did as line (line)}<li>{line}</li>{/each}
          </ul>
        </div>
        <button type="button" disabled={busy} onclick={() => void untune()}>Undo tuning</button>
      </div>
    {/if}

    {#if t.steps.length}
      <div class="plan">
        <ul class="steps">
          {#each t.steps as s (s.id)}
            <li>
              <label>
                <input type="checkbox" checked={on(s.id, s.on)} disabled={busy} onchange={() => flip(s.id)} />
                <span>{s.what}<small>{s.detail}</small>{#if s.caution}<small class="caution">{s.caution}</small>{/if}</span>
              </label>
            </li>
          {/each}
        </ul>
        <button type="button" class="go" disabled={busy || !chosen.length} onclick={() => void tune()}>
          <Zap size={17} aria-hidden="true" /> {busy ? 'Working…' : t.tuned ? 'Tune further' : 'Tune this game'}
        </button>
      </div>
    {:else if !t.tuned}
      <p class="note">Windows is already set up for this game.</p>
    {/if}
    {#if !t.found}
      <p class="note">Start {game} once while Clokrix is open, and Clokrix can also look at the game's own settings.</p>
    {/if}
    <p class="note" role="status">{said ?? ''}</p>
    {#if failed}<p class="error" role="alert">{failed}</p>{/if}

    {#if t.look.verdict === 'low' || t.look.verdict === 'uneven'}
      <h4>Change these in {game}'s own menu</h4>
      <ol class="tips">
        {#each t.tips as p (p.what)}
          <li><span class="what">{p.what}<small>{p.why}</small></span><span class="gain {p.gain}">{GAIN[p.gain]}</span></li>
        {/each}
      </ol>
    {/if}
  {/if}
</section>

<style>
  .tune {
    display: grid;
    gap: 0.7rem;
  }
  .verdict,
  .done,
  .plan {
    padding: 0.85rem 1rem;
    border-radius: 14px;
    background: var(--group-bg);
  }
  .verdict {
    --tone: var(--muted);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem 1rem;
    box-shadow: inset 3px 0 0 var(--tone);
  }
  .verdict > div:first-child {
    flex: 1;
    min-width: 12rem;
  }
  .good {
    --tone: var(--ok);
  }
  .low,
  .uneven {
    --tone: var(--warn);
  }
  p {
    margin: 0;
  }
  .title {
    font-size: 0.98rem;
    font-weight: 600;
  }
  .text,
  .note,
  small {
    color: var(--muted);
    font-size: 0.8rem;
  }
  .note:empty {
    display: none;
  }
  small {
    display: block;
    margin-top: 0.15rem;
    overflow-wrap: anywhere;
  }
  .caution {
    color: var(--warn-text, var(--text));
  }
  .done {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.6rem 1rem;
    font-size: 0.86rem;
  }
  .done > div {
    flex: 1;
    min-width: 12rem;
  }
  .done ul {
    margin: 0.35rem 0 0;
    padding-left: 1.1rem;
    color: var(--muted);
    font-size: 0.8rem;
    overflow-wrap: anywhere;
  }
  .effect {
    font-variant-numeric: tabular-nums;
  }
  .steps,
  .tips {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .steps label {
    display: flex;
    gap: 0.7rem;
    padding: 0.5rem 0;
    font-size: 0.86rem;
    cursor: pointer;
  }
  .steps li + li,
  .tips li + li {
    border-top: 1px solid var(--glass-line, var(--line));
  }
  .steps input {
    flex: none;
    width: 1.05rem;
    height: 1.05rem;
    margin: 0.1rem 0 0;
    accent-color: var(--accent);
  }
  .go {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    width: 100%;
    margin-top: 0.6rem;
    padding: 0.7rem 1rem;
    border-color: var(--accent);
    font-size: 0.95rem;
    font-weight: 600;
  }
  h4 {
    margin: 0.3rem 0 0;
    font-size: 0.86rem;
  }
  .tips {
    padding: 0 1rem;
    border-radius: 14px;
    background: var(--group-bg);
  }
  .tips li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.8rem;
    padding: 0.6rem 0;
    font-size: 0.86rem;
  }
  .what {
    min-width: 0;
  }
  .gain {
    flex: none;
    padding: 0.1rem 0.55rem;
    border: 1px solid var(--line);
    border-radius: 999px;
    color: var(--muted);
    font-size: 0.72rem;
    font-weight: 600;
  }
  .gain.big {
    border-color: color-mix(in srgb, var(--ok) 45%, transparent);
    color: var(--ok);
  }
  .error {
    color: var(--warn-text, var(--text));
    font-size: 0.82rem;
  }
</style>
