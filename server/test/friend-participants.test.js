import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {newPair,transition,requestLifetime} from '../src/friends/relationship.js';
import {participantView,canAct,parseParticipantPage} from '../src/friends/participants.js';

const a='alice',b='bob',c='third',id=randomUUID(),now=1000;
const pending=transition(newPair(a,b),a,{type:'send',requestId:id},now);
const friends=transition(pending,b,{type:'accept',requestId:id},now);
const profile={displayName:'Same Name',revision:1,email:'private@example.test',uid:a};
test('participant projections expose only consented names and opaque handles',()=>{
  assert.deepEqual(participantView(pending,b,'received',now,profile),{id,displayName:'Same Name',createdAt:now,expiresAt:now+requestLifetime});
  assert.equal(participantView(pending,a,'received',now,profile),null);
  assert.equal(participantView(pending,c,'received',now,profile),null);
  assert.equal(participantView(pending,b,'received',now+requestLifetime,profile),null);
  assert.deepEqual(participantView(friends,a,'friends',now,profile),{id,displayName:'Same Name'});
  assert.deepEqual(participantView(friends,b,'friends',now,{displayName:'private@example.test',revision:1}),{id,displayName:'Player'});
  assert.equal(participantView(friends,c,'friends',now,profile),null);
  const blocked=transition(friends,a,{type:'block',requestId:id},now);
  assert.equal(participantView(blocked,b,'blocked',now,profile),null);
  assert.deepEqual(participantView(blocked,a,'blocked',now,profile),{id,displayName:'Same Name'});
  assert.equal(participantView(blocked,a,'friends',now,profile),null);
});
test('authorization rechecks handle, actor, expiry and current state',()=>{
  assert.equal(canAct(pending,b,'accept',id,now),true);
  assert.equal(canAct(pending,a,'accept',id,now),false);
  assert.equal(canAct(pending,c,'block',id,now),false);
  assert.equal(canAct(pending,b,'accept',id,now+requestLifetime),false);
  assert.equal(canAct(pending,b,'decline',randomUUID(),now),false);
  assert.equal(canAct(friends,a,'remove',id,now),true);
  const cancelled=transition(pending,a,{type:'cancel',requestId:id},now);
  assert.equal(canAct(cancelled,b,'block',id,now),true);
  assert.equal(canAct(cancelled,a,'block',id,now),false);
  const blocked=transition(friends,a,{type:'block',requestId:id},now);
  assert.equal(canAct(blocked,a,'unblock',id,now),true);
  assert.equal(canAct(blocked,b,'unblock',id,now),false);
  assert.equal(canAct(blocked,b,'block',id,now),true);
});
test('page inputs reject identity injection, malformed cursor and unbounded request',()=>{
  assert.deepEqual(parseParticipantPage('friends',{}),{limit:20,cursor:null});
  assert.deepEqual(parseParticipantPage('received',{limit:1,cursor:{id,expiresAt:now}}),{limit:1,cursor:{id,expiresAt:now}});
  for(const page of [null,{limit:21},{uid:a},{cursor:{id,uid:a}},{cursor:{id:'bad'}},{cursor:{id,expiresAt:now}}])
    assert.throws(()=>parseParticipantPage('friends',page),{status:400});
});
