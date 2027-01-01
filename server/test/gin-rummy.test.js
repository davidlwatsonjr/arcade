import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { setup } from './fixtures/match-api.mjs';
import { arrange, deck } from '../src/gin-rummy/engine.mjs';
import { ginRummy } from '../src/gin-rummy/match.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

const uids = ['one', 'two'], suits = { s: '♠', h: '♥', d: '♦', c: '♣' };
// '4s 10h' is the 4 of spades and the 10 of hearts.
const id = text => suits[text.at(-1)] + text.slice(0, -1);
const cards = text => text.split(' ').filter(Boolean).map(item => ({ id: id(item), rank: Number(item.slice(0, -1)), suit: suits[item.at(-1)] }));
const ids = list => list.map(card => card.id).sort();
const draw = from => ({ kind: 'draw', from }), discard = card => ({ kind: 'discard', card: id(card) }), knock = card => ({ kind: 'knock', card: id(card) });
const next = round => ({ kind: 'next', round });
const all = ids(deck(() => 0));

/** Three melds and a lone 4: knocks with 4. */
const four = '5s 6s 7s 9h 9d 9c 1h 2h 3h 4d';
/** No melds, and nothing extends `four`. Counts 76. */
const loose = '13s 12h 11d 13c 10s 6d 6c 2c 2d 11h';

/** The seat to move has `mine` and the other `theirs`. Other cards are in the stock, with `coming` on top. */
function matchAt(seat, mine, theirs, { top = '3s', coming = '12c', stock, ...extra } = {}) {
  const match = newMatch('gin-rummy', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  const own = cards(mine), other = cards(theirs), pile = cards(top), nextUp = cards(coming);
  const used = new Set([...own, ...other, ...pile, ...nextUp].map(card => card.id)), rest = deck(() => 0).filter(card => !used.has(card.id));
  const kept = stock === undefined ? rest : rest.slice(0, stock - nextUp.length), under = stock === undefined ? [] : rest.slice(stock - nextUp.length);
  const state = { ...JSON.parse(match.gameState), hands: seat === 1 ? [own, other] : [other, own], stock: [...kept, ...nextUp], discard: [...under, ...pile],
    turn: seat - 1, starter: seat - 1, ...extra };
  return Object.assign(match, { gameState: JSON.stringify(state), turn: seat });
}
const act = (match, seat, target) => change(match, uids[seat - 1], { type: 'move', revision: match.revision, actionId: randomUUID(), target });
function refused(match, seat, target) {
  const stored = structuredClone(match);
  assert.throws(() => act(match, seat, target), error => error.status === 409, JSON.stringify(target));
  assert.deepEqual(match, stored);
}
const seen = (match, seat) => view(match, uids[seat - 1]).gameView;
const whole = match => { const { hands, stock, discard } = JSON.parse(match.gameState); return ids([...hands.flat(), ...stock, ...discard]); };
// Draws the queen of clubs and knocks with it.
function knocked(seat, mine, theirs, extra) {
  const match = matchAt(seat, mine, theirs, extra);
  act(match, seat, draw('stock')); act(match, seat, knock('12c'));
  return match;
}
const scores = (seat, own, other) => seat === 1 ? [own, other] : [other, own];

test('the deal gives ten cards each, and the random source picks who starts', () => {
  const values = n => { let i = 0; return () => i++ ? 0.5 : n; };
  for (const [first, turn] of [[0.49, 1], [0.5, 2]]) {
    const state = ginRummy.create(values(first));
    assert.deepEqual([state.hands.map(hand => hand.length), state.stock.length, state.discard.length, ginRummy.toAct(state)], [[10, 10], 31, 1, [turn]]);
    assert.deepEqual(ids([...state.hands.flat(), ...state.stock, ...state.discard]), all);
  }
});

for (const seat of [1, 2]) {
  const other = 3 - seat;

  test(`seat ${seat}: draws once, then may discard the drawn card`, () => {
    const match = matchAt(seat, four, loose);
    refused(match, other, draw('stock')); refused(match, seat, discard('4d')); refused(match, seat, knock('4d')); refused(match, seat, next(1));
    act(match, seat, draw('stock'));
    assert.deepEqual(match.events.map(event => event.type), ['joined']);
    const [mine, theirs] = [seen(match, seat), seen(match, other)];
    assert.deepEqual([mine.turn, mine.phase, mine.hand.length, mine.drawnId, mine.taken], [seat, 'discard', 11, id('12c'), null]);
    assert.deepEqual([theirs.turn, theirs.phase, theirs.other, theirs.drawnId, theirs.taken], [seat, 'discard', 11, null, null]);
    assert.equal(JSON.stringify(view(match, uids[other - 1])).includes(id('12c')), false);
    refused(match, seat, draw('stock')); refused(match, seat, draw('discard')); refused(match, seat, discard('13s')); refused(match, seat, discard('3s'));
    act(match, seat, discard('12c'));
    for (const viewer of [1, 2]) assert.deepEqual(seen(match, viewer).last, { took: null, gave: cards('12c')[0] });
    assert.deepEqual([seen(match, other).turn, seen(match, other).top, match.events.at(-1).type], [other, cards('12c')[0], 'moved']);
    assert.deepEqual(whole(match), all);
  });

  test(`seat ${seat}: the card just taken is public and cannot be discarded`, () => {
    const match = matchAt(seat, four, loose, { top: '7h' });
    act(match, seat, draw('discard'));
    for (const viewer of [1, 2]) assert.deepEqual(seen(match, viewer).taken, cards('7h')[0]);
    assert.deepEqual([seen(match, seat).drawnId, seen(match, other).drawnId, seen(match, other).top], [id('7h'), null, null]);
    refused(match, seat, discard('7h')); refused(match, seat, knock('7h'));
    act(match, seat, discard('4d'));
    assert.deepEqual([seen(match, other).last, seen(match, other).taken], [{ took: cards('7h')[0], gave: cards('4d')[0] }, null]);
  });

  test(`seat ${seat}: a knock is allowed at 10 and refused at 11`, () => {
    // 10 + 10 + 10 + 10 + 10 + 6 + 6 + 2 + 2 + 10 = 76.
    const match = knocked(seat, '5s 6s 7s 9h 9d 9c 1h 2h 3h 10d', loose);
    assert.deepEqual(seen(match, other).scores, scores(seat, 66, 0));
    const eleven = matchAt(seat, '5s 6s 7s 9h 9d 9c 1h 1d 3h 6d', loose.replace('6d', '4c'));
    act(eleven, seat, draw('stock'));
    refused(eleven, seat, knock('12c'));
    act(eleven, seat, discard('12c'));
  });

  test(`seat ${seat}: a knock shows both hands as they were scored, to both`, () => {
    const match = knocked(seat, four, loose);
    for (const viewer of [1, 2]) {
      const { finished, phase, turn, result } = seen(match, viewer);
      const [mine, theirs] = [finished.hands[seat - 1], finished.hands[other - 1]];
      assert.deepEqual([phase, turn, result, finished.last], ['round-end', 0, null, { took: null, gave: cards('12c')[0] }]);
      assert.deepEqual([finished.round, finished.knocker, finished.winner, finished.gin, finished.undercut, finished.points], [1, seat, seat, false, false, 72]);
      assert.deepEqual([mine.melds.length, mine.points, ids(mine.deadwood), mine.layoffs], [3, 4, [id('4d')], []]);
      assert.deepEqual([theirs.melds, theirs.points, theirs.deadwood.length, theirs.layoffs], [[], 76, 10, []]);
      assert.equal(view(match, uids[viewer - 1]).canAct, true);
    }
    refused(match, seat, draw('stock')); refused(match, other, draw('stock')); refused(match, other, next(2));
  });

  test(`seat ${seat}: gin scores 25 more, and nothing is laid off`, () => {
    // The 8 of spades would extend 5-6-7.
    const match = knocked(seat, '5s 6s 7s 9h 9d 9c 1h 2h 3h 4h', loose.replace('10s', '8s'));
    const { finished } = seen(match, other);
    assert.deepEqual([finished.gin, finished.points, finished.hands[other - 1].layoffs, seen(match, other).scores], [true, 25 + 74, [], scores(seat, 99, 0)]);
  });

  test(`seat ${seat}: equal deadwood and a layoff can both undercut the knock`, () => {
    for (const [theirs, left, laid] of [['10s 11s 12s 13s 6d 6h 6c 1s 1d 2c', 4, []], ['10h 11h 12h 13h 6d 6h 6c 1s 1d 8s', 2, [id('8s')]]]) {
      const match = knocked(seat, four, theirs), { finished } = seen(match, seat);
      assert.deepEqual([finished.undercut, finished.winner, finished.knocker, finished.points], [true, other, seat, 25 + 4 - left]);
      assert.deepEqual([finished.hands[other - 1].points, ids(finished.hands[other - 1].layoffs)], [left, laid]);
      assert.deepEqual(seen(match, seat).scores, scores(seat, 0, 29 - left));
    }
  });

  test(`seat ${seat}: the round is void once two stock cards are left`, () => {
    const match = matchAt(seat, four, loose, { stock: 3, scores: scores(seat, 30, 12) });
    act(match, seat, draw('stock')); act(match, seat, discard('12c'));
    for (const viewer of [1, 2]) {
      const { finished, scores: now } = seen(match, viewer);
      assert.deepEqual([finished.knocker, finished.winner, finished.points, finished.hands.map(hand => hand.points), now], [null, null, 0, scores(seat, 4, 76), scores(seat, 30, 12)]);
    }
    // With one more card, play goes on. A knock on the last turn still counts.
    const more = matchAt(seat, four, loose, { stock: 4 });
    act(more, seat, draw('stock')); act(more, seat, discard('12c'));
    assert.deepEqual([seen(more, seat).phase, seen(more, seat).turn], ['draw', other]);
    assert.equal(seen(knocked(seat, four, loose, { stock: 3 }), seat).finished.winner, seat);
  });

  test(`seat ${seat}: 99 points play on, and 100 win`, () => {
    for (const [had, won] of [[27, false], [28, true]]) {
      const match = knocked(seat, four, loose, { scores: scores(seat, had, 90) });
      assert.deepEqual([match.outcome, match.finishReason, seen(match, other).result, seen(match, other).scores], [won ? seat : null, won ? 'played' : undefined, won ? seat : null, scores(seat, had + 72, 90)]);
      if (won) assert.throws(() => act(match, other, next(1)), error => error.status === 409);
      else act(match, other, next(1));
      assert.equal(seen(match, other).finished.round, 1);
    }
    // An undercut can win the match for the player who did not knock.
    assert.equal(knocked(seat, four, '10s 11s 12s 13s 6d 6h 6c 1s 1d 2c', { scores: scores(seat, 99, 75) }).outcome, other);
  });

  test(`seat ${seat}: may deal the next round, which the other seat starts`, () => {
    const match = knocked(seat, four, loose), ended = seen(match, other).finished;
    act(match, seat, next(1));
    for (const viewer of [1, 2]) {
      const now = seen(match, viewer);
      assert.deepEqual([now.round, now.phase, now.turn, now.hand.length, now.other, now.last, now.drawnId, now.taken], [2, 'draw', other, 10, 10, null, null, null]);
      assert.deepEqual([now.finished, now.scores], [ended, scores(seat, 72, 0)]);
    }
    assert.deepEqual(whole(match), all);
    act(match, other, draw('stock')); act(match, other, { kind: 'discard', card: seen(match, other).hand[0].id });
    // The round before stays visible until this one ends.
    assert.deepEqual(seen(match, seat).finished, ended);
  });
}

test('two requests for the next round deal one round', async t => {
  const api = await setup(t), { id: matchId } = await api.start('gin-rummy'), stored = api.stored(matchId);
  const state = JSON.parse(stored.gameState), ready = { ...state, hands: [[...cards(four)], cards(loose)], turn: 0, phase: 'discard' };
  ready.hands[0].push(...cards('12c'));
  api.db.store('arcadePilotMatches', matchId, { ...stored, gameState: JSON.stringify(ready), turn: 1 });
  assert.equal((await api.act('a', matchId, knock('12c'))).status, 200);
  const { revision } = api.stored(matchId);
  const [first, second] = await Promise.all(['a', 'b'].map(letter => api.act(letter, matchId, next(1), { revision })));
  assert.deepEqual([first.status, second.status], [200, 200]);
  assert.deepEqual([api.stored(matchId).revision, JSON.parse(api.stored(matchId).gameState).round], [revision + 1, 2]);
  assert.deepEqual((await api.act('b', matchId, next(1), { revision })).data.gameView.round, 2);
});

test('guests play whole matches through the API without seeing a hidden card', async t => {
  const api = await setup(t), letters = ['a', 'b'];
  await api.subscribe('a'); await api.subscribe('b');
  const { id: matchId } = await api.start('gin-rummy'), starters = [];
  let stored = api.stored(matchId), steps = 0;
  const isCard = value => value && typeof value === 'object' && typeof value.id === 'string' && 'suit' in value;
  while (stored.outcome === null) {
    const turn = stored.turn || 1 + steps % 2, letter = letters[turn - 1], { gameView: now } = await api.ok(letter, '/matches/' + matchId), sent = api.pushes.length;
    let target;
    if (now.phase === 'round-end') target = next(now.round);
    else if (now.phase === 'draw') {
      if (!now.last) starters.push(now.turn);
      target = draw(now.top && arrange([...now.hand, now.top]).points <= arrange(now.hand).points ? 'discard' : 'stock');
    } else {
      const [best] = now.hand.filter(card => card.id !== now.taken?.id).map(card => ({ card: card.id, left: arrange(now.hand.filter(held => held !== card)).points })).sort((a, b) => a.left - b.left);
      target = { kind: best.left <= 10 ? 'knock' : 'discard', card: best.card };
    }
    if (stored.turn) assert.equal((await api.act(letters[2 - turn], matchId, target)).status, 409);
    const actionId = randomUUID(), { revision } = stored, { status, data } = await api.act(letter, matchId, target, { actionId, revision });
    assert.equal(status, 200, JSON.stringify(target));
    steps++;
    stored = api.stored(matchId);
    assert.deepEqual((await api.act(letter, matchId, target, { actionId, revision })).data.gameView, data.gameView);
    assert.deepEqual(api.stored(matchId), stored);
    assert.equal(api.pushes.length, sent + Number(stored.outcome !== null || stored.turn !== turn));
    const state = JSON.parse(stored.gameState);
    assert.deepEqual(whole(stored), all);
    for (const [seat, viewer] of letters.entries()) {
      const body = await api.ok(viewer, '/matches/' + matchId), { finished, ...rest } = body.gameView, shown = new Set();
      (function walk(value) {
        if (isCard(value)) shown.add(value.id);
        if (value && typeof value === 'object') Object.values(value).forEach(walk);
      })(rest);
      if (rest.drawnId) shown.add(rest.drawnId);
      const known = new Set([...state.hands[seat], ...state.discard, state.last?.took, state.hands[state.turn].find(card => card.id === state.takenId)].filter(Boolean).map(card => card.id));
      assert.deepEqual([...shown].filter(card => !known.has(card)), []);
      assert.deepEqual(Object.keys(body.gameView).sort(), ['drawnId', 'finished', 'hand', 'last', 'other', 'phase', 'result', 'round', 'scores', 'stock', 'taken', 'top', 'turn']);
      // Hands are shown only for a round that has ended.
      assert.equal(finished?.round ?? 0, state.phase === 'round-end' ? state.round : state.round - 1);
      assert.equal(/gameState|starter|takenId|message|"knock"/.test(JSON.stringify(body)), false);
      assert.equal((await api.ok(viewer, '/matches')).find(item => item.id === matchId).gameView, undefined);
    }
  }
  assert.equal(stored.finishReason, 'played');
  assert.ok(Math.max(...JSON.parse(stored.gameState).scores) >= 100 && starters.length > 1);
  assert.ok(starters.every((starter, round) => !round || starter !== starters[round - 1]));
  const rematch = await api.ok('a', '/matches/' + matchId, { type: 'rematch' });
  assert.deepEqual([rematch.id, rematch.seat, rematch.gameView.round, rematch.gameView.scores, rematch.gameView.finished], [rematchId(matchId), 2, 1, [0, 0], null]);
  assert.equal(/[♠♥♦♣]|hands|"stock/.test(JSON.stringify([api.logs, api.pushes])), false);
});

test('resigning shows no more cards', () => {
  const match = matchAt(1, four, loose);
  act(match, 1, draw('stock'));
  const shown = [1, 2].map(seat => seen(match, seat));
  change(match, 'two', { type: 'resign', revision: match.revision, actionId: randomUUID() });
  assert.deepEqual([1, 2].map(seat => seen(match, seat)), shown);
  assert.deepEqual([match.outcome, match.finishReason, shown[0].finished], [1, 'resigned', null]);
});

test('malformed actions are refused without a change', async t => {
  const api = await setup(t), { id: matchId } = await api.start('gin-rummy'), before = api.stored(matchId);
  for (const target of [null, 5, [], {}, { kind: 'draw' }, draw('hand'), draw(['stock']), draw(null), { ...draw('stock'), card: '♠1' }, { kind: 'discard' }, { kind: 'discard', card: 1 }, { kind: 'knock', card: null },
    { kind: 'knock', card: '♠1', melds: [] }, { kind: 'next' }, next(0), next(1.5), next('1'), { ...next(1), deck: [] }, { kind: 'meld', card: '♠1' }]) {
    assert.equal((await api.act('a', matchId, target)).status, 400, JSON.stringify(target));
  }
  for (const card of ['', '__proto__', '♠99', 'x'.repeat(500)]) assert.equal((await api.act('ab'[before.turn - 1], matchId, { kind: 'discard', card })).status, 409);
  assert.equal((await api.act('a', matchId, draw('stock'), { revision: 0 })).status, 409);
  assert.equal((await api.act('c', matchId, draw('stock'))).status, 404);
  assert.deepEqual(api.stored(matchId), before);
});

test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Gin Rummy. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(new URL('./fixtures/gin-rummy-match.json', import.meta.url), 'utf8'));
  match.updated = Date.now();
  const now = seen(match, match.turn);
  assert.deepEqual([now.round, now.phase, now.hand.length, now.finished.round], [2, 'discard', 11, 1]);
  assert.ok(Math.max(...now.scores) > 0);
  act(match, match.turn, { kind: 'discard', card: now.hand.find(card => card.id !== now.taken?.id).id });
  assert.deepEqual([seen(match, match.turn).phase, seen(match, match.turn).finished], ['draw', now.finished]);
  assert.deepEqual(whole(match), all);
});
