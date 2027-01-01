import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { apply, flip, options } from '../src/backgammon/engine.mjs';
import { backgammon } from '../src/backgammon/match.mjs';
import { setup } from './fixtures/match-api.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

const uids = ['one', 'two'], roll = { kind: 'roll' }, move = (...steps) => ({ kind: 'move', steps: steps.map(([from, to, die]) => ({ from, to, die })) });
// A random source that rolls these dice, and no more.
const rolls = (...dice) => () => { assert.ok(dice.length); return (dice.shift() - .5) / 6; };

// A position as the seat on turn sees it: its checkers are positive, and its own bar and borne-off checkers come first.
function place(points, { bar = [0, 0], off = [0, 0] } = {}) {
  const board = Array(24).fill(0);
  for (const [at, n] of Object.entries(points)) board[at] = n;
  const own = board.reduce((sum, n) => sum + Math.max(n, 0), bar[0] + off[0]), other = board.reduce((sum, n) => sum - Math.min(n, 0), bar[1] + off[1]);
  assert.deepEqual([own, other], [15, 15]);
  return { board, bar, off };
}
function matchAt(seat, position, dice = []) {
  const match = newMatch('backgammon', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  const state = { ...JSON.parse(match.gameState), ...seat === 1 ? position : flip(position), turn: seat - 1, dice, rolled: dice.length > 0 };
  return Object.assign(match, { gameState: JSON.stringify(state), turn: seat });
}
const act = (match, seat, target) => change(match, uids[seat - 1], { type: 'move', revision: match.revision, actionId: randomUUID(), target });
function refused(match, seat, target, status = 409) {
  const stored = structuredClone(match);
  assert.throws(() => act(match, seat, target), error => error.status === status, JSON.stringify(target));
  assert.deepEqual(match, stored);
}
// Both players see the same match, each from their own side.
const seen = (match, seat) => mirrored(...[seat, 3 - seat].map(who => view(match, uids[who - 1])));
function mirrored(own, other) {
  const { board, bar, off, opening, last, ...same } = own.gameView, { board: b, bar: c, off: d, opening: e, last: f, ...rest } = other.gameView;
  assert.deepEqual(rest, same);
  assert.deepEqual({ board: b, bar: c, off: d }, flip({ board, bar, off }));
  assert.deepEqual(e, opening.map(pair => [...pair].reverse()));
  assert.deepEqual(f && [f.seat, f.dice, f.before, f.moves.length], last && [last.seat, last.dice, flip(last.before), last.moves.length]);
  for (const sign of [1, -1]) assert.equal(board.reduce((sum, n) => sum + Math.max(n * sign, 0), bar[sign === 1 ? 0 : 1] + off[sign === 1 ? 0 : 1]), 15);
  return own.gameView;
}

for (const seat of [1, 2]) {
  const other = 3 - seat;

  test(`seat ${seat}: a checker on the bar must enter first`, () => {
    const position = place({ 5: 5, 7: 3, 12: 6, 19: -2, 0: -13 }, { bar: [1, 0] });
    const match = matchAt(seat, position, [5, 3]);
    refused(match, seat, move([12, 7, 5], ['bar', 21, 3]));
    refused(match, seat, move(['bar', 19, 5], [12, 9, 3])); // two checkers block that point
    refused(match, seat, move(['bar', 21, 3])); // the other die can be played too
    refused(match, other, move(['bar', 21, 3], [12, 7, 5]));
    act(match, seat, move(['bar', 21, 3], [12, 7, 5]));
    const now = seen(match, seat);
    assert.deepEqual([now.bar, now.board[21], now.board[7], now.turn, now.dice], [[0, 0], 1, 4, other, []]);
    assert.deepEqual(now.last, { seat, dice: [5, 3], before: position, moves: move(['bar', 21, 3], [12, 7, 5]).steps });
  });

  test(`seat ${seat}: the higher die is forced when only one can be played`, () => {
    const match = matchAt(seat, place({ 10: 1, 3: -2, 20: -13 }, { off: [14, 0] }), [2, 5]);
    refused(match, seat, move([10, 8, 2]));
    act(match, seat, move([10, 5, 5]));
    assert.deepEqual([seen(match, seat).board[5], match.turn], [1, other]);
  });

  test(`seat ${seat}: a move that leaves the other die unplayable is refused when both can be played`, () => {
    // The 1 is only possible from point 12 after the 6.
    const match = matchAt(seat, place({ 18: 1, 9: 1, 17: -2, 8: -2, 3: -2, 20: -9 }, { off: [13, 0] }), [6, 1]);
    refused(match, seat, move([18, 12, 6]));
    act(match, seat, move([18, 12, 6], [12, 11, 1]));
    assert.equal(match.turn, other);
  });

  test(`seat ${seat}: doubles are four moves, and the turn cannot stop early`, () => {
    const position = place({ 12: 5, 7: 5, 5: 5, 0: -15 }), steps = [[12, 10, 2], [12, 10, 2], [10, 8, 2], [7, 5, 2]];
    const match = matchAt(seat, position, [2, 2, 2, 2]);
    for (const short of [1, 2, 3]) refused(match, seat, move(...steps.slice(0, short)));
    refused(match, seat, move([12, 4, 8 - 2]));
    act(match, seat, move(...steps));
    const { board, last } = seen(match, seat);
    assert.deepEqual([board[12], board[10], board[8], board[7], board[5], last.dice], [3, 1, 1, 4, 6, [2, 2, 2, 2]]);
  });

  test(`seat ${seat}: hitting puts the other checker on the bar`, () => {
    const match = matchAt(seat, place({ 12: 15, 9: -1, 0: -14 }), [3, 1]);
    act(match, seat, move([12, 9, 3], [9, 8, 1]));
    const { bar, board } = seen(match, seat);
    assert.deepEqual([bar, board[9], board[8]], [[0, 1], 0, 1]);
  });

  test(`seat ${seat}: bearing off needs every checker home, and a higher die only from the last point`, () => {
    const outside = matchAt(seat, place({ 6: 1, 2: 14, 20: -15 }), [3, 1]);
    refused(outside, seat, move([2, 'off', 3], [6, 5, 1]));
    act(outside, seat, move([6, 5, 1], [2, 'off', 3]));
    const match = matchAt(seat, place({ 4: 1, 2: 2, 20: -15 }, { off: [12, 0] }), [6, 3]);
    refused(match, seat, move([2, 'off', 6], [4, 1, 3]));
    act(match, seat, move([4, 'off', 6], [2, 'off', 3]));
    assert.deepEqual([seen(match, seat).off, match.outcome], [[14, 0], null]);
  });

  test(`seat ${seat}: the last checker off wins at once, also with dice left`, () => {
    const match = matchAt(seat, place({ 0: 1, 20: -15 }, { off: [14, 0] }), [4, 4, 4, 4]);
    refused(match, seat, move([0, 'off', 4], [0, 'off', 4]));
    act(match, seat, move([0, 'off', 4]));
    const { result, off } = seen(match, seat), { outcome, finishReason } = view(match, 'one');
    assert.deepEqual([result, outcome, finishReason, off, match.events.at(-1).type], [seat, seat, 'played', [15, 0], 'finished']);
    for (const who of [1, 2]) refused(match, who, roll);
  });

  test(`seat ${seat}: a roll without a legal move passes the turn, and both see it`, () => {
    const position = place({ 5: 14, 18: -2, 19: -2, 20: -2, 21: -2, 22: -2, 23: -5 }, { bar: [1, 0] });
    const match = matchAt(seat, position);
    refused(match, seat, move(['bar', 18, 6]));
    act(match, seat, roll);
    const { last, turn, dice } = seen(match, seat);
    assert.deepEqual([last.seat, last.moves, last.before, turn, dice, match.events.at(-1).type], [seat, [], position, other, [], 'moved']);
    assert.ok([2, 4].includes(last.dice.length));
  });

  test(`seat ${seat}: a turn can end after one die when the other has no move`, () => {
    const match = matchAt(seat, place({ 5: 13, 20: -3, 18: -2, 19: -2, 21: -2, 22: -2, 0: -4 }, { bar: [2, 0] }), [1, 6]);
    refused(match, seat, move(['bar', 18, 6]));
    act(match, seat, move(['bar', 23, 1]));
    assert.deepEqual([seen(match, seat).bar, match.turn], [[1, 0], other]);
  });

  test(`seat ${seat}: higher in the roll-off starts with those two dice, after every tie`, () => {
    const dice = seat === 1 ? [3, 3, 6, 6, 5, 2] : [3, 3, 6, 6, 2, 5], state = JSON.parse(JSON.stringify(backgammon.create(rolls(...dice))));
    const [own, theirs] = [backgammon.view(state, seat), backgammon.view(state, other)];
    assert.deepEqual([own.opening, theirs.opening, own.turn, own.dice, own.last], [[[3, 3], [6, 6], [5, 2]], [[3, 3], [6, 6], [2, 5]], seat, dice.slice(4), null]);
    assert.deepEqual(backgammon.toAct(state), [seat]);
    assert.equal(backgammon.play(state, seat, roll, rolls()), null);
  });
}

test('the stored match and both views hold no later roll', () => {
  const match = newMatch('backgammon', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  const keys = ['board', 'bar', 'off', 'turn', 'dice', 'rolled', 'winner', 'opening', 'last'].sort();
  assert.deepEqual(Object.keys(JSON.parse(match.gameState)).sort(), keys);
  const state = { ...JSON.parse(match.gameState), dice: [], rolled: false };
  const next = backgammon.play(state, state.turn + 1, roll, rolls(6, 5));
  assert.deepEqual([next.dice, Object.keys(next).sort()], [[6, 5], keys]);
});

// A random legal turn as the player on turn sees it, or a roll.
function choose({ board, bar, off, dice }, random) {
  if (!dice.length) return roll;
  let state = { board, bar, off, turn: 0, dice, rolled: true, winner: null };
  const steps = [];
  for (let legal; (legal = options(state)).length;) {
    const step = legal[Math.floor(random() * legal.length)];
    steps.push(step);
    state = apply(state, step);
  }
  return { kind: 'move', steps };
}
const numbers = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

test('guests play whole matches through the API, with one notification for each turn, and a rematch swaps seats', async t => {
  const api = await setup(t), letters = ['a', 'b'];
  for (const letter of letters) await api.subscribe(letter);
  for (const seed of [3, 8]) {
    const random = numbers(seed), { id } = await api.start('backgammon');
    let match = api.stored(id);
    while (match.outcome === null) {
      const { turn } = match, letter = letters[turn - 1], other = letters[2 - turn], started = match.revision, sent = api.pushes.length;
      while (match.turn === turn && match.outcome === null) {
        assert.deepEqual([match.events.filter(event => event.revision > started), api.pushes.length], [[], sent]);
        const [mine, theirs] = await Promise.all([letter, other].map(who => api.ok(who, '/matches/' + id)));
        assert.deepEqual([mine.canAct, theirs.canAct], [true, false]);
        const action = choose(mirrored(mine, theirs), random), actionId = randomUUID(), { revision } = match;
        assert.equal((await api.act(other, id, roll)).status, 409);
        const first = await api.act(letter, id, action, { actionId });
        assert.equal(first.status, 200);
        match = api.stored(id);
        // Sending the same action again never rolls again.
        const again = await api.act(letter, id, action, { actionId, revision });
        assert.deepEqual([again.status, again.data.gameView], [200, first.data.gameView]);
        assert.deepEqual(api.stored(id), match);
      }
      assert.deepEqual([match.events.filter(event => event.revision > started).map(event => event.type), api.pushes.length], [[match.outcome ? 'finished' : 'moved'], sent + 1]);
    }
    const winner = await api.ok(letters[match.outcome - 1], '/matches/' + id);
    assert.deepEqual([winner.finishReason, winner.gameView.off[0]], ['played', 15]);
    const rematch = await api.ok('a', '/matches/' + id, { type: 'rematch' });
    assert.deepEqual([rematch.id, rematch.seat, rematch.gameView.last], [rematchId(id), 2, null]);
  }
});

test('malformed actions and dice sent by a client are refused without a change', async t => {
  const api = await setup(t), { id } = await api.start('backgammon'), stored = api.stored(id), letter = ['a', 'b'][stored.turn - 1];
  const step = { from: 12, to: 7, die: 5 };
  for (const target of [null, 5, [], {}, { steps: [step] }, { kind: 'pass' }, { kind: 'roll', dice: [6, 6] }, { kind: 'roll', steps: [] }, { kind: 'move' }, { kind: 'move', steps: [] },
    { kind: 'move', steps: { length: 1, 0: step } }, { kind: 'move', steps: Array(5).fill(step) }, { kind: 'move', steps: [step], dice: [5, 5] }, { kind: 'move', steps: [null] }, { kind: 'move', steps: [[12, 7, 5]] },
    ...[{ from: 24 }, { from: -1 }, { from: 1.5 }, { from: '12' }, { from: 'off' }, { to: 'bar' }, { to: 24 }, { to: -1 }, { to: null }, { die: 0 }, { die: 7 }, { die: '5' }, { hit: true }]
      .map(change => ({ kind: 'move', steps: [{ ...step, ...change }] }))])
    assert.equal((await api.act(letter, id, target)).status, 400, JSON.stringify(target));
  assert.equal((await api.act(letter, id, roll)).status, 409); // the opening dice are on the table
  assert.equal((await api.act('c', id, roll)).status, 404);
  assert.deepEqual(api.stored(id), stored);
});

test('resigning shows the winner without a result from the rules', async t => {
  const api = await setup(t), { id } = await api.start('backgammon');
  await api.ok('a', '/matches/' + id, { type: 'resign', revision: 1, actionId: randomUUID() });
  const match = await api.ok('b', '/matches/' + id);
  assert.deepEqual([match.outcome, match.finishReason, match.gameView.result, match.canAct], [2, 'resigned', null, false]);
});

test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Backgammon. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(new URL('./fixtures/backgammon-match.json', import.meta.url), 'utf8')), random = numbers(5);
  match.updated = Date.now();
  assert.deepEqual(seen(match, 1), { board: [2, 1, 3, -1, 2, 2, 0, 0, 0, 1, -1, -3, 2, 0, 0, 0, -1, 1, -2, -1, -1, -1, -3, 1], bar: [0, 1], off: [0, 0], turn: 2, dice: [2, 4], opening: [[4, 6]], result: null, last: { seat: 1, dice: [6, 2], before: { board: [1, 1, 4, -1, 2, 2, 0, 0, 0, 1, -1, -3, 2, 0, 0, 0, -1, -1, -2, -1, -1, -1, -3, 2], bar: [0, 0], off: [0, 0] }, moves: [{ from: 2, to: 0, die: 2 }, { from: 23, to: 17, die: 6 }] } });
  while (match.outcome === null) act(match, match.turn, choose(seen(match, match.turn), random));
  assert.equal(match.finishReason, 'played');
});
