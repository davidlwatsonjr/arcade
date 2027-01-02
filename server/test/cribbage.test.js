import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { setup } from './fixtures/match-api.mjs';
import { deck, pip } from '../src/cribbage/engine.mjs';
import { cribbage } from '../src/cribbage/match.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

const uids = ['one', 'two'];
// '5H 11C' is the 5 of hearts and the Jack of clubs.
const id = text => text.at(-1) + text.slice(0, -1);
const cards = text => text.split(' ').filter(Boolean).map(item => ({ id: id(item), rank: Number(item.slice(0, -1)), suit: item.at(-1) }));
const ids = list => list.map(card => card.id).sort();
const discard = text => ({ kind: 'discard', cards: cards(text).map(card => card.id) }), peg = card => ({ kind: 'peg', card: id(card) }), go = { kind: 'go' };
const next = round => ({ kind: 'next', round });
const all = ids(deck(() => 0));
const scores = (seat, own, other) => seat === 1 ? [own, other] : [other, own];

const act = (match, seat, target) => change(match, uids[seat - 1], { type: 'move', revision: match.revision, actionId: randomUUID(), target });
const play = (match, ...moves) => { for (const [seat, target] of moves) act(match, seat, target); return match; };
function refused(match, seat, target) {
  const stored = structuredClone(match);
  assert.throws(() => act(match, seat, target), error => error.status === 409, JSON.stringify(target));
  assert.deepEqual(match, stored);
}
const seen = (match, seat) => view(match, uids[seat - 1]).gameView;
const items = list => list.map(({ kind, points, side }) => `${side + 1} ${kind} ${points}`);

function started() {
  const match = newMatch('cribbage', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  return match;
}
const put = (match, state, turn) => Object.assign(match, { gameState: JSON.stringify({ ...JSON.parse(match.gameState), ...state }), turn });

/** With the queen as the starter, the non-dealer keeps four cards worth 6, the dealer four worth 2, and the crib is worth 4. */
const otherKeeps = '5S 5H 2D 1C', dealerKeeps = '9S 9H 3C 13C', otherSends = '7S 3D', dealerSends = '7H 12C';
/** A hand before the discards. */
function atDeal(dealer, { starter = '12D', ...extra } = {}) {
  const other = 3 - dealer, own = cards(`${dealerKeeps} ${dealerSends}`), theirs = cards(`${otherKeeps} ${otherSends}`), top = cards(starter);
  const used = new Set(ids([...own, ...theirs, ...top]));
  return put(started(), { dealer: dealer - 1, hands: dealer === 1 ? [own, theirs] : [theirs, own], deck: [...deck(() => 0).filter(card => !used.has(card.id)), ...top], ...extra }, 0);
}
/** Pegging, with `mine` for the seat to move. The other seat played the last card of `table`. */
function pegging(seat, mine, theirs, table = '', extra = {}) {
  const sequence = cards(table), both = (own, other) => seat === 1 ? [own, other] : [other, own];
  const match = play(atDeal(3 - seat), [1, discard(seat === 1 ? otherSends : dealerSends)], [2, discard(seat === 2 ? otherSends : dealerSends)]);
  return put(match, { hands: both(cards(mine), cards(theirs)), sequence, count: sequence.reduce((sum, card) => sum + pip(card), 0), last: sequence.length ? 2 - seat : null, turn: seat - 1, news: { seat: null, steps: [] }, ...extra }, seat);
}

test('the deal gives six cards each, and the random source picks the dealer', () => {
  for (const [value, dealer] of [[0.49, 0], [0.5, 1]]) {
    let calls = 0;
    const state = cribbage.create(() => calls++ ? 0.5 : value);
    assert.deepEqual([state.dealer, state.hands.map(hand => hand.length), state.deck.length, cribbage.toAct(state)], [dealer, [6, 6], 40, [1, 2]]);
    assert.deepEqual(ids([...state.hands.flat(), ...state.deck]), all);
  }
});

for (const dealer of [1, 2]) {
  const other = 3 - dealer;

  test(`seat ${dealer} deals: both discard in either order, and neither sees the other's cards`, () => {
    for (const first of [dealer, other]) {
      const match = atDeal(dealer), second = 3 - first, text = { [dealer]: dealerSends, [other]: otherSends };
      refused(match, first, peg('5S')); refused(match, first, go); refused(match, first, discard('11D 11H')); refused(match, first, { kind: 'discard', cards: ['S5', 'S5'] });
      act(match, first, discard(text[first]));
      refused(match, first, discard(first === dealer ? '9S 9H' : '5S 5H'));
      const [mine, theirs] = [seen(match, first), seen(match, second)];
      assert.deepEqual([mine.phase, mine.turn, mine.hand.length, mine.other, ids(mine.given)], ['discard', 0, 4, 6, ids(cards(text[first]))]);
      assert.deepEqual([theirs.hand.length, theirs.other, theirs.given, theirs.starter, theirs.news], [6, 4, [], null, []]);
      for (const card of cards(text[first])) assert.equal(JSON.stringify(view(match, uids[second - 1])).includes(card.id), false);
      assert.deepEqual([view(match, uids[first - 1]).canAct, view(match, uids[second - 1]).canAct], [false, true]);
      act(match, second, discard(text[second]));
      for (const viewer of [1, 2]) {
        const now = seen(match, viewer);
        assert.deepEqual([now.phase, now.turn, now.dealer, now.starter, now.news], ['peg', other, dealer, cards('12D')[0], [{ kind: 'starter', card: cards('12D')[0] }]]);
        assert.deepEqual([ids(now.given), ids(now.kept), now.hand.length, now.other], [ids(cards(text[viewer])), ids(cards(viewer === dealer ? dealerKeeps : otherKeeps)), 4, 4]);
      }
    }
  });

  test(`seat ${dealer} deals: his heels give the dealer two, and can win the match`, () => {
    const match = play(atDeal(dealer, { starter: '11D' }), [other, discard(otherSends)], [dealer, discard(dealerSends)]);
    assert.deepEqual([seen(match, other).scores, items(seen(match, other).events), seen(match, other).turn], [scores(dealer, 2, 0), [`${dealer} heels 2`], other]);
    const won = play(atDeal(dealer, { starter: '11D', scores: scores(dealer, 119, 120) }), [dealer, discard(dealerSends)], [other, discard(otherSends)]);
    assert.deepEqual([won.outcome, won.finishReason, seen(won, other).scores, seen(won, other).finished.hands], [dealer, 'played', scores(dealer, 121, 120), []]);
    // A hand that was never counted stays hidden, and so does the crib.
    for (const card of cards(`${dealerKeeps} ${dealerSends}`)) assert.equal(JSON.stringify(view(won, uids[other - 1])).includes(`"${card.id}"`), false, card.id);
  });

  test(`seat ${dealer} deals: a whole hand is scored in order, and both see every hand`, () => {
    const match = play(atDeal(dealer), [other, discard(otherSends)], [dealer, discard(dealerSends)]);
    refused(match, dealer, peg('9S')); refused(match, other, peg('9S')); refused(match, other, go); refused(match, other, next(1));
    // 5, 14, 19, 28, 30: the dealer has no card under 31 and must say Go.
    play(match, [other, peg('5S')], [dealer, peg('9S')], [other, peg('5H')], [dealer, peg('9H')], [other, peg('2D')]);
    refused(match, dealer, peg('13C'));
    assert.deepEqual([seen(match, dealer).count, seen(match, dealer).turn], [30, dealer]);
    play(match, [dealer, go], [other, peg('1C')]);
    // 31 exactly: two points, and the dealer leads alone.
    assert.deepEqual([seen(match, other).count, seen(match, other).turn, seen(match, other).shown.length, items(seen(match, other).events)], [0, dealer, 6, [`${other} thirty-one 2`]]);
    play(match, [dealer, peg('3C')]);
    assert.deepEqual([match.turn, seen(match, other).count], [dealer, 3]);
    const sentBefore = match.events.length;
    play(match, [dealer, peg('13C')]);
    assert.equal(match.events.length, sentBefore + 1);
    for (const viewer of [1, 2]) {
      const { phase, turn, finished, result, scores: now, news } = seen(match, viewer);
      assert.deepEqual([phase, turn, result, now], ['round-end', 0, null, scores(dealer, 1 + 2 + 4, 2 + 6)]);
      assert.deepEqual(finished.hands.map(({ side, cards: shown, items: list }) => [side + 1, ids(shown), list.reduce((sum, item) => sum + item.points, 0)]),
        [[other, ids(cards(otherKeeps)), 6], [dealer, ids(cards(dealerKeeps)), 2], [dealer, ids(cards(`${otherSends} ${dealerSends}`)), 4]]);
      assert.deepEqual(items(finished.events), [`${other} thirty-one 2`, `${dealer} last 1`]);
      // The dealer played the last two cards, and a player who was away can still read about both.
      assert.deepEqual([finished.dealer, finished.news.map(step => step.kind), finished.news], [dealer, ['played', 'played', 'scored', 'counted'], news]);
      assert.deepEqual(news.at(-1), { kind: 'counted', points: [6, 2, 4] });
      assert.equal(view(match, uids[viewer - 1]).canAct, true);
    }
    refused(match, dealer, next(2)); refused(match, dealer, go);
    const ended = seen(match, dealer).finished;
    act(match, dealer, next(1));
    // The dealer alternates. The last hand stays visible until this one is scored.
    for (const viewer of [1, 2]) {
      const now = seen(match, viewer);
      assert.deepEqual([now.round, now.phase, now.dealer, now.hand.length, now.given, now.events, now.news, now.starter], [2, 'discard', other, 6, [], [], [], null]);
      assert.deepEqual([now.finished, now.scores], [ended, scores(dealer, 7, 8)]);
    }
    for (const viewer of [1, 2]) act(match, viewer, { kind: 'discard', cards: seen(match, viewer).hand.slice(0, 2).map(card => card.id) });
    assert.deepEqual(seen(match, other).finished, ended);
  });
}

for (const seat of [1, 2]) {
  const other = 3 - seat;

  test(`seat ${seat}: pegging scores each combination`, () => {
    for (const [table, card, expected] of [['8C', '7H', ['fifteen 2']], ['7C', '7H', ['alike 2']], ['2C 2D', '2H', ['alike 6']], ['2C 2D 2S', '2H', ['alike 12']],
      ['4C 6D 3S', '5H', ['run 4']], ['4C 6D', '5H', ['fifteen 2', 'run 3']], ['4C 6D 4S', '9H', []]]) {
      const match = pegging(seat, `${card} 1S`, '1H 1D', table);
      act(match, seat, peg(card));
      const points = expected.reduce((sum, text) => sum + Number(text.split(' ')[1]), 0);
      for (const viewer of [1, 2]) assert.deepEqual([items(seen(match, viewer).events), seen(match, viewer).scores], [expected.map(text => `${seat} ${text}`), scores(seat, points, 0)], card);
    }
  });

  test(`seat ${seat}: 31 gives two without a Go, and the other seat leads`, () => {
    const match = pegging(seat, '9H 9S', '1H 1D', '10C 2D 10S');
    act(match, seat, peg('9H'));
    assert.deepEqual([match.turn, seen(match, other).scores, seen(match, other).count, seen(match, other).sequence, seen(match, other).shown.length], [other, scores(seat, 2, 0), 0, [], 4]);
  });

  test(`seat ${seat}: Go is refused while a card fits, and gives the last player a point`, () => {
    const match = pegging(seat, '9H 8S', '10H 7D', '10C 10D 10S');
    refused(match, seat, peg('9H')); refused(match, other, go);
    act(match, seat, go);
    // The seat that did not play the last card leads.
    assert.deepEqual([match.turn, seen(match, seat).scores, seen(match, seat).news.map(step => step.kind)], [seat, scores(seat, 0, 1), ['go', 'scored', 'new-count']]);
    refused(match, seat, go);
  });

  test(`seat ${seat}: after a Go the other plays on alone, and news keeps both cards`, () => {
    const match = pegging(seat, '10H 9S', '1H 2S 10S', '9C 8D 10D'), { length } = match.events;
    play(match, [seat, go], [other, peg('1H')]);
    // Nobody else can act after the first card, so it is no event.
    assert.deepEqual([match.turn, match.events.length], [other, length + 1]);
    act(match, other, peg('2S'));
    assert.deepEqual([match.turn, match.events.length, seen(match, seat).scores], [seat, length + 2, scores(seat, 0, 1)]);
    assert.deepEqual(seen(match, seat).news.map(step => step.kind), ['played', 'played', 'scored', 'new-count']);
  });

  test(`seat ${seat}: reaching 121 ends the match at once in every phase`, () => {
    // The seat to move is the non-dealer, whose hand counts 6. The dealer's counts 2 and the crib 4.
    for (const [name, match, target, winner, counted] of [
      ['a pegged card', pegging(seat, '7D 1S', '1H', '8C', { scores: scores(seat, 119, 120) }), peg('7D'), seat, 0],
      ['a Go', pegging(seat, '9H 8S', '10H 7D', '10C 10D 10S', { scores: scores(seat, 120, 120) }), go, other, 0],
      ['the last card', pegging(seat, '4H', '', '10C', { scores: scores(seat, 120, 120) }), peg('4H'), seat, 0],
      ['the first hand', pegging(seat, '4H', '', '10C', { scores: scores(seat, 114, 120) }), peg('4H'), seat, 1],
      ['the dealer hand', pegging(seat, '4H', '', '10C', { scores: scores(seat, 100, 119) }), peg('4H'), other, 2],
      ['the crib', pegging(seat, '4H', '', '10C', { scores: scores(seat, 100, 115) }), peg('4H'), other, 3],
    ]) {
      act(match, seat, target);
      for (const viewer of [1, 2]) {
        const { phase, result, finished, scores: now } = seen(match, viewer);
        assert.deepEqual([match.outcome, match.finishReason, phase, result, finished.hands.length, now[winner - 1]], [winner, 'played', 'match-end', winner, counted, 121], name);
        // The crib is shown only once it was counted.
        const hidden = cards(viewer === seat ? dealerSends : otherSends).every(card => !JSON.stringify(view(match, uids[viewer - 1])).includes(`"${card.id}"`));
        assert.equal(hidden, counted < 3, name);
      }
      assert.throws(() => act(match, seat, next(1)), error => error.status === 409);
    }
    const close = pegging(seat, '4H', '', '10C', { scores: scores(seat, 113, 114) });
    act(close, seat, peg('4H'));
    assert.deepEqual([close.outcome, seen(close, seat).scores], [null, scores(seat, 120, 120)]);
  });
}

test('both discards sent at the same moment are accepted', async t => {
  const api = await setup(t), { id: matchId } = await api.start('cribbage'), { revision } = api.stored(matchId);
  const hands = JSON.parse(api.stored(matchId).gameState).hands, two = seat => ({ kind: 'discard', cards: hands[seat].slice(0, 2).map(card => card.id) });
  const both = await Promise.all(['a', 'b'].map((letter, seat) => api.act(letter, matchId, two(seat), { revision })));
  assert.deepEqual(both.map(({ status }) => status), [200, 200]);
  const state = JSON.parse(api.stored(matchId).gameState);
  assert.deepEqual([state.phase, ids(state.crib), api.stored(matchId).revision], ['peg', ids([...hands[0].slice(0, 2), ...hands[1].slice(0, 2)]), revision + 2]);
});

test('two requests for the next hand deal one hand', async t => {
  const api = await setup(t), { id: matchId } = await api.start('cribbage'), stored = api.stored(matchId), ready = pegging(1, '4H', '', '10C');
  api.db.store('arcadePilotMatches', matchId, { ...stored, gameState: ready.gameState, turn: 1, bothActing: null });
  assert.equal((await api.act('a', matchId, peg('4H'))).status, 200);
  const { revision } = api.stored(matchId);
  const both = await Promise.all(['a', 'b'].map(letter => api.act(letter, matchId, next(1), { revision })));
  assert.deepEqual(both.map(({ status }) => status), [200, 200]);
  assert.deepEqual([api.stored(matchId).revision, JSON.parse(api.stored(matchId).gameState).round], [revision + 1, 2]);
});

test('guests play whole matches through the API without seeing a hidden card', async t => {
  const api = await setup(t), letters = ['a', 'b'];
  await api.subscribe('a'); await api.subscribe('b');
  const { id: matchId } = await api.start('cribbage'), dealers = [];
  let stored = api.stored(matchId), steps = 0;
  const isCard = value => value && typeof value === 'object' && typeof value.id === 'string' && 'suit' in value;
  while (stored.outcome === null) {
    let seat = stored.turn || 1 + steps % 2;
    const before = JSON.parse(stored.gameState);
    if (before.phase === 'discard' && before.hands[seat - 1].length === 4) seat = 3 - seat;
    const letter = letters[seat - 1], { gameView: now } = await api.ok(letter, '/matches/' + matchId), sentBefore = api.pushes.length;
    const card = now.hand.find(held => pip(held) + now.count <= 31);
    if (now.phase === 'discard' && now.other === 6) dealers.push(now.dealer);
    const target = now.phase === 'round-end' ? next(now.round) : now.phase === 'discard' ? { kind: 'discard', cards: now.hand.slice(0, 2).map(held => held.id) } : card ? { kind: 'peg', card: card.id } : go;
    if (stored.turn) assert.equal((await api.act(letters[2 - seat], matchId, target)).status, 409);
    const actionId = randomUUID(), { revision } = stored, { status, data } = await api.act(letter, matchId, target, { actionId, revision });
    assert.equal(status, 200, JSON.stringify(target));
    steps++;
    stored = api.stored(matchId);
    assert.deepEqual((await api.act(letter, matchId, target, { actionId, revision })).data.gameView, data.gameView);
    assert.deepEqual(api.stored(matchId), stored);
    assert.ok(api.pushes.length - sentBefore <= 1);
    const state = JSON.parse(stored.gameState);
    for (const [at, viewer] of letters.entries()) {
      const body = await api.ok(viewer, '/matches/' + matchId), { finished, ...rest } = body.gameView, shown = new Set();
      (function walk(value) {
        if (isCard(value)) shown.add(value.id);
        if (value && typeof value === 'object') Object.values(value).forEach(walk);
      })(rest);
      const known = new Set([...state.hands[at], ...state.original[at], ...state.given[at], ...state.played, state.starter].filter(Boolean).map(held => held.id));
      assert.deepEqual([...shown].filter(held => !known.has(held)), []);
      assert.deepEqual(Object.keys(body.gameView).sort(), ['count', 'dealer', 'events', 'finished', 'given', 'hand', 'kept', 'news', 'other', 'phase', 'result', 'round', 'scores', 'sequence', 'shown', 'starter', 'turn']);
      // Hands and the crib are shown only for a hand that has ended.
      assert.equal(finished?.round ?? 0, state.phase.endsWith('end') ? state.round : state.round - 1);
      assert.equal(/gameState|"deck|"crib"|original|"hands":\[\[/.test(JSON.stringify(body)), false);
      assert.equal((await api.ok(viewer, '/matches')).find(item => item.id === matchId).gameView, undefined);
    }
  }
  assert.equal(stored.finishReason, 'played');
  assert.ok(Math.max(...JSON.parse(stored.gameState).scores) >= 121 && dealers.length > 2);
  assert.ok(dealers.every((dealer, round) => !round || dealer !== dealers[round - 1]));
  const rematch = await api.ok('a', '/matches/' + matchId, { type: 'rematch' });
  assert.deepEqual([rematch.id, rematch.seat, rematch.gameView.round, rematch.gameView.scores, rematch.gameView.finished], [rematchId(matchId), 2, 1, [0, 0], null]);
  assert.equal(/"[SHDC]\d+"|hands|"deck/.test(JSON.stringify([api.logs, api.pushes])), false);
});

test('resigning shows no more cards', () => {
  for (const match of [play(atDeal(1), [1, discard(dealerSends)]), pegging(1, '9H 8S', '10H 7D', '8C')]) {
    const shown = [1, 2].map(seat => seen(match, seat));
    change(match, 'two', { type: 'resign', revision: match.revision, actionId: randomUUID() });
    assert.deepEqual([1, 2].map(seat => seen(match, seat)), shown);
    assert.deepEqual([match.outcome, match.finishReason, shown[0].finished], [1, 'resigned', null]);
  }
});

test('malformed actions are refused without a change', async t => {
  const api = await setup(t), { id: matchId } = await api.start('cribbage'), before = api.stored(matchId);
  for (const target of [null, 5, [], {}, { kind: 'discard' }, { kind: 'discard', cards: 'S1' }, { kind: 'discard', cards: ['S1'] }, { kind: 'discard', cards: ['S1', 2] }, { kind: 'discard', cards: ['S1', 'S2', 'S3'] },
    { kind: 'discard', cards: ['S1', 'S2'], starter: 'S3' }, { kind: 'peg' }, { kind: 'peg', card: 1 }, { kind: 'peg', card: 'S1', count: 5 }, { kind: 'go', points: 1 }, { kind: 'next' }, next(0), next(1.5), next('1'), { ...next(1), deck: [] }]) {
    assert.equal((await api.act('a', matchId, target)).status, 400, JSON.stringify(target));
  }
  for (const card of ['', '__proto__', 'S99', 'x'.repeat(500)]) assert.equal((await api.act('a', matchId, { kind: 'discard', cards: [card, 'S1'] })).status, 409);
  assert.equal((await api.act('c', matchId, go)).status, 404);
  assert.deepEqual(api.stored(matchId), before);
});

test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Cribbage. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(new URL('./fixtures/cribbage-match.json', import.meta.url), 'utf8'));
  match.updated = Date.now();
  const now = seen(match, match.turn);
  assert.deepEqual([now.round, now.phase, now.finished.round, now.finished.hands.length], [2, 'peg', 1, 3]);
  assert.ok(Math.max(...now.scores) > 0 && now.sequence.length);
  const card = now.hand.find(held => pip(held) + now.count <= 31), seat = match.turn;
  act(match, seat, { kind: 'peg', card: card.id });
  assert.deepEqual([seen(match, seat).hand.length, seen(match, seat).finished], [now.hand.length - 1, now.finished]);
});
