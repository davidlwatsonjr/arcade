import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {boardName, cellLabel, computerMove, describe as say, fresh, legalBoards, legalMoves, outcome, overall, play, refuse, sendsTo, winningLines, type Level, type Mark, type Result, type State} from './engine';

const none = Array<Result>(9).fill(null);
const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
/** Nine boards from top left, each written as nine marks. */
function position(boards: Record<number, string>, more: Partial<State> = {}): State {
  const cells = none.flatMap((_, b) => [...boards[b] ?? '.........'].map(mark => mark === '.' ? null : mark as Mark));
  return {...fresh(), cells, boards: none.map((_, b) => outcome(cells.slice(b * 9, b * 9 + 9))), moves: cells.filter(Boolean).length, ...more};
}
const wonX = 'XXX.O.O..', wonO = 'OOO.X.X..', drawn = 'XOXXOOOXX';

describe('Ultimate Tic-Tac-Toe rules', () => {
  it('starts with 81 legal moves', () => expect(legalMoves(fresh())).toHaveLength(81));
  it('says who starts', () => expect(say(fresh())).toBe('You start. Play in any board.'));

  it('sends the next player to the board that matches the cell', () => {
    const s = play(fresh(), 5);
    expect(s).toMatchObject({target: 5, last: 5, turn: 'O', moves: 1});
    expect(legalMoves(s)).toEqual([45, 46, 47, 48, 49, 50, 51, 52, 53]);
    expect(say(s)).toBe('Computer plays in the right board.');
  });

  it('refuses a move outside the allowed board, and says which board to use', () => {
    const s = {...play(fresh(), 4), turn: 'X'} as State;
    expect(play(s, 0)).toBe(s);
    expect(refuse(s, 1)).toBe('Play in the center board.');
    expect(refuse(s, 4)).toBe('That cell is taken. Play in the center board.');
    expect(play(s, 4)).toBe(s);
    expect(play(s, 81)).toBe(s);
  });

  it.each([['won', wonX], ['drawn', drawn]])('gives a free choice when the target board is %s', (_, target) => {
    const before = position({0: target}, {turn: 'O', target: 4});
    const s = play(before, 36);
    expect(s.target).toBeNull();
    expect(legalBoards(s)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(sendsTo(before, 36)).toEqual(legalBoards(s));
    expect(say(s)).toBe('Computer played row 1, column 1 of the center board. The top-left board is finished, so play in any open board.');
    expect(refuse(s, 5)).toBe('That board is finished. The top-left board is finished, so play in any open board.');
  });

  it('settles a mini-board won or drawn by the last cell', () => {
    const s = play(position({3: 'OO..X.X..'}, {turn: 'O', target: 3}), 29);
    expect(s.boards[3]).toBe('O');
    expect(say(s)).toBe('Computer played row 1, column 3 of the left board and won it. Play in the top-right board.');
    const draw = play(position({3: 'XOXXOOOX.'}, {target: 3}), 35);
    expect(draw.boards[3]).toBe('draw');
    expect(draw.winner).toBeNull();
    expect(say(draw)).toBe('You drew the left board. Computer plays in the bottom-right board.');
  });

  it.each(lines)('wins the game with boards %i, %i and %i', (...line) => {
    for (const mark of ['X', 'O'] as const) {
      const [a, b, c] = line;
      const s = play(position({[a]: mark === 'X' ? wonX : wonO, [b]: mark === 'X' ? wonX : wonO, [c]: mark + mark + '.......'}, {turn: mark, target: c}), c * 9 + 2);
      expect(s.winner).toBe(mark);
      expect(winningLines(s.boards)).toEqual([line]);
      expect(legalMoves(s)).toEqual([]);
      expect(play(s, 80)).toBe(s);
    }
  });

  it('draws the game when every board is finished without a line', () => {
    // X O X / X O O / O X and a last board that ends level.
    const marks = [wonX, wonO, wonX, wonX, wonO, wonO, wonO, wonX];
    const s = play(position({...marks, 8: 'XOXXOOOX.'}, {target: 8}), 80);
    expect(s.boards[8]).toBe('draw');
    expect(s.winner).toBe('draw');
    expect(winningLines(s.boards)).toEqual([]);
    expect(say(s)).toBe('Draw. Every board is finished.');
    expect(overall(['draw', 'draw', 'draw', null, null, null, null, null, null])).toBeNull();
  });

  it('names cells by board, row and column', () => {
    expect(cellLabel(33)).toBe('Left board, row 3, column 1');
    expect(new Set(none.map((_, b) => boardName(b))).size).toBe(9);
  });

  it('opens a game saved before the last move was kept', () => {
    const saved: State = JSON.parse(readFileSync('browser-tests/fixtures/ultimate-save.json', 'utf8'));
    expect(saved.last).toBeUndefined();
    expect(say(saved)).toMatch(/^Your turn\. Play in /);
    const move = legalMoves(saved)[0];
    expect(play(saved, move)).toMatchObject({last: move, moves: saved.moves + 1});
  });
});

describe('Ultimate Tic-Tac-Toe levels', () => {
  function seeded(seed: number) {
    return () => {
      seed = seed + 0x6d2b79f5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  /** Points for `strong`, which starts every other game. A draw is half a point. */
  function points(strong: Level, weak: Level, games: number) {
    let total = 0;
    for (let game = 0; game < games; game++) {
      const random = seeded(game + 1), mine = game % 2 ? 'O' : 'X';
      let s = fresh();
      while (!s.winner) s = play(s, computerMove(s, s.turn === mine ? strong : weak, random));
      total += s.winner === mine ? 1 : s.winner === 'draw' ? .5 : 0;
    }
    return total;
  }
  it.each([['medium', 'easy'], ['hard', 'medium']] as const)('%s scores at least 60%% against %s', (strong, weak) => {
    const score = points(strong, weak, 200);
    if (process.env.SHOW_SCORES) console.log(strong, weak, score);
    expect(score).toBeGreaterThanOrEqual(120);
  }, 60_000);
});
