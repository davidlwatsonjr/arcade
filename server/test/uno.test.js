import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { setup } from './fixtures/match-api.mjs';
import { uno } from '../src/uno/match.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

const uids = ['one', 'two'], draw = { kind: 'draw' }, pass = { kind: 'pass' };
const play = (card, color) => color ? { kind: 'play', card, color } : { kind: 'play', card };
// Every card by name: "red 5", "blue draw2", "wild". A second copy has the next ID.
const all = uno.create(() => 0), cards = [...all.stock, ...all.hands.flat(), ...all.discard].sort((a, b) => a.id - b.id);
const card = (name, copy = 0) => cards.filter(({ color, kind }) => (color ? color + ' ' : '') + kind === name)[copy];
const id = (...args) => card(...args).id;
// The seat to move has `mine`, the other `theirs`. Cards that nobody was given are in the stock, with `next` on top.
function matchAt(seat, mine, theirs, { top = 'red 5', next = [], stock, ...extra } = {}) {
  const match = newMatch('uno', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  const used = new Set(), take = name => { const found = [0, 1, 2, 3].map(copy => card(name, copy)).find(item => item && !used.has(item)); used.add(found); return found; };
  const own = mine.map(take), other = theirs.map(take), discard = [take(top)], coming = next.map(take);
  const rest = cards.filter(item => !used.has(item));
  const state = { hands: seat === 1 ? [own, other] : [other, own], discard: stock === 'empty' ? [...rest, ...discard] : discard,
    stock: stock === 'empty' ? [] : [...rest, ...coming.reverse()], color: discard[0].color, turn: seat - 1, direction: 1, drawnId: null, last: [], ...extra };
  return Object.assign(match, { gameState: JSON.stringify(state), turn: seat });
}
const act = (match, seat, target) => change(match, uids[seat - 1], { type: 'move', revision: match.revision, actionId: randomUUID(), target });
function refused(match, seat, target) {
  const stored = structuredClone(match);
  assert.throws(() => act(match, seat, target), error => error.status === 409, JSON.stringify(target));
  assert.deepEqual(match, stored);
}
const seen = (match, seat) => view(match, uids[seat - 1]).gameView;
const whole = match => { const { hands, stock, discard } = JSON.parse(match.gameState); return [...hands.flat(), ...stock, ...discard].map(item => item.id).sort((a, b) => a - b); };
const every = cards.map(item => item.id);

test('the deck is solo’s 108 cards, dealt by the random source it is given', () => {
  assert.equal(new Set(every).size, 108);
  const values = Array.from({ length: 107 }, (_, i) => i / 107), from = () => { const rest = [...values]; return () => rest.shift(); };
  const first = uno.create(from());
  assert.deepEqual(uno.create(from()), first);
  assert.notDeepEqual(first, all);
  assert.deepEqual([first.hands.map(hand => hand.length), first.stock.length, first.discard.length, first.turn], [[7, 7], 93, 1, 0]);
  assert.match(first.discard[0].kind, /^[0-9]$/);
});

for (const seat of [1, 2]) {
  const other = 3 - seat;
  test(`seat ${seat}: a matching color or number passes the turn`, () => {
    for (const name of ['red 9', 'blue 5']) {
      const match = matchAt(seat, [name, 'green 1'], ['blue 1', 'blue 2']);
      refused(match, other, play(id('blue 1'))); refused(match, seat, play(id('green 1'))); refused(match, seat, play(id('blue 1')));
      refused(match, seat, play(id(name), 'red'));
      act(match, seat, play(id(name)));
      const view = seen(match, other);
      assert.deepEqual([view.turn, view.top, view.color, view.other], [other, card(name), card(name).color, 1]);
      assert.deepEqual(view.last, [{ seat, kind: 'play', card: card(name), color: card(name).color }]);
      assert.deepEqual(match.events.map(event => event.type), ['joined', 'moved']);
    }
  });

  test(`seat ${seat}: Skip and Reverse give another turn`, () => {
    const match = matchAt(seat, ['red skip', 'red reverse', 'red 1', 'green 1'], ['red 2', 'blue 2']);
    act(match, seat, play(id('red skip')));
    refused(match, other, play(id('red 2')));
    act(match, seat, play(id('red reverse')));
    // No notification for the opponent until the turn passes, and then all three cards are told.
    assert.deepEqual(match.events.map(event => event.type), ['joined']);
    act(match, seat, play(id('red 1')));
    assert.deepEqual(seen(match, other).last.map(event => event.card.kind), ['skip', 'reverse', '1']);
    assert.equal(seen(match, other).turn, other);
    act(match, other, play(id('red 2')));
    assert.deepEqual(seen(match, seat).last.map(event => event.seat), [other]);
    assert.equal(seen(match, seat).turn, seat);
  });

  test(`seat ${seat}: draw cards make the opponent draw and miss the turn`, () => {
    for (const [name, color, count] of [['red draw2', undefined, 2], ['wild4', 'green', 4]]) {
      const coming = ['yellow 1', 'yellow 2', 'yellow 3', 'yellow 4'].slice(0, count);
      const match = matchAt(seat, [name, 'blue 1', 'blue 2'], ['red 2'], { next: coming });
      act(match, seat, play(id(name), color));
      const [mine, theirs] = [seen(match, seat), seen(match, other)], ids = coming.map(name => id(name));
      assert.deepEqual([mine.turn, mine.other, mine.color, theirs.hand.length], [seat, 1 + count, color ?? 'red', 1 + count]);
      assert.deepEqual(mine.last, [{ seat, kind: 'play', card: card(name), color: color ?? 'red', drew: count }]);
      assert.deepEqual(theirs.last, [{ ...mine.last[0], cards: ids }]);
      assert.equal(match.events.length, 1);
      // Stacking is not possible: it is not the opponent's turn.
      refused(match, other, play(id('red 2')));
      assert.deepEqual(whole(match), every);
    }
  });

  test(`seat ${seat}: a wild needs a color, and a Wild Draw Four no card of the color in play`, () => {
    const match = matchAt(seat, ['wild', 'wild4', 'red 1', 'blue 5'], ['red 2']);
    refused(match, seat, play(id('wild'))); refused(match, seat, play(id('wild4'), 'blue'));
    act(match, seat, play(id('wild'), 'yellow'));
    assert.deepEqual([seen(match, other).color, seen(match, other).turn], ['yellow', other]);
    // A card of the same number does not forbid it, only one of the same color.
    const legal = matchAt(seat, ['wild4', 'blue 5'], ['red 2']);
    refused(legal, seat, play(id('wild4')));
    act(legal, seat, play(id('wild4'), 'blue'));
    assert.equal(seen(legal, seat).color, 'blue');
  });

  test(`seat ${seat}: pass only after drawing, and only the drawn card can be played then`, () => {
    for (const choice of ['pass', 'play']) {
      const match = matchAt(seat, ['red 1', 'green 1'], ['red 2'], { next: ['red 7'] });
      refused(match, seat, pass);
      act(match, seat, draw);
      const [mine, theirs] = [seen(match, seat), seen(match, other)];
      assert.deepEqual([mine.turn, mine.drawnId, mine.last], [seat, id('red 7'), [{ seat, kind: 'draw', passed: false, drew: 1, cards: [id('red 7')] }]]);
      assert.deepEqual([theirs.turn, theirs.drawnId, theirs.other, theirs.last], [seat, null, 3, [{ seat, kind: 'draw', passed: false, drew: 1 }]]);
      assert.equal(match.events.length, 1);
      refused(match, seat, draw); refused(match, seat, play(id('red 1')));
      act(match, seat, choice === 'pass' ? pass : play(id('red 7')));
      assert.deepEqual(seen(match, other).last.map(event => event.kind), ['draw', choice]);
      assert.deepEqual([seen(match, other).turn, seen(match, seat).drawnId], [other, null]);
    }
  });

  test(`seat ${seat}: a drawn card that cannot be played ends the turn`, () => {
    const match = matchAt(seat, ['green 1'], ['red 2'], { next: ['yellow 7'] });
    act(match, seat, draw);
    assert.deepEqual(seen(match, seat).last, [{ seat, kind: 'draw', passed: true, drew: 1, cards: [id('yellow 7')] }]);
    assert.deepEqual(seen(match, other).last, [{ seat, kind: 'draw', passed: true, drew: 1 }]);
    assert.deepEqual([seen(match, other).turn, match.events.at(-1).type], [other, 'moved']);
    assert.equal(JSON.stringify(view(match, uids[other - 1])).includes('yellow'), false);
  });

  test(`seat ${seat}: an empty stock is made again from the discard pile, except its top card`, () => {
    const match = matchAt(seat, ['green 1'], ['red 2'], { stock: 'empty' });
    act(match, seat, draw);
    assert.deepEqual([seen(match, seat).top, seen(match, seat).stock], [card('red 5'), 108 - 4]);
    assert.deepEqual(whole(match), every);
    // The other player's draw card does the same.
    const hit = matchAt(seat, ['red draw2', 'green 1'], ['red 2'], { stock: 'empty' });
    act(hit, seat, play(id('red draw2')));
    assert.deepEqual([seen(hit, seat).top, seen(hit, seat).other], [card('red draw2'), 3]);
    assert.deepEqual(whole(hit), every);
  });

  test(`seat ${seat}: with no card left to draw the turn passes`, () => {
    const match = matchAt(seat, ['green 1'], cards.filter(item => !['green 1', 'red 5'].includes(item.color + ' ' + item.kind)).map(item => (item.color ? item.color + ' ' : '') + item.kind));
    const state = JSON.parse(match.gameState); state.stock = []; match.gameState = JSON.stringify(state);
    act(match, seat, draw);
    for (const viewer of [1, 2]) assert.deepEqual(seen(match, viewer).last, [{ seat, kind: 'draw', passed: true, drew: 0, ...viewer === seat ? { cards: [] } : {} }]);
    assert.equal(seen(match, other).turn, other);
    act(match, other, play(id('red 1')));
  });

  test(`seat ${seat}: the last card wins at once, also a draw card`, () => {
    for (const [name, color] of [['red 1'], ['red draw2'], ['red skip'], ['red reverse'], ['wild', 'blue'], ['wild4', 'blue']]) {
      const match = matchAt(seat, [name], ['red 2', 'green 3']);
      act(match, seat, play(id(name), color));
      for (const viewer of uids) {
        const { outcome, finishReason, gameView } = view(match, viewer);
        assert.deepEqual([outcome, finishReason, gameView.result], [seat, 'played', seat]);
      }
      assert.deepEqual([seen(match, seat).other, match.events.at(-1).type], [2, 'finished']);
      assert.equal(JSON.stringify(seen(match, seat)).includes('green'), false);
    }
  });
}

test('guests play whole matches through the API without seeing a hidden card', async t => {
  const api = await setup(t), letters = ['a', 'b'];
  await api.subscribe('a'); await api.subscribe('b');
  let steps = 0;
  for (let round = 0; round < 3; round++) {
    const { id } = await api.start('uno');
    let match = api.stored(id);
    while (match.outcome === null) {
      const { turn } = match, letter = letters[turn - 1], { gameView } = await api.ok(letter, '/matches/' + id), sent = api.pushes.length;
      const { hand, top, color, drawnId } = gameView, step = steps++;
      const fits = hand.filter(item => (drawnId === null || drawnId === item.id) && (item.kind === 'wild4' ? !hand.some(held => held.id !== item.id && held.color === color)
        : item.color === null || item.color === color || item.kind === top.kind));
      // Now and then a player draws although a card fits.
      const chosen = step % 7 === 3 && drawnId === null ? undefined : fits[step % fits.length];
      const target = chosen ? play(chosen.id, chosen.color ? undefined : ['red', 'blue', 'green', 'yellow'][step % 4]) : drawnId === null ? draw : pass;
      assert.equal((await api.act(letters[2 - turn], id, target)).status, 409);
      const actionId = randomUUID(), { revision } = match, { status, data } = await api.act(letter, id, target, { actionId, revision });
      assert.equal(status, 200, JSON.stringify(target));
      match = api.stored(id);
      assert.deepEqual((await api.act(letter, id, target, { actionId, revision })).data.gameView, data.gameView);
      assert.deepEqual(api.stored(id), match);
      assert.equal(api.pushes.length, sent + Number(match.outcome !== null || match.turn !== turn));
      const state = JSON.parse(match.gameState);
      assert.deepEqual(whole(match), every);
      for (const [seat, viewer] of letters.entries()) {
        const body = await api.ok(viewer, '/matches/' + id), ids = new Set();
        // Every ID anywhere in the answer is a card of the viewer or one that was played.
        (function walk(value) {
          if (!value || typeof value !== 'object') return;
          for (const [name, item] of Object.entries(value)) {
            if (name === 'drawnId' && item !== null || name === 'id' && Number.isInteger(item)) ids.add(item); else if (name === 'cards') item.forEach(one => ids.add(one)); else walk(item);
          }
        })(body);
        const known = new Set([...state.hands[seat], ...state.discard, ...state.last.flatMap(event => event.card ?? [])].map(item => item.id));
        assert.deepEqual([...ids].filter(one => !known.has(one)), []);
        assert.deepEqual(Object.keys(body.gameView).sort(), ['color', 'drawnId', 'hand', 'last', 'other', 'result', 'stock', 'top', 'turn']);
        assert.equal(/gameState|hands|discard/.test(JSON.stringify(body)), false);
        assert.equal((await api.ok(viewer, '/matches')).find(item => item.id === id).gameView, undefined);
      }
    }
    assert.equal(match.finishReason, 'played');
    const rematch = await api.ok('a', '/matches/' + id, { type: 'rematch' });
    assert.deepEqual([rematch.id, rematch.seat, rematch.canAct, rematch.gameView.hand.length], [rematchId(id), 2, false, 7]);
  }
  assert.ok(steps > 20);
  assert.equal(/yellow|green|hands|"stock/.test(JSON.stringify([api.logs, api.pushes])), false);
});

test('resigning shows no more cards', () => {
  const match = matchAt(1, ['red 1', 'green 1'], ['yellow 2'], { next: ['red 7'] });
  act(match, 1, draw);
  const shown = seen(match, 2);
  change(match, 'two', { type: 'resign', revision: match.revision, actionId: randomUUID() });
  assert.deepEqual(seen(match, 2), shown);
  assert.equal(JSON.stringify(view(match, 'one')).includes('yellow'), false);
  assert.deepEqual([match.outcome, match.finishReason, shown.result], [1, 'resigned', null]);
});

test('malformed actions are refused without a change', async t => {
  const api = await setup(t), { id } = await api.start('uno'), before = api.stored(id);
  for (const target of [null, 5, [], {}, { kind: 'play' }, play(-1), play(108), play(1.5), play('1'), play([1]), play(null), play(1, 'pink'), play(1, ['red']), { kind: 'play', card: 1, color: null },
    { ...play(1), seat: 2 }, { kind: 'draw', card: 1 }, { kind: 'draw', stock: [] }, { kind: 'pass', color: 'red' }, { kind: 'uno' }, { kind: 'next', round: 1 }]) {
    assert.equal((await api.act('a', id, target)).status, 400, JSON.stringify(target));
  }
  assert.equal((await api.act('a', id, draw, { revision: 0 })).status, 409);
  assert.equal((await api.act('c', id, draw)).status, 404);
  assert.deepEqual(api.stored(id), before);
});

test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Uno. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(new URL('./fixtures/uno-match.json', import.meta.url), 'utf8'));
  match.updated = Date.now();
  const view = seen(match, match.turn);
  assert.deepEqual([view.turn, view.last.length, view.hand.length, view.other], [2, 1, 3, 4]);
  for (let step = 0; match.outcome === null; step++) {
    const { hand, drawnId } = seen(match, match.turn);
    const moved = hand.some(item => { try { act(match, match.turn, play(item.id, item.color ? undefined : 'red')); return true; } catch { return false; } });
    if (!moved) act(match, match.turn, drawnId === null ? draw : pass);
    assert.ok(step < 2000);
  }
  assert.equal(match.finishReason, 'played');
  assert.deepEqual(whole(match), every);
});
