import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { createMatchStore } from '../src/pilot/firestore.mjs';
import { games } from '../src/pilot/games.mjs';
import { invitationCrypto } from '../src/pilot/invitations.mjs';
import { canReinvite, change, digest, listMatches, newMatch, view } from '../src/pilot/matches.mjs';
import { createPushService } from '../src/pilot/push.mjs';
import { matchHandler } from '../src/pilot/server.mjs';
import { memoryFirestore } from './fixtures/memory-firestore.mjs';
import { registerTestGames, removeTestGames, testGames } from './fixtures/test-games.mjs';

// Rules must use the random source they are given.
const mathRandom = Math.random;
before(() => { registerTestGames(); Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { removeTestGames(); Math.random = mathRandom; });

const key = letter => letter.repeat(64), uid = letter => 'guest-' + digest(key(letter));
const matchesName = 'arcadePilotMatches';

// The real handler, match store and push service. Every response is scanned
// for the opponent's private values.
async function setup(t) {
  const db = memoryFirestore(), pushes = [], logs = [];
  let hiddenFrom = () => [];
  for (const method of ['log', 'warn', 'error', 'info']) t.mock.method(console, method, (...args) => { logs.push(args); });
  const push = createPushService(db, { send: async (message, dryRun) => { if (!dryRun) pushes.push(message); } }, 'https://arcade.example');
  const server = createServer(matchHandler(createMatchStore(db), 'http://localhost', undefined, push, invitationCrypto(randomBytes(32).toString('hex'))));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const base = 'http://127.0.0.1:' + server.address().port + '/v1/pilot';
  async function call(letter, path, body, headers = {}) {
    const response = await fetch(base + path, { method: body === undefined ? 'GET' : 'POST',
      headers: { authorization: 'Guest ' + key(letter), ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    const data = await response.json();
    for (const secret of hiddenFrom(letter)) assert.equal(JSON.stringify(data).includes(secret), false, `${path} shows ${secret} to ${letter}`);
    return { status: response.status, data };
  }
  const ok = async (...args) => { const { status, data } = await call(...args); assert.ok(status < 300, `${status} ${data.error}`); return data; };
  return { db, pushes, logs, call, ok, scan: fn => { hiddenFrom = fn; },
    stored: id => db.stored(matchesName, id),
    subscribe: letter => ok(letter, '/push', { type: 'enable', token: 'browser-registration-token-' + letter }),
    async start(game, join = true) {
      const { id, invite, ...host } = await ok('a', '/matches', { game, name: 'Host' });
      const match = { id, invite, host };
      if (join) match.guest = await ok('b', '/matches/' + id, { type: 'join', name: 'Guest', invite });
      return match;
    },
    async act(letter, id, target, extra = {}) {
      const revision = extra.revision ?? this.stored(id).revision;
      return call(letter, '/matches/' + id, { type: 'move', actionId: randomUUID(), target, ...extra, revision });
    },
  };
}
const stateOf = match => JSON.parse(match.gameState);

test('a match is dealt when the second player is seated, never before', async t => {
  const api = await setup(t), { id, host, guest } = await api.start('test-hands', false).then(async match => {
    assert.equal(api.stored(match.id).gameState, undefined);
    assert.equal(match.host.canAct, false);
    assert.equal(match.host.gameView, undefined);
    return { ...match, guest: await api.ok('b', '/matches/' + match.id, { type: 'join', name: 'Guest', invite: match.invite }) };
  });
  const state = stateOf(api.stored(id));
  assert.deepEqual(guest.gameView.hand, state.hands[1]);
  assert.equal(guest.canAct, false);
  assert.equal(host.seat, 1);
  // Joining again never deals again.
  await api.ok('b', '/matches/' + id, { type: 'join', name: 'Guest' });
  assert.deepEqual(stateOf(api.stored(id)), state);
  const own = await api.ok('a', '/matches/' + id);
  assert.deepEqual(own.gameView.hand, state.hands[0]);
  assert.equal(own.canAct, true);
});

test('responses name only public match fields, and lists carry no game state', async t => {
  const api = await setup(t), { id, guest } = await api.start('test-hands');
  const fields = ['canAct', 'canReinvite', 'created', 'game', 'gameView', 'id', 'names', 'notifications', 'outcome', 'revision', 'seat', 'turn', 'updated'];
  assert.deepEqual(Object.keys(guest).sort(), fields);
  const match = { ...api.stored(id), addedLater: 'secret' };
  for (const item of [view(match, uid('a')), ...listMatches([match], uid('a'))]) assert.equal(item.addedLater, undefined);
  const [listed] = (await api.ok('a', '/matches')).filter(item => item.id === id);
  assert.deepEqual(Object.keys(listed).sort(), [...fields.filter(field => field !== 'gameView'), 'rematchStarted'].sort());
});

test('a full match with hidden hands leaks nothing in any response, push or log', async t => {
  const api = await setup(t);
  await api.subscribe('a'); await api.subscribe('b');
  const { id } = await api.start('test-hands');
  const hidden = match => seat => {
    const state = stateOf(match);
    return [...state.stock, ...(state.over ? [] : state.hands[2 - seat])];
  };
  let match = api.stored(id);
  api.scan(letter => hidden(api.stored(id))(letter === 'a' ? 1 : 2));
  const refresh = () => { match = api.stored(id); };
  const everywhere = async () => {
    for (const letter of ['a', 'b']) {
      await api.ok(letter, '/matches/' + id);
      await api.ok(letter, '/matches');
      // Refusals: out of turn, illegal and stale.
      for (const extra of [{}, { revision: 0 }]) assert.ok((await api.act(letter, id, { kind: 'discard', card: 'not-a-card' }, extra)).status >= 409);
      assert.equal((await api.act(letter, id, { kind: 'discard', card: 5 })).status, 400);
    }
    assert.equal((await api.call('c', '/matches/' + id)).status, 404);
    assert.equal((await api.act('c', id, { kind: 'draw' })).status, 404);
  };
  while (match.outcome === null) {
    const state = stateOf(match);
    if (state.over) {
      // Both hands of the finished round are shown, and stay after the next deal.
      const before = await api.ok('a', '/matches/' + id);
      assert.deepEqual(before.gameView.last.hands, state.hands);
      const requests = await Promise.all(['a', 'b'].map(letter => api.act(letter, id, { kind: 'next', round: state.round }, { revision: match.revision })));
      assert.deepEqual(requests.map(item => item.status), [200, 200]);
      refresh();
      assert.equal(stateOf(match).round, state.round + 1);
      assert.equal(match.revision, before.revision + 1);
      for (const letter of ['a', 'b']) assert.deepEqual((await api.ok(letter, '/matches/' + id)).gameView.last.hands, state.hands);
      continue;
    }
    const letter = state.turn === 1 ? 'a' : 'b', other = state.turn === 1 ? 'b' : 'a';
    await everywhere();
    const polling = api.ok(other, '/matches/' + id, undefined, { 'if-none-match': String(match.revision) });
    await new Promise(resolve => setTimeout(resolve, 20));
    const drew = await api.act(letter, id, { kind: 'draw' });
    refresh();
    assert.equal(drew.data.gameView.drawn, stateOf(match).drawn);
    const seen = await polling;
    assert.equal(seen.gameView.drawn, null);
    assert.equal(seen.canAct, false);
    await everywhere();
    const card = stateOf(match).hands[state.turn - 1][0];
    await api.act(letter, id, { kind: 'discard', card });
    refresh();
  }
  assert.equal(match.finishReason, 'played');
  // Asking again for a round that already went on still answers normally.
  assert.equal((await api.act('a', id, { kind: 'next', round: 1 }, { revision: 3 })).status, 200);
  assert.deepEqual(api.stored(id), match);
  const [host, guest] = await Promise.all(['a', 'b'].map(letter => api.ok(letter, '/matches/' + id)));
  for (const field of ['outcome', 'finishReason', 'revision']) assert.equal(host[field], guest[field]);
  assert.equal(host.canAct, false);
  for (const output of [api.pushes, api.logs]) assert.equal(JSON.stringify(output).includes('secret'), false);
  assert.ok(api.pushes.length > 2);
});

test('resigning ends the match without revealing more than the game allows', async t => {
  const api = await setup(t), { id } = await api.start('test-hands');
  const state = stateOf(api.stored(id));
  api.scan(letter => [...state.stock, ...state.hands[letter === 'a' ? 1 : 0]]);
  const { data } = await api.call('a', '/matches/' + id, { type: 'resign', revision: 1, actionId: randomUUID() });
  assert.equal(data.outcome, 2);
  assert.equal(data.finishReason, 'resigned');
  assert.equal(data.canAct, false);
  await api.ok('b', '/matches/' + id);
  assert.equal((await api.act('b', id, { kind: 'draw' })).status, 409);
});

test('several actions in one turn notify the opponent once, when the turn passes', async t => {
  const api = await setup(t);
  await api.subscribe('b');
  const { id } = await api.start('test-dice');
  const events = () => api.stored(id).events.filter(event => event.actor === uid('a'));
  for (let roll = 1; roll <= 3; roll++) {
    const { data } = await api.act('a', id, { kind: 'roll' });
    assert.equal(data.gameView.rolls.length, roll);
    assert.equal(data.canAct, true);
    assert.deepEqual(events(), []);
    assert.deepEqual((await api.ok('b', '/matches/' + id)).notifications, []);
  }
  assert.equal(api.pushes.length, 0);
  assert.equal((await api.act('a', id, { kind: 'roll' })).status, 409);
  await api.act('a', id, { kind: 'bank' });
  assert.equal(events().length, 1);
  assert.equal(api.pushes.length, 1);
  assert.deepEqual(api.pushes[0].data, { url: 'https://arcade.example/games/test-dice/#match=' + id });
  assert.equal((await api.ok('b', '/matches/' + id)).canAct, true);
});

test('a retried transaction or repeated request rolls once', async t => {
  const api = await setup(t);
  api.db.attempts = 3;
  const { id } = await api.start('test-dice');
  const action = { type: 'move', target: { kind: 'roll' }, revision: 1, actionId: randomUUID() };
  const first = await api.ok('a', '/matches/' + id, action), stored = api.stored(id);
  assert.equal(stored.revision, 2);
  assert.equal(first.gameView.rolls.length, 1);
  assert.deepEqual(first.gameView.rolls, stateOf(stored).rolls);
  const again = await Promise.all([1, 2, 3].map(() => api.ok('a', '/matches/' + id, action)));
  for (const item of again) assert.deepEqual(item.gameView.rolls, first.gameView.rolls);
  assert.deepEqual(api.stored(id), stored);
});

test('both seats can act at the same moment, in either order', async t => {
  for (const order of [['a', 'b'], ['b', 'a']]) {
    const api = await setup(t), { id } = await api.start('test-spots');
    assert.equal(api.stored(id).turn, 0);
    api.scan(letter => api.stored(id).outcome === null ? [letter === 'a' ? 'secret-b' : 'secret-a'] : []);
    const results = await Promise.all(order.map(letter => api.act(letter, id, { kind: 'hide', spot: 'secret-' + letter }, { revision: 1 })));
    assert.deepEqual(results.map(item => item.status), [200, 200]);
    assert.deepEqual(stateOf(api.stored(id)).spots, ['secret-a', 'secret-b']);
    assert.equal(api.stored(id).turn, 1);
    // Once the phase is over, an old revision is refused again.
    assert.equal((await api.act('a', id, { kind: 'guess', spot: 'x' }, { revision: 1 })).status, 409);
    await api.act('a', id, { kind: 'guess', spot: 'wrong' });
    const { data } = await api.act('b', id, { kind: 'guess', spot: 'secret-a' });
    assert.equal(data.outcome, 2);
    assert.deepEqual((await api.ok('a', '/matches/' + id)).gameView.spots, ['secret-a', 'secret-b']);
  }
});

test('while both can act, only a seat that has not acted may use an earlier revision', async t => {
  const api = await setup(t), { id } = await api.start('test-spots');
  assert.equal((await api.act('a', id, { kind: 'wave' }, { revision: 1 })).status, 200);
  assert.equal((await api.act('a', id, { kind: 'wave' }, { revision: 1 })).status, 409);
  assert.equal((await api.act('a', id, { kind: 'wave' }, { revision: 2 })).status, 200);
  for (const revision of [0, 99, '1', 1.5, null]) {
    const before = api.stored(id);
    assert.equal((await api.call('b', '/matches/' + id, { type: 'move', target: { kind: 'wave' }, actionId: randomUUID(), revision })).status, 409);
    assert.deepEqual(api.stored(id), before);
  }
  assert.equal((await api.act('b', id, { kind: 'hide', spot: 'secret-b' }, { revision: 1 })).status, 200);
  assert.equal((await api.act('b', id, { kind: 'hide', spot: 'again' })).status, 409);
  const waiting = await api.ok('b', '/matches/' + id);
  assert.deepEqual([waiting.turn, waiting.canAct], [1, false]);
  assert.equal((await api.act('a', id, { kind: 'hide', spot: 'secret-a' })).status, 200);
  assert.equal(api.stored(id).bothActing, undefined);
});

test('a new round that both start together accepts both again, and ends in a draw', async t => {
  for (const order of [['a', 'b'], ['b', 'a']]) {
    const api = await setup(t), { id } = await api.start('test-picks');
    const both = (target, revision, letters = order) => Promise.all(letters.map(letter => api.act(letter, id, target, { revision })))
      .then(results => assert.deepEqual(results.map(item => item.status), [200, 200]));
    await both({ kind: 'pick', value: 3 }, 1);
    await both({ kind: 'next', round: 1 }, 3);
    assert.deepEqual([api.stored(id).revision, stateOf(api.stored(id)).round], [4, 2]);
    // The player who did not start the round acts first in it.
    await both({ kind: 'pick', value: 4 }, 4, [...order].reverse());
    assert.deepEqual([api.stored(id).outcome, api.stored(id).finishReason], ['draw', 'played']);
  }
});

test('a deal that ends at once finishes the match for a link, a rematch and both seats', async t => {
  const api = await setup(t);
  await api.subscribe('a');
  const { id, guest } = await api.start('test-instant');
  for (const match of [guest, await api.ok('a', '/matches/' + id)]) {
    assert.equal(match.finishReason, 'played');
    assert.ok([1, 2].includes(match.outcome));
    assert.equal(match.canAct, false);
    assert.equal(match.gameView.hands.length, 2);
  }
  assert.deepEqual((await api.ok('a', '/matches/' + id)).notifications.map(event => event.type), ['finished']);
  assert.equal(api.pushes.length, 1);
  const [one, two] = await Promise.all(['a', 'b'].map(letter => api.ok(letter, '/matches/' + id, { type: 'rematch' })));
  assert.equal(one.id, two.id);
  assert.notEqual(one.id, id);
  assert.equal(one.finishReason, 'played');
  assert.deepEqual([one.seat, two.seat], [2, 1]);
  assert.deepEqual(one.gameView, two.gameView);
});

test('a rematch deals once, swaps seats and keeps each hand private', async t => {
  const api = await setup(t), { id } = await api.start('test-hands');
  await api.call('a', '/matches/' + id, { type: 'resign', revision: 1, actionId: randomUUID() });
  const [host, guest] = await Promise.all(['a', 'b'].map(letter => api.ok(letter, '/matches/' + id, { type: 'rematch' })));
  const state = stateOf(api.stored(host.id));
  assert.equal(host.id, guest.id);
  assert.deepEqual([host.seat, guest.seat], [2, 1]);
  assert.deepEqual([host.gameView.hand, guest.gameView.hand], [state.hands[1], state.hands[0]]);
  assert.deepEqual([host.canAct, guest.canAct], [false, true]);
});

test('a re-invited guest takes over the seat with its private state', async t => {
  const api = await setup(t), { id } = await api.start('test-spots');
  await api.act('b', id, { kind: 'hide', spot: 'secret-b' });
  api.scan(letter => letter === 'a' ? ['secret-b'] : []);
  const issued = await api.ok('a', '/matches/' + id + '/reinvitation', { type: 'issue', confirm: true, revision: api.stored(id).revision });
  assert.equal(issued.match.canAct, false);
  assert.equal((await api.act('a', id, { kind: 'hide', spot: 'secret-a' })).status, 409);
  assert.equal((await api.call('b', '/matches/' + id)).status, 404);
  const taken = await api.ok('c', '/matches/' + id, { type: 'join', name: 'New guest', invite: issued.invite });
  assert.deepEqual([taken.seat, taken.gameView.mine, taken.canAct], [2, 'secret-b', false]);
  assert.equal((await api.ok('a', '/matches/' + id)).canAct, true);
});

test('joining through the steps Friends uses deals like any other match', () => {
  const match = newMatch('test-hands', 'account-one', 'Ana', 'credential');
  match.id = randomUUID();
  change(match, 'account-two', { type: 'join', name: 'Ben', invite: 'credential' });
  const state = stateOf(match);
  assert.deepEqual(['account-one', 'account-two'].map(player => view(match, player).gameView.hand), state.hands);
  assert.deepEqual(match.events.map(event => event.type), ['joined']);
});

test('malformed actions are refused without a change or a server error', async t => {
  const api = await setup(t), { id } = await api.start('test-hands'), before = api.stored(id);
  const targets = [null, undefined, 0, 'draw', true, [], [{ kind: 'draw' }], {}, { kind: null }, { kind: ['draw'] }, { kind: 'draw', extra: 1 },
    { kind: 'discard' }, { kind: 'discard', card: {} }, { kind: 'next', round: '1' }, { kind: 'next', round: -1 }, { kind: 'next' },
    { kind: 'constructor' }, { kind: 'x'.repeat(3800) }];
  for (const target of targets) assert.equal((await api.act('a', id, target)).status, 400, JSON.stringify(target));
  const polluted = JSON.stringify({ type: 'move', actionId: randomUUID(), revision: 1, target: { kind: 'draw' } }).replace('"kind"', '"__proto__":{},"kind"');
  assert.equal((await api.call('a', '/matches/' + id, polluted)).status, 400);
  for (const body of ['null', '[]', '{', '"move"', '{"type":"move"}', JSON.stringify({ type: {}, actionId: randomUUID(), revision: 1 }),
    JSON.stringify({ type: 'move', actionId: {}, revision: 1, target: { kind: 'draw' } })]) {
    assert.ok([400, 409].includes((await api.call('a', '/matches/' + id, body)).status), body);
  }
  assert.equal((await api.call('a', '/matches/' + id, 'x'.repeat(5000))).status, 413);
  // Well formed, but not allowed now: a round that has not ended, or the wrong step.
  for (const target of [{ kind: 'next', round: 1 }, { kind: 'next', round: 9 }, { kind: 'discard', card: 'x' }]) assert.equal((await api.act('a', id, target)).status, 409);
  assert.deepEqual(api.stored(id), before);
});

test('unknown games are refused everywhere and never changed', async t => {
  const api = await setup(t);
  for (const game of ['unknown', 'constructor', '__proto__', null, 5, {}, ['test-hands'], undefined]) {
    assert.equal((await api.call('a', '/matches', { game, name: 'Host' })).status, 400, String(game));
  }
  const pending = await api.start('test-hands', false), { id } = await api.start('test-hands');
  // The same as rolling the API back to this version with a later game stored.
  removeTestGames();
  t.after(registerTestGames);
  const before = api.stored(id), state = stateOf(before);
  api.scan(() => [...state.stock, ...state.hands.flat()]);
  for (const letter of ['a', 'b']) {
    const match = await api.ok(letter, '/matches/' + id);
    assert.deepEqual([match.canAct, match.canReinvite, match.gameView, match.gameState], [false, false, undefined, undefined]);
    await api.ok(letter, '/matches');
    for (const target of [0, { kind: 'draw' }]) assert.equal((await api.act(letter, id, target)).status, 409);
  }
  assert.equal(canReinvite(before, uid('a')), false);
  assert.deepEqual(api.stored(id), before);
  const unjoined = api.stored(pending.id);
  assert.equal((await api.call('b', '/matches/' + pending.id, { type: 'join', name: 'Guest', invite: pending.invite })).status, 409);
  assert.deepEqual(api.stored(pending.id), unjoined);
  // Leaving still works, and a rematch does not.
  await api.ok('a', '/matches/' + id, { type: 'resign', revision: before.revision, actionId: randomUUID() });
  const ended = api.stored(id);
  assert.equal((await api.call('a', '/matches/' + id, { type: 'rematch' })).status, 400);
  assert.deepEqual(api.stored(id), ended);
  // Once the API is rolled forward, the pending invitation works again.
  registerTestGames();
  api.scan(() => []);
  assert.equal((await api.ok('b', '/matches/' + pending.id, { type: 'join', name: 'Guest', invite: pending.invite })).seat, 2);
});

test('only the six original games are offered outside tests', () => {
  assert.deepEqual([...games.keys()].filter(game => !(game in testGames)),
    ['tic-tac-toe', 'connect-four', 'reversi', 'hangman', 'rock-paper-scissors', 'word-tiles']);
});
