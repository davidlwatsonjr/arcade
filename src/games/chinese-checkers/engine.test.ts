import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {arm, bestMove, computerMove, destinations, home, move, place, routes, spots, start, statusText, type State} from './engine';

const goal = arm(3), theirGoal = arm(0);
/** Your checkers and the computer's, by hole. Anything missing stands out of the way in a side triangle. */
const board = (yours: string[], theirs: string[], more: Partial<State> = {}): State => {
  const fill = (own: string[], side: number) => [...own, ...arm(side).filter(hole => !yours.includes(hole) && !theirs.includes(hole))].slice(0, 10);
  return {...start(), pieces: [fill(yours, 1), fill(theirs, 4)], ...more};
};
const seeded = (seed: number) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;

describe('Chinese Checkers board', () => {
  it('has a full 121-hole six-point star', () => {
    expect(spots).toHaveLength(121);
    expect(new Set(spots.map(spot => spot.key)).size).toBe(121);
    for (let side = 0; side < 6; side++) expect(arm(side)).toHaveLength(10);
  });
  it('deals ten opposite checkers per player', () => {
    const s = start();
    expect(s.pieces.map(pieces => pieces.length)).toEqual([10, 10]);
    expect(new Set(s.pieces.flat()).size).toBe(20);
    expect([home(s, 0), home(s, 1)]).toEqual([0, 0]);
  });
  it('names holes by row and position', () => {
    expect(place('0,0,0')).toBe('row 9, hole 5');
    expect(place('-8,4,4')).toBe('row 1, hole 1');
    expect(place('8,-4,-4')).toBe('row 17, hole 1');
  });
});

describe('Chinese Checkers moves', () => {
  it('steps to a neighboring hole, and not onto a checker', () => {
    const s = board(['0,0,0', '1,-1,0'], []);
    expect(routes(s, '0,0,0').get('1,0,-1')).toEqual(['0,0,0', '1,0,-1']);
    expect(destinations(s, '0,0,0')).not.toContain('1,-1,0');
    // Five free neighbors, and one jump over the sixth.
    expect(destinations(s, '0,0,0')).toHaveLength(6);
  });
  it('jumps over a checker of either color', () => {
    for (const s of [board(['0,0,0', '1,-1,0'], []), board(['0,0,0'], ['1,-1,0'])]) {
      expect(routes(s, '0,0,0').get('2,-2,0')).toEqual(['0,0,0', '2,-2,0']);
      expect(move(s, '0,0,0', '2,-2,0').pieces[0]).toContain('2,-2,0');
    }
  });
  it('turns during a chain of jumps, and gives the whole path', () => {
    const s = board(['0,0,0'], ['1,-1,0', '2,-1,-1']);
    expect(routes(s, '0,0,0').get('2,0,-2')).toEqual(['0,0,0', '2,-2,0', '2,0,-2']);
    const next = move(s, '0,0,0', '2,0,-2');
    expect(next.last).toEqual({side: 0, path: ['0,0,0', '2,-2,0', '2,0,-2']});
    expect(statusText(next)).toBe('You jumped 2 times, from row 9, hole 5 to row 11, hole 7. The computer’s turn.');
  });
  it('does not jump over two checkers, or into a taken hole', () => {
    expect(destinations(board(['0,0,0'], ['1,-1,0', '2,-2,0']), '0,0,0')).not.toContain('3,-3,0');
    expect(destinations(board(['0,0,0'], ['1,-1,0', '2,-2,0']), '0,0,0')).not.toContain('2,-2,0');
  });
  it('never returns to the starting hole', () => {
    // Three checkers in a ring lead back to the start.
    const s = board(['0,0,0'], ['1,-1,0', '2,-1,-1', '1,0,-1']);
    expect(destinations(s, '0,0,0')).toEqual(expect.arrayContaining(['2,-2,0', '2,0,-2']));
    expect(destinations(s, '0,0,0')).not.toContain('0,0,0');
    expect(move(s, '0,0,0', '0,0,0')).toBe(s);
  });
  it('rejects a move from a hole that is not yours', () => {
    const s = start();
    expect(destinations(s, '0,0,0')).toHaveLength(0);
    expect(move(s, '0,0,0', '1,-1,0')).toBe(s);
    expect(move(s, s.pieces[1][0], '0,0,0')).toBe(s);
  });
  it('says why a tap does nothing', () => {
    const s = start();
    expect(statusText(s)).toBe('Select one of your checkers.');
    expect(statusText(s, {tapped: '0,0,0'})).toBe('Select one of your checkers first.');
    expect(statusText(s, {tapped: '8,-4,-4'})).toBe('That checker cannot move yet. Select another.');
    expect(statusText(s, {selected: '5,-1,-4', tapped: '0,0,0'})).toBe('Your checker cannot reach row 9, hole 5. Choose a marked hole.');
  });
});

describe('Chinese Checkers wins', () => {
  // The last empty hole of your goal, at its edge, and a hole next to it outside the goal.
  const edge = '-5,1,4', outside = '-4,0,4';
  const rest = goal.filter(hole => hole !== edge);
  it('with ten of your own checkers home', () => {
    const s = move(board([...rest, outside], []), outside, edge);
    expect(s).toMatchObject({winner: 0, record: [1, 0]});
    expect(home(s, 0)).toBe(10);
    expect(statusText(s)).toBe('You win! Your goal is full with 10 of your checkers.');
  });
  it.each([1, 4, 9])('with a full goal that holds %i of the opponent’s checkers', left => {
    const s = move(board([...rest.slice(left), outside], rest.slice(0, left)), outside, edge);
    expect(s).toMatchObject({winner: 0, record: [1, 0]});
    expect(statusText(s)).toBe(`You win! Your goal is full with ${10 - left} of your checkers and ${left} of the computer’s.`);
    // The game is over: nothing moves, and it counts once.
    expect(move(s, s.pieces[1][9], '0,0,0')).toBe(s);
    expect(computerMove({...s, turn: 1})).toMatchObject({record: [1, 0]});
  });
  it('not with a full goal that holds none of yours', () => {
    const s = board([], [...rest, outside], {turn: 1});
    expect(move(s, outside, edge)).toMatchObject({winner: null, record: [0, 0]});
    expect(start().winner).toBeNull();
  });
  it('for the opponent, when your move fills their goal', () => {
    const near = theirGoal.find(hole => hole === '5,-1,-4')!, beside = '4,0,-4';
    const s = move(board([beside], theirGoal.filter(hole => hole !== near)), beside, near);
    expect(s).toMatchObject({winner: 1, record: [0, 1]});
    expect(statusText(s)).toBe('The computer wins. Its goal is full with 9 of its checkers and 1 of yours.');
  });
  it('for the player who moved, when one move wins for both', () => {
    const near = '5,-1,-4';
    // Your goal is already full from an older save, and you fill the computer's.
    const s = move({...start(), pieces: [[...goal.slice(0, 9), '4,0,-4'], [goal[9], ...theirGoal.filter(hole => hole !== near)]]}, '4,0,-4', near);
    expect(s).toMatchObject({winner: 0, record: [1, 0]});
  });
});

describe('Chinese Checkers computer', () => {
  it('finishes at least 95% of 50 seeded games against itself within 400 moves', () => {
    const open: string[] = [], lengths: number[] = [];
    for (let seed = 1; seed <= 50; seed++) {
      const random = seeded(seed);
      let s = start();
      while (s.winner === null && s.moves < 400) {
        const [from, to] = bestMove(s, random)!;
        s = move(s, from, to);
      }
      if (s.winner === null) open.push(`seed ${seed}: ${home(s, 0)} and ${home(s, 1)} home`);
      else lengths.push(s.moves);
    }
    expect(open.length, open.join('; ')).toBeLessThanOrEqual(2);
    expect(Math.max(...lengths)).toBeLessThan(400);
  }, 120000);
  it('takes a win', () => {
    const edge = '5,-1,-4', s = board([], [...theirGoal.filter(hole => hole !== edge), '4,0,-4'], {turn: 1});
    expect(computerMove(s)).toMatchObject({winner: 1, record: [0, 1]});
  });
  it('does not let you win with the next move when it can avoid it', () => {
    // Your goal lacks one hole, which you can reach, and holds one computer checker that can leave.
    const edge = '-5,1,4', stays = '-5,4,1', yours = [...goal.filter(hole => hole !== edge && hole !== stays), '-4,0,4'];
    const s = board(yours, [stays, '0,0,0', '1,-1,0', '3,-2,-1'], {turn: 1, pieces: [[...yours, '4,-8,4'], [stays, '0,0,0', '1,-1,0', '3,-2,-1', ...arm(4).slice(0, 6)]]});
    const canWin = (state: State) => state.pieces[0].some(from => destinations(state, from).some(to => move(state, from, to).winner === 0));
    expect(canWin({...s, turn: 0})).toBe(true);
    for (let seed = 1; seed <= 20; seed++) {
      const next = move(s, ...bestMove(s, seeded(seed))!);
      expect(next.winner).toBeNull();
      expect(canWin(next)).toBe(false);
    }
  });
  it('resumes a game saved by an older version', () => {
    const saved: State = JSON.parse(readFileSync('browser-tests/fixtures/chinese-checkers-save.json', 'utf8'));
    expect(saved.moves).toBeGreaterThan(8);
    expect(saved.last).toBeUndefined();
    const from = saved.pieces[0].find(piece => destinations(saved, piece).length)!;
    const next = move(saved, from, destinations(saved, from)[0]);
    expect(next).toMatchObject({turn: 1, winner: null, record: saved.record});
    expect(computerMove(next).moves).toBe(saved.moves + 2);
  });
});
