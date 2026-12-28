import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pairKey,newPair,transition,requestLifetime,cooldownLifetime,receivedRequest,friendFor,blocksNewInteractions} from '../src/friends/relationship.js';

const now=Date.UTC(2026,11,27),a='alice',b='bob',id=randomUUID();
const send=(p,actor=a,requestId=id,at=now)=>transition(p,actor,{type:'send',requestId},at);
const act=(p,actor,type,requestId=id,at=now)=>transition(p,actor,{type,requestId},at);
test('one canonical unordered pair; no self pairs or delimiter collisions',()=>{
 assert.equal(pairKey(a,b),pairKey(b,a));
 assert.notEqual(pairKey('a:b','c'),pairKey('a','b:c'));
 assert.throws(()=>newPair(a,a));
 assert.deepEqual(newPair(b,a).members,[a,b]);
});
test('crossing and duplicate submissions never accept; only recipient may consent',()=>{
 const pending=send(newPair(a,b));
 assert.deepEqual(pending.request,{id,from:a,to:b,createdAt:now,expiresAt:now+requestLifetime});
 assert.deepEqual(send(pending),pending);
 assert.deepEqual(send(pending,b,randomUUID()),pending);
 assert.deepEqual(act(pending,a,'accept'),pending);
 assert.deepEqual(act(pending,'third','accept'),pending);
 assert.deepEqual(act(pending,b,'accept',randomUUID()),pending);
 assert.equal(receivedRequest(pending,a,now),null);
 assert.equal(receivedRequest(pending,b,now).from,a);
 const friends=act(pending,b,'accept');
 assert.equal(friends.status,'friends');
 assert.equal(friendFor(friends,a),b);
 assert.equal(friendFor(friends,b),a);
 assert.equal(friendFor(friends,'third'),null);
 assert.equal(friends.request,null);
 assert.deepEqual(act(friends,b,'accept'),friends);
 assert.equal(pending.status,'pending'); // reducer doesn't mutate the input
});
test('decline, cancellation and natural expiry enforce cooldown and prevent replay',()=>{
 const pending=send(newPair(a,b));
 for(const [actor,type] of [[b,'decline'],[a,'cancel']]){
  const ended=act(pending,actor,type);
  assert.equal(ended.status,'none');
  assert.equal(ended.cooldownUntil,now+cooldownLifetime);
  assert.deepEqual(send(ended,b,randomUUID(),now+1),ended);
  assert.equal(send(ended,b,randomUUID(),now+cooldownLifetime).status,'pending');
  assert.deepEqual(act(ended,b,'accept'),ended);
 }
 assert.deepEqual(act(pending,b,'cancel'),pending);
 assert.deepEqual(act(pending,a,'decline'),pending);
 assert.equal(receivedRequest(pending,b,now+requestLifetime),null);
 const expired=act(pending,b,'accept',id,now+requestLifetime);
 assert.equal(expired.status,'none');
 assert.equal(expired.cooldownUntil,now+requestLifetime+cooldownLifetime);
 assert.equal(send(pending,b,randomUUID(),now+requestLifetime+cooldownLifetime).status,'pending');
});
test('block cancels pending and friendship; both directions blocked until both actors unblock',()=>{
 const pending=send(newPair(a,b));
 assert.deepEqual(act(pending,a,'block'),pending); // cannot block an undisclosed recipient
 const blocked=act(pending,b,'block');
 const cancelled=act(pending,a,'cancel');
 assert.equal(blocksNewInteractions(act(cancelled,b,'block')),true); // recipient can block after cancellation race
 assert.equal(blocked.status,'none');
 assert.equal(blocked.request,null);
 assert.equal(blocksNewInteractions(blocked),true);
 assert.deepEqual(send(blocked,a,randomUUID()),blocked);
 assert.deepEqual(send(blocked,b,randomUUID()),blocked);
 assert.deepEqual(act(blocked,a,'unblock'),blocked);
 const clear=act(blocked,b,'unblock');
 assert.equal(blocksNewInteractions(clear),false);assert.equal(clear.status,'none');
 const friends=act(pending,b,'accept');
 const removed=act(friends,a,'remove');
 assert.equal(removed.status,'none');assert.equal(blocksNewInteractions(removed),false);
 const first=act(friends,a,'block');
 assert.equal(friendFor(first,b),null);
 const both=act(first,b,'block',id); // both previously consented; stale authorized handle still allows blocking
 assert.deepEqual(both.blockedBy,[a,b]);
 assert.equal(blocksNewInteractions(act(both,a,'unblock')),true);
 assert.equal(blocksNewInteractions(act(act(both,a,'unblock'),b,'unblock')),false);
 assert.deepEqual(act(first,b,'block',randomUUID()),first); // cannot probe private block
 assert.equal(act(first,a,'unblock').status,'none');
 assert.equal(act(friends,'third','remove').status,'friends');
});
