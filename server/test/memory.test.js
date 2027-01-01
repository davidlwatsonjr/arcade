import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { memory } from '../src/memory/match.mjs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { setup } from './fixtures/match-api.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

const flip = tile => ({ kind: 'flip', tile }), uids = ['one', 'two'];
// Tiles 0 and 12 are a pair, 1 and 13, and so on.
const sorted = Array.from({ length: 24 }, (_, i) => i % 12);
const won = (...pairs) => pairs.flatMap(pair => [pair, pair + 12]);
function matchAt(extra = {}) {
  const match = newMatch('memory', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  const state = { ...JSON.parse(match.gameState), cards: sorted, ...extra };
  return Object.assign(match, { gameState: JSON.stringify(state), turn: state.turn });
}
const act = (match, seat, tile) => change(match, uids[seat - 1], { type: 'move', revision: match.revision, actionId: randomUUID(), target: flip(tile) });
function refused(match, seat, tile, status = 409) {
  const stored = structuredClone(match);
  assert.throws(() => act(match, seat, tile), error => error.status === status, String(tile));
  assert.deepEqual(match, stored);
}
// Both players see the same board: these symbols and nothing about the other tiles.
function shows(match, tiles) {
  const views = [1, 2].map(seat => view(match, uids[seat - 1]).gameView);
  assert.deepEqual(views[0], views[1]);
  assert.deepEqual(views[0].tiles, sorted.map((symbol, tile) => tiles.includes(tile) ? symbol : null));
  return views[0];
}

for (const seat of [1, 2]) {
  const other = 3 - seat;
  test(`seat ${seat}: a pair scores and keeps the turn`, () => {
    const match = matchAt({ turn: seat });
    act(match, seat, 3);
    assert.deepEqual(shows(match, [3]).open, [3]);
    refused(match, other, 15); refused(match, seat, 3);
    act(match, seat, 15);
    const seen = shows(match, [3, 15]);
    assert.deepEqual([seen.turn, seen.open, seen.pairs[seat - 1], seen.pairs[other - 1]], [seat, [], [3, 15], []]);
    assert.deepEqual(seen.last, { seat, tiles: [3, 15], pair: true });
    refused(match, other, 0); refused(match, seat, 15);
    act(match, seat, 0);
    // No notification for the opponent until the turn passes.
    assert.deepEqual(match.events.map(event => event.type), ['joined']);
  });

  test(`seat ${seat}: two different tiles pass the turn and stay up until the next flip`, () => {
    const match = matchAt({ turn: seat });
    act(match, seat, 3); act(match, seat, 4);
    const seen = shows(match, [3, 4]);
    assert.deepEqual([seen.turn, seen.open, seen.pairs], [other, [3, 4], [[], []]]);
    assert.deepEqual(match.events.map(event => event.type), ['joined', 'moved']);
    refused(match, seat, 15);
    // The next player may turn over one of the same two tiles.
    act(match, other, 4);
    assert.deepEqual(shows(match, [4]).open, [4]);
    act(match, other, 16);
    assert.deepEqual(shows(match, [4, 16]).pairs[other - 1], [4, 16]);
  });

  test(`seat ${seat}: most pairs wins, and six each is a draw`, () => {
    for (const [mine, result] of [[6, seat], [5, 'draw'], [4, other]]) {
      const own = Array.from({ length: mine }, (_, i) => i), theirs = Array.from({ length: 11 - mine }, (_, i) => mine + i), pairs = [];
      pairs[seat - 1] = won(...own); pairs[other - 1] = won(...theirs);
      const match = matchAt({ turn: seat, pairs });
      act(match, seat, 11); assert.equal(match.outcome, null);
      act(match, seat, 23);
      for (const viewer of uids) {
        const { outcome, finishReason, gameView } = view(match, viewer);
        assert.deepEqual([outcome, finishReason, gameView.result], [result, 'played', result]);
      }
      assert.equal(match.events.at(-1).type, 'finished');
    }
  });
}

test('the board is shuffled by the random source it is given', () => {
  const values = Array.from({ length: 23 }, (_, i) => i / 23), from = () => { const rest = [...values]; return () => rest.shift(); };
  const { cards } = memory.create(from());
  assert.deepEqual(memory.create(from()).cards, cards);
  assert.notDeepEqual(cards, sorted);
  assert.deepEqual([...cards].sort((a, b) => a - b), [...sorted].sort((a, b) => a - b));
});

test('guests play a whole match through the API without seeing a hidden symbol', async t => {
  const api = await setup(t), { id } = await api.start('memory'), letters = ['a', 'b'];
  await api.subscribe('a'); await api.subscribe('b');
  // A player who remembers every tile that was turned over, and misses now and then.
  const known = Array(24).fill(null), state = () => JSON.parse(api.stored(id).gameState);
  let match = api.stored(id), flips = 0, missed = 0;
  while (match.outcome === null) {
    const { turn } = match, letter = letters[turn - 1], { gameView } = await api.ok(letter, '/matches/' + id), sent = api.pushes.length;
    const { open } = gameView, first = open.length === 1 ? open[0] : null, { cards } = state();
    const down = gameView.tiles.flatMap((symbol, tile) => gameView.pairs.flat().includes(tile) || tile === first ? [] : [tile]);
    const twin = first === null ? null : down.find(tile => tile !== first && known[tile] === known[first]);
    const tile = twin ?? down.find(tile => known[tile] === null) ?? down[0];
    assert.equal((await api.act(letters[2 - turn], id, flip(tile))).status, 409);
    const target = flip(tile), actionId = randomUUID(), { revision } = match;
    const { status, data } = await api.act(letter, id, target, { actionId, revision });
    assert.equal(status, 200); flips++;
    match = api.stored(id); known[tile] = cards[tile];
    // A repeated request turns over nothing more.
    assert.deepEqual((await api.act(letter, id, target, { actionId, revision })).data.gameView, data.gameView);
    assert.deepEqual(api.stored(id), match);
    const passed = match.outcome !== null || match.turn !== turn;
    if (match.turn !== turn) missed++;
    assert.equal(api.pushes.length, sent + Number(passed));
    const visible = new Set([...data.gameView.open, ...data.gameView.pairs.flat()]);
    for (const seen of [data, ...await Promise.all(letters.map(viewer => api.ok(viewer, '/matches/' + id)))]) {
      assert.deepEqual(seen.gameView.tiles, cards.map((symbol, at) => visible.has(at) ? symbol : null));
      assert.equal(/cards|gameState/.test(JSON.stringify(seen)), false);
    }
    for (const viewer of letters) assert.equal((await api.ok(viewer, '/matches')).find(item => item.id === id).gameView, undefined);
  }
  assert.ok(missed > 3 && flips > 24);
  assert.equal(match.finishReason, 'played');
  assert.equal(/cards|tiles/.test(JSON.stringify([api.logs, api.pushes])), false);
  const rematch = await api.ok('a', '/matches/' + id, { type: 'rematch' });
  assert.deepEqual([rematch.id, rematch.seat, rematch.canAct, rematch.gameView.tiles], [rematchId(id), 2, false, Array(24).fill(null)]);
});

test('resigning does not turn the other tiles over', () => {
  const match = matchAt();
  act(match, 1, 5);
  change(match, 'two', { type: 'resign', revision: match.revision, actionId: randomUUID() });
  assert.equal(shows(match, [5]).result, null);
  assert.deepEqual([match.outcome, match.finishReason], [1, 'resigned']);
});

test('malformed actions are refused without a change', async t => {
  const api = await setup(t), { id } = await api.start('memory'), before = api.stored(id);
  for (const target of [null, 5, [], {}, { kind: 'flip' }, flip(-1), flip(24), flip(1.5), flip('1'), flip([1]), flip(null), { ...flip(1), symbol: 3 }, { kind: 'hide', tile: 1 },
    { kind: 'next', round: 1 }]) assert.equal((await api.act('a', id, target)).status, 400, JSON.stringify(target));
  assert.equal((await api.act('a', id, flip(1), { revision: 0 })).status, 409);
  assert.equal((await api.act('c', id, flip(1))).status, 404);
  assert.deepEqual(api.stored(id), before);
});

test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Memory. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(new URL('./fixtures/memory-match.json', import.meta.url), 'utf8'));
  match.updated = Date.now();
  const { gameView } = view(match, 'one'), { cards } = JSON.parse(match.gameState);
  assert.deepEqual([gameView.turn, gameView.open.length, gameView.pairs.map(tiles => tiles.length), gameView.last.pair], [1, 2, [2, 0], false]);
  while (match.outcome === null) {
    const taken = view(match, 'one').gameView.pairs.flat(), first = cards.findIndex((_, tile) => !taken.includes(tile));
    act(match, match.turn, first); act(match, match.turn, cards.lastIndexOf(cards[first]));
  }
  assert.deepEqual([match.outcome, match.finishReason], [1, 'played']);
});
