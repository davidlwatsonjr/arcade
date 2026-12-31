import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatchStore } from '../src/pilot/firestore.mjs';

// Counts how many transactions hold the same match at once.
function slowDatabase(ids) {
  const saved = new Map(ids.map(id => [id, { id, revision: 0 }])), open = new Map();
  let most = 0, started = 0;
  const pause = () => new Promise(resolve => setTimeout(resolve, 5));
  return {
    saved, counts: () => ({ most, started }),
    collection: () => ({ doc: id => ({ id }) }),
    async runTransaction(work) {
      const writes = [];
      let held;
      try {
        return await work({
          async get(ref) {
            held = ref.id;
            started++;
            open.set(held, (open.get(held) ?? 0) + 1);
            most = Math.max(most, open.get(held));
            await pause();
            const value = saved.get(held);
            return { exists: Boolean(value), data: () => structuredClone(value) };
          },
          set: (ref, value) => writes.push([ref.id, value]),
        });
      } finally {
        await pause();
        for (const [id, value] of writes) saved.set(id, value);
        open.set(held, open.get(held) - 1);
      }
    },
  };
}
const move = match => { match.revision++; return match; };

test('a move and read receipts for one match are saved in turn', async () => {
  const db = slowDatabase(['a']), store = createMatchStore(db);
  const read = match => { match.readThrough = { host: match.revision }; return match; };
  const results = await Promise.all([store.update('a', read), store.update('a', move, true), store.update('a', read)]);
  assert.equal(db.counts().most, 1);
  assert.equal(results[1].changed, true);
  assert.deepEqual(db.saved.get('a'), { id: 'a', revision: 1, readThrough: { host: 1 } });
});

test('a refused change does not hold up the next one', async () => {
  const store = createMatchStore(slowDatabase(['a']));
  const refused = store.update('a', () => { throw new Error('Not your turn.'); });
  const accepted = store.update('a', move);
  await assert.rejects(refused, /Not your turn/);
  assert.equal((await accepted).revision, 1);
  await assert.rejects(store.update('missing', move), { status: 404 });
});

test('different matches do not wait for each other', async () => {
  const db = slowDatabase(['a', 'b']), store = createMatchStore(db);
  const both = Promise.all([store.update('a', move), store.update('b', move)]);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(db.counts().started, 2);
  await both;
});

test('a stuck save holds up later ones for a few seconds at most', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let started = 0;
  const store = createMatchStore({
    collection: () => ({ doc: id => ({ id }) }),
    runTransaction: work => ++started === 1 ? new Promise(() => {}) : work({
      get: async () => ({ exists: true, data: () => ({ id: 'a', revision: 0 }) }), set() {},
    }),
  });
  store.update('a', move);
  const later = [store.update('a', move), store.update('a', move)];
  t.mock.timers.tick(2999);
  await new Promise(setImmediate);
  assert.equal(started, 1);
  t.mock.timers.tick(1);
  assert.deepEqual((await Promise.all(later)).map(match => match.revision), [1, 1]);
});
