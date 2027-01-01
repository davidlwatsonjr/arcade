import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { farkle } from '../src/farkle/match.mjs';
import { setup } from './fixtures/match-api.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

const uids = ['one', 'two'], roll = { kind: 'roll' }, bank = { kind: 'bank' }, keep = (...dice) => ({ kind: 'keep', dice });
// A random source that rolls these dice, and no more.
const rolls = (...dice) => () => { assert.ok(dice.length); return (dice.shift() - .5) / 6; };
const sum = list => list.reduce((a, b) => a + b, 0);

// Scoring written separately from the rules: the best way to split the dice into scoring groups that use all of them.
const groups = [['123456', 1500], ['1', 100], ['5', 50], ...[1, 2, 3, 4, 5, 6].flatMap(face =>
  [[3, face === 1 ? 1000 : face * 100], [4, 1000], [5, 2000], [6, 3000]].map(([size, value]) => [String(face).repeat(size), value]))];
const known = new Map([['', 0]]);
function points(dice) {
  const text = [...dice].sort().join('');
  if (!known.has(text)) {
    let value = /^(.)\1(.)\2(.)\3$/.test(text) && new Set(text).size === 3 ? 1500 : /^(.)\1\1(.)\2\2$/.test(text) && text[0] !== text[5] ? 2500 : 0;
    // Three or more of a kind always count as one group, and a straight as one.
    const kind = [...text].map(face => text.split(face).length - 1), forced = Math.max(...kind) > 2;
    if (!value) for (const [group, worth] of groups) {
      const rest = [...text];
      if (![...group].every(face => { const at = rest.indexOf(face); if (at < 0) return false; rest.splice(at, 1); return true; })) continue;
      if (forced && group.length === 1 && text.split(group).length - 1 > 2) continue;
      if (group.length > 2 && group !== '123456' && rest.includes(group[0])) continue;
      if (!rest.length || points(rest)) value = Math.max(value, worth + points(rest));
    }
    known.set(text, value);
  }
  return known.get(text);
}
const ways = dice => Array.from({ length: 2 ** dice.length - 1 }, (_, n) => dice.flatMap((_, i) => (n + 1) >> i & 1 ? [i] : []));

// A match in the real rules, with both seats filled. `turn` is a seat here.
function matchAt({ turn = 1, ...extra } = {}) {
  const match = newMatch('farkle', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  const state = { ...JSON.parse(match.gameState), ...extra, turn: turn - 1 };
  if (state.dice.length) state.phase = 'choose';
  return Object.assign(match, { gameState: JSON.stringify(state), turn });
}
const act = (match, seat, target) => change(match, uids[seat - 1], { type: 'move', revision: match.revision, actionId: randomUUID(), target });
function refused(match, seat, target, status = 409) {
  const stored = structuredClone(match);
  assert.throws(() => act(match, seat, target), error => error.status === status, JSON.stringify(target));
  assert.deepEqual(match, stored);
}
const bothSee = match => {
  const [one, two] = uids.map(uid => view(match, uid));
  for (const field of ['gameView', 'outcome', 'finishReason', 'turn']) assert.deepEqual(one[field], two[field]);
  return one;
};
const scores = (seat, mine, theirs) => seat === 1 ? [mine, theirs] : [theirs, mine];

for (const seat of [1, 2]) {
  const other = 3 - seat;

  test(`seat ${seat}: only scoring dice of this roll can be kept`, () => {
    const match = matchAt({ turn: seat, dice: [1, 2, 5, 3], kept: 2, unbanked: 200 });
    for (const dice of [[1], [0, 1], [0, 2, 3], [0, 4], [5]]) refused(match, seat, keep(...dice));
    refused(match, seat, roll); // dice are on the table
    refused(match, seat, bank);
    refused(match, other, keep(0));
    act(match, seat, keep(2, 0));
    const { gameView, turn } = bothSee(match);
    assert.deepEqual([gameView.unbanked, gameView.kept, gameView.dice, gameView.last, turn], [350, 4, [], { kind: 'keep', seat, points: 150 }, seat]);
    refused(match, seat, keep(0)); // nothing rolled
    act(match, seat, bank);
    const banked = bothSee(match).gameView;
    assert.deepEqual([banked.score, banked.turn, banked.unbanked, banked.kept, banked.last], [scores(seat, 350, 0), other, 0, 0, { kind: 'bank', seat, points: 350 }]);
  });

  test(`seat ${seat}: nothing can be banked or kept before the first roll`, () => {
    const match = matchAt({ turn: seat });
    refused(match, seat, bank);
    refused(match, seat, keep(0));
    refused(match, other, roll);
  });

  test(`seat ${seat}: keeping all six dice gives six new ones`, () => {
    const match = matchAt({ turn: seat, dice: [5, 1], kept: 4, unbanked: 300 });
    act(match, seat, keep(0, 1));
    const hot = bothSee(match).gameView;
    assert.deepEqual([hot.kept, hot.unbanked, hot.turn], [0, 450, seat]);
    act(match, seat, roll);
    const { dice, last, turn } = bothSee(match).gameView;
    // Six dice can farkle too; then the roll is in `last`.
    assert.equal((turn === seat ? dice : last.dice).length, 6);
  });

  test(`seat ${seat}: a farkle loses only this turn, and both see the roll until the next one`, () => {
    const state = { ...farkle.create(), turn: seat - 1, score: scores(seat, 3000, 2000), kept: 3, unbanked: 350 };
    const lost = farkle.play(state, seat, roll, rolls(2, 3, 4));
    const seen = farkle.view(JSON.parse(JSON.stringify(lost)));
    assert.deepEqual(seen, { score: scores(seat, 3000, 2000), turn: other, dice: [], kept: 0, unbanked: 0, last: { kind: 'farkle', seat, points: 350, dice: [2, 3, 4] }, result: null });
    assert.deepEqual(farkle.toAct(lost), [other]);
    const next = farkle.view(farkle.play(lost, other, roll, rolls(1, 2, 3, 4, 6, 6)));
    assert.deepEqual([next.last, next.dice], [null, [1, 2, 3, 4, 6, 6]]);
    // Nothing was at stake.
    assert.deepEqual(farkle.play({ ...state, kept: 0, unbanked: 0 }, seat, roll, rolls(2, 3, 4, 6, 2, 3)).last, { kind: 'farkle', seat, points: 0, dice: [2, 3, 4, 6, 2, 3] });
  });

  test(`seat ${seat}: banking exactly 10,000 wins at once, and 9,950 does not`, () => {
    const short = matchAt({ turn: seat, score: scores(seat, 9400, 9900), unbanked: 550, kept: 2 });
    act(short, seat, bank);
    assert.deepEqual([short.outcome, short.turn], [null, other]);
    const match = matchAt({ turn: seat, score: scores(seat, 9400, 9900), unbanked: 600, kept: 2 });
    act(match, seat, bank);
    const { outcome, finishReason, gameView } = bothSee(match);
    assert.deepEqual([outcome, finishReason, gameView.result, gameView.score, gameView.last], [seat, 'played', seat, scores(seat, 10000, 9900), { kind: 'bank', seat, points: 600 }]);
    assert.equal(match.events.at(-1).type, 'finished');
    for (const who of [1, 2]) refused(match, who, roll);
  });
}

test('every choice from every roll scores as in a separate calculation', () => {
  const state = { ...farkle.create(), phase: 'choose' };
  for (let size = 1; size <= 6; size++) for (let n = 0; n < 6 ** size; n++) {
    const dice = Array.from({ length: size }, (_, i) => Math.floor(n / 6 ** i) % 6 + 1);
    // All choices for a sample, and the whole roll always.
    const all = dice.map((_, i) => i);
    for (const chosen of n % 41 ? [all] : ways(dice)) {
      const next = farkle.play({ ...state, dice, kept: 6 - size }, 1, keep(...chosen)), expected = points(chosen.map(i => dice[i]));
      if ((next?.unbanked ?? 0) !== expected) assert.fail(`${chosen} of ${dice}: ${next?.unbanked}, not ${expected}`);
    }
  }
});

test('a roll is a farkle exactly when no choice scores', () => {
  for (let size = 1; size <= 4; size++) for (let n = 0; n < 6 ** size; n++) {
    const dice = Array.from({ length: size }, (_, i) => Math.floor(n / 6 ** i) % 6 + 1);
    const next = farkle.play({ ...farkle.create(), kept: 6 - size }, 1, roll, rolls(...dice));
    assert.equal(next.last?.kind === 'farkle', !ways(dice).some(chosen => points(chosen.map(i => dice[i]))), String(dice));
  }
});

test('guests play whole matches through the API, with one notification for each turn, and a rematch swaps seats', async t => {
  const api = await setup(t), letters = ['a', 'b'];
  for (const letter of letters) await api.subscribe(letter);
  for (const target of [300, 1000]) {
    const { id } = await api.start('farkle'), score = [0, 0];
    let match = api.stored(id), farkles = 0, hot = 0;
    while (match.outcome === null) {
      const { turn } = match, letter = letters[turn - 1], other = letters[2 - turn], started = match.revision, sent = api.pushes.length;
      let unbanked = 0;
      while (match.turn === turn && match.outcome === null) {
        assert.deepEqual([match.events.filter(event => event.revision > started), api.pushes.length], [[], sent]);
        const [mine, theirs] = await Promise.all([letter, other].map(who => api.ok(who, '/matches/' + id)));
        assert.deepEqual(mine.gameView, theirs.gameView);
        assert.deepEqual([mine.canAct, theirs.canAct, mine.gameView.unbanked], [true, false, unbanked]);
        const { dice } = mine.gameView, [chosen] = ways(dice).sort((a, b) => points(b.map(i => dice[i])) - points(a.map(i => dice[i])));
        const action = dice.length ? keep(...chosen) : unbanked >= target ? bank : roll;
        assert.equal((await api.act(other, id, action)).status, 409);
        const actionId = randomUUID(), { revision } = match, first = await api.act(letter, id, action, { actionId });
        assert.equal(first.status, 200);
        match = api.stored(id);
        // Sending the same action again never rolls again.
        const again = await api.act(letter, id, action, { actionId, revision });
        assert.deepEqual([again.status, again.data.gameView], [200, first.data.gameView]);
        assert.deepEqual(api.stored(id), match);
        const { last, kept } = first.data.gameView;
        if (action.kind === 'keep') { unbanked += points(chosen.map(i => dice[i])); if (!kept) hot++; }
        if (action.kind === 'bank') score[turn - 1] += unbanked;
        if (last?.kind === 'farkle') { farkles++; assert.equal(last.points, unbanked); assert.equal(Math.max(...ways(last.dice).map(way => points(way.map(i => last.dice[i])))), 0); }
        assert.deepEqual(first.data.gameView.score, score);
      }
      assert.deepEqual([match.events.filter(event => event.revision > started).map(event => event.type), api.pushes.length], [[match.outcome ? 'finished' : 'moved'], sent + 1]);
    }
    assert.ok(farkles && score[match.outcome - 1] >= 10000 && score[2 - match.outcome] < 10000);
    assert.equal(match.finishReason, 'played');
    assert.equal((await api.ok('a', '/matches')).find(item => item.id === id).gameView, undefined);
    const rematch = await api.ok('a', '/matches/' + id, { type: 'rematch' });
    assert.deepEqual([rematch.id, rematch.seat, rematch.canAct, rematch.gameView.score], [rematchId(id), 2, false, [0, 0]]);
  }
});

test('malformed actions and dice sent by a client are refused without a change', async t => {
  const api = await setup(t), { id } = await api.start('farkle'), stored = api.stored(id);
  for (const target of [null, 5, [], {}, { dice: [0] }, { kind: 'next', round: 1 }, { kind: 'roll', dice: [1, 1, 1, 1, 1, 1] }, { kind: 'roll', dice: [0] }, { kind: 'bank', points: 500 },
    { kind: 'keep' }, { kind: 'keep', dice: [] }, { kind: 'keep', dice: [0, 0] }, { kind: 'keep', dice: [6] }, { kind: 'keep', dice: [-1] }, { kind: 'keep', dice: [.5] }, { kind: 'keep', dice: ['0'] },
    { kind: 'keep', dice: [null] }, { kind: 'keep', dice: '0' }, { kind: 'keep', dice: { length: 1, 0: 0 } }, { kind: 'keep', dice: [0, 1, 2, 3, 4, 5, 5] }, { kind: 'keep', dice: [0], values: [1] }])
    assert.equal((await api.act('a', id, target)).status, 400, JSON.stringify(target));
  assert.equal((await api.act('a', id, roll, { revision: 0 })).status, 409);
  assert.equal((await api.act('c', id, roll)).status, 404);
  assert.deepEqual(api.stored(id), stored);
});

test('resigning shows the winner without a result from the rules', async t => {
  const api = await setup(t), { id } = await api.start('farkle');
  await api.ok('a', '/matches/' + id, { type: 'resign', revision: 1, actionId: randomUUID() });
  const match = await api.ok('b', '/matches/' + id);
  assert.deepEqual([match.outcome, match.finishReason, match.gameView.result, match.canAct], [2, 'resigned', null, false]);
});

test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Farkle. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(new URL('./fixtures/farkle-match.json', import.meta.url), 'utf8'));
  match.updated = Date.now();
  assert.deepEqual(bothSee(match).gameView, { score: [800, 1350], turn: 2, dice: [1, 3, 6, 3], kept: 2, unbanked: 100, last: null, result: null });
  while (match.outcome === null) {
    const { turn, dice, unbanked } = view(match, 'one').gameView;
    const chosen = ways(dice).sort((a, b) => points(b.map(i => dice[i])) - points(a.map(i => dice[i])))[0];
    act(match, turn, dice.length ? keep(...chosen) : unbanked >= 300 ? bank : roll);
  }
  assert.equal(match.finishReason, 'played');
});
