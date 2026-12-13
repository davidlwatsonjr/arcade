import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPushService } from '../src/pilot/push.mjs';

test('push validates opt-in, targets only the opponent’s subscribed devices, and honors opt-out', async () => {
  const saved = new Map();
  const sent = [];
  const ref = id => ({
    set: async value => saved.set(id, value),
    delete: async () => saved.delete(id),
  });
  const db = { collection: () => ({
    doc: ref,
    where: (_field, _op, owner) => ({ get: async () => ({
      docs: [...saved].filter(([, v]) => v.uid === owner)
        .map(([id, value]) => ({ data: () => value, ref: ref(id) })),
    }) }),
  }) };
  const service = createPushService(db, {
    send: async (message, dryRun) => { sent.push({ message, dryRun }); },
  }, 'https://arcade.example');
  const first = 'first-browser-registration-token';
  const second = 'second-browser-registration-token';
  const third = 'third-browser-registration-token';
  await service.configure('one', { type: 'enable', token: first });
  await service.configure('two', { type: 'enable', token: second });
  await service.configure('two', { type: 'enable', token: third });
  assert.ok(sent.every(x => x.dryRun));
  sent.length = 0;
  const match = { id: 'match', game: 'reversi', seats: ['one','two'], events: [{ actor: 'one' }] };
  await service.notify(match, 'one');
  assert.deepEqual(sent.map(x => x.message.token), [second, third]);
  assert.equal(sent[0].message.webpush.fcmOptions.link, 'https://arcade.example/games/reversi/#match=match');
  await service.configure('guest', { type: 'disable', token: second });
  sent.length = 0;
  await service.notify(match, 'one');
  assert.deepEqual(sent.map(x => x.message.token), [third]);
});
