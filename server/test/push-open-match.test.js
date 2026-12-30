import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { matchHandler } from '../src/pilot/server.mjs';
import { createPushService } from '../src/pilot/push.mjs';
import { change, digest, newMatch, rematchId } from '../src/pilot/matches.mjs';

const key = letter => letter.repeat(64);
const uid = letter => 'guest-' + digest(key(letter));
const token = 'guest-browser-registration-token';

// Real handler and push service over in-memory Firestore collections.
async function setup({ subscribed = true, failWatches = false, hangLookup = false, hangDelete = false, age = 0, joined = true } = {}) {
  const match = newMatch('hangman', uid('a'), 'Host', 'invite');
  if (joined) change(match, uid('b'), { type: 'join', invite: 'invite', name: 'Guest' });
  const matches = new Map([[match.id, match]]);
  const events = new EventEmitter();
  const save = m => { matches.set(m.id, m); events.emit(m.id, structuredClone(m)); };
  const store = {
    get: async id => {
      if (!matches.has(id)) throw Object.assign(new Error('Match unavailable.'), { status: 404 });
      return structuredClone(matches.get(id));
    },
    watch: (id, next) => {
      events.on(id, next);
      queueMicrotask(() => next(structuredClone(matches.get(id))));
      return () => events.off(id, next);
    },
    update: async (id, fn, track) => {
      const before = matches.get(id), m = fn(structuredClone(before));
      save(m);
      return track ? { match: m, changed: m.revision !== before.revision } : m;
    },
    rematch: async (m, track) => { save(m); return track ? { match: m, changed: true } : m; },
  };
  const collections = { arcadePushDevices: new Map(), arcadeMatchWatches: new Map() };
  const db = { collection: name => {
    const docs = collections[name];
    const ref = id => ({
      get: async () => {
        if (failWatches && name === 'arcadeMatchWatches') throw new Error('offline');
        if (hangLookup && name === 'arcadeMatchWatches') return new Promise(() => {});
        return { data: () => docs.get(id) };
      },
      set: async value => { docs.set(id, value); },
      delete: async () => hangDelete ? new Promise(() => {}) : void docs.delete(id),
    });
    return { doc: ref, where: (_field, _op, owner) => ({ get: async () => ({
      docs: [...docs].filter(([, v]) => v.uid === owner).map(([id, v]) => ({ data: () => v, ref: ref(id) })),
    }) }) };
  } };
  const sent = [];
  const push = createPushService(db, { send: async message => { sent.push(message.data.url); } }, 'https://arcade.example');
  if (subscribed) collections.arcadePushDevices.set('device', { uid: uid(joined ? 'b' : 'a'), token, updated: Date.now() - age });
  const server = createServer(matchHandler(store, 'http://localhost', undefined, push));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/v1/pilot/matches/';
  const request = (id, letter, body, since) => fetch(url + id, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Guest ' + key(letter), ...(since !== undefined && { 'If-None-Match': String(since) }) },
    body: body && JSON.stringify(body),
  }).then(response => response.json());
  const act = (type, target) => {
    const started = Date.now();
    return request(match.id, 'a', { type, target, revision: matches.get(match.id).revision, actionId: randomUUID() })
      .then(result => ({ result, took: Date.now() - started }));
  };
  // An open, visible match: wait for a change, then mark it read.
  const view = async (id, letter = 'b') => {
    const current = await request(id, letter, undefined, matches.get(id).revision);
    await request(id, letter, { type: 'markRead', through: current.revision });
  };
  const watches = collections.arcadeMatchWatches;
  const watching = async () => { while (!watches.size) await new Promise(resolve => setTimeout(resolve, 5)); };
  const seen = (id, ago = 0) => watches.set(digest(uid('b')), { match: id, at: Date.now() - ago });
  return { match, sent, act, view, watching, watches, seen, request,
    close: () => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); } };
}

test('an update read in the open match sends no push', async () => {
  const t = await setup();
  try {
    const viewing = t.view(t.match.id);
    await t.watching();
    const { result, took } = await t.act('move', 'ARCADE');
    await viewing;
    assert.equal(result.revision, 2);
    assert.deepEqual(t.sent, []);
    assert.ok(took < 2000);
  } finally { await t.close(); }
});

test('a final move and a join read in the open match send no push', async () => {
  const final = await setup();
  const join = await setup({ joined: false });
  try {
    let viewing = final.view(final.match.id);
    await final.watching();
    assert.equal((await final.act('resign')).result.outcome, 2);
    await viewing;
    assert.deepEqual(final.sent, []);
    viewing = join.view(join.match.id, 'a');
    await join.watching();
    await join.request(join.match.id, 'b', { type: 'join', invite: 'invite', name: 'Guest' });
    await viewing;
    assert.deepEqual(join.sent, []);
  } finally { await final.close(); await join.close(); }
});

test('a stalled watch removal does not hold back the push', async () => {
  const t = await setup({ hangDelete: true });
  try {
    t.seen(t.match.id);
    await t.act('move', 'ARCADE');
    assert.equal(t.sent.length, 1);
  } finally { await t.close(); }
});

test('a player who just left still gets the push, and only the first move waits', async () => {
  const t = await setup();
  try {
    t.seen(t.match.id);
    const first = await t.act('move', 'ARCADE');
    assert.deepEqual(t.sent, ['https://arcade.example/games/hangman/#match=' + t.match.id]);
    assert.ok(first.took >= 2400);
    const second = await t.act('resign');
    assert.equal(t.sent.length, 2);
    assert.ok(second.took < 1000);
  } finally { await t.close(); }
});

for (const [name, options, prepare] of [
  ['not watching', {}, () => {}],
  ['watching another match', {}, t => t.seen(randomUUID())],
  ['last seen too long ago', {}, t => t.seen(t.match.id, 60000)],
  ['unknown because the lookup failed', { failWatches: true }, t => t.seen(t.match.id)],
  ['unknown because the lookup stalled', { hangLookup: true }, t => t.seen(t.match.id)],
]) {
  test('an opponent ' + name + ' gets the push without delay', async () => {
    const t = await setup(options);
    try {
      prepare(t);
      const { took } = await t.act('move', 'ARCADE');
      assert.equal(t.sent.length, 1);
      assert.ok(took < 1000);
    } finally { await t.close(); }
  });
}

for (const [name, options] of [
  ['without notifications', { subscribed: false }],
  ['whose registration expired', { age: 31 * 86400000 }],
]) test('a move does not wait for a viewer ' + name, async () => {
  const t = await setup(options);
  try {
    t.seen(t.match.id);
    const { took } = await t.act('move', 'ARCADE');
    assert.ok(took < 1000);
    assert.deepEqual(t.sent, []);
  } finally { await t.close(); }
});

for (const opens of [true, false]) {
  test('a rematch ' + (opens ? 'opened from the finished match sends no push' : 'nobody opened sends a push'), async () => {
    const t = await setup();
    try {
      await t.act('resign');
      t.sent.length = 0;
      t.seen(t.match.id, 60000);
      const next = rematchId(t.match.id);
      const rematch = t.act('rematch');
      if (opens) {
        // The finished screen looks for the rematch every two seconds.
        await new Promise(resolve => setTimeout(resolve, 1000));
        await t.request(next, 'b', { type: 'markRead', through: 0 });
      }
      await rematch;
      assert.equal(t.sent.length, opens ? 0 : 1);
    } finally { await t.close(); }
  });
}
