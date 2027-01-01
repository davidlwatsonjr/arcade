import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { setup } from './fixtures/match-api.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

const uids = ['one', 'two'], none = [0, 0, 0, 0, 0, 0];
const total = pits => pits.reduce((sum, seeds) => sum + seeds, 0);
// Boards are written for the player to move: their pits from their left, their store, then the other player's.
const turned = pits => [...pits.slice(7), ...pits.slice(0, 7)];
const seen = (seat, pits) => seat === 1 ? pits : turned(pits);

function matchAt(seat, mine, store, theirs, other) {
  const pits = [...mine, store, ...theirs, other];
  assert.equal(total(pits), 48);
  const match = newMatch('mancala', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  match.gameState = JSON.stringify({ pits: seen(seat, pits), turn: seat - 1, winner: null });
  match.turn = seat;
  return match;
}
const act = (match, seat, pit) => change(match, uids[seat - 1],
  { type: 'move', revision: match.revision, actionId: randomUUID(), target: { kind: 'sow', pit } });
function refused(match, seat, pit, status = 409) {
  const stored = structuredClone(match);
  assert.throws(() => act(match, seat, pit), error => error.status === status, `pit ${pit}`);
  assert.deepEqual(match, stored);
}
const bothSee = match => {
  const [one, two] = uids.map(uid => view(match, uid));
  for (const field of ['gameView', 'outcome', 'finishReason', 'turn']) assert.deepEqual(one[field], two[field]);
  assert.equal(total(one.gameView.pits), 48);
  return one;
};
// Plays one pit and returns the board and last move as the player who sowed sees them.
function sown(match, seat, pit) {
  act(match, seat, pit);
  const { gameView: { pits, last, turn, result }, ...rest } = bothSee(match);
  assert.equal(last.from, (seat - 1) * 7 + pit);
  return { ...rest, pits: seen(seat, pits), captured: last.captured, swept: last.swept && (seat === 1 ? last.swept : [...last.swept].reverse()), next: turn, result };
}

for (const seat of [1, 2]) {
  const other = 3 - seat;

  test(`seat ${seat}: ending in the own store gives another turn`, () => {
    const match = matchAt(seat, [4, 4, 4, 4, 4, 4], 0, [4, 4, 4, 4, 4, 4], 0);
    const { pits, next, turn } = sown(match, seat, 2);
    assert.deepEqual([pits, next, turn], [[4, 4, 0, 5, 5, 5, 1, 4, 4, 4, 4, 4, 4, 0], seat, seat]);
    refused(match, other, 0);
    refused(match, seat, 2); // now empty
    assert.equal(sown(match, seat, 5).next, other);
    refused(match, seat, 0);
  });

  test(`seat ${seat}: the last move has the pits sown before it in the same turn`, () => {
    const match = matchAt(seat, [4, 4, 4, 4, 4, 4], 0, [4, 4, 4, 4, 4, 4], 0), before = () => bothSee(match).gameView.last.before, own = pit => (seat - 1) * 7 + pit;
    act(match, seat, 2);
    assert.deepEqual(before(), []);
    act(match, seat, 1); // 4 seeds, to the pit before the store
    assert.deepEqual(before(), [own(2)]);
    // The next turn starts a new list.
    act(match, other, 2);
    assert.deepEqual(before(), []);
    act(match, other, 5);
    assert.deepEqual(before(), [(other - 1) * 7 + 2]);
  });

  test(`seat ${seat}: a capture takes the facing pit and the last seed`, () => {
    const { pits, captured, next } = sown(matchAt(seat, [1, 0, 0, 0, 0, 3], 10, [1, 1, 1, 1, 6, 1], 23), seat, 0);
    assert.deepEqual([pits, captured, next], [[0, 0, 0, 0, 0, 3, 17, 1, 1, 1, 1, 0, 1, 23], 6, other]);
  });

  test(`seat ${seat}: no capture facing an empty pit or on the other side`, () => {
    const facing = sown(matchAt(seat, [1, 0, 0, 0, 0, 3], 10, [1, 1, 1, 1, 0, 1], 29), seat, 0);
    assert.deepEqual([facing.pits, facing.captured], [[0, 1, 0, 0, 0, 3, 10, 1, 1, 1, 1, 0, 1, 29], 0]);
    const across = sown(matchAt(seat, [3, 0, 0, 0, 0, 2], 10, [0, 1, 1, 1, 1, 1], 28), seat, 5);
    assert.deepEqual([across.pits, across.captured], [[3, 0, 0, 0, 0, 0, 11, 1, 1, 1, 1, 1, 1, 28], 0]);
  });

  test(`seat ${seat}: a lap skips the other store and refills the pit it came from`, () => {
    const lap = sown(matchAt(seat, [0, 15, 0, 0, 0, 1], 10, [2, 2, 2, 2, 2, 2], 10), seat, 1);
    assert.deepEqual([lap.pits, lap.next], [[1, 1, 2, 2, 1, 2, 11, 3, 3, 3, 3, 3, 3, 10], other]);
    // Exactly 13 seeds end in the pit they came from, so they capture.
    const full = sown(matchAt(seat, [13, 0, 0, 0, 0, 1], 10, [2, 2, 2, 2, 2, 4], 10), seat, 0);
    assert.deepEqual([full.pits, full.captured], [[0, 1, 1, 1, 1, 2, 17, 3, 3, 3, 3, 3, 0, 10], 5]);
  });

  for (const [name, board, pit, end] of [
    ['the other player keeps the rest', [[0, 0, 0, 0, 0, 1], 20, [0, 0, 3, 0, 4, 0], 20], 5, { pits: [...none, 21, ...none, 27], swept: [0, 7], outcome: other }],
    ['the player who emptied the other side keeps the rest', [[1, 0, 0, 0, 0, 3], 20, [0, 0, 0, 0, 4, 0], 20], 0, { pits: [...none, 28, ...none, 20], swept: [3, 0], outcome: seat }],
    ['24 to 24 is a draw', [[0, 0, 0, 0, 0, 1], 23, [0, 0, 0, 0, 0, 4], 20], 5, { pits: [...none, 24, ...none, 24], swept: [0, 4], outcome: 'draw' }],
  ]) test(`seat ${seat}: at the end ${name}`, () => {
    const match = matchAt(seat, ...board), { pits, swept, outcome, result, finishReason } = sown(match, seat, pit);
    assert.deepEqual({ pits, swept, outcome }, end);
    assert.deepEqual([result, finishReason, match.events.at(-1).type], [end.outcome, 'played', 'finished']);
    for (const who of [1, 2]) refused(match, who, 0);
  });

  test(`seat ${seat}: an empty pit, a store and the other side are refused`, () => {
    const match = matchAt(seat, [0, 4, 4, 4, 4, 4], 4, [4, 4, 4, 4, 4, 4], 0);
    refused(match, seat, 0);
    for (const pit of [6, 7, 12, 13]) refused(match, seat, pit, 400);
  });
}

// Repeatable choices, without Math.random.
function choices(seed) {
  return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
}
// The same rules written another way: one seed at a time on a board of two sides.
function expected(pits, seat, pit) {
  const sides = [1, 2].map(who => seen(who, pits).slice(0, 7)), [mine, theirs] = [sides[seat - 1], sides[2 - seat]];
  let hand = mine[pit], side = mine, at = pit;
  mine[pit] = 0;
  while (hand) {
    at++;
    if (at > (side === mine ? 6 : 5)) { side = side === mine ? theirs : mine; at = 0; }
    side[at]++;
    hand--;
  }
  const again = side === mine && at === 6;
  if (side === mine && at < 6 && mine[at] === 1 && theirs[5 - at]) {
    mine[6] += 1 + theirs[5 - at];
    mine[at] = theirs[5 - at] = 0;
  }
  const over = sides.some(row => total(row.slice(0, 6)) === 0);
  if (over) for (const row of sides) row.splice(0, 7, ...none, total(row));
  const [a, b] = [sides[0][6], sides[1][6]];
  return { pits: sides.flat(), turn: again ? seat : 3 - seat, result: !over ? null : a === b ? 'draw' : a > b ? 1 : 2 };
}

test('whole matches follow separately written rules', () => {
  const results = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const random = choices(seed), match = newMatch('mancala', 'one', 'One', 'invite');
    change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
    while (match.outcome === null) {
      const { pits, turn } = bothSee(match).gameView, full = [0, 1, 2, 3, 4, 5].filter(pit => pits[(turn - 1) * 7 + pit]);
      const pit = full[Math.floor(random() * full.length)], next = expected(pits, turn, pit);
      act(match, turn, pit);
      const { gameView } = bothSee(match);
      assert.deepEqual({ pits: gameView.pits, turn: gameView.turn, result: gameView.result }, next);
      assert.equal(match.outcome, next.result);
    }
    results.add(match.outcome);
  }
  assert.deepEqual(results, new Set([1, 2, 'draw']));
});

test('three turns in a row notify the other player once, when the turn passes', async t => {
  const api = await setup(t), { id } = await api.start('mancala');
  await api.subscribe('b');
  const match = api.stored(id);
  match.gameState = JSON.stringify({ pits: [4, 0, 0, 0, 2, 1, 13, 4, 4, 4, 4, 4, 4, 4], turn: 0, winner: null });
  await api.db.collection('arcadePilotMatches').doc(id).set(match);
  const events = match.events.length, sent = api.pushes.length;
  for (const pit of [5, 4, 5]) {
    assert.equal((await api.act('a', id, { kind: 'sow', pit })).status, 200);
    assert.deepEqual([api.stored(id).turn, api.stored(id).events.length, api.pushes.length], [1, events, sent]);
  }
  assert.equal((await api.act('a', id, { kind: 'sow', pit: 0 })).status, 200);
  assert.deepEqual([api.stored(id).turn, api.stored(id).events.length, api.pushes.length], [2, events + 1, sent + 1]);
});

test('guests play whole matches through the API, and a rematch swaps seats', async t => {
  const api = await setup(t);
  for (let seed = 1; seed <= 4; seed++) {
    const { id } = await api.start('mancala'), random = choices(seed);
    let match = api.stored(id);
    while (match.outcome === null) {
      const [letter, other] = match.turn === 1 ? ['a', 'b'] : ['b', 'a'];
      const [mine, theirs] = await Promise.all([letter, other].map(who => api.ok(who, '/matches/' + id)));
      assert.deepEqual(mine.gameView, theirs.gameView);
      assert.deepEqual([mine.canAct, theirs.canAct], [true, false]);
      const full = [0, 1, 2, 3, 4, 5].filter(pit => mine.gameView.pits[(match.turn - 1) * 7 + pit]), target = { kind: 'sow', pit: full[Math.floor(random() * full.length)] };
      assert.equal((await api.act(other, id, target)).status, 409);
      const actionId = randomUUID(), { revision } = match;
      assert.equal((await api.act(letter, id, target, { actionId })).status, 200);
      match = api.stored(id);
      // Sending the same action again changes nothing.
      assert.equal((await api.act(letter, id, target, { actionId, revision })).status, 200);
      assert.deepEqual(api.stored(id), match);
    }
    assert.equal(match.finishReason, 'played');
    assert.equal((await api.ok('a', '/matches')).find(item => item.id === id).gameView, undefined);
    const rematch = await api.ok('a', '/matches/' + id, { type: 'rematch' });
    assert.deepEqual([rematch.id, rematch.seat, rematch.canAct, rematch.gameView.last], [rematchId(id), 2, false, null]);
  }
});

test('malformed moves are refused without a change or a server error', async t => {
  const api = await setup(t), { id } = await api.start('mancala'), stored = api.stored(id), good = { kind: 'sow', pit: 0 };
  for (const target of [null, 0, [], {}, [0], { pit: 0 }, { kind: 'sow' }, { ...good, kind: 'move' }, { ...good, seat: 2 },
    { ...good, pit: -1 }, { ...good, pit: 6 }, { ...good, pit: 7 }, { ...good, pit: 1.5 }, { ...good, pit: '1' }, { ...good, pit: null }, { ...good, pit: [0] }])
    assert.equal((await api.act('a', id, target)).status, 400, JSON.stringify(target));
  assert.equal((await api.act('a', id, good, { revision: 0 })).status, 409);
  assert.equal((await api.act('c', id, good)).status, 404);
  assert.deepEqual(api.stored(id), stored);
});

test('resigning shows the winner without a result from the rules', async t => {
  const api = await setup(t), { id } = await api.start('mancala');
  await api.ok('a', '/matches/' + id, { type: 'resign', revision: 1, actionId: randomUUID() });
  const match = await api.ok('b', '/matches/' + id);
  assert.deepEqual([match.outcome, match.finishReason, match.gameView.result, match.canAct], [2, 'resigned', null, false]);
  assert.equal(total(match.gameView.pits), 48);
});

const file = new URL('./fixtures/mancala-match.json', import.meta.url);
test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Mancala. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(file, 'utf8')), random = choices(1);
  match.updated = Date.now();
  const { gameView } = bothSee(match);
  // This version did not keep the earlier pits of a turn.
  assert.deepEqual(gameView.last.before, []);
  assert.deepEqual([gameView.pits, gameView.turn, gameView.result], [[6, 2, 2, 0, 7, 2, 3, 1, 0, 8, 7, 1, 7, 2], 1, null]);
  while (match.outcome === null) {
    const { pits, turn } = view(match, 'one').gameView;
    act(match, turn, [0, 1, 2, 3, 4, 5].filter(pit => pits[(turn - 1) * 7 + pit]).at(random() < .5 ? 0 : -1));
  }
  assert.equal(match.finishReason, 'played');
});
