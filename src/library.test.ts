import { describe, expect, it } from 'vitest';
import { newRule } from './games';
import { findGames, hue, initials, playedWords, withLibrary, type ListedGame } from './library';

const game = (id: string, name: string, exe: string | null, played: number | null = null): ListedGame => ({
  id, store: 'steam', name, exe, size: null, played, tuned: false,
});
const known = (exe: string, name = exe) => ({ row: { exe: exe.toLowerCase(), name, rule: newRule(exe, name), saved: false }, stats: null });

describe('the game library', () => {
  it('names the games played, then lists the ones only installed', () => {
    const all = withLibrary(
      [known('Hades2.exe'), known('mine.exe', 'My own name'), known('gone.exe')],
      [game('steam:3', 'Zeta', 'zeta.exe'), game('steam:1', 'Hades II', 'hades2.exe'), game('steam:2', 'Given', 'mine.exe'), game('steam:4', 'Abzu', 'abzu.exe', 50)],
    );
    expect(all.map((e) => e.name)).toEqual(['Hades II', 'My own name', 'gone.exe', 'Abzu', 'Zeta']);
    expect(all[0]!.game?.id).toBe('steam:1');
    expect(all[0]!.row?.name).toBe('Hades II');
    expect(all[2]!.game).toBeNull();
    expect(all[3]!.row?.exe).toBe('abzu.exe');
  });

  it('keeps two games with one program name apart, and one with none', () => {
    const all = withLibrary([], [game('steam:1', 'One', 'game.exe'), game('steam:2', 'Two', 'game.exe'), game('steam:3', 'Three', null)]);
    expect(all.map((e) => [e.key, e.row?.exe ?? null])).toEqual([
      ['steam:1', 'game.exe'],
      ['steam:3', null],
      ['steam:2', null],
    ]);
    const played = withLibrary([known('game.exe')], [game('steam:1', 'One', 'game.exe'), game('steam:2', 'Two', 'game.exe')]);
    expect(played.map((e) => [e.name, e.row !== null])).toEqual([['One', true], ['Two', false]]);
  });

  it('finds by every word', () => {
    const all = withLibrary([], [game('a:1', 'The Witcher 3: Wild Hunt', null), game('a:2', 'Wild Hearts', null)]);
    expect(findGames(all, ' wild  HUNT').map((e) => e.key)).toEqual(['a:1']);
    expect(findGames(all, '')).toHaveLength(2);
  });

  it('says what starting one did', () => {
    expect(playedWords({ name: 'Hades II', did: [], errors: [] })).toBe('Starting Hades II.');
    expect(playedWords({ name: 'Hades II', did: ['Turn on Game Mode: Windows puts the game first', 'Best performance while you play: up and back'], errors: [] })).toBe(
      'Tuned Hades II, 2 changes. Starting it now.',
    );
  });

  it('draws a cover for a game without one', () => {
    expect(initials('Hades II')).toBe('HI');
    expect(initials('Trackmania')).toBe('T');
    expect(initials('cs2.exe')).toBe('C');
    expect(initials('…')).toBe('?');
    expect(hue('Hades II')).toBe(hue('hades ii'));
  });
});
