import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { setup } from './fixtures/match-api.mjs';
import { goFish } from '../src/go-fish/match.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

const uids = ['one', 'two'], ask = rank => ({ kind: 'ask', rank }), ranks = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const numbers = values => [...values].sort((a, b) => a - b);
// The seat to move holds `mine`, the other `theirs`. `next` are the cards to draw, in order. `books` are laid down
// before: [by the seat to move, by the other].
function matchAt(seat, mine, theirs, next = [], books = [[], []]) {
  const match = newMatch('go-fish', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  const used = {}, cards = list => list.map(rank => ({ rank, suit: used[rank] = (used[rank] ?? -1) + 1 }));
  const order = ([own, other]) => seat === 1 ? [own, other] : [other, own];
  const state = { hands: order([cards(mine), cards(theirs)]), deck: cards(next).reverse(), books: order(books), turn: seat - 1, last: [] };
  return Object.assign(match, { gameState: JSON.stringify(state), turn: seat });
}
const act = (match, seat, target) => change(match, uids[seat - 1], { type: 'move', revision: match.revision, actionId: randomUUID(), target });
function refused(match, seat, target) {
  const stored = structuredClone(match);
  assert.throws(() => act(match, seat, target), error => error.status === 409, JSON.stringify(target));
  assert.deepEqual(match, stored);
}
const seen = (match, seat) => view(match, uids[seat - 1]).gameView;
const types = match => match.events.map(event => event.type);
function whole(match) {
  const { hands, deck, books } = JSON.parse(match.gameState), cards = [...hands.flat(), ...deck];
  assert.equal(new Set(cards.map(card => card.rank + '-' + card.suit)).size, cards.length);
  return numbers([...cards.map(card => card.rank), ...books.flat().flatMap(rank => [rank, rank, rank, rank])]);
}
const all = ranks.flatMap(rank => [rank, rank, rank, rank]);

test('the random source it is given deals seven cards each', () => {
  const from = () => { let i = 0; return () => i++ / 52; };
  const first = goFish.create(from());
  assert.deepEqual(goFish.create(from()), first);
  assert.notDeepEqual(goFish.create(() => 0), first);
  assert.deepEqual([first.hands.flat().length + 4 * first.books.flat().length, first.deck.length, first.turn, first.last], [14, 38, 0, []]);
});

for (const seat of [1, 2]) {
  const other = 3 - seat;
  test(`seat ${seat}: only a rank in the own hand can be asked for, and only in turn`, () => {
    const match = matchAt(seat, [7, 1], [2, 3], [4]);
    refused(match, seat, ask(2)); refused(match, seat, ask(4)); refused(match, other, ask(2));
    assert.deepEqual(seen(match, seat).last, []);
  });

  test(`seat ${seat}: every copy is handed over, and the player asks again`, () => {
    const match = matchAt(seat, [7, 1], [7, 2, 7], [4, 5]);
    act(match, seat, ask(7));
    const [mine, theirs] = [seen(match, seat), seen(match, other)];
    assert.deepEqual([mine.turn, mine.hand, mine.other, theirs.hand, theirs.other, mine.stock], [seat, [1, 7, 7, 7], 1, [2], 4, 2]);
    assert.deepEqual(mine.last, [{ seat, rank: 7, given: 2, again: true, drew: false, made: [], refills: [] }]);
    assert.deepEqual(theirs.last, mine.last);
    refused(match, other, ask(2));
  });

  test(`seat ${seat}: drawing the rank asked for shows the card and continues the turn`, () => {
    const match = matchAt(seat, [7, 1], [2, 3], [7, 5]);
    act(match, seat, ask(7));
    for (const viewer of [1, 2]) assert.deepEqual(seen(match, viewer).last, [{ seat, rank: 7, given: 0, again: true, drew: true, card: 7, made: [], refills: [] }]);
    assert.deepEqual([seen(match, seat).turn, types(match)], [seat, ['joined']]);
  });

  test(`seat ${seat}: another card stays hidden from the opponent and passes the turn`, () => {
    const match = matchAt(seat, [7, 1], [2, 3], [12, 5]);
    act(match, seat, ask(7));
    const event = { seat, rank: 7, given: 0, again: false, drew: true, made: [], refills: [] };
    assert.deepEqual(seen(match, seat).last, [{ ...event, card: 12 }]);
    assert.deepEqual(seen(match, other).last, [event]);
    assert.deepEqual([seen(match, other).turn, seen(match, other).other, types(match)], [other, 3, ['joined', 'moved']]);
    assert.equal(JSON.stringify(view(match, uids[other - 1])).includes('12'), false);
  });

  test(`seat ${seat}: several successful asks send one notification and are all told`, () => {
    const match = matchAt(seat, [7, 1, 9], [7, 1, 2], [9, 12, 5]);
    for (const rank of [7, 1, 9]) { act(match, seat, ask(rank)); assert.deepEqual(types(match), ['joined']); }
    act(match, seat, ask(7));
    assert.deepEqual(types(match), ['joined', 'moved']);
    assert.deepEqual(seen(match, other).last.map(event => [event.rank, event.given, event.again]), [[7, 1, true], [1, 1, true], [9, 0, true], [7, 0, false]]);
    // The opponent's turn starts a new list.
    act(match, other, ask(2));
    assert.deepEqual(seen(match, seat).last.map(event => event.seat), [other]);
  });

  test(`seat ${seat}: a book is laid down for both to see, also from a draw of another rank`, () => {
    const given = matchAt(seat, [7, 7, 1], [7, 7, 2], [4]);
    act(given, seat, ask(7));
    for (const viewer of [1, 2]) {
      assert.deepEqual(seen(given, viewer).books[seat - 1], [7]);
      assert.deepEqual(seen(given, viewer).last[0].made, [{ seat, rank: 7 }]);
    }
    assert.deepEqual(seen(given, seat).hand, [1]);
    const drawn = matchAt(seat, [7, 11, 11, 11], [2, 3], [11, 4]);
    act(drawn, seat, ask(7));
    assert.deepEqual([seen(drawn, other).books[seat - 1], seen(drawn, other).turn, seen(drawn, seat).hand], [[11], other, [7]]);
  });

  test(`seat ${seat}: an empty hand draws one card, which only its player sees`, () => {
    const own = matchAt(seat, [7, 7], [7, 7, 2], [12, 4]);
    act(own, seat, ask(7));
    assert.deepEqual([seen(own, seat).hand, seen(own, seat).turn, seen(own, other).other], [[12], seat, 1]);
    assert.deepEqual([seen(own, seat).last[0].refills, seen(own, other).last[0].refills], [[{ seat, card: 12 }], [{ seat }]]);
    assert.equal(JSON.stringify(seen(own, other)).includes('12'), false);
    const theirs = matchAt(seat, [7, 1], [7, 7], [12, 4]);
    act(theirs, seat, ask(7));
    assert.deepEqual([seen(theirs, other).hand, seen(theirs, seat).other, seen(theirs, seat).stock], [[12], 1, 1]);
    assert.deepEqual([seen(theirs, other).last[0].refills, seen(theirs, seat).last[0].refills], [[{ seat: other, card: 12 }], [{ seat: other }]]);
    assert.equal(JSON.stringify(seen(theirs, seat)).includes('12'), false);
  });

  test(`seat ${seat}: with an empty stock the turn passes without a draw, and hands stay empty`, () => {
    const match = matchAt(seat, [7, 7, 1, 2], [1, 1, 1, 2, 2, 2], []);
    act(match, seat, ask(7));
    for (const viewer of [1, 2]) assert.deepEqual(seen(match, viewer).last, [{ seat, rank: 7, given: 0, again: false, drew: false, made: [], refills: [] }]);
    assert.deepEqual([seen(match, other).turn, seen(match, other).stock], [other, 0]);
  });

  test(`seat ${seat}: the 13th book ends the match, whoever asked`, () => {
    for (const winner of [seat, other]) {
      const most = ranks.slice(0, 7), rest = ranks.slice(7, 12), match = matchAt(seat, [13, 13], [13, 13], [], winner === seat ? [most, rest] : [rest, most]);
      act(match, seat, ask(13));
      const score = winner === seat ? [8, 5] : [6, 7];
      for (const [i, viewer] of uids.entries()) {
        const { outcome, finishReason, canAct, gameView } = view(match, viewer);
        assert.deepEqual([outcome, finishReason, canAct, gameView.result], [winner, 'played', false, winner]);
        assert.deepEqual([gameView.books[seat - 1].length, gameView.books[other - 1].length, gameView.hand], [...score, []], String(i));
      }
      assert.equal(types(match).at(-1), 'finished');
      refused(match, seat, ask(13));
    }
  });
}

test('guests play whole matches through the API without seeing a hidden card', async t => {
  const api = await setup(t), letters = ['a', 'b'];
  await api.subscribe('a'); await api.subscribe('b');
  let steps = 0;
  for (let round = 0; round < 3; round++) {
    const { id } = await api.start('go-fish');
    let match = api.stored(id);
    assert.equal(match.turn, 1);
    while (match.outcome === null) {
      const { turn } = match, letter = letters[turn - 1], { hand } = (await api.ok(letter, '/matches/' + id)).gameView, sent = api.pushes.length;
      const target = ask(hand[steps++ % hand.length]);
      assert.equal((await api.act(letters[2 - turn], id, target)).status, 409);
      const actionId = randomUUID(), { revision } = match, { status, data } = await api.act(letter, id, target, { actionId, revision });
      assert.equal(status, 200, JSON.stringify(target));
      match = api.stored(id);
      // A repeated request draws no second card.
      assert.deepEqual((await api.act(letter, id, target, { actionId, revision })).data.gameView, data.gameView);
      assert.deepEqual(api.stored(id), match);
      assert.equal(api.pushes.length, sent + Number(match.outcome !== null || match.turn !== turn));
      const state = JSON.parse(match.gameState);
      assert.deepEqual(whole(match), all);
      for (const [seat, viewer] of letters.entries()) {
        const body = await api.ok(viewer, '/matches/' + id), shown = body.gameView;
        // Nothing but these fields, and a card only where this seat may know it.
        assert.deepEqual(Object.keys(shown).sort(), ['books', 'hand', 'last', 'other', 'result', 'stock', 'turn']);
        assert.deepEqual([shown.hand, shown.other, shown.stock, shown.books], [numbers(state.hands[seat].map(card => card.rank)), state.hands[1 - seat].length, state.deck.length, state.books]);
        for (const [i, event] of shown.last.entries()) {
          const { drew, again, refills } = state.last[i];
          assert.deepEqual(Object.keys(event).filter(key => key !== 'card').sort(), ['again', 'drew', 'given', 'made', 'rank', 'refills', 'seat']);
          assert.equal(event.card, drew !== null && (event.seat === seat + 1 || again) ? drew : undefined);
          assert.deepEqual(event.refills, refills.map(refill => ({ seat: refill.seat + 1, ...refill.seat === seat ? { card: refill.rank } : {} })));
        }
        assert.equal(/gameState|hands|deck|suit/.test(JSON.stringify(body)), false);
        assert.equal((await api.ok(viewer, '/matches')).find(item => item.id === id).gameView, undefined);
      }
    }
    const { books } = JSON.parse(match.gameState);
    assert.deepEqual([numbers(books.flat()), match.finishReason, match.outcome], [ranks, 'played', books[0].length > books[1].length ? 1 : 2]);
    const rematch = await api.ok('a', '/matches/' + id, { type: 'rematch' });
    assert.deepEqual([rematch.id, rematch.seat, rematch.canAct], [rematchId(id), 2, false]);
  }
  assert.ok(steps > 60);
  assert.equal(/hands|deck|suit|refills/.test(JSON.stringify([api.logs, api.pushes])), false);
});

test('resigning shows no more cards', () => {
  const match = matchAt(1, [7, 1], [2, 3], [12, 5]);
  act(match, 1, ask(7));
  const shown = seen(match, 2);
  change(match, 'two', { type: 'resign', revision: match.revision, actionId: randomUUID() });
  assert.deepEqual(seen(match, 2), shown);
  assert.deepEqual([match.outcome, match.finishReason, shown.result], [1, 'resigned', null]);
});

test('malformed actions are refused without a change', async t => {
  const api = await setup(t), { id } = await api.start('go-fish'), before = api.stored(id);
  for (const target of [null, 7, '7', [], {}, { kind: 'ask' }, { rank: 7 }, ask(0), ask(14), ask(-1), ask(1.5), ask('7'), ask([7]), ask(null), { ...ask(7), seat: 2 },
    { ...ask(7), card: 7 }, { ...ask(7), deck: [] }, { kind: 'draw' }, { kind: 'draw', rank: 7 }]) {
    assert.equal((await api.act('a', id, target)).status, 400, JSON.stringify(target));
  }
  const { hand } = (await api.ok('a', '/matches/' + id)).gameView;
  assert.equal((await api.act('a', id, ask(ranks.find(rank => !hand.includes(rank))))).status, 409);
  assert.equal((await api.act('a', id, ask(hand[0]), { revision: 0 })).status, 409);
  assert.equal((await api.act('c', id, ask(hand[0]))).status, 404);
  assert.deepEqual(api.stored(id), before);
});

test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Go Fish. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(new URL('./fixtures/go-fish-match.json', import.meta.url), 'utf8'));
  match.updated = Date.now();
  const shown = seen(match, match.turn);
  assert.deepEqual([shown.turn, shown.last.length > 1, shown.books.flat().length > 0, shown.stock > 0], [match.turn, true, true, true]);
  for (let step = 0; match.outcome === null; step++) {
    const { hand } = seen(match, match.turn);
    act(match, match.turn, ask(hand[step % hand.length]));
    assert.ok(step < 2000);
  }
  assert.equal(match.finishReason, 'played');
  assert.deepEqual(whole(match), all);
});
