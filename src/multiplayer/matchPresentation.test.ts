import {describe, expect, it} from 'vitest';
import type {Match} from './client';
import {choiceNote, matchStatus, rematchNote} from './matchPresentation';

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
    expect(rematchNote(match({seat: 1}))).toBe('Your opponent starts the rematch.');
    expect(rematchNote(match({seat: 2}))).toBe('You start the rematch.');
  });
  it('says who sets the word in a Hangman rematch', () => {
    expect(rematchNote(match({game: 'hangman', seat: 1}))).toBe('You guess in the rematch.');
    expect(rematchNote(match({game: 'hangman', seat: 2}))).toBe('You set the word in the rematch.');
    expect(rematchNote(match({game: 'rock-paper-scissors'}))).toBeUndefined();
  });
  it('says where a Rock, Paper, Scissors round stands, from both seats', () => {
    const round = (extra: Partial<Match>) => choiceNote(match({game: 'rock-paper-scissors', turn: 0, outcome: null, choice: null, revealedChoices: null, ...extra}));
    expect(round({})).toBe('Choose your move. Neither choice shows until both are made');
    expect(round({choice: 1})).toBe('You chose Paper. Waiting for your opponent to choose');
    expect(round({opponentChosen: true})).toBe('Your opponent has chosen. Your turn');
    const over = {outcome: 1, finishReason: 'played', revealedChoices: {1: 1, 2: 0}} as const;
    expect(round({...over, choice: 1})).toBe('Paper covers Rock. You won');
    expect(round({...over, choice: 0, seat: 2})).toBe('Paper covers Rock. You lost');
    expect(round({...over, outcome: 'draw', choice: 2, revealedChoices: {1: 2, 2: 2}})).toBe('Both chose Scissors. Draw');
    // A player who leaves ends the round without a reveal.
    expect(round({outcome: 1, finishReason: 'resigned', choice: 1})).toBeUndefined();
    expect(choiceNote(match({}))).toBeUndefined();
  });
  it('says who starts a Reversi rematch', () => {
    expect(rematchNote(match({game: 'reversi', seat: 1}))).toBe('Your opponent starts the rematch.');
    expect(rematchNote(match({game: 'reversi', seat: 2}))).toBe('You start the rematch.');
  });
});
