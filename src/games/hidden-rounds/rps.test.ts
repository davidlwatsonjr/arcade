import {describe, expect, it} from 'vitest';
import {reason, result} from './rps';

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
