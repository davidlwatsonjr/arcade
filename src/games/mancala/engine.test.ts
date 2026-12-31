import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {computer, describe as say, lastMove, move, options, path, pitName, result, resultDetail, start, type Side, type State} from './engine';

const total = (s: State) => s.pits.reduce((sum, seeds) => sum + seeds, 0);
/** Your pits from the left and your store, then the computer's in sowing order. */
const board = (mine: number[], store: number, theirs: number[], other: number, turn: Side = 0): State => ({...start(), pits: [...mine, store, ...theirs, other], turn});
const none = [0, 0, 0, 0, 0, 0];

describe('Mancala', () => {
  it('starts with 48 seeds and six moves', () => {
    expect(total(start())).toBe(48);
    expect(options(start())).toEqual([0, 1, 2, 3, 4, 5]);
    expect(say(start())).toBe('You start. Choose one of your pits in the bottom row.');
    expect(move(start(), 7)).toEqual(start());
    expect(move(start(), 6)).toEqual(start());
  });

  it('gives an extra turn for ending in your own store', () => {
    const s = move(start(), 2);
    expect(s).toMatchObject({turn: 0, pits: [4, 4, 0, 5, 5, 5, 1, 4, 4, 4, 4, 4, 4, 0]});
    expect(say(s)).toBe('You sowed 4 seeds from pit 3 and ended in your store. Play again.');
    const other = move({...start(), turn: 1}, 9);
    expect(other).toMatchObject({turn: 1, pits: [4, 4, 4, 4, 4, 4, 0, 4, 4, 0, 5, 5, 5, 1]});
    expect(say(other)).toBe('Computer sowed 4 seeds from its pit 4 and ended in its store. It plays again.');
  });

  it('skips the other player’s store', () => {
    const mine = move(board([0, 0, 0, 0, 1, 9], 5, [1, 1, 1, 1, 1, 1], 7), 5);
    // The ninth seed lands in an empty pit and captures the two facing it.
    expect(mine.pits).toEqual([1, 0, 0, 0, 1, 0, 9, 2, 2, 2, 2, 0, 2, 7]);
    const theirs = move(board([1, 1, 1, 1, 1, 1], 7, [0, 0, 0, 0, 1, 8], 5, 1), 12);
    expect(theirs.pits[6]).toBe(7);
    expect(path(5, 9)).toEqual([6, 7, 8, 9, 10, 11, 12, 0, 1]);
    expect(path(12, 8)).toEqual([13, 0, 1, 2, 3, 4, 5, 7]);
  });

  it('laps the board past 13 seeds and refills the pit it came from', () => {
    const s = move(board([0, 15, 0, 0, 0, 1], 10, [2, 2, 2, 2, 2, 2], 10), 1);
    expect(s.pits).toEqual([1, 1, 2, 2, 1, 2, 11, 3, 3, 3, 3, 3, 3, 10]);
    expect(s.turn).toBe(1);
    // Exactly 13 end where they began, which was just emptied, so they capture.
    expect(move(board([13, 0, 0, 0, 0, 1], 10, [2, 2, 2, 2, 2, 4], 10), 0)).toMatchObject({pits: [0, 1, 1, 1, 1, 2, 17, 3, 3, 3, 3, 3, 0, 10]});
  });

  it('captures from the facing pit, for either player', () => {
    const s = move(board([1, 0, 0, 0, 0, 3], 10, [1, 1, 1, 1, 6, 1], 23), 0);
    expect(s).toMatchObject({turn: 1, pits: [0, 0, 0, 0, 0, 3, 17, 1, 1, 1, 1, 0, 1, 23]});
    expect(lastMove(s)).toMatchObject({from: 0, end: 1, captured: 6, emptied: [1, 11]});
    expect(say(s)).toBe('You sowed 1 seed from pit 1 and captured 6 seeds. Computer’s turn.');
    const other = move(board([1, 1, 1, 1, 6, 1], 23, [1, 0, 0, 0, 0, 3], 10, 1), 7);
    expect(other).toMatchObject({turn: 0, pits: [1, 1, 1, 1, 0, 1, 23, 0, 0, 0, 0, 0, 3, 17]});
    expect(say(other)).toBe('Computer sowed 1 seed from its pit 6 and captured 6 seeds. Your turn.');
    expect([pitName(1), pitName(11)]).toEqual(['Your pit 2', 'Computer pit 2']);
  });

  it('captures nothing opposite an empty pit, or on the other side', () => {
    expect(move(board([1, 0, 0, 0, 0, 3], 10, [1, 1, 1, 1, 0, 1], 29), 0)).toMatchObject({turn: 1, pits: [0, 1, 0, 0, 0, 3, 10, 1, 1, 1, 1, 0, 1, 29]});
    expect(move(board([3, 0, 0, 0, 0, 2], 10, [0, 1, 1, 1, 1, 1], 28), 5)).toMatchObject({turn: 1, pits: [3, 0, 0, 0, 0, 0, 11, 1, 1, 1, 1, 1, 1, 28]});
  });

  it('ends when either side is empty and keeps the seeds left on the other', () => {
    const mine = move(board([0, 0, 0, 0, 0, 1], 20, [0, 0, 3, 0, 4, 0], 20), 5);
    expect(mine).toMatchObject({winner: 1, record: [0, 1], pits: [...none, 21, ...none, 27]});
    expect(result(mine)).toBe('Computer wins');
    expect(resultDetail(mine)).toBe('You sowed 1 seed from pit 6 and ended in your store. You have 21 seeds and the computer has 27. Your pits were empty, so the computer kept its last 7 seeds.');
    expect(options(mine)).toEqual([]);
    const theirs = move(board([1, 0, 0, 0, 0, 0], 26, [0, 0, 0, 0, 0, 1], 20, 1), 12);
    expect(theirs).toMatchObject({winner: 0, record: [1, 0], pits: [...none, 27, ...none, 21]});
    expect(resultDetail(theirs)).toBe('Computer sowed 1 seed from its pit 1 and ended in its store. You have 27 seeds and the computer has 21. The computer’s pits were empty, so you kept your last 1 seed.');
  });

  it('says that the last move of the game captured', () => {
    const s = move(board([1, 0, 0, 0, 0, 0], 24, [0, 0, 0, 0, 5, 0], 18), 0);
    expect(s).toMatchObject({winner: 0, pits: [...none, 30, ...none, 18]});
    expect(resultDetail(s)).toBe('You sowed 1 seed from pit 1 and captured 5 seeds. You have 30 seeds and the computer has 18.');
  });

  it('ties at 24 to 24 without a win for either', () => {
    const s = move(board([0, 0, 0, 0, 0, 1], 23, [0, 0, 0, 0, 0, 4], 20), 5);
    expect(s).toMatchObject({winner: 2, record: [0, 0], pits: [...none, 24, ...none, 24]});
    expect(result(s)).toBe('Draw');
  });

  it('keeps 48 seeds in play after every move of 200 games', () => {
    let seed = 7;
    const random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
    const winners = new Set<State['winner']>();
    for (let game = 0; game < 200; game++) {
      let s = start();
      while (s.winner === null) {
        const moves = options(s), next = s.turn ? computer(s, random) : move(s, moves[Math.floor(random() * moves.length)]);
        expect(next).not.toBe(s);
        expect(total(next)).toBe(48);
        s = next;
      }
      winners.add(s.winner);
    }
    expect(winners.size).toBeGreaterThan(1);
  });

  it('opens an older save, and ignores a last move that an older version left behind', () => {
    const saved: State = JSON.parse(readFileSync('browser-tests/fixtures/mancala-save.json', 'utf8'));
    expect(lastMove(saved)).toBeNull();
    expect(say(saved)).toBe('Your turn.');
    const s = move(saved, options(saved)[0]);
    expect(lastMove(s)).not.toBeNull();
    expect(lastMove({...s, last: {} as State['last']})).toBeNull();
    // An older version moves on and copies the field unchanged.
    expect(lastMove({...move(start(), 0), last: s.last})).toBeNull();
  });
});
