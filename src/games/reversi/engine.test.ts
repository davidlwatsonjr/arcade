import {readFileSync} from 'node:fs';
import {describe as group, expect, it} from 'vitest';
import {choose, counts, describe, flips, lastMove, legal, play, start, type Level, type Side, type State} from './engine';

type Mark = 'X' | 'O';
type Case = {name: string; board: string[]; turn: Mark; legal: number[];
  moves: {at: number; flips: number[]; turn?: Mark; passed?: Mark; result?: Mark | 'draw'}[]};
/** The server's tests run the same cases, so solo and match rules cannot drift apart. */
const cases: Case[] = JSON.parse(readFileSync(new URL('../../../server/test/reversi-cases.json', import.meta.url), 'utf8'));
const side = (mark: string) => mark === 'X' ? 1 : mark === 'O' ? -1 : 0;
const state = (board: number[], turn: Side = 1): State => ({...start(), board, turn});
const seeded = (seed: number) => () => {
  seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const sorted = (cells: number[] = []) => [...cells].sort((a, b) => a - b);

group('Reversi rules', () => {
  it.each(cases)('$name', ({board, turn, legal: allowed, moves}) => {
    let s = state([...board.join('')].map(side), side(turn) as Side);
    expect(legal(s.board, s.turn)).toEqual(allowed);
    for (const move of moves) {
      const mover = s.turn, before = s.board;
      s = play(s, move.at);
      expect(sorted(s.move!.flipped)).toEqual(move.flips);
      expect(s.move!.at).toBe(move.at);
      expect(s.board).toEqual(before.map((disc, at) => at === move.at || move.flips.includes(at) ? mover : disc));
      expect(s.winner).toBe(move.result ? side(move.result) : null);
      if (move.turn) expect(s.turn).toBe(side(move.turn));
      expect(s.move?.passed).toBe(move.passed && side(move.passed));
    }
  });
  it('rejects a move that flips nothing', () => {
    const s = start();
    expect(play(s, 0)).toBe(s);
    expect(play(s, 27)).toBe(s);
  });
  it('says who passed and why until the next move, and what the computer did meanwhile', () => {
    let before = '';
    const random = seeded(3), seen = {computer: 0, player: 0, again: 0};
    for (let game = 0; game < 200; game++) for (let s = start(); s.winner === null;) {
      const moves = legal(s.board, s.turn);
      if (s.move?.passed === -1 && s.turn === 1 && s.board[s.move!.at] === 1) {
        seen.computer++;
        expect(legal(s.board, -1)).toEqual([]);
        expect(describe(s)).toMatch(/^You played row \d, column \d\. Computer has no legal move and passes\. Your move\.$/);
      } else if (s.move?.passed === 1 && s.turn === -1) {
        seen.player++;
        expect(legal(s.board, 1)).toEqual([]);
        expect(describe(s)).toMatch(/^Computer played row \d, column \d\. You have no legal move and pass\.$/);
        const next = play(s, moves[0]);
        if (next.winner === null && next.turn === 1) {
          seen.again++;
          expect(describe(next)).toMatch(/^You had no legal move\. Computer played row \d, column \d\. Your move\.$/);
        }
      } else expect(describe(s)).not.toMatch(/pass/);
      // Every move is announced: the text always changes, even for two passes in a row.
      expect(describe(s)).not.toBe(before);
      before = describe(s);
      s = play(s, moves[Math.floor(random() * moves.length)]);
    }
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(5);
  });
  it('ignores what an older version left behind after it played on', () => {
    const s = play(play(start(), 19), 18), at = legal(s.board, 1)[0];
    expect(lastMove(s)?.at).toBe(18);
    // The released version copies fields it does not know.
    const {board, turn} = play(s, at);
    const mixed = {...s, board, turn, message: ''};
    expect(lastMove(mixed)).toBeUndefined();
    expect(describe({...mixed, turn: 1})).toBe('Your move.');
  });
  it('counts a result once and names the score', () => {
    const [last] = cases.filter(item => item.name.includes('32'));
    const s = play({...state([...last.board.join('')].map(side)), record: [2, 1]}, 63);
    expect(s.record).toEqual([2, 1]);
    expect(describe(s)).toBe('Draw, 32 to 32.');
    expect(describe({...s, winner: -1, board: s.board.map((disc, at) => at < 40 ? -1 : disc)})).toBe('Computer wins, 40 to 24.');
  });
});

/** The strategy of v1.11, without its random tie-break of up to .15. */
function released(board: number[], at: number) {
  const after = board.slice(), taken = flips(after, at, -1);
  after[at] = -1;
  taken.forEach(i => after[i] = -1);
  const r = Math.floor(at / 8), c = at % 8;
  return taken.length + (r === 0 || r === 7 ? 4 : 0) + (c === 0 || c === 7 ? 4 : 0)
    + ((r === 0 || r === 7) && (c === 0 || c === 7) ? 80 : 0) - legal(after, 1).length * .65;
}

group('Reversi computer', () => {
  it('Medium keeps the released strategy', () => {
    const random = seeded(7);
    let compared = 0;
    for (let game = 0; game < 40; game++) for (let s = start(); s.winner === null;) {
      const moves = legal(s.board, s.turn);
      if (s.turn === -1) {
        const best = Math.max(...moves.map(at => released(s.board, at)));
        expect(released(s.board, choose(s.board, 'medium', random))).toBeGreaterThan(best - .15);
        compared++;
      }
      s = play(s, moves[Math.floor(random() * moves.length)]);
    }
    expect(compared).toBeGreaterThan(1000);
  });
  it.each([['medium', 'easy', 200], ['hard', 'medium', 60]] as const)('%s scores at least 60%% against %s over %i games', (level, other, games) => {
    let points = 0;
    for (let game = 0; game < games; game++) {
      // Each opening of four random moves is played twice, once from each side.
      const random = seeded(1000 + (game >> 1)), mine: Side = game % 2 ? -1 : 1;
      let s = start();
      for (let turn = 0; s.winner === null; turn++) {
        const moves = legal(s.board, s.turn), seen = s.board.map(disc => -disc * s.turn || 0);
        s = play(s, turn < 4 ? moves[Math.floor(random() * moves.length)] : choose(seen, (s.turn === mine ? level : other) as Level, random));
      }
      const [first, second] = counts(s.board);
      points += first === second ? .5 : Number((first > second) === (mine === 1));
    }
    expect(points / games).toBeGreaterThanOrEqual(.6);
  }, 180_000);
});
