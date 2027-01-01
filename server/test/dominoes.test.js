import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { setup } from './fixtures/match-api.mjs';
import { makeSet, options, pips, starter } from '../src/dominoes/engine.mjs';
import { dominoes } from '../src/dominoes/match.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

const uids = ['one', 'two'], pass = { kind: 'pass' }, play = (tile, end = 'right') => ({ kind: 'play', tile, end });
const set = makeSet(), tiles = (...ids) => ids.map(id => set.find(tile => tile.id === id));
// The seat to move has `mine`, the other `theirs`, and the chain shows `left` and `right`.
function matchAt(seat, mine, theirs, { chain = ['2-5'], ...extra } = {}) {
  const match = newMatch('dominoes', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  const placed = tiles(...chain), hands = [tiles(...mine), tiles(...theirs)];
  const state = { hands: seat === 1 ? hands : hands.reverse(), chain: placed, left: placed[0]?.a ?? null, right: placed.at(-1)?.b ?? null, turn: seat - 1, passes: 0, last: null, ...extra };
  return Object.assign(match, { gameState: JSON.stringify(state), turn: seat });
}
const act = (match, seat, target) => change(match, uids[seat - 1], { type: 'move', revision: match.revision, actionId: randomUUID(), target });
function refused(match, seat, target) {
  const stored = structuredClone(match);
  assert.throws(() => act(match, seat, target), error => error.status === 409, JSON.stringify(target));
  assert.deepEqual(match, stored);
}
const seen = (match, seat) => view(match, uids[seat - 1]).gameView;

test('each seat gets seven tiles from the random source it is given, and the other 14 are not kept', () => {
  const values = Array.from({ length: 27 }, (_, i) => i / 27), from = () => { const rest = [...values]; return () => rest.shift(); };
  const first = dominoes.create(from());
  assert.deepEqual(dominoes.create(from()), first);
  assert.equal(new Set(first.hands.flat().map(tile => tile.id)).size, 14);
  assert.deepEqual(first.hands.map(hand => hand.length), [7, 7]);
  assert.deepEqual(Object.keys(first), ['hands', 'chain', 'left', 'right', 'turn', 'passes', 'last']);
});

test('the highest double starts; without one the most pips, and then the higher end', () => {
  for (const [hands, seat] of [
    [[['1-1', '5-6'], ['4-4', '0-1']], 1], [[['6-6'], ['5-5', '5-6']], 0], [[['0-0', '0-1'], ['5-6', '4-6']], 0],
    [[['5-6', '0-1'], ['4-6', '4-5']], 0], [[['0-1', '3-6'], ['4-6', '0-2']], 1], [[['4-5', '0-1'], ['3-6', '0-2']], 1], [[['2-6'], ['3-5']], 0],
  ]) {
    assert.equal(starter(hands.map(hand => tiles(...hand))), seat, JSON.stringify(hands));
    assert.equal(starter(hands.toReversed().map(hand => tiles(...hand))), 1 - seat);
  }
});

test('a deal without a double has a starter and can be played', () => {
  // A random source that puts the seven doubles last, where nobody gets them.
  const wanted = [...set.filter(tile => tile.a !== tile.b), ...set.filter(tile => tile.a === tile.b)], deck = [...set], values = [];
  for (let i = 27; i > 0; i--) { const j = deck.indexOf(wanted[i]); values.push((j + .5) / (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const state = dominoes.create(() => values.shift()), dealt = state.hands.flat();
  assert.deepEqual(state.hands.flat(), wanted.slice(0, 14));
  assert.ok(dealt.every(tile => tile.a !== tile.b));
  const best = dealt.toSorted((x, y) => y.a + y.b - x.a - x.b || y.b - x.b)[0], seat = state.turn + 1;
  assert.ok(state.hands[state.turn].includes(best));
  // The opening tile is unrestricted.
  for (const tile of state.hands[state.turn]) assert.ok(dominoes.play(state, seat, play(tile.id)));
});

for (const seat of [1, 2]) {
  const other = 3 - seat;
  test(`seat ${seat}: the opening tile can be any, on the right`, () => {
    const match = matchAt(seat, ['1-3', '6-6'], ['0-0', '1-2'], { chain: [] });
    refused(match, seat, pass); refused(match, seat, play('1-3', 'left')); refused(match, seat, play('0-0')); refused(match, other, play('0-0'));
    act(match, seat, play('1-3'));
    const view = seen(match, other);
    assert.deepEqual([view.turn, view.chain, view.left, view.right, view.other], [other, tiles('1-3'), 1, 3, 1]);
    assert.deepEqual(view.last, { seat, kind: 'play', tile: '1-3', end: 'right' });
    assert.deepEqual(match.events.map(event => event.type), ['joined', 'moved']);
  });

  test(`seat ${seat}: a tile joins either end, either way round`, () => {
    for (const [tile, end, placed, left, right] of [
      ['2-4', 'left', { a: 4, b: 2 }, 4, 5], ['1-2', 'left', { a: 1, b: 2 }, 1, 5], ['5-6', 'right', { a: 5, b: 6 }, 2, 6], ['3-5', 'right', { a: 5, b: 3 }, 2, 3], ['5-5', 'right', { a: 5, b: 5 }, 2, 5],
    ]) {
      const match = matchAt(seat, [tile, '0-0'], ['0-1']);
      refused(match, seat, play(tile, end === 'left' ? 'right' : 'left')); refused(match, seat, play('0-0', end)); refused(match, seat, pass);
      act(match, seat, play(tile, end));
      for (const viewer of [1, 2]) {
        const view = seen(match, viewer);
        assert.deepEqual([view.chain.at(end === 'left' ? 0 : -1), view.chain.length, view.left, view.right, view.last.end], [{ ...placed, id: tile }, 2, left, right, end]);
      }
    }
  });

  test(`seat ${seat}: passes only without a tile that fits, and a tile ends the row of passes`, () => {
    const match = matchAt(seat, ['0-0', '1-1'], ['2-3', '4-4']);
    act(match, seat, pass);
    assert.deepEqual([seen(match, other).turn, seen(match, other).last, seen(match, other).result], [other, { seat, kind: 'pass' }, null]);
    refused(match, other, pass);
    act(match, other, play('2-3', 'left'));
    act(match, seat, pass);
    assert.equal(match.outcome, null);
  });

  test(`seat ${seat}: two passes end the round for the fewest pips, and equal pips draw`, () => {
    for (const [mine, theirs, result] of [[['0-1', '0-3'], ['1-4', '1-6'], seat], [['1-4', '1-6'], ['0-1'], other], [['0-6', '1-1'], ['4-4'], 'draw']]) {
      const match = matchAt(seat, mine, theirs, { chain: ['2-2'] });
      act(match, seat, pass);
      assert.equal(seen(match, seat).pips, undefined);
      act(match, other, pass);
      const totals = [pips(tiles(...mine)), pips(tiles(...theirs))];
      for (const viewer of [1, 2]) {
        const { outcome, finishReason, gameView } = view(match, uids[viewer - 1]);
        assert.deepEqual([outcome, finishReason, gameView.result, gameView.pips], [result, 'played', result, seat === 1 ? totals : totals.toReversed()]);
        // The other hand stays a count after the round too.
        for (const id of viewer === seat ? theirs : mine) assert.equal(JSON.stringify(gameView).includes(id), false);
      }
      assert.equal(match.events.at(-1).type, 'finished');
    }
  });

  test(`seat ${seat}: an empty hand wins`, () => {
    const match = matchAt(seat, ['5-6'], ['0-0']);
    act(match, seat, play('5-6'));
    for (const viewer of uids) { const { outcome, finishReason, gameView } = view(match, viewer); assert.deepEqual([outcome, finishReason, gameView.result], [seat, 'played', seat]); }
  });
}

test('guests play whole matches through the API without seeing a hidden tile', async t => {
  const api = await setup(t), letters = ['a', 'b'];
  await api.subscribe('a'); await api.subscribe('b');
  let passes = 0;
  for (let round = 0; round < 12; round++) {
    const { id } = await api.start('dominoes');
    let match = api.stored(id);
    for (let step = 0; match.outcome === null; step++) {
      const { turn } = match, letter = letters[turn - 1], { gameView } = await api.ok(letter, '/matches/' + id), sent = api.pushes.length;
      const fits = options(gameView, gameView.hand), chosen = fits[(step + round) % fits.length], target = chosen ? play(chosen.tile.id, chosen.side) : pass;
      if (!chosen) passes++;
      assert.equal((await api.act(letters[2 - turn], id, target)).status, 409);
      const actionId = randomUUID(), { revision } = match, { status, data } = await api.act(letter, id, target, { actionId, revision });
      assert.equal(status, 200);
      match = api.stored(id);
      assert.deepEqual((await api.act(letter, id, target, { actionId, revision })).data.gameView, data.gameView);
      assert.deepEqual(api.stored(id), match);
      assert.equal(api.pushes.length, sent + 1);
      const { hands, chain } = JSON.parse(match.gameState);
      for (const [seat, viewer] of letters.entries()) {
        const text = JSON.stringify(await api.ok(viewer, '/matches/' + id)), known = new Set([...hands[seat], ...chain].map(tile => tile.id));
        // Neither the other hand nor the 14 tiles out of play appear anywhere.
        for (const { id } of set) assert.equal(text.includes(`"${id}"`), known.has(id), id);
        assert.equal(/gameState|hands/.test(text), false);
        assert.equal((await api.ok(viewer, '/matches')).find(item => item.id === id).gameView, undefined);
      }
    }
    assert.equal(match.finishReason, 'played');
    const rematch = await api.ok('a', '/matches/' + id, { type: 'rematch' });
    assert.deepEqual([rematch.id, rematch.seat, rematch.gameView.hand.length, rematch.gameView.chain], [rematchId(id), 2, 7, []]);
    assert.equal(rematch.canAct, rematch.gameView.turn === 2);
  }
  assert.ok(passes > 3);
  assert.equal(/"\d-\d"|hands/.test(JSON.stringify([api.logs, api.pushes])), false);
});

test('resigning shows no tiles and no pips', () => {
  const match = matchAt(1, ['2-4', '0-0'], ['5-6']), shown = seen(match, 1);
  change(match, 'two', { type: 'resign', revision: match.revision, actionId: randomUUID() });
  assert.deepEqual(seen(match, 1), shown);
  assert.deepEqual([match.outcome, match.finishReason, shown.pips, shown.result], [1, 'resigned', undefined, null]);
});

test('malformed actions are refused without a change', async t => {
  const api = await setup(t), { id } = await api.start('dominoes'), before = api.stored(id), letter = ['a', 'b'][before.turn - 1];
  for (const target of [null, 5, [], {}, { kind: 'play' }, { kind: 'play', tile: '0-0' }, play('7-7'), play('1-0'), play(['0-0']), play(null), play('0-0', 'top'), play('0-0', null), { ...play('0-0'), a: 1 },
    { kind: 'pass', tile: '0-0' }, { kind: 'draw' }, { kind: 'next', round: 1 }]) assert.equal((await api.act(letter, id, target)).status, 400, JSON.stringify(target));
  assert.equal((await api.act(letter, id, pass)).status, 409);
  assert.equal((await api.act(letter, id, play('0-0'), { revision: 0 })).status, 409);
  assert.equal((await api.act('c', id, pass)).status, 404);
  assert.deepEqual(api.stored(id), before);
});

test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Dominoes. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(new URL('./fixtures/dominoes-match.json', import.meta.url), 'utf8'));
  match.updated = Date.now();
  const recorded = seen(match, match.turn);
  assert.deepEqual([recorded.turn, recorded.chain.length, recorded.hand.length, recorded.other], [2, 7, 4, 3]);
  while (match.outcome === null) {
    const view = seen(match, match.turn), [fit] = options(view, view.hand);
    act(match, match.turn, fit ? play(fit.tile.id, fit.side) : pass);
  }
  assert.equal(match.finishReason, 'played');
});
