import {readFileSync} from 'node:fs';
import {describe as suite, expect, it} from 'vitest';
import {bank, best, computer, describe, keep, lostRoll, points, resultDetail, roll, start, toggle, unscored, type State} from './engine';

/** Rolls these faces in order. */
const faces = (...dice: number[]) => () => (dice.shift()! - .5) / 6;
const turn = (more: Partial<State>): State => ({...start(), ...more});
const choose = (dice: number[], more: Partial<State> = {}) => turn({dice, kept: 6 - dice.length, phase: 'choose', ...more});

suite('Farkle', () => {
  it.each([
    ['a single 1', [1], 100], ['two 1s', [1, 1], 200], ['a single 5', [5], 50], ['1 and two 5s', [1, 5, 5], 200],
    ['three 1s', [1, 1, 1], 1000], ['three 2s', [2, 2, 2], 200], ['three 3s', [3, 3, 3], 300], ['three 4s', [4, 4, 4], 400],
    ['three 5s', [5, 5, 5], 500], ['three 6s', [6, 6, 6], 600],
    ['four of a kind', [2, 2, 2, 2], 1000], ['four 1s', [1, 1, 1, 1], 1000], ['five of a kind', [3, 3, 3, 3, 3], 2000], ['six of a kind', [4, 4, 4, 4, 4, 4], 3000],
    ['a straight', [6, 5, 4, 3, 2, 1], 1500], ['three pairs', [2, 2, 3, 3, 4, 4], 1500], ['two triples', [2, 2, 2, 6, 6, 6], 2500],
    ['a triple with singles', [3, 3, 3, 1, 5], 450], ['four of a kind with a pair of 5s', [2, 2, 2, 2, 5, 5], 1100],
    ['nothing', [], 0], ['a lone 2', [2], 0], ['a pair of 6s', [6, 6], 0], ['a triple with a lone 4', [3, 3, 3, 4], 0], ['1 with a lone 2', [1, 2], 0],
  ])('scores %s', (_, dice, value) => expect(points(dice as number[])).toBe(value));

  it('says which selected die does not score', () => {
    const s = choose([1, 2, 5, 5, 6]);
    expect(describe(s)).toBe('Choose scoring dice to keep.');
    expect(describe(toggle(s, 0))).toBe('Selected dice score 100 points.');
    const bad = toggle(toggle(s, 0), 1);
    expect(unscored(bad)).toEqual({dice: [1], fixable: false});
    expect(describe(bad)).toBe('Die 2 does not score. Unselect it.');
    expect(describe(toggle(bad, 4))).toBe('Dice 2 and 5 do not score. Unselect them.');
    expect(keep(bad)).toBe(bad);
    expect(describe(toggle(bad, 1))).toBe('Selected dice score 100 points.');
  });

  it('says when a selection only needs more dice', () => {
    const s = choose([3, 3, 3, 2, 6, 1]);
    expect(describe(toggle(s, 0))).toBe('Die 1 needs more dice to score.');
    expect(describe(toggle(toggle(s, 2), 0))).toBe('Dice 1 and 3 need more dice to score.');
    expect(describe({...s, selected: [0, 1, 2]})).toBe('Selected dice score 300 points.');
    // Two 3s can still become three, so only the 2 is in the way.
    expect(unscored({...s, selected: [0, 1, 3]})).toEqual({dice: [3], fixable: false});
    expect(describe({...s, selected: [0, 3]})).toBe('Die 4 does not score. Unselect it.');
    const pairs = choose([2, 2, 3, 3, 4, 4]);
    expect(describe({...pairs, selected: [0, 1, 2, 3]})).toBe('Dice 1, 2, 3 and 4 need more dice to score.');
  });

  it('offers all six dice again after hot dice', () => {
    const s = keep(choose([1, 5], {unbanked: 300, selected: [0, 1]}));
    expect(s).toMatchObject({kept: 0, unbanked: 450, phase: 'roll', message: 'Kept 150 points. Hot dice! All six dice are available again. Roll them or bank 450.'});
    expect(roll(s, faces(1, 2, 3, 4, 6, 6)).dice).toEqual([1, 2, 3, 4, 6, 6]);
    expect(keep(choose([1, 5, 2], {unbanked: 300, selected: [0]})).message).toBe('Kept 100 points. Roll 2 dice or bank 400.');
    expect(keep(choose([1, 2], {selected: [0]})).message).toBe('Kept 100 points. Roll 1 die or bank 100.');
  });

  it('keeps the losing roll until the next turn starts, and takes only this turn’s points', () => {
    const s = roll(turn({score: [3000, 2000], kept: 3, unbanked: 350, round: 7}), faces(2, 3, 4));
    expect(s).toMatchObject({score: [3000, 2000], turn: 1, kept: 0, unbanked: 0, dice: [], phase: 'roll', round: 8, message: 'Farkle! No dice score, so you lose 350 points.'});
    expect(lostRoll(s)).toEqual({side: 0, dice: [2, 3, 4], points: 350, round: 8});
    expect(lostRoll(JSON.parse(JSON.stringify(s)))).toEqual(lostRoll(s));
    expect(lostRoll(computer(s, faces(1, 2, 3, 4, 6, 6)))).toBeNull();
    expect(roll(turn({}), faces(2, 3, 4, 6, 2, 3)).message).toBe('Farkle! No dice score, so you score nothing this turn.');
    const theirs = roll(turn({turn: 1, kept: 5, unbanked: 400}), faces(6));
    expect(theirs).toMatchObject({turn: 0, message: 'Computer farkled and lost 400 points. Your turn.'});
    expect(lostRoll(theirs)).toMatchObject({side: 1, dice: [6], points: 400});
  });

  it('ignores a losing roll that an older version left behind', () => {
    const s = roll(turn({kept: 3, unbanked: 350}), faces(2, 3, 4));
    // An older version copies `lost` unchanged into every later turn.
    expect(lostRoll({...s, turn: 0, round: s.round + 1})).toBeNull();
    expect(lostRoll({...s, unbanked: 100, kept: 1})).toBeNull();
    expect(lostRoll({...s, lost: {round: s.round} as State['lost']})).toBeNull();
    expect(lostRoll({...s, dice: [1, 2], phase: 'choose'})).toBeNull();
  });

  it('wins by banking exactly 10,000', () => {
    const s = bank(turn({score: [9400, 6500], kept: 2, unbanked: 600}));
    expect(s).toMatchObject({score: [10000, 6500], winner: 0, phase: 'done', turn: 0});
    expect(resultDetail(s)).toBe('You banked 600 points to finish. You have 10000 points and the computer has 6500.');
    expect(roll(s)).toBe(s);
    expect(bank(turn({score: [9400, 0], unbanked: 550}))).toMatchObject({winner: null, turn: 1, message: 'You banked 550 points. Computer’s turn.'});
    expect(resultDetail(bank(turn({turn: 1, score: [50, 9900], unbanked: 450})))).toBe('Computer banked 450 points to finish. You have 50 points and the computer has 10350.');
    // A match finished by an older version has no winning turn to describe.
    expect(resultDetail(turn({winner: 1, score: [50, 10000]}))).toBe('You have 50 points and the computer has 10000.');
  });

  it('lets the computer keep its best dice and bank from 450', () => {
    expect(best([2, 1, 5, 3, 3, 3])).toEqual([1, 2, 3, 4, 5]);
    expect(best([2, 3, 4])).toEqual([]);
    const rolled = roll(turn({turn: 1}), faces(2, 1, 5, 3, 3, 3));
    expect(describe(rolled)).toBe('Computer rolled 6 dice.');
    const kept = computer(rolled);
    expect(kept).toMatchObject({unbanked: 450, kept: 5, message: 'Computer kept 450 points.'});
    expect(computer(kept)).toMatchObject({score: [0, 450], turn: 0, message: 'Computer banked 450 points. Your turn.'});
  });

  it('resumes a turn saved by an older version', () => {
    const saved: State = JSON.parse(readFileSync('browser-tests/fixtures/farkle-save.json', 'utf8'));
    expect(saved).toMatchObject({phase: 'choose', dice: [5, 5, 1, 3, 1], kept: 1, selected: [0], unbanked: 100});
    expect(describe(saved)).toBe('Selected dice score 50 points.');
    expect(keep(saved)).toMatchObject({unbanked: 150, kept: 2});
  });
});
