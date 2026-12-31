import {describe, expect, it} from 'vitest';
import type {Match} from './client';
import {matchStatus, rematchStarter} from './matchPresentation';

describe('Match results', () => {
  const match = (extra: Partial<Match>) => ({game: 'tic-tac-toe', width: 3, board: Array(9).fill(0), names: ['A', 'B'], seat: 1, turn: 1,
    outcome: 1, ...extra}) as Match;
  it('keeps the resignation wording, with no line to show', () => {
    for (const reason of [undefined, 'resigned'] as const) {
      expect(matchStatus(match({finishReason: reason}))).toBe('You won by resignation');
      expect(matchStatus(match({finishReason: reason, seat: 2}))).toBe('You resigned');
    }
    expect(matchStatus(match({board: [1, 1, 1, 2, 2, 0, 0, 0, 0]}))).toBe('You won');
  });
  it('says that the second seat starts the rematch', () => {
    expect(rematchStarter(match({seat: 1}))).toBe('Your opponent starts the rematch.');
    expect(rematchStarter(match({seat: 2}))).toBe('You start the rematch.');
  });
});
