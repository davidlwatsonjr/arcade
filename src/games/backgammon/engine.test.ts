import {readFileSync} from 'node:fs';
import {describe as suite, expect, it} from 'vitest';
import {canUndo, computerStep, describe, diceShown, endTurn, fresh, lastTurn, options, pipCount, play, resultDetail, roll, rule, undo, type Move, type State} from './engine';

/** A position by point number: positive counts are yours. */
function place(points: Record<number, number>, more: Partial<State> = {}): State {
  const board = Array(24).fill(0) as number[];
  for (const [point, count] of Object.entries(points)) board[Number(point) - 1] = count;
  return {...fresh(), board, rolled: true, ...more};
}
const list = (s: State) => options(s).map(m => `${m.from === 'bar' ? 'bar' : m.from + 1}/${m.to === 'off' ? 'off' : m.to + 1}(${m.die})`).sort();
const go = (s: State, from: number | 'bar', to: number | 'off') => {
  const at = (n: number | 'bar' | 'off') => typeof n === 'number' ? n - 1 : n;
  return play(s, options(s).find(m => m.from === at(from) && m.to === at(to)) as Move);
};
const faces = (...dice: number[]) => () => (dice.shift()! - .5) / 6;
const layout = ({board, bar, off, dice}: State) => ({board, bar, off, dice});

suite('Backgammon', () => {
  it('starts with 15 checkers and 167 pips a side, and four dice on doubles', () => {
    const s = fresh();
    expect([1, -1].map(side => s.board.filter(n => n * side > 0).reduce((sum, n) => sum + n, 0))).toEqual([15, -15]);
    expect([pipCount(s, 0), pipCount(s, 1)]).toEqual([167, 167]);
    expect(roll(s, () => 0).dice).toEqual([1, 1, 1, 1]);
  });

  it.each([
    // Yours: 6×2 + 1. Computer: (25−24) + (25−19)×2.
    ['bearing off', place({6: 2, 1: 1, 24: -1, 19: -2}), 13, 13],
    // Yours: 25 on the bar + 13. The computer needs 25 − 12 from point 12.
    ['your checker on the bar', place({13: 1, 12: -1}, {bar: [1, 0]}), 38, 13],
    ['two computer checkers on the bar', place({3: 4, 20: -3}, {bar: [0, 2]}), 12, 65],
    ['long back games', place({24: 2, 20: 1, 1: -2, 5: -1}), 68, 68],
    ['one side finished', place({10: -1}, {off: [15, 14]}), 0, 15],
  ])('counts pips: %s', (_, s, mine, theirs) => expect([pipCount(s, 0), pipCount(s, 1)]).toEqual([mine, theirs]));

  it('allows only moves that use both dice when that is possible', () => {
    // Playing 3/2 with the 1 would leave 13/7 blocked and waste the 6.
    const s = place({13: 1, 3: 1, 7: -2}, {dice: [6, 1]});
    expect(list(s)).toEqual(['13/12(1)']);
    expect(rule(s)).toBe('most');
    expect(describe(s)).toBe('You rolled 6 and 1. You must use as many dice as you can, so some moves are closed.');
    // Both 6s and 4s end on blocked point 2 after the first move, so one die plays, and it must be the 6.
    const blocked = place({12: 1, 2: -2}, {dice: [6, 4]});
    expect(list(blocked)).toEqual(['12/6(6)']);
    expect(rule(blocked)).toBe('high');
    expect(describe(blocked)).toBe('You rolled 6 and 4. Only one die can be played, so you must use the 6.');
    const both = place({14: 1, 7: 1, 13: -2, 6: -2, 1: -2}, {dice: [6, 1]});
    expect(list(both)).toEqual(['14/8(6)']);
    expect(rule(both)).toBeNull();
    const closed = place({8: 1, 7: 1, 6: -2, 2: -2, 1: -2}, {dice: [6, 1]});
    expect(list(closed)).toEqual(['8/7(1)']);
  });

  it('plays four moves on doubles', () => {
    let s = place({24: 2}, {dice: [2, 2, 2, 2]});
    expect(describe(s)).toBe('You rolled double 2s, so you have four moves. Choose a checker.');
    for (const [from, to] of [[24, 22], [24, 22], [22, 20]]) s = go(s, from, to);
    expect(diceShown(s)).toEqual([{die: 2, used: false}, {die: 2, used: true}, {die: 2, used: true}, {die: 2, used: true}]);
    s = go(s, 22, 20);
    expect(s).toMatchObject({dice: [], turn: 0, rolled: true});
    expect(s.board[19]).toBe(2);
    expect(describe(s)).toBe('You moved 22 to 20. End your turn or undo.');
    // Equal moves still read differently, so each one is announced.
    expect(describe(undo(s))).toBe('Took back 22 to 20. 1 die left. Choose a checker.');
    expect(describe(undo(undo(s)))).toBe('Took back 22 to 20. 2 dice left. Choose a checker.');
  });

  it('enters from the bar first, and passes when entry is blocked', () => {
    const s = place({24: 1, 22: -2}, {bar: [1, 0], dice: [3, 1]});
    expect(list(s)).toEqual(['bar/24(1)']);
    expect(describe(s)).toBe('You rolled 3 and 1. Enter your checker from the bar first.');
    // Both entries are open, but point 14 stops the second die either way.
    const higher = place({14: -2}, {bar: [1, 0], off: [14, 0], dice: [6, 5]});
    expect(list(higher)).toEqual(['bar/19(6)']);
    expect(describe(higher)).toBe('You rolled 6 and 5. Enter your checker from the bar first. Only one die can be played, so you must use the 6.');
    const shut = place({24: -2, 23: -2, 6: 1}, {bar: [1, 0], dice: [1, 2]});
    expect(options(shut)).toEqual([]);
    expect(describe(shut)).toBe('You rolled 1 and 2. No legal move with 1 and 2. End your turn.');
    expect(endTurn(shut)).toMatchObject({turn: 1, rolled: false, dice: [], bar: [1, 0]});
  });

  it('says when no checker can move', () => {
    const s = place({13: 2, 7: -2, 8: -2}, {dice: [6, 5]});
    expect(options(s)).toEqual([]);
    expect(rule(s)).toBe('none');
    expect(describe(s)).toBe('You rolled 6 and 5. No legal move with 6 and 5. End your turn.');
    expect(endTurn(s)).toMatchObject({turn: 1, rolled: false, board: s.board});
  });

  it('hits a single checker', () => {
    const s = go(place({7: 1, 6: -1, 20: 1}, {dice: [1, 3]}), 7, 6);
    expect(s.bar).toEqual([0, 1]);
    expect(s.board[5]).toBe(1);
    expect(describe(s)).toBe('You moved 7 to 6, hitting the computer’s checker. 1 die left. Choose a checker.');
  });

  it('bears off exactly, and from the highest point with a larger die', () => {
    expect(list(place({6: 1, 4: 1, 1: 1}, {dice: [4]}))).toEqual(['4/off(4)', '6/2(4)']);
    expect(list(place({4: 1, 1: 1}, {dice: [6]}))).toEqual(['4/off(6)']);
    expect(list(place({7: 1, 4: 1}, {dice: [4]}))).toEqual(['7/3(4)']);
    expect(list(place({4: 1, 1: 1}, {bar: [1, 0], dice: [4]}))).toEqual(['bar/21(4)']);
    const won = go(place({1: 1, 24: -3}, {off: [14, 12], dice: [6, 2]}), 1, 'off');
    expect(won).toMatchObject({winner: 0, games: [1, 0]});
    expect(resultDetail(won)).toBe('You moved 1 off. You took all 15 checkers off. The computer had 3 left.');
    expect(undo(won)).toBe(won);
    expect(resultDetail(place({}, {winner: 1, off: [9, 15]}))).toBe('The computer took all 15 checkers off. You had 6 left.');
  });

  it('undoes this turn’s moves exactly, one at a time, and never rolls again', () => {
    const s0 = place({24: 1, 13: 1, 7: -1}, {bar: [1, 0], dice: [6, 5]});
    const s1 = go(s0, 'bar', 20), s2 = go(s1, 13, 7);
    expect(s2).toMatchObject({bar: [0, 1], dice: []});
    expect(layout(undo(s2))).toEqual(layout(s1));
    expect(undo(undo(s2))).toMatchObject({...layout(s0), rolled: true, turn: 0, turns: s0.turns});
    expect(canUndo(undo(undo(s2)))).toBe(false);
    expect(undo(JSON.parse(JSON.stringify(s2))).board).toEqual(s1.board);
    const ended = endTurn(s2);
    expect(canUndo(ended)).toBe(false);
    expect(undo(ended)).toBe(ended);
  });

  it('ignores the moves of a turn that an older version played on from', () => {
    const s = go(place({24: 1, 13: 1}, {dice: [6, 5]}), 13, 7);
    const later = {...s, board: s.board.map((n, i) => i === 23 ? 0 : i === 18 ? 1 : n), dice: []};
    expect(lastTurn(later)).toBeNull();
    expect(canUndo(later)).toBe(false);
    expect(lastTurn({...s, trail: {after: s.trail!.after} as State['trail']})).toBeNull();
    // The same board one turn later is not this turn either.
    expect(canUndo({...s, turns: s.turns + 1})).toBe(false);
  });

  it('describes the computer’s whole turn once it ends', () => {
    let s: State = {...place({15: 1, 1: -1, 12: -1}), rolled: false, turn: 1};
    s = roll(s, faces(3, 5));
    expect(describe(s)).toBe('Computer rolled 3 and 5.');
    s = play(s, {from: 11, to: 14, die: 3});
    expect(describe(s)).toBe('Computer rolled 3 and 5.');
    s = play(s, {from: 0, to: 5, die: 5});
    expect(s).toMatchObject({turn: 0, rolled: false, bar: [1, 0]});
    expect(describe(s)).toBe('Computer rolled 3 and 5 and moved 12 to 15 and 1 to 6, hitting your checker. Roll your dice.');
    expect(describe(roll(s, faces(4, 2)))).toBe('You rolled 4 and 2. Enter your checker from the bar first.');
    const stuck = computerStep({...place({1: 2, 2: 2}, {bar: [0, 1], turn: 1, dice: [2, 1]})});
    expect(describe(stuck)).toBe('Computer rolled 2 and 1 and could not move. Roll your dice.');
    let double: State = place({1: -2}, {turn: 1, dice: [4, 4, 4, 4]});
    while (double.turn === 1) double = computerStep(double, () => 0);
    expect(describe(double)).toMatch(/^Computer rolled double 4s and moved 1 to 5 twice/);
  });

  it('resumes a turn saved by an older version', () => {
    const saved: State = JSON.parse(readFileSync('browser-tests/fixtures/backgammon-save.json', 'utf8'));
    expect(saved.trail).toBeUndefined();
    expect(saved).toMatchObject({turn: 0, rolled: true});
    expect(options(saved).length).toBeGreaterThan(0);
    // It cannot know what was rolled, only what is left.
    expect(describe(saved)).toBe('Dice left: 3. Choose a checker.');
    expect(describe({...saved, dice: [3, 3, 3]})).toBe('Dice left: 3, 3 and 3. Choose a checker.');
    const next = play(saved, options(saved)[0]);
    expect(layout(undo(next))).toEqual(layout(saved));
  });
});
