import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { matchHandler } from '../src/pilot/server.mjs';
import { digest, newMatch } from '../src/pilot/matches.mjs';

const key = 'a'.repeat(64);

for (const [name, leaves] of [['a player who left while the match loaded', true], ['a waiting player', false]]) {
  test(name + (leaves ? ' is not' : ' is') + ' watched for changes', async () => {
    const match = newMatch('hangman', 'guest-' + digest(key), 'Host', 'invite');
    let watches = 0, stopped = 0;
    const res = Object.assign(new EventEmitter(), { destroyed: false, writableEnded: false, setHeader() {}, writeHead() {}, end() {} });
    const store = {
      get: async () => {
        if (leaves) { res.destroyed = true; res.emit('close'); }
        return structuredClone(match);
      },
      watch: () => { watches++; return () => { stopped++; }; },
    };
    const req = { method: 'GET', url: '/v1/pilot/matches/' + match.id, headers: { authorization: 'Guest ' + key, 'if-none-match': String(match.revision) } };
    await matchHandler(store, 'http://localhost')(req, res);
    assert.equal(watches, leaves ? 0 : 1);
    res.emit('close');
    assert.equal(stopped, watches);
  });
}
