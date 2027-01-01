import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { createMatchStore } from '../../src/pilot/firestore.mjs';
import { invitationCrypto } from '../../src/pilot/invitations.mjs';
import { digest } from '../../src/pilot/matches.mjs';
import { createPushService } from '../../src/pilot/push.mjs';
import { matchHandler } from '../../src/pilot/server.mjs';
import { memoryFirestore } from './memory-firestore.mjs';

const key = letter => letter.repeat(64);
export const uid = letter => 'guest-' + digest(key(letter));
const matchesName = 'arcadePilotMatches';

// The real handler, match store and push service. Every response is scanned
// for the opponent's private values.
export async function setup(t) {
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
