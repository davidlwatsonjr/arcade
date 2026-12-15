import "../src/pilot/server.mjs";
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {newMatch,change,view,listMatches,rematchId} from '../src/pilot/matches.mjs';
for(const [game,moves] of [['tic-tac-toe',[0,3,1,4,2]],['connect-four',[0,1,0,1,0,1,0]]]){
 test(game+' accepts legal turns, retries and wins',()=>{
  const m=newMatch(game,'a','A','secret');
  assert.throws(()=>change(m,'b',{type:'join',invite:'wrong',name:'B'}));
  change(m,'b',{type:'join',invite:'secret',name:'B'});
  assert.throws(()=>change(m,'c',{type:'join',invite:'secret',name:'C'}));
  assert.throws(()=>view(m,'c'));
  assert.equal(view(m,'a').invite,undefined);
  for(const [i,target] of moves.entries()){
    const uid=i%2?'b':'a', action={type:'move',target,revision:m.revision,actionId:randomUUID()};
    assert.throws(()=>change(m,uid,{...action,revision:-1}));
    change(m,uid,action);
    const revision=m.revision;
    change(m,uid,action);
    assert.equal(m.revision,revision);
  }
  assert.equal(m.outcome,1);
 });
}

test('guests create a match with just a name and game and join via its invite', async () => {
  const { createServer } = await import('node:http');
  const { matchHandler } = await import('../src/pilot/server.mjs');
  const matches = new Map();
  const server = createServer(matchHandler({
    create: match => matches.set(match.id, match),
    update: (id, update) => update(matches.get(id)),
  }, 'http://localhost'));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/v1/pilot/matches';
  const post = (path, guest, body) => fetch(url + path, {
    method: 'POST',
    headers: { Authorization: 'Guest ' + guest.repeat(64), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  try {
    const created = await post('', 'a', { name: 'Host', game: 'connect-four' });
    assert.equal(created.status, 201);
    const { id, invite } = await created.json();
    assert.ok(invite);
    assert.equal((await post('/' + id, 'b', { type: 'join', name: 'Guest' })).status, 404);
    const joined = await post('/' + id, 'b', { type: 'join', name: 'Guest', invite });
    assert.equal(joined.status, 200);
    assert.deepEqual((await joined.json()).names, ['Host', 'Guest']);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('removing active matches requires confirmation and preserves the other player’s result', () => {
  const match = newMatch('tic-tac-toe', 'host', 'Host', 'invite');
  change(match, 'guest', { type: 'join', invite: 'invite', name: 'Guest' });
  const remove = { type: 'remove', actionId: randomUUID(), revision: match.revision };
  assert.throws(() => change(match, 'stranger', remove), { status: 404 });
  assert.throws(() => change(match, 'host', remove), { status: 409 });
  assert.throws(() => change(match, 'host', { ...remove, revision: 0, confirmActive: true }), { status: 409 });
  change(match, 'host', { ...remove, confirmActive: true });
  const revision = match.revision;
  change(match, 'host', { ...remove, confirmActive: true });
  change(match, 'host', { ...remove, actionId: randomUUID(), confirmActive: true });
  assert.equal(match.revision, revision);
  assert.equal(view(match, 'guest').outcome, 2);
  assert.equal(view(match, 'guest').hiddenFor, undefined);
  assert.deepEqual(listMatches([match], 'host'), []);
  assert.equal(listMatches([match], 'guest').length, 1);
});

test('completed matches hide per player and preserve rematch history and timestamps', () => {
  const previous = newMatch('connect-four', 'host', 'Host', 'invite');
  change(previous, 'guest', { type: 'join', invite: 'invite', name: 'Guest' });
  change(previous, 'host', { type: 'resign', actionId: randomUUID(), revision: previous.revision });
  const next = { ...previous, id: rematchId(previous.id), receipts: [], updated: 100 };
  change(next, 'host', { type: 'remove', actionId: randomUUID(), revision: next.revision });
  assert.equal(next.updated, 100);
  assert.equal(listMatches([previous, next], 'host').length, 1);
  assert.equal(listMatches([previous, next], 'host')[0].rematchStarted, true);
  assert.equal(listMatches([previous, next], 'guest').length, 2);
});

test('removing a pending invitation cancels it before a guest can claim the seat', () => {
  const match = newMatch('tic-tac-toe', 'host', 'Host', 'invite');
  const remove = { type: 'remove', actionId: randomUUID(), revision: match.revision, confirmActive: true };
  change(match, 'host', remove);
  assert.deepEqual(listMatches([match], 'host'), []);
  assert.equal(view(match, 'host').outcome, 'cancelled');
  assert.throws(() => change(match, 'late', { type: 'join', name: 'Late', invite: 'invite' }), { status: 404 });

  const joined = newMatch('tic-tac-toe', 'host', 'Host', 'invite');
  change(joined, 'late', { type: 'join', name: 'Late', invite: 'invite' });
  assert.throws(() => change(joined, 'host', remove), { status: 409 });
  assert.equal(joined.outcome, null);
});

test('notifications suppress own actions, deduplicate retries and persist reads independently of moves', () => {
  const m = newMatch('tic-tac-toe', 'a', 'A', 'link');
  change(m, 'b', { type: 'join', name: 'B', invite: 'link' });
  assert.deepEqual(view(m,'a').notifications.map(event => event.type), ['joined']);
  assert.deepEqual(view(m,'b').notifications, []);
  const move = { type: 'move', target: 0, revision: m.revision, actionId: randomUUID() };
  change(m,'a',move);
  change(m,'a',move);
  assert.deepEqual(view(m,'b').notifications.map(event => event.type), ['moved']);
  const before = m.revision;
  change(m,'b',{type:'markRead',through:before});
  change(m,'b',{type:'markRead',through:before-1});
  assert.equal(m.revision,before);
  assert.deepEqual(view(m,'b').notifications, []);
  assert.deepEqual(view(m,'a').notifications.map(event => event.type), ['joined']);
  assert.equal(view(m,'b').readThrough, undefined);
  assert.equal(view(m,'b').events, undefined);
  assert.throws(()=>change(m,'c',{type:'markRead',through:before}), {status:404});
  assert.throws(()=>change(m,'b',{type:'markRead',through:before+1}), {status:400});
  change(m,'b',{type:'remove',revision:before,actionId:randomUUID(),confirmActive:true});
  assert.deepEqual(view(m,'a').notifications.map(event => event.type), ['joined','resigned']);
});

test('notification reads persist in a Firestore transaction without changing the game revision', async () => {
  const { createMatchStore } = await import('../src/pilot/firestore.mjs');
  const game = newMatch('connect-four', 'account-host', 'Host', 'invite');
  change(game, 'guest-other', { type:'join', invite:'invite', name:'Guest' });
  let stored = structuredClone(game);
  let writes = 0;
  const store = createMatchStore({
    collection: () => ({ doc: () => ({}) }),
    runTransaction: fn => fn({
      get: async () => ({ exists: true, data: () => structuredClone(stored) }),
      set: (_ref, match) => { stored = structuredClone(match); writes++; },
    }),
  });
  await store.update(game.id, match => change(match, 'account-host', { type:'markRead', through:game.revision }));
  await store.update(game.id, match => change(match, 'account-host', { type:'markRead', through:game.revision }));
  assert.equal(writes, 1);
  assert.equal(stored.revision, game.revision);
  assert.deepEqual(view(stored, 'account-host').notifications, []);
});

test('push-enabled match writes return the committed match and only flag new revisions', async () => {
  const { createMatchStore } = await import('../src/pilot/firestore.mjs');
  let stored = newMatch('tic-tac-toe', 'host', 'Host', 'invite');
  const store = createMatchStore({
    collection: () => ({ doc: () => ({}) }),
    runTransaction: fn => fn({
      get: async () => ({ exists: true, data: () => structuredClone(stored) }),
      set: (_ref, match) => { stored = structuredClone(match); },
    }),
  });
  const join = { type: 'join', invite: 'invite', name: 'Guest' };
  const joined = await store.update(stored.id, match => change(match, 'guest', join), true);
  assert.equal(joined.changed, true);
  assert.deepEqual(view(joined.match, 'guest').names, ['Host', 'Guest']);
  const retried = await store.update(stored.id, match => change(match, 'guest', join), true);
  assert.equal(retried.changed, false);
  assert.equal(retried.match.revision, joined.match.revision);
  const read = await store.update(stored.id, match => change(match, 'host', {
    type: 'markRead', through: joined.match.revision,
  }), true);
  assert.equal(read.changed, false);
  assert.deepEqual(view(read.match, 'host').notifications, []);
});

test('invitation reasons require the original link and never expose its digest', () => {
  const create = () => newMatch('hangman','a','Host','key');
  const join = { type:'join', invite:'key', name:'Guest' };
  const used = create();
  change(used,'b',join);
  assert.equal(change(used,'b',join).revision,1);
  assert.throws(()=>change(used,'c',join), /seat is taken/);
  assert.throws(()=>change(used,'c',{...join,invite:'other'}), /full invitation/);
  assert.equal(view(used,'a').closedInvite,undefined);
  const expired = create();
  expired.created -= 49*3600000;
  assert.throws(()=>change(expired,'b',join), /expired/);
  const cancelled = create();
  change(cancelled,'a',{type:'resign',revision:0,actionId:randomUUID()});
  assert.throws(()=>change(cancelled,'b',join), /cancelled/);
});
