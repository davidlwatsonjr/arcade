import {describe, expect, it} from 'vitest';
import {lock, newSeries, nextRound, reason, result, reveal, seriesWinner, winsNeeded, type Play, type Solo} from './rps';

const Rock = 0, Paper = 1, Scissors = 2;
describe('Rock, Paper, Scissors', () => {
  it.each([
    [Rock, Rock, 'draws', 'Both chose Rock'],
    [Rock, Paper, 'losses', 'Paper covers Rock'],
    [Rock, Scissors, 'wins', 'Rock crushes Scissors'],
    [Paper, Rock, 'wins', 'Paper covers Rock'],
    [Paper, Paper, 'draws', 'Both chose Paper'],
    [Paper, Scissors, 'losses', 'Scissors cut Paper'],
    [Scissors, Rock, 'losses', 'Rock crushes Scissors'],
    [Scissors, Paper, 'wins', 'Scissors cut Paper'],
    [Scissors, Scissors, 'draws', 'Both chose Scissors'],
  ])('%i against %i', (yours, theirs, outcome, text) => {
    expect(result(yours, theirs)).toBe(outcome);
    expect(reason(yours, theirs)).toBe(text);
  });
});

describe('A solo series', () => {
  const won: Play = {player: Paper, computer: Rock}, lost: Play = {player: Rock, computer: Paper}, drew: Play = {player: Rock, computer: Rock};
  const record = {wins: 4, losses: 3, draws: 2};
  const play = (plays: Play[], start: Solo) => plays.reduce((saved, next) => reveal(lock(nextRound(saved), next)), start);

  it.each([[3, 2], [5, 3], [7, 4]] as const)('best of %i goes to the first with %i won rounds, on either side', (length, needed) => {
    expect(winsNeeded(length)).toBe(needed);
    for (const [side, mine, theirs] of [[0, won, lost], [1, lost, won]] as const) {
      const close = play([...Array(needed - 1).fill(mine), ...Array(needed - 1).fill(theirs)], newSeries({score: record}, length));
      expect(seriesWinner(close.series!)).toBeNull();
      expect(seriesWinner(play([mine], close).series!)).toBe(side);
      // An early win ends it without the remaining rounds.
      const early = play(Array(needed).fill(mine), newSeries({score: record}, length));
      expect(seriesWinner(early.series!)).toBe(side);
      expect(early.series!.wins[1 - side]).toBe(0);
    }
  });
  it('plays draws again and counts them only in the record', () => {
    const s = play([drew, won, drew], newSeries({score: record}, 3));
    expect(s.series).toEqual({length: 3, wins: [1, 0]});
    expect(s.score).toEqual({wins: 5, losses: 3, draws: 4});
  });
  it('counts a locked choice once, and takes none after the last round', () => {
    const locked = lock(newSeries({score: record}, 3), won);
    expect(lock(locked, lost)).toBe(locked);
    const shown = reveal(JSON.parse(JSON.stringify(locked)));
    expect(reveal(shown)).toBe(shown);
    const done = play([won], shown);
    expect(seriesWinner(done.series!)).toBe(0);
    expect(lock(done, lost)).toBe(done);
  });
  it('clears only the series score', () => {
    const s = play([won, lost], newSeries({score: record}, 5));
    expect(newSeries(s, 7)).toEqual({score: {wins: 5, losses: 4, draws: 2}, series: {length: 7, wins: [0, 0]}});
    expect(newSeries(s)).toEqual({score: {wins: 5, losses: 4, draws: 2}});
  });
  it('leaves independent rounds, and older saves, without a series', () => {
    const s = play([won, lost], {score: record});
    expect(s).toEqual({round: lost, score: {wins: 5, losses: 4, draws: 2}});
    expect(nextRound(s)).toEqual({score: s.score});
  });
});
