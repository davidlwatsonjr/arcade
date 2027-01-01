import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { setup } from './fixtures/match-api.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

const across = (...bows) => bows.map(bow => ({ bow, direction: 'across' }));
const down = (...bows) => bows.map(bow => ({ bow, direction: 'down' }));
const place = ships => ({ kind: 'place', ships }), fire = cell => ({ kind: 'fire', cell });
// One ship per row from the left edge, touching; and one per column from the top, also touching.
const rows = across(0, 10, 20, 30, 40), columns = down(5, 6, 7, 8, 9), fleets = [rows, columns];
const sizes = [5, 4, 3, 3, 2];
// The squares of each ship, worked out apart from the rules.
const squaresOf = ships => ships.map(({ bow, direction }, id) => Array.from({ length: sizes[id] }, (_, i) => bow + i * (direction === 'down' ? 10 : 1)));

const uids = ['one', 'two'];
function started(ready = true) {
  const match = newMatch('battleship', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  if (ready) for (const seat of [1, 2]) act(match, seat, place(fleets[seat - 1]));
  return match;
}
const act = (match, seat, target) => change(match, uids[seat - 1], { type: 'move', revision: match.revision, actionId: randomUUID(), target });
function refused(match, seat, target, status = 409) {
  const stored = structuredClone(match);
  assert.throws(() => act(match, seat, target), error => error.status === status, JSON.stringify(target));
  assert.deepEqual(match, stored);
}
const seen = (match, seat) => view(match, uids[seat - 1]);
// Nothing a player receives may say where an unhit ship of the other fleet is.
function assertHidden(response, ships, shots) {
  const { enemy } = response.gameView;
  assert.deepEqual(Object.keys(enemy), ['squares', 'last']);
  const layout = squaresOf(ships);
  enemy.squares.forEach((square, cell) => {
    const ship = layout.findIndex(cells => cells.includes(cell)), down = ship >= 0 && layout[ship].every(at => shots.has(at));
    assert.equal(square, !shots.has(cell) ? null : ship < 0 ? 'miss' : down ? ship : 'hit');
  });
  assert.equal(JSON.stringify(response).includes('gameState'), false);
}

for (const seat of [1, 2]) {
  const other = 3 - seat;
  test(`seat ${seat}: places first, and cannot place again or fire before both are ready`, () => {
    const match = started(false);
    refused(match, seat, fire(0));
    act(match, seat, place(fleets[seat - 1]));
    assert.deepEqual([match.turn, seen(match, seat).canAct, seen(match, other).canAct], [other, false, true]);
    refused(match, seat, place(fleets[seat - 1]));
    refused(match, seat, fire(0));
    refused(match, other, fire(0));
    assert.deepEqual([seen(match, other).gameView.enemy.squares.every(square => square === null), seen(match, other).gameView.ready[seat - 1]], [true, true]);
    assertHidden(seen(match, other), fleets[seat - 1], new Set());
    act(match, other, place(fleets[other - 1]));
    assert.deepEqual([match.turn, seen(match, 1).canAct, seen(match, 2).canAct], [1, true, false]);
    refused(match, 1, place(rows));
  });

  test(`seat ${seat}: miss, hit, sunk and a repeated square`, () => {
    const match = started(), target = squaresOf(fleets[other - 1])[4], shots = new Set();
    const shoot = cell => {
      if (match.turn !== seat) act(match, other, fire([90, 91, 92, 93, 94].find(free => seen(match, other).gameView.enemy.squares[free] === null)));
      act(match, seat, fire(cell)); shots.add(cell);
      assertHidden(seen(match, seat), fleets[other - 1], shots);
      assert.equal(seen(match, seat).gameView.enemy.last, cell);
      const { own } = seen(match, other).gameView;
      assert.deepEqual([own.last, own.shots[cell]], [cell, true]);
      refused(match, seat, fire(99));
    };
    shoot(99); shoot(target[0]);
    assert.equal(seen(match, seat).gameView.enemy.squares[target[0]], 'hit');
    act(match, other, fire(98));
    refused(match, seat, fire(target[0]));
    refused(match, seat, fire(99));
    shoot(target[1]);
    assert.deepEqual(target.map(cell => seen(match, seat).gameView.enemy.squares[cell]), [4, 4]);
  });

  test(`seat ${seat}: sinking all five ships wins and shows both fleets`, () => {
    const match = started(), cells = squaresOf(fleets[other - 1]).flat(), shots = new Set();
    let free = 99;
    if (seat === 2) act(match, 1, fire(free--));
    cells.forEach((cell, i) => {
      assert.equal(match.outcome, null);
      act(match, seat, fire(cell)); shots.add(cell);
      if (i === cells.length - 1) return;
      assertHidden(seen(match, seat), fleets[other - 1], shots);
      act(match, other, fire(free--));
    });
    for (const viewer of [1, 2]) {
      const { outcome, finishReason, gameView } = seen(match, viewer);
      assert.deepEqual([outcome, finishReason, gameView.result], [seat, 'played', seat]);
      const ships = list => squaresOf(fleets[list]).map((squares, id) => squares.every(cell => (list === viewer - 1 ? gameView.own : gameView.enemy).ships[cell] === id));
      assert.deepEqual([...ships(0), ...ships(1)], Array(10).fill(true));
    }
    refused(match, other, fire(free));
  });

  test(`seat ${seat}: resigning before both are ready shows only the fleets already placed`, () => {
    for (const placed of [[], [1], [2]]) {
      const match = started(false);
      for (const who of placed) act(match, who, place(fleets[who - 1]));
      change(match, uids[seat - 1], { type: 'resign', revision: match.revision, actionId: randomUUID() });
      assert.equal(match.outcome, other);
      for (const viewer of [1, 2]) {
        const { own, enemy, result } = seen(match, viewer).gameView;
        assert.deepEqual([Boolean(own), Boolean(enemy?.ships), result], [placed.includes(viewer), placed.includes(3 - viewer), null]);
      }
    }
  });
}

test('a fleet must fit, without overlap, and may touch', () => {
  const match = started(false);
  for (const ships of [across(6, 10, 20, 30, 40), down(50, 1, 2, 3, 4).map((ship, id) => id ? ship : { ...ship, bow: 60 }), across(0, 4, 20, 30, 40), across(0, 10, 20, 20, 40),
    [...across(0), ...down(1), ...across(50, 60, 70)], across(0, 10, 20, 30, 49)]) refused(match, 1, place(ships));
  act(match, 1, place([...down(50), ...across(96, 87), ...down(77 - 50), ...across(0)]));
  assert.equal(seen(match, 1).gameView.own.ships.filter(ship => ship >= 0).length, 17);
});

test('malformed actions are refused without a change', async t => {
  const api = await setup(t), { id } = await api.start('battleship'), before = api.stored(id);
  for (const target of [null, 5, [], {}, { kind: 'place' }, place(null), place([]), place(rows.slice(1)), place([...rows, rows[0]]), place([null, ...rows.slice(1)]),
    place([{ bow: 0 }, ...rows.slice(1)]), place([{ bow: -1, direction: 'across' }, ...rows.slice(1)]), place([{ bow: 100, direction: 'across' }, ...rows.slice(1)]),
    place([{ bow: 1.5, direction: 'across' }, ...rows.slice(1)]), place([{ bow: '0', direction: 'across' }, ...rows.slice(1)]), place([{ bow: 0, direction: 'up' }, ...rows.slice(1)]),
    place([{ ...rows[0], size: 1 }, ...rows.slice(1)]), { ...place(rows), cell: 1 }, { kind: 'fire' }, fire(-1), fire(100), fire('5'), fire(2.5), fire(null), { ...fire(1), hit: true },
    { kind: 'next', round: 1 }]) assert.equal((await api.act('a', id, target)).status, 400, JSON.stringify(target));
  assert.equal((await api.act('a', id, fire(1))).status, 409);
  assert.equal((await api.act('a', id, place(rows), { revision: 0 })).status, 409);
  assert.equal((await api.act('c', id, place(rows))).status, 404);
  assert.deepEqual(api.stored(id), before);
});

test('both fleets sent at the same moment are accepted, and a repeat changes nothing', async t => {
  const api = await setup(t), { id } = await api.start('battleship'), { revision } = api.stored(id), ids = [randomUUID(), randomUUID()];
  const both = () => Promise.all(['a', 'b'].map((letter, i) => api.act(letter, id, place(fleets[i]), { revision, actionId: ids[i] })));
  assert.deepEqual((await both()).map(({ status }) => status), [200, 200]);
  const match = api.stored(id);
  assert.deepEqual([match.turn, match.revision], [1, revision + 2]);
  assert.deepEqual((await both()).map(({ status }) => status), [200, 200]);
  assert.deepEqual(api.stored(id), match);
});

test('guests play a whole match through the API without learning about unhit ships', async t => {
  const api = await setup(t), { id } = await api.start('battleship'), letters = ['a', 'b'];
  await api.subscribe('a'); await api.subscribe('b');
  // Each seat reloads before, between and after the two placements and keeps its own fleet.
  for (const [i, letter] of ['b', 'a'].entries()) {
    const seat = letters.indexOf(letter);
    assert.equal((await api.ok(letter, '/matches/' + id)).gameView.own, null);
    assert.equal((await api.act(letter, id, place(fleets[seat]))).status, 200);
    const own = (await api.ok(letter, '/matches/' + id)).gameView.own;
    assert.deepEqual(own.ships.flatMap((ship, cell) => ship === 0 ? [cell] : []), squaresOf(fleets[seat])[0]);
    if (!i) assert.equal((await api.ok('a', '/matches/' + id)).gameView.enemy.squares.some(square => square !== null), false);
  }
  const shots = [new Set(), new Set()];
  // Seat 1 misses twice first, so seat 2 wins.
  const plans = [[98, 99, ...squaresOf(columns).flat()], squaresOf(rows).flat()];
  let match = api.stored(id);
  while (match.outcome === null) {
    const { turn } = match, letter = letters[turn - 1], cell = plans[turn - 1].shift(), sent = api.pushes.length;
    assert.equal((await api.act(letters[2 - turn], id, fire(97))).status, 409);
    const { status, data } = await api.act(letter, id, fire(cell));
    assert.equal(status, 200);
    shots[turn - 1].add(cell); match = api.stored(id);
    assert.equal(api.pushes.length, sent + 1);
    if (match.outcome !== null) break;
    assertHidden(data, fleets[2 - turn], shots[turn - 1]);
    for (const [i, viewer] of letters.entries()) assertHidden(await api.ok(viewer, '/matches/' + id), fleets[1 - i], shots[i]);
    for (const viewer of letters) assert.equal((await api.ok(viewer, '/matches')).find(item => item.id === id).gameView, undefined);
  }
  assert.deepEqual([match.outcome, match.finishReason], [2, 'played']);
  const logged = JSON.stringify([api.logs, api.pushes]);
  for (const word of ['ships', 'fleets', 'squares']) assert.equal(logged.includes(word), false);
  const rematch = await api.ok('a', '/matches/' + id, { type: 'rematch' });
  assert.deepEqual([rematch.id, rematch.seat, rematch.canAct, rematch.gameView.own, rematch.gameView.enemy], [rematchId(id), 2, true, null, null]);
});

test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Battleship. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(new URL('./fixtures/battleship-match.json', import.meta.url), 'utf8'));
  match.updated = Date.now();
  const { gameView } = seen(match, 1);
  assert.deepEqual([gameView.turn, gameView.result, gameView.ready, gameView.enemy.squares[5], gameView.enemy.last], [1, null, [true, true], 'hit', 5]);
  while (match.outcome === null) act(match, match.turn, fire(seen(match, match.turn).gameView.enemy.squares.indexOf(null)));
  assert.equal(match.finishReason, 'played');
});
