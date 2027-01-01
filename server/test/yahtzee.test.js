import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { categories } from '../src/yahtzee/engine.mjs';
import { yahtzee } from '../src/yahtzee/match.mjs';
import { setup } from './fixtures/match-api.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

const none = [false, false, false, false, false], rollAll = { kind: 'roll', held: none };
const upper = categories.slice(0, 6), lower = categories.slice(6);
// A random source that rolls these dice.
const rolls = (...dice) => () => (dice.shift() - 1) / 6;

// Scoring written separately from the rules, straight from the printed score card.
function points(category, dice) {
  const text = [...dice].sort().join(''), sum = dice.reduce((a, b) => a + b, 0);
  const face = ['Ones', 'Twos', 'Threes', 'Fours', 'Fives', 'Sixes'].indexOf(category) + 1;
  if (face) return dice.filter(die => die === face).length * face;
  const distinct = [...new Set(text)].join('');
  return {
    'Three of a kind': /(.)\1\1/.test(text) ? sum : 0,
    'Four of a kind': /(.)\1{3}/.test(text) ? sum : 0,
    'Full house': /^(.)\1(.)\2\2$|^(.)\3\3(.)\4$/.test(text) && text[0] !== text[4] ? 25 : 0,
    'Small straight': /1234|2345|3456/.test(distinct) ? 30 : 0,
    'Large straight': /12345|23456/.test(text) ? 40 : 0,
    Yahtzee: /^(.)\1{4}$/.test(text) ? 50 : 0,
    Chance: sum,
  }[category];
}
const totalOf = scored => {
  const sum = list => list.reduce((a, b) => a + b, 0), top = sum(upper.map(category => scored[category]));
  return top + sum(lower.map(category => scored[category])) + (top > 62 ? 35 : 0);
};

// A match in the real rules, with both seats filled and this state.
function matchAt(extra = {}) {
  const match = newMatch('yahtzee', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  const state = { ...JSON.parse(match.gameState), ...extra };
  return Object.assign(match, { gameState: JSON.stringify(state), turn: state.turn });
}
const uids = ['one', 'two'];
const act = (match, seat, target) => change(match, uids[seat - 1], { type: 'move', revision: match.revision, actionId: randomUUID(), target });
function refused(match, seat, target, status = 409) {
  const stored = structuredClone(match);
  assert.throws(() => act(match, seat, target), error => error.status === status, JSON.stringify(target));
  assert.deepEqual(match, stored);
}
const seen = (match, seat = 1) => view(match, uids[seat - 1]);
// Every category but one, each scored as zero.
const allBut = (open, extra = {}) => ({ scores: { ...Object.fromEntries(categories.filter(c => c !== open).map(c => [c, 0])), ...extra } });

for (const seat of [1, 2]) {
  test(`seat ${seat}: rolls at most three times, and holds only after a roll`, () => {
    const match = matchAt({ turn: seat });
    refused(match, seat, { kind: 'roll', held: [true, false, false, false, false] });
    refused(match, seat, { kind: 'score', category: 'Chance' });
    act(match, seat, rollAll);
    const first = seen(match).gameView;
    assert.equal(first.rolls, 1);
    assert.ok(first.dice.every(die => Number.isInteger(die) && die >= 1 && die <= 6));
    const held = [true, false, true, false, true];
    act(match, seat, { kind: 'roll', held });
    act(match, seat, { kind: 'roll', held });
    const third = seen(match).gameView;
    assert.deepEqual([third.rolls, third.held, third.turn], [3, held, seat]);
    for (const i of [0, 2, 4]) assert.equal(third.dice[i], first.dice[i]);
    refused(match, seat, { kind: 'roll', held });
    refused(match, 3 - seat, { kind: 'score', category: 'Chance' });
    act(match, seat, { kind: 'score', category: 'Chance' });
    const scored = seen(match).gameView, sum = third.dice.reduce((a, b) => a + b);
    assert.deepEqual(scored.cards[seat - 1].scores, { Chance: sum });
    assert.deepEqual(scored.cards[2 - seat].scores, {});
    assert.deepEqual(scored.last, { seat, category: 'Chance', dice: third.dice });
    assert.deepEqual([scored.turn, scored.rolls, scored.dice, scored.held], [3 - seat, 0, [0, 0, 0, 0, 0], none]);
  });

  test(`seat ${seat}: a category is used once, even for zero, and only on its own card`, () => {
    const cards = [{ scores: {} }, { scores: {} }]; cards[seat - 1].scores = { Yahtzee: 0 };
    const match = matchAt({ turn: seat, cards, dice: [6, 6, 6, 6, 6], rolls: 1 });
    refused(match, seat, { kind: 'score', category: 'Yahtzee' });
    act(match, seat, { kind: 'score', category: 'Sixes' });
    act(match, 3 - seat, rollAll);
    act(match, 3 - seat, { kind: 'score', category: 'Yahtzee' });
    assert.deepEqual(Object.keys(seen(match).gameView.cards[2 - seat].scores), ['Yahtzee']);
  });

  test(`seat ${seat}: the higher total wins`, () => {
    const cards = [allBut('Ones'), allBut('Ones')];
    cards[seat - 1] = allBut('Ones', { Chance: 20 }); cards[2 - seat] = allBut('Ones', { Chance: 15 });
    const match = matchAt({ turn: 1, cards, dice: [2, 2, 3, 3, 4], rolls: 1 });
    act(match, 1, { kind: 'score', category: 'Ones' });
    assert.equal(match.outcome, null);
    match.gameState = JSON.stringify({ ...JSON.parse(match.gameState), dice: [2, 2, 3, 3, 4], rolls: 1 });
    act(match, 2, { kind: 'score', category: 'Ones' });
    for (const viewer of [1, 2]) assert.deepEqual([seen(match, viewer).outcome, seen(match, viewer).finishReason, seen(match, viewer).gameView.result], [seat, 'played', seat]);
  });
}

test('equal totals draw, and the upper bonus counts', () => {
  // 63 in the upper section and its 35 points against 98 from the lower section.
  const first = { scores: { Ones: 3, Twos: 6, Threes: 9, Fours: 12, Fives: 15, Sixes: 18, ...Object.fromEntries(lower.map(c => [c, 0])) } };
  const second = allBut('Chance', { 'Large straight': 40, 'Small straight': 30 });
  for (const [dice, outcome] of [[[6, 6, 6, 5, 5], 'draw'], [[6, 6, 6, 5, 4], 1], [[6, 6, 6, 6, 5], 2]]) {
    const match = matchAt({ turn: 2, cards: [first, second], dice, rolls: 3 });
    act(match, 2, { kind: 'score', category: 'Chance' });
    assert.equal(match.outcome, outcome);
    assert.equal(seen(match, 1).gameView.result, outcome);
  }
});

test('the server decides every die from the random source it is given', () => {
  const state = yahtzee.create(), rolled = yahtzee.play(state, 1, rollAll, rolls(1, 2, 3, 4, 6));
  assert.deepEqual(rolled.dice, [1, 2, 3, 4, 6]);
  const again = yahtzee.play(rolled, 1, { kind: 'roll', held: [true, true, true, true, false] }, rolls(5));
  assert.deepEqual(again.dice, [1, 2, 3, 4, 5]);
  assert.deepEqual(rolled.dice, [1, 2, 3, 4, 6]);
});

test('scores match an independent calculation for every roll and category', () => {
  const state = yahtzee.create();
  for (let n = 0; n < 6 ** 5; n++) {
    const dice = Array.from({ length: 5 }, (_, i) => Math.floor(n / 6 ** i) % 6 + 1);
    for (const category of categories) {
      const { cards } = yahtzee.play({ ...state, dice, rolls: 1 }, 1, { kind: 'score', category });
      if (cards[0].scores[category] !== points(category, dice)) assert.fail(`${category} with ${dice}`);
    }
  }
});

test('guests play all 26 turns through the API, and a rematch swaps seats', async t => {
  const api = await setup(t), { id } = await api.start('yahtzee');
  await api.subscribe('a'); await api.subscribe('b');
  const cards = [{}, {}], letters = ['a', 'b'];
  for (let turn = 0; turn < 26; turn++) {
    const seat = turn % 2 + 1, letter = letters[seat - 1], other = letters[2 - seat], started = api.stored(id).revision, sent = api.pushes.length;
    assert.equal((await api.act(other, id, rollAll)).status, 409);
    let dice;
    for (let roll = 0; roll < 1 + turn % 3; roll++) {
      const held = roll ? [true, false, roll === 2, false, false] : none, target = { kind: 'roll', held };
      const actionId = randomUUID(), { revision } = api.stored(id);
      const first = await api.act(letter, id, target, { actionId, revision });
      assert.equal(first.status, 200);
      // Repeating a request never rolls again.
      const repeated = await api.act(letter, id, target, { actionId, revision });
      assert.equal(repeated.status, 200);
      for (const field of ['dice', 'rolls', 'held']) {
        assert.deepEqual(repeated.data.gameView[field], first.data.gameView[field]);
        // A refresh, and the opponent, see the roll that was accepted.
        for (const viewer of letters) assert.deepEqual((await api.ok(viewer, '/matches/' + id)).gameView[field], first.data.gameView[field]);
      }
      if (dice) held.forEach((keep, i) => { if (keep) assert.equal(first.data.gameView.dice[i], dice[i]); });
      ({ dice } = first.data.gameView);
      assert.deepEqual([first.data.gameView.rolls, first.data.canAct], [roll + 1, true]);
    }
    const category = categories[(Math.floor(turn / 2) * 5 + seat) % 13];
    assert.equal(api.pushes.length, sent);
    assert.equal((await api.act(letter, id, { kind: 'score', category })).status, 200);
    cards[seat - 1][category] = points(category, dice);
    const match = api.stored(id);
    // One notification for the whole turn, and none for its rolls.
    assert.deepEqual(match.events.filter(event => event.revision > started).map(event => event.type), [turn < 25 ? 'moved' : 'finished']);
    assert.equal(api.pushes.length, sent + 1);
  }
  const [one, two] = await Promise.all(letters.map(letter => api.ok(letter, '/matches/' + id))), [first, second] = cards.map(totalOf);
  assert.deepEqual(one.gameView, two.gameView);
  assert.deepEqual(one.gameView.cards.map(card => card.scores), cards);
  assert.deepEqual([one.outcome, one.finishReason], [first === second ? 'draw' : first > second ? 1 : 2, 'played']);
  assert.equal((await api.act('a', id, rollAll)).status, 409);
  assert.equal((await api.ok('a', '/matches')).find(item => item.id === id).gameView, undefined);
  const rematch = await api.ok('a', '/matches/' + id, { type: 'rematch' });
  assert.deepEqual([rematch.id, rematch.seat, rematch.canAct, rematch.gameView.cards], [rematchId(id), 2, false, [{ scores: {} }, { scores: {} }]]);
});

test('malformed actions and dice sent by a client are refused without a change', async t => {
  const api = await setup(t), { id } = await api.start('yahtzee');
  await api.act('a', id, rollAll);
  const before = api.stored(id);
  for (const target of [null, 5, [], {}, { kind: 'roll' }, { kind: 'roll', held: [] }, { kind: 'roll', held: [...none, false] }, { kind: 'roll', held: 'fffff' },
    { kind: 'roll', held: [0, 0, 0, 0, 0] }, { kind: 'roll', held: [null, false, false, false, false] }, { kind: 'roll', held: { length: 5 } },
    { kind: 'roll', held: none, dice: [6, 6, 6, 6, 6] }, { kind: 'score' }, { kind: 'score', category: 'Bonus' }, { kind: 'score', category: '__proto__' },
    { kind: 'score', category: ['Chance'] }, { kind: 'score', category: 12 }, { kind: 'score', category: 'Chance', dice: [6, 6, 6, 6, 6] },
    { kind: 'score', category: 'Chance', points: 30 }, { kind: 'next', round: 1 }]) assert.equal((await api.act('a', id, target)).status, 400, JSON.stringify(target));
  assert.equal((await api.act('a', id, rollAll, { revision: before.revision - 1 })).status, 409);
  assert.equal((await api.act('c', id, rollAll)).status, 404);
  assert.deepEqual(api.stored(id), before);
});

test('resigning ends the match without a result from the rules', async t => {
  const api = await setup(t), { id } = await api.start('yahtzee');
  await api.ok('a', '/matches/' + id, { type: 'resign', revision: 1, actionId: randomUUID() });
  const match = await api.ok('b', '/matches/' + id);
  assert.deepEqual([match.outcome, match.finishReason, match.gameView.result, match.canAct], [2, 'resigned', null, false]);
});

test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Yahtzee. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(new URL('./fixtures/yahtzee-match.json', import.meta.url), 'utf8'));
  match.updated = Date.now();
  const { gameView } = seen(match);
  assert.deepEqual([gameView.turn, gameView.rolls, gameView.result, gameView.last.seat], [2, 2, null, 1]);
  while (match.outcome === null) {
    const { turn, rolls: rolled, cards } = seen(match).gameView;
    if (!rolled) act(match, turn, rollAll);
    act(match, turn, { kind: 'score', category: categories.find(c => cards[turn - 1].scores[c] === undefined) });
  }
  assert.equal(match.finishReason, 'played');
});
