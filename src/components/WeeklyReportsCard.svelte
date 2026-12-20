<script lang="ts">
  // Weekly reports (3.0, Insights): the last 8, the newest open. Each is the week in a few lines:
  // the Performance Score then and now, the games played with their frame rates against the
  // week before, the hottest moment and what was worth a look.
  import { onMount } from 'svelte';
  import Card from './Card.svelte';
  import { weeklyReports } from '../controls';
  import { fmtDate, fmtDateTime, fmtDuration } from '../format';
  import { fmtTemp, prefs } from '../prefs.svelte';
  import type { WeeklyReport } from '../types';

  let list = $state.raw<WeeklyReport[] | null>(null);
  onMount(() => {
    weeklyReports()
      .then((r) => (list = r))
      .catch(() => (list = []));
  });

  const game = (app: string) => app.replace(/\.exe$/i, '');
  function change(now: number | null, before: number | null): string | null {
    if (now == null || before == null) return null;
    const d = now - before;
    return d === 0 ? 'the same as the week before' : `${d > 0 ? 'up' : 'down'} ${Math.abs(d)} on the week before`;
  }
  function fpsChange(fps: number | null, before: number | null): string | null {
    if (fps == null || before == null || before === 0) return null;
    const pct = Math.round(((fps - before) / before) * 100);
    return pct === 0 ? 'as before' : `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`;
  }
</script>

<Card title="Weekly reports" id="weekly-reports" subtitle={list?.length ? `${list.length}` : null}>
  {#if !list}
    <p class="muted">Loading…</p>
  {:else if list.length === 0}
    <p class="muted">The first comes on Monday at 10:00{prefs.weeklyReport ? '' : ', once the weekly report is on in Settings → Startup and units'}.</p>
  {:else}
    {#each list as r, i (r.ts)}
      <details class="report" open={i === 0}>
        <summary>
          <b>Week to {fmtDate(r.ts)}</b>
          {#if r.score != null}<span class="score">Score {r.score}</span>{/if}
        </summary>
        <dl class="facts">
          {#if r.score != null}
            <div><dt>Performance Score</dt><dd>{r.score}{#if change(r.score, r.scoreBefore)}<small>{change(r.score, r.scoreBefore)}</small>{/if}</dd></div>
          {/if}
          <div><dt>In games</dt><dd>{r.playSecs ? fmtDuration(r.playSecs) : 'None'}</dd></div>
          {#if r.hottest}
            <div>
              <dt>Hottest</dt>
              <dd>{r.hottest.part} {fmtTemp(r.hottest.tempC)}<small>{fmtDateTime(r.hottest.at)}{r.hottest.game ? `, in ${game(r.hottest.game)}` : ''}</small></dd>
            </div>
          {/if}
        </dl>
        {#if r.games.length}
          <table>
            <caption class="sr-only">Games that week</caption>
            <thead><tr><th scope="col">Game</th><th scope="col" class="num">Played</th><th scope="col" class="num">Avg FPS</th><th scope="col" class="num">On the week before</th></tr></thead>
            <tbody>
              {#each r.games as g (g.app)}
                <tr>
                  <td>{game(g.app)}<small>{g.sessions} {g.sessions === 1 ? 'session' : 'sessions'}</small></td>
                  <td class="num">{fmtDuration(g.secs)}</td>
                  <td class="num">{g.fps != null ? g.fps.toFixed(0) : '—'}</td>
                  <td class="num">{fpsChange(g.fps, g.fpsBefore) ?? '—'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
        <p class="worth">{r.worth.length ? `Worth a look: ${r.worth.join('; ')}.` : 'Nothing needed a look.'}</p>
      </details>
    {/each}
  {/if}
</Card>

<style>
  .report {
    border-top: 1px solid var(--glass-line, var(--line));
    padding: 0.5rem 0;
  }
  .report:first-of-type {
    border-top: 0;
  }
  summary {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    font-size: 0.88rem;
    cursor: pointer;
  }
  .score {
    color: var(--muted);
    font-size: 0.8rem;
  }
  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
    gap: 0.6rem 1rem;
    margin: 0.7rem 0 0;
  }
  dt {
    color: var(--muted);
    font-size: 0.74rem;
  }
  dd {
    margin: 0.1rem 0 0;
    font-size: 1rem;
  }
  dd small,
  td small {
    display: block;
    color: var(--muted);
    font-size: 0.74rem;
  }
  table {
    width: 100%;
    margin-top: 0.7rem;
    border-collapse: collapse;
    font-size: 0.82rem;
  }
  th {
    color: var(--muted);
    font-size: 0.72rem;
    font-weight: 500;
    text-align: left;
  }
  th,
  td {
    padding: 0.35rem 0.4rem;
    vertical-align: top;
  }
  td {
    border-top: 1px solid var(--glass-line, var(--line));
  }
  .num {
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .worth {
    margin: 0.6rem 0 0;
    color: var(--muted);
    font-size: 0.8rem;
  }
  .muted {
    color: var(--muted);
    font-size: 0.85rem;
  }
</style>
