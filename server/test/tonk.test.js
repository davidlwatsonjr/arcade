import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { fits, meldValid, unshuffled } from '../src/tonk/engine.mjs';
import { tonk } from '../src/tonk/match.mjs';
import { setup } from './fixtures/match-api.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

const uids = ['one', 'two'], knock = { kind: 'knock' };
const draw = from => ({ kind: 'draw', from }), stock = draw('stock'), pile = draw('discard');
// Cards are written as "10♥ 1♠".
const ids = text => text.split(' ').filter(Boolean).map(name => name.slice(-1) + name.slice(0, -1));
const pack = new Map(unshuffled().map(card => [card.id, card])), cards = text => ids(text).map(id => pack.get(id));
const meld = text => ({ kind: 'meld', cards: ids(text) }), discard = text => ({ kind: 'discard', card: ids(text)[0] });
const layoff = (text, seat, index = 0) => ({ kind: 'layoff', card: ids(text)[0], seat, meld: index });
const paired = (seat, mine, theirs) => seat === 1 ? [mine, theirs] : [theirs, mine];

function joined() {
  const match = newMatch('tonk', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  return match;
}
// The seat to move has `mine`, the other `theirs`. The other cards are in the stock, with `next` on top.
function matchAt(seat, mine, theirs, { myMelds = [], theirMelds = [], top = '9♣', next = '', empty = false, ...extra } = {}) {
  const match = joined(), hands = paired(seat, cards(mine), cards(theirs)), melds = paired(seat, myMelds.map(cards), theirMelds.map(cards)), discardPile = cards(top);
  const used = new Set([...hands.flat(), ...melds.flat(2), ...discardPile, ...cards(next)].map(card => card.id)), rest = [...pack.values()].filter(card => !used.has(card.id));
  // An empty stock leaves the other cards under the top of the discard pile.
  const state = { hands, melds, deck: empty ? [] : [...rest, ...cards(next)], discard: empty === true ? [...rest, ...discardPile] : discardPile, turn: seat - 1, phase: 'action', drawnDiscardId: null, last: [], end: null, ...extra };
  return Object.assign(match, { gameState: JSON.stringify(state), turn: seat, outcome: null, finishReason: undefined });
}
const act = (match, seat, target) => change(match, uids[seat - 1], { type: 'move', revision: match.revision, actionId: randomUUID(), target });
function refused(match, seat, ...targets) {
  for (const target of targets) {
    const stored = structuredClone(match);
    assert.throws(() => act(match, seat, target), error => error.status === 409, JSON.stringify(target));
    assert.deepEqual(match, stored);
  }
}
const seen = (match, seat) => view(match, uids[seat - 1]).gameView;
const all = match => { const { hands, deck, discard: pileCards, melds } = JSON.parse(match.gameState); return [...hands.flat(), ...deck, ...pileCards, ...melds.flat(2)].map(card => card.id); };
// Both players get the same end: who won, why, both hands and both totals.
function ended(match, outcome, why, totals) {
  const views = [1, 2].map(seat => view(match, uids[seat - 1]));
  for (const item of views) {
    assert.deepEqual([item.outcome, item.finishReason, item.gameView.result, item.gameView.end.why, item.gameView.end.totals], [outcome, 'played', outcome, why, totals]);
    assert.deepEqual(item.gameView.end.hands, JSON.parse(match.gameState).hands);
  }
  assert.deepEqual(views[0].gameView.last.map(({ card, ...event }) => event), views[1].gameView.last.map(({ card, ...event }) => event));
  assert.equal(match.events.at(-1).type, 'finished');
  for (const seat of [1, 2]) refused(match, seat, stock, knock);
}

// A random source that deals these cards: the first five leave the end of the pack first, then the second five.
function dealing(first, second, starter = 0) {
  const top = [...cards('5♠'), ...cards(second), ...cards(first)], used = new Set(top.map(card => card.id)), order = [...unshuffled().filter(card => !used.has(card.id)), ...top];
  const pool = unshuffled(), picks = [];
  for (let i = 51; i > 0; i--) { const j = pool.findIndex(card => card.id === order[i].id); picks.push((j + .5) / (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  picks.push(starter);
  return () => picks.shift();
}
const tens = '10♠ 11♠ 12♠ 13♠ 10♥', others = '11♥ 12♥ 13♥ 10♦ 11♦', low = '1♠ 2♥ 3♦ 4♣ 6♠', low2 = '1♥ 2♠ 3♣ 4♦ 6♥';

test('deals the whole pack, and a random seat starts', () => {
  for (const [value, seat] of [[0, 1], [.49, 1], [.5, 2], [.99, 2]]) {
    const state = tonk.create(dealing(low, low2, value));
    assert.deepEqual(tonk.toAct(state), [seat]);
    assert.deepEqual(state.hands.map(hand => hand.map(card => card.id).sort()), [low, low2].map(text => ids(text).sort()));
    assert.deepEqual([state.deck.length, state.discard.length, state.phase, tonk.outcome(state)], [41, 1, 'draw', null]);
  }
  const starters = new Set();
  for (let i = 0; i < 60; i++) { const match = joined(); assert.equal(new Set(all(match)).size, 52); if (match.outcome === null) starters.add(match.turn); }
  assert.deepEqual(starters, new Set([1, 2]));
});

test('a natural 50 ends the match when the second player joins, and both see the hands and why', () => {
  for (const [one, two, outcome, totals] of [[tens, low, 1, [50, 16]], [low, tens, 2, [16, 50]], [tens, others, 'draw', [50, 50]]]) {
    const create = tonk.create, source = dealing(one, two);
    tonk.create = () => create(source);
    try { ended(joined(), outcome, 'natural', totals); } finally { tonk.create = create; }
  }
});

for (const seat of [1, 2]) {
  const other = 3 - seat, totals = (mine, theirs) => paired(seat, mine, theirs);

  test(`seat ${seat}: draws first and discards last`, () => {
    const match = matchAt(seat, '2♠ 9♦ 4♣ 6♥ 12♠', '8♥ 1♣', { phase: 'draw', next: '4♥' }), events = match.events.length;
    refused(match, seat, discard('2♠'), meld('2♠ 9♦ 4♣'), layoff('2♠', 1));
    refused(match, other, stock, knock);
    act(match, seat, stock);
    refused(match, seat, stock, pile);
    assert.deepEqual([seen(match, seat).drawnId, seen(match, seat).locked, seen(match, seat).hand.length], ['♥4', null, 6]);
    // The other player learns only that a card was drawn, and is not notified.
    const theirs = seen(match, other);
    assert.deepEqual([theirs.last, theirs.drawnId, theirs.other], [[{ seat, kind: 'draw', from: 'stock', reshuffled: false }], null, 6]);
    assert.equal(match.events.length, events);
    act(match, seat, discard('12♠'));
    assert.deepEqual([match.turn, seen(match, other).top.id, seen(match, other).phase, match.events.length], [other, '♠12', 'draw', events + 1]);
    refused(match, seat, stock, discard('2♠'));
    // The next turn starts a new list.
    act(match, other, pile);
    assert.deepEqual(seen(match, seat).last, [{ seat: other, kind: 'draw', from: 'discard', reshuffled: false, card: pack.get('♠12') }]);
    assert.equal(new Set(all(match)).size, 52);
  });

  test(`seat ${seat}: a card just taken from the discard pile cannot go back in the same turn`, () => {
    const match = matchAt(seat, '2♠ 6♦', '8♥ 1♣', { phase: 'draw' });
    act(match, seat, pile);
    assert.equal(seen(match, seat).locked, '♣9');
    assert.equal(seen(match, other).locked, null);
    refused(match, seat, discard('9♣'));
    act(match, seat, discard('6♦'));
    assert.equal(match.turn, other);
  });

  test(`seat ${seat}: lays down valid melds only`, () => {
    const match = matchAt(seat, '2♠ 3♠ 4♠ 4♥ 4♦ 9♦', '8♥ 1♣');
    refused(match, seat, meld('2♠ 3♠'), meld('2♠ 3♠ 9♦'), meld('2♠ 3♠ 3♠'), meld('2♠ 3♠ 4♥'), meld('8♥ 8♦ 8♣'), meld(''));
    act(match, seat, meld('4♠ 2♠ 3♠'));
    for (const viewer of [1, 2]) assert.deepEqual(seen(match, viewer).melds, paired(seat, [cards('2♠ 3♠ 4♠')], []));
    assert.deepEqual(seen(match, other).last, [{ seat, kind: 'meld', cards: cards('2♠ 3♠ 4♠') }]);
    assert.equal(match.turn, seat);
  });

  test(`seat ${seat}: adds cards to melds on both sides, only where they fit`, () => {
    const match = matchAt(seat, '5♠ 6♦ 1♣ 9♦', '8♥', { myMelds: ['2♠ 3♠ 4♠'], theirMelds: ['6♠ 6♥ 6♣'] });
    refused(match, seat, layoff('5♠', other), layoff('5♠', seat, 1), layoff('1♣', seat), layoff('1♣', other), layoff('8♥', seat));
    act(match, seat, layoff('5♠', seat));
    act(match, seat, layoff('6♦', other));
    const { melds, last } = seen(match, other);
    assert.deepEqual(melds.map(groups => groups[0].length), [4, 4]);
    assert.deepEqual(last.map(({ card, to }) => [card.id, to]), [['♠5', seat], ['♦6', other]]);
  });

  for (const phase of ['draw', 'action']) test(`seat ${seat}: a knock wins with the lower total only (${phase})`, () => {
    for (const [mine, theirs, outcome, points] of [['7♠ 3♠', '9♥ 8♦', seat, [10, 17]], ['10♠', '8♥', other, [10, 8]], ['10♠', '13♥', other, [10, 10]]]) {
      const match = matchAt(seat, mine, theirs, { phase });
      act(match, seat, knock);
      assert.deepEqual(seen(match, other).last.at(-1), { seat, kind: 'knock' });
      ended(match, outcome, 'knock', totals(...points));
    }
  });

  test(`seat ${seat}: no cards left wins, by meld, layoff or discard`, () => {
    for (const [mine, target, extra] of [['2♠ 3♠ 4♠', meld('2♠ 3♠ 4♠')], ['5♠', layoff('5♠', seat), { myMelds: ['2♠ 3♠ 4♠'] }], ['5♠', layoff('5♠', other), { theirMelds: ['2♠ 3♠ 4♠'] }], ['5♠', discard('5♠')]]) {
      const match = matchAt(seat, mine, '8♥', extra);
      act(match, seat, target);
      ended(match, seat, 'out', totals(0, 8));
    }
  });

  test(`seat ${seat}: an empty stock is made again from the discard pile, except its top card`, () => {
    const match = matchAt(seat, '9♠ 2♦', '8♥', { phase: 'draw', empty: true, top: '4♦' });
    act(match, seat, stock);
    const { top, stock: left, last, hand } = seen(match, seat);
    assert.deepEqual([top.id, left, last[0].reshuffled, hand.length], ['♦4', 47, true, 3]);
    assert.equal(new Set(all(match)).size, 52);
    // Only the seat that drew sees the card.
    assert.equal(seen(match, other).last[0].card, undefined);
  });

  test(`seat ${seat}: the lower hand wins when no stock can be made, and equal hands draw`, () => {
    for (const [mine, theirs, outcome, points] of [['7♠', '8♥', seat, [7, 8]], ['9♠', '8♥', other, [9, 8]], ['8♠', '8♥', 'draw', [8, 8]]]) {
      const match = matchAt(seat, mine, theirs, { phase: 'draw', empty: 'all', top: '4♦' });
      act(match, seat, stock);
      ended(match, outcome, 'stock', totals(...points));
    }
  });

  test(`seat ${seat}: the stock is made again three times, and then the lower hand wins`, () => {
    const match = matchAt(seat, '7♠ 1♦', '9♥', { phase: 'draw', empty: true, top: '4♦', reshuffles: 2 });
    assert.equal(seen(match, seat).lastStock, false);
    act(match, seat, stock);
    for (const viewer of [1, 2]) assert.equal(seen(match, viewer).lastStock, true);
    const worn = matchAt(seat, '7♠ 1♦', '9♥', { phase: 'draw', empty: true, top: '4♦', reshuffles: 3 });
    // The discard pile can still be taken.
    act(structuredClone(worn), seat, pile);
    act(worn, seat, stock);
    ended(worn, seat, 'stock', totals(8, 9));
    // It does not end the round in the wrong step.
    refused(matchAt(seat, '7♠ 1♦', '9♥', { empty: true, reshuffles: 3 }), seat, stock);
  });
}

// Repeatable choices, without Math.random.
function choices(seed) {
  return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
}
// A player who sees only its own view. `patience` is how rarely it knocks.
function pick(view, random, patience = .97) {
  const { phase, hand, top, melds, locked } = view;
  if (random() > patience) return knock;
  if (phase === 'draw') return top && random() < .4 ? pile : stock;
  for (let mask = 7; mask < 1 << hand.length; mask++) { const group = hand.filter((_, i) => mask & 1 << i); if (meldValid(group)) return { kind: 'meld', cards: group.map(card => card.id) }; }
  for (const card of hand) for (const { side, index } of fits({ melds }, card)) return { kind: 'layoff', card: card.id, seat: side + 1, meld: index };
  const free = hand.filter(card => card.id !== locked);
  return free.length ? { kind: 'discard', card: free[Math.floor(random() * free.length)].id } : knock;
}

test('two players who never knock still finish', () => {
  const ends = new Set();
  for (let seed = 1; seed <= 150; seed++) {
    const random = choices(seed);
    let state = tonk.create(random), steps = 0;
    while (tonk.outcome(state) === null) {
      assert.ok(++steps < 2000, `seed ${seed} does not end`);
      const [seat] = tonk.toAct(state), view = tonk.view(state, seat);
      // Only draws from the stock and discards, whenever that is possible.
      const target = view.phase === 'draw' ? stock : { kind: 'discard', card: view.hand.find(card => card.id !== view.locked).id };
      state = tonk.play(state, seat, target, random);
    }
    ends.add(state.end.why);
  }
  assert.ok(ends.has('stock'));
});

test('guests play whole matches through the API without seeing a hidden card', async t => {
  const api = await setup(t), letters = ['a', 'b'];
  let turns = 0;
  await api.subscribe('a'); await api.subscribe('b');
  for (let round = 0; round < 24; round++) {
    const { id } = await api.start('tonk'), random = choices(round + 1);
    let match = api.stored(id);
    while (match.outcome === null) {
      turns++;
      const { turn } = match, letter = letters[turn - 1], { gameView } = await api.ok(letter, '/matches/' + id), sent = api.pushes.length, target = pick(gameView, random);
      assert.equal((await api.act(letters[2 - turn], id, target)).status, 409);
      const actionId = randomUUID(), { revision } = match, { status, data } = await api.act(letter, id, target, { actionId, revision });
      assert.equal(status, 200, JSON.stringify(target));
      match = api.stored(id);
      assert.deepEqual((await api.act(letter, id, target, { actionId, revision })).data.gameView, data.gameView);
      assert.deepEqual(api.stored(id), match);
      assert.equal(api.pushes.length, sent + Number(match.turn !== turn || match.outcome !== null));
      assert.equal(new Set(all(match)).size, 52);
      if (match.outcome !== null) break;
      const { hands, melds, discard: pileCards, last } = JSON.parse(match.gameState), open = [...melds.flat(2), pileCards.at(-1), ...last.filter(event => event.from !== 'stock').map(event => event.card)];
      for (const [index, viewer] of letters.entries()) {
        const text = JSON.stringify(await api.ok(viewer, '/matches/' + id)), known = new Set([...hands[index], ...open].filter(Boolean).map(card => card.id));
        for (const card of pack.keys()) assert.ok(!text.includes(`"${card}"`) || known.has(card), `${viewer} sees ${card}`);
        assert.equal(/gameState|hands|totals|deck/.test(text), false);
        assert.equal((await api.ok(viewer, '/matches')).find(item => item.id === id).gameView, undefined);
        // Neither total is told, and the other hand is only a count.
        assert.equal(JSON.parse(text).gameView.other, hands[1 - index].length);
      }
    }
    assert.equal(match.finishReason, 'played');
    const rematch = await api.ok('a', '/matches/' + id, { type: 'rematch' });
    assert.deepEqual([rematch.id, rematch.seat, rematch.gameView.hand.length], [rematchId(id), 2, 5]);
    if (rematch.outcome === null) assert.equal(rematch.canAct, rematch.gameView.turn === 2);
  }
  // The deals are random, so how a match ends is left to the tests above.
  assert.ok(turns > 100);
  assert.equal(/[♠♥♦♣]/.test(JSON.stringify([api.logs, api.pushes])), false);
});

test('resigning shows no hidden card and no total', () => {
  const match = matchAt(1, '7♠ 3♠', '9♥ 8♦', { phase: 'draw' }), shown = seen(match, 1);
  change(match, 'two', { type: 'resign', revision: match.revision, actionId: randomUUID() });
  assert.deepEqual(seen(match, 1), shown);
  assert.deepEqual([match.outcome, match.finishReason, shown.end, shown.result], [1, 'resigned', undefined, null]);
});

test('malformed actions are refused without a change', async t => {
  const api = await setup(t);
  let id, before;
  do { ({ id } = await api.start('tonk')); before = api.stored(id); } while (before.outcome !== null);
  const letter = ['a', 'b'][before.turn - 1];
  for (const target of [null, 5, [], {}, { kind: 'draw' }, draw('deck'), draw(null), { ...stock, card: '♠1' }, { kind: 'knock', total: 1 }, { kind: 'discard' }, { kind: 'discard', card: '♠14' }, { kind: 'discard', card: 1 }, { kind: 'discard', card: ['♠1'] },
    { kind: 'meld', cards: '♠1' }, { kind: 'meld', cards: ['♠1', null, '♠3'] }, { kind: 'meld', cards: Array(14).fill('♠1') }, { kind: 'meld' }, layoff('5♠', 0), layoff('5♠', 3), layoff('5♠', '1'), layoff('5♠', 1, -1), layoff('5♠', 1, .5), layoff('5♠', 1, '0'), { kind: 'layoff', card: '♠5', seat: 1 },
    { kind: 'pass' }, { kind: 'next', round: 1 }]) assert.equal((await api.act(letter, id, target)).status, 400, JSON.stringify(target));
  assert.equal((await api.act(letter, id, layoff('5♠', 1, 99))).status, 409);
  assert.equal((await api.act(letter, id, stock, { revision: 0 })).status, 409);
  assert.equal((await api.act('c', id, stock)).status, 404);
  assert.deepEqual(api.stored(id), before);
});

test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Tonk. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(new URL('./fixtures/tonk-match.json', import.meta.url), 'utf8')), random = choices(3);
  match.updated = Date.now();
  const recorded = seen(match, match.turn);
  assert.deepEqual([recorded.turn, recorded.phase, recorded.hand.length, recorded.other, recorded.stock, recorded.melds.map(groups => groups.length)], [1, 'action', 5, 2, 35, [0, 1]]);
  while (match.outcome === null) act(match, match.turn, pick(seen(match, match.turn), random));
  assert.equal(match.finishReason, 'played');
  assert.equal(new Set(all(match)).size, 52);
});
