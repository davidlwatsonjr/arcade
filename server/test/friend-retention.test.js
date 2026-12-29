import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {newPair,transition,requestLifetime,cooldownLifetime} from '../src/friends/relationship.js';
import {pairPurgeAfter,receiptPurgeAfter,ledgerExpired,retryWindow} from '../src/friends/retention.js';

const a='a',b='b',id=randomUUID(),now=1000;
const pending=transition(newPair(a,b),a,{type:'send',requestId:id},now);
const friends=transition(pending,b,{type:'accept',requestId:id},now);
test('empty and naturally expired pending pairs remain through cooldown and retry; accepted and blocked pairs never expire',()=>{
  assert.equal(pairPurgeAfter(pending),now+requestLifetime+cooldownLifetime+retryWindow);
  const cancelled=transition(pending,a,{type:'cancel',requestId:id},now);
  assert.equal(pairPurgeAfter(cancelled),now+cooldownLifetime+retryWindow);
  assert.equal(pairPurgeAfter(friends),null);
  assert.equal(pairPurgeAfter(transition(friends,a,{type:'block',requestId:id},now)),null);
  assert.equal(pairPurgeAfter({status:'none',cooldownUntil:now,blockedBy:null}),null);
  assert.equal(pairPurgeAfter(newPair(a,b)),null);
});
test('all sender receipts retain the same expiry plus retry window, including cancelled receipts',()=>{
  const expiresAt=now+requestLifetime;
  assert.equal(receiptPurgeAfter({expiresAt,cancelled:false}),expiresAt+retryWindow);
  assert.equal(receiptPurgeAfter({expiresAt,cancelled:true}),expiresAt+retryWindow);
  assert.equal(receiptPurgeAfter({expiresAt:'1000'}),null);
});
test('ledgers are removed only after rolling month inactivity, malformed ledgers fail closed',()=>{
  assert.equal(ledgerExpired({attempts:[now,now+1]},now+requestLifetime),false);
  assert.equal(ledgerExpired({attempts:[now,now+1]},now+1+requestLifetime),true);
  assert.equal(ledgerExpired({attempts:['1000']},now+requestLifetime),false);
  assert.equal(ledgerExpired(null,now),false);
});
