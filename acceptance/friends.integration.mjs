// Isolated, real Firestore transactions for the private #61 foundation.
// No HTTP routes or production project credentials.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {createFriendStore} from '../server/src/friends/store.js';
import {pairKey,requestLifetime,cooldownLifetime} from '../server/src/friends/relationship.js';

const require=createRequire(new URL('../server/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');

test('AR-022.3 private foundation: Firestore pair/receipt transactions, consent, caps, blocking and retries',async()=>{
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8088','Only isolated emulator allowed');
 const app=initializeApp({projectId:'demo-arcade-acceptance'},'friend-foundation-'+randomUUID()),db=getFirestore(app);
 let now=Date.UTC(2026,11,27);
 const store=createFriendStore(db,{clock:()=>now});
 const [a,b,c,d,e,f]=Array.from({length:6},()=>randomUUID());
 async function consent(uid,discoverable=true){
  await Promise.all([
   db.collection('arcadeSocialProfiles').doc(uid).set({displayName:'Same Name',revision:1}),
   db.collection('arcadeFriendPreferences').doc(uid).set({discoverable}),
  ]);
 }
 const pair=async(x,y)=>(await db.collection('arcadeFriendPairs').doc(pairKey(x,y)).get()).data();
 try{
  await Promise.all([consent(a),consent(b),consent(c,false),consent(d),consent(f)]);
  await assert.rejects(store.send(e,randomUUID(),a),{status:409});
  const id=randomUUID(),reverse=randomUUID();
  const [one,two]=await Promise.all([store.send(a,id,b),store.send(b,reverse,a)]);
  assert.deepEqual(Object.keys(one).sort(),['createdAt','expiresAt','id']);
  assert.deepEqual(Object.keys(two).sort(),Object.keys(one).sort());
  assert.deepEqual(await store.send(a,id,b),one);
  const pending=await pair(a,b);
  assert.equal(pending.status,'pending');assert.equal(pending.members.length,2);
  const {from,to,id:winningId}=pending.request;
  assert.equal((await store.change(from,to,{type:'accept',requestId:winningId})).status,'pending');
  const [accepted,duplicate]=await Promise.all([store.change(to,from,{type:'accept',requestId:winningId}),store.change(to,from,{type:'accept',requestId:winningId})]);
  assert.equal(accepted.status,'friends');assert.equal(duplicate.status,'friends');
  const [blockA,blockB]=await Promise.all([store.change(a,b,{type:'block',requestId:winningId}),store.change(b,a,{type:'block',requestId:winningId})]);
  assert.equal(blockA.status,'none');assert.equal(blockB.status,'none');
  assert.deepEqual((await pair(a,b)).blockedBy,[a,b].sort());
  const blocked=await store.send(a,randomUUID(),b);
  const optedOut=await store.send(a,randomUUID(),c);
  const missing=await store.send(a,randomUUID(),null);
  const self=await store.send(a,randomUUID(),a);
  for(const r of [blocked,optedOut,missing,self]){
   assert.deepEqual(Object.keys(r).sort(),['createdAt','expiresAt','id']);
   assert.equal(r.expiresAt-r.createdAt,requestLifetime);
  }
  assert.equal(await pair(a,c),undefined);
  await assert.rejects(store.send(a,randomUUID(),d),{status:429});
  await store.cancel(a,missing.id);await store.cancel(a,missing.id);
  await store.change(a,b,{type:'unblock'});assert.deepEqual((await pair(a,b)).blockedBy,[b]);
  await store.change(b,a,{type:'unblock'});assert.deepEqual((await pair(a,b)).blockedBy,[]);
  now+=cooldownLifetime;
  const cancelled=await store.send(a,randomUUID(),b);
  await store.cancel(a,cancelled.id);
  assert.equal((await pair(a,b)).status,'none');
  const either=await store.send(c,randomUUID(),d); // opted-out sender can request
  assert.equal((await pair(c,d)).status,'pending');
  await store.change(d,c,{type:'decline',requestId:either.id});
  assert.equal((await pair(c,d)).status,'none');
  // Simultaneous attempts from one sender cannot exceed its remaining daily budget.
  const burst=await Promise.allSettled(Array.from({length:8},()=>store.send(f,randomUUID(),null)));
  assert.equal(burst.filter(x=>x.status==='fulfilled').length,5);
  assert.ok(burst.filter(x=>x.status==='rejected').every(x=>x.reason.status===429));
  const inboundTarget=randomUUID();
  const senders=Array.from({length:11},()=>randomUUID());
  await Promise.all([consent(inboundTarget),...senders.map(uid=>consent(uid))]);
  for(const uid of senders){
   const response=await store.send(uid,randomUUID(),inboundTarget);
   assert.deepEqual(Object.keys(response).sort(),['createdAt','expiresAt','id']);
  }
  const actual=await Promise.all(senders.map(uid=>pair(uid,inboundTarget)));
  assert.equal(actual.filter(value=>value?.status==='pending').length,10);
  assert.equal(actual[10],undefined); // recipient cap invisible to sender

 }finally{await db.terminate();await deleteApp(app);}
});
