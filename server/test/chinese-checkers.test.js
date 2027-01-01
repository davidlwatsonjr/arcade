import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { arm, goalOf, routes, spots } from '../src/chinese-checkers/engine.mjs';
import { setup } from './fixtures/match-api.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

const uids = ['one', 'two'], go = (from, to) => ({ kind: 'move', from, to });
// The same place seen from the other seat: half a turn around the center.
const turned = hole => hole.split(',').map(n => 0 - Number(n)).join(',');
// Holes are written for seat 1. Seat 2 gets the same position turned around, so each case runs from both sides.
const at = (seat, hole) => seat === 1 ? hole : turned(hole);

function matchWith(pieces, seat) {
  const match = newMatch('chinese-checkers', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  assert.deepEqual(pieces.map(holes => holes.length), [10, 10]);
  assert.equal(new Set(pieces.flat()).size, 20);
  match.gameState = JSON.stringify({ pieces, turn: seat - 1, winner: null, moves: 30 });
  match.turn = seat;
  return match;
}
// The seat to move has `mine`, the other `theirs`. Missing checkers stand out of the way in a side triangle.
function matchAt(seat, mine, theirs) {
  const fill = (own, side) => [...own, ...arm(side).filter(hole => !mine.includes(hole) && !theirs.includes(hole))].slice(0, 10);
  const own = fill(mine, 1).map(hole => at(seat, hole)), other = fill(theirs, 4).map(hole => at(seat, hole));
  return matchWith(seat === 1 ? [own, other] : [other, own], seat);
}
const act = (match, seat, target) => change(match, uids[seat - 1], { type: 'move', revision: match.revision, actionId: randomUUID(), target });
function refused(match, seat, target) {
  const stored = structuredClone(match);
  assert.throws(() => act(match, seat, target), error => error.status === 409, JSON.stringify(target));
  assert.deepEqual(match, stored);
}
function bothSee(match) {
  const [one, two] = uids.map(uid => view(match, uid));
  for (const field of ['gameView', 'outcome', 'finishReason', 'turn']) assert.deepEqual(one[field], two[field]);
  return one;
}

test('the star has 121 holes, and each seat starts in the other’s goal', () => {
  assert.equal(new Set(spots.map(spot => spot.key)).size, 121);
  const match = newMatch('chinese-checkers', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  const { gameView, turn } = bothSee(match);
  assert.deepEqual(gameView, { pieces: [arm(0), arm(3)], turn: 1, last: null, result: null });
  assert.equal(turn, 1);
  assert.deepEqual([goalOf(0), goalOf(1)], [arm(3), arm(0)]);
  assert.deepEqual(arm(0).map(turned).sort(), arm(3).sort());
});

for (const seat of [1, 2]) {
  const other = 3 - seat, hole = key => at(seat, key);

  test(`seat ${seat}: steps, and jumps over either color, with the whole path`, () => {
    for (const [mine, theirs, to, path] of [
      [['0,0,0'], [], '1,0,-1', ['0,0,0', '1,0,-1']],
      [['0,0,0', '1,-1,0'], [], '2,-2,0', ['0,0,0', '2,-2,0']],
      [['0,0,0'], ['1,-1,0'], '2,-2,0', ['0,0,0', '2,-2,0']],
      [['0,0,0'], ['1,-1,0', '2,-1,-1'], '2,0,-2', ['0,0,0', '2,-2,0', '2,0,-2']],
    ]) {
      const match = matchAt(seat, mine, theirs);
      act(match, seat, go(hole('0,0,0'), hole(to)));
      const { gameView, turn } = bothSee(match);
      assert.deepEqual(gameView.last, { seat, path: path.map(hole), skipped: false });
      assert.ok(gameView.pieces[seat - 1].includes(hole(to)) && !gameView.pieces.flat().includes(hole('0,0,0')));
      assert.deepEqual([turn, gameView.turn, match.events.at(-1).type], [other, other, 'moved']);
    }
  });

  test(`seat ${seat}: refuses taken and unreachable holes, and another’s checker`, () => {
    const match = matchAt(seat, ['0,0,0'], ['1,-1,0', '2,-2,0']);
    for (const to of ['0,0,0', '1,-1,0', '2,-2,0', '3,-3,0', '4,0,-4']) refused(match, seat, go(hole('0,0,0'), hole(to)));
    refused(match, seat, go(hole('1,-1,0'), hole('1,0,-1')));
    refused(match, seat, go(hole('0,1,-1'), hole('0,2,-2')));
    refused(match, other, go(hole('1,-1,0'), hole('1,0,-1')));
  });

  // The last empty hole of the goal, and a hole next to it outside the goal.
  const edge = '-5,1,4', outside = '-4,0,4', rest = goalOf(0).filter(key => key !== edge);
  for (const parked of [0, 1, 9]) test(`seat ${seat}: a full goal with ${parked} of the other’s checkers in it wins`, () => {
    const match = matchAt(seat, [...rest.slice(parked), outside], rest.slice(0, parked));
    act(match, seat, go(hole(outside), hole(edge)));
    const { outcome, finishReason, gameView } = bothSee(match);
    assert.deepEqual([outcome, finishReason, gameView.result, match.events.at(-1).type], [seat, 'played', seat, 'finished']);
    refused(match, other, go(gameView.pieces[other - 1][9], hole('0,0,0')));
  });

  test(`seat ${seat}: a goal full of the other’s checkers only does not win`, () => {
    // The player to move fills their own starting triangle.
    const near = '5,-1,-4', own = [...goalOf(1).filter(key => key !== near), '4,0,-4'], match = matchAt(seat, own, []);
    act(match, seat, go(hole('4,0,-4'), hole(near)));
    assert.deepEqual([bothSee(match).outcome, match.turn], [null, other]);
  });

  test(`seat ${seat}: a move that fills the other’s goal lets them win, unless it wins too`, () => {
    const near = '5,-1,-4', start = '4,0,-4', theirs = goalOf(1).filter(key => key !== near);
    const match = matchAt(seat, [start], theirs);
    act(match, seat, go(hole(start), hole(near)));
    assert.deepEqual([bothSee(match).outcome, match.finishReason], [other, 'played']);
    const both = matchAt(seat, [...goalOf(0).slice(0, 9), start], [goalOf(0)[9], ...theirs]);
    act(both, seat, go(hole(start), hole(near)));
    assert.equal(bothSee(both).outcome, seat);
  });

  test(`seat ${seat}: a player without a legal move is skipped, and both see it`, () => {
    // Shutting in a triangle takes 11 checkers, one more than a player has, and a search found no such position with 20.
    // The rule still has to hold, so this board has one extra checker. The other player has not left their starting triangle.
    const wall = ['-4,0,4', '-4,1,3', '-4,2,2', '-4,3,1', '-4,4,0', '-3,0,3', '-3,1,2', '-3,2,1', '-3,3,0', '-3,4,-1'];
    const mine = [...wall, '-2,-1,3'].map(hole), theirs = arm(3).map(hole), match = matchAt(seat, [], []), events = match.events.length;
    match.gameState = JSON.stringify({ ...JSON.parse(match.gameState), pieces: seat === 1 ? [mine, theirs] : [theirs, mine] });
    act(match, seat, go(hole('-2,-1,3'), hole('-3,-1,4')));
    const { gameView, outcome, turn } = bothSee(match);
    assert.deepEqual([gameView.last.skipped, gameView.turn, turn, outcome], [true, seat, seat, null]);
    // The other player cannot act, so they are not notified and cannot move.
    assert.equal(match.events.length, events);
    refused(match, other, go(hole('-5,1,4'), hole('-4,0,4')));
    // Opening the wall gives them the turn again.
    act(match, seat, go(hole('-3,-1,4'), hole('-2,-1,3')));
    assert.deepEqual([bothSee(match).gameView.last.skipped, match.turn, match.events.length], [false, other, events + 1]);
  });
}

// Repeatable choices, without Math.random.
function choices(seed) {
  return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
}
const far = (a, b) => { const [p, q] = [a, b].map(key => key.split(',').map(Number)); return Math.max(...p.map((n, i) => Math.abs(n - q[i]))); };
// A simple player: the move that gains most, with some luck so that games differ.
function pick({ pieces, turn }, random) {
  const side = turn - 1, tip = side ? '8,-4,-4' : '-8,4,4', state = { pieces, turn: side, winner: null }, cost = key => far(key, tip) ** 1.5;
  let best = null, top = -Infinity;
  for (const from of pieces[side]) for (const to of routes(state, from).keys()) {
    const score = cost(from) - cost(to) + random() * 3;
    if (score > top) { top = score; best = go(from, to); }
  }
  return best;
}
// The rules written another way: the star as rows of holes, moves found one jump at a time by searching outward.
function reachable(pieces, from) {
  const taken = new Set(pieces.flat()), valid = new Set(spots.map(spot => spot.key)), [x, y, z] = from.split(',').map(Number), found = new Set(), jumped = new Set([from]);
  const ways = [-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => [a, b, 0 - a - b])).filter(way => way.some(Boolean) && way.every(n => Math.abs(n) < 2));
  for (const [a, b, c] of ways) { const to = [x + a, y + b, z + c].join(); if (valid.has(to) && !taken.has(to)) found.add(to); }
  const jump = ([p, q, r]) => { for (const [a, b, c] of ways) {
    const to = [p + 2 * a, q + 2 * b, r + 2 * c];
    if (!taken.has([p + a, q + b, r + c].join()) || !valid.has(to.join()) || taken.has(to.join()) || jumped.has(to.join())) continue;
    jumped.add(to.join()); found.add(to.join()); jump(to);
  } };
  jump([x, y, z]);
  return found;
}

test('moves are the same by separately written rules', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const random = choices(seed), match = newMatch('chinese-checkers', 'one', 'One', 'invite');
    change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
    for (let n = 0; n < 60 && match.outcome === null; n++) {
      const { gameView } = bothSee(match), side = gameView.turn - 1;
      for (const from of gameView.pieces[side]) assert.deepEqual([...routes({ ...gameView, turn: side, winner: null }, from).keys()].sort(), [...reachable(gameView.pieces, from)].sort());
      act(match, gameView.turn, pick(gameView, random));
    }
  }
});

test('guests play whole matches through the API, and a rematch swaps seats', async t => {
  const api = await setup(t), winners = new Set();
  await api.subscribe('a'); await api.subscribe('b');
  for (let seed = 1; seed <= 3; seed++) {
    const { id } = await api.start('chinese-checkers'), random = choices(seed);
    let match = api.stored(id);
    for (let n = 0; match.outcome === null; n++) {
      assert.ok(n < 600, 'the match ends');
      const [letter, other] = match.turn === 1 ? ['a', 'b'] : ['b', 'a'];
      const [mine, theirs] = await Promise.all([letter, other].map(who => api.ok(who, '/matches/' + id)));
      assert.deepEqual(mine.gameView, theirs.gameView);
      assert.deepEqual([mine.canAct, theirs.canAct], [true, false]);
      const target = pick(mine.gameView, random), actionId = randomUUID(), { revision } = match, sent = api.pushes.length;
      assert.equal((await api.act(other, id, target)).status, 409);
      assert.equal((await api.act(letter, id, target, { actionId })).status, 200);
      match = api.stored(id);
      // Sending the same action again changes nothing.
      assert.equal((await api.act(letter, id, target, { actionId, revision })).status, 200);
      assert.deepEqual(api.stored(id), match);
      assert.equal(api.pushes.length, sent + 1);
    }
    winners.add(match.outcome);
    assert.equal(match.finishReason, 'played');
    assert.equal((await api.ok('a', '/matches')).find(item => item.id === id).gameView, undefined);
    const rematch = await api.ok('a', '/matches/' + id, { type: 'rematch' });
    assert.deepEqual([rematch.id, rematch.seat, rematch.canAct, rematch.gameView.last], [rematchId(id), 2, false, null]);
  }
  assert.ok(winners.size);
});

test('malformed moves are refused without a change or a server error', async t => {
  const api = await setup(t), { id } = await api.start('chinese-checkers'), stored = api.stored(id), good = go('5,-1,-4', '4,0,-4');
  for (const target of [null, 0, [], {}, [good], { from: good.from, to: good.to }, { ...good, kind: 'step' }, { ...good, seat: 2 }, { ...good, path: [] },
    go('5,-1,-4'), go('5,-1,-4', null), go('5,-1,-4', '9,-4,-5'), go('5,-1,-4', '4, 0, -4'), go(['5,-1,-4'], '4,0,-4'), go(5, 4), go('__proto__', '4,0,-4')])
    assert.equal((await api.act('a', id, target)).status, 400, JSON.stringify(target));
  assert.equal((await api.act('a', id, good, { revision: 0 })).status, 409);
  assert.equal((await api.act('c', id, good)).status, 404);
  assert.deepEqual(api.stored(id), stored);
  assert.equal((await api.act('a', id, good)).status, 200);
});

test('resigning shows the winner without a result from the rules', async t => {
  const api = await setup(t), { id } = await api.start('chinese-checkers');
  await api.ok('a', '/matches/' + id, { type: 'resign', revision: 1, actionId: randomUUID() });
  const match = await api.ok('b', '/matches/' + id);
  assert.deepEqual([match.outcome, match.finishReason, match.gameView.result, match.canAct], [2, 'resigned', null, false]);
});

test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Chinese Checkers. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(new URL('./fixtures/chinese-checkers-match.json', import.meta.url), 'utf8')), random = choices(1);
  match.updated = Date.now();
  const { gameView } = bothSee(match);
  assert.deepEqual([gameView.turn, gameView.last.seat, gameView.last.path.length, gameView.result], [2, 1, 3, null]);
  for (let n = 0; match.outcome === null; n++) { assert.ok(n < 600); act(match, match.turn, pick(bothSee(match).gameView, random)); }
  assert.equal(match.finishReason, 'played');
});
