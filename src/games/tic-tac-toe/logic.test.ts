import {describe, expect, it} from 'vitest';
import {matchStatus, rematchStarter} from '../../multiplayer/matchPresentation';
import type {Match} from '../../multiplayer/client';
import {cellName, computerMove, outcome, winningLines, type Board, type Cell} from './logic';

const board = (text: string) => [...text].map(c => c === '.' ? null : c) as Board;
const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

describe('Tic-Tac-Toe', () => {
  it.each(lines.flatMap(line => (['X', 'O'] as const).map(mark => [line, mark] as const)))('finds the line %j for %s', (line, mark) => {
    const cells: Cell[] = Array(9).fill(null);
    for (const cell of line) cells[cell] = mark;
    expect(winningLines(cells)).toEqual([line]);
    expect(outcome(cells)).toBe(mark);
  });
  it('reports a win on a full board, not a draw', () => {
    expect(outcome(board('XXXOOXXOO'))).toBe('X');
    expect(winningLines(board('XXXOOXXOO'))).toEqual([[0, 1, 2]]);
  });
  it('finds both lines when one move completes two', () => {
    expect(winningLines(board('XXXXOOXOO'))).toEqual([[0, 1, 2], [0, 3, 6]]);
  });
  it('has no line in a draw or an open board', () => {
    expect(outcome(board('XOXXOOOXX'))).toBe('draw');
    expect(winningLines(board('XOXXOOOXX'))).toEqual([]);
    expect(outcome(board('XX.OO....'))).toBeNull();
  });
  it('names cells by row and column', () => {
    expect(cellName(5, 'O')).toBe('Row 2, column 3: O');
    expect(cellName(6, null)).toBe('Row 3, column 1: empty');
  });
  it('blocks an immediate win on hard', () => expect(computerMove(board('XX..O....'), 'hard', () => 0)).toBe(2));
  it('does not move on completed games', () => expect(computerMove(board('XXX......'), 'hard')).toBe(-1));
});

describe('Tic-Tac-Toe matches', () => {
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
