// Isolated, real Firestore transactions for the private #61 foundation.
// No HTTP routes or production project credentials.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {createFriendStore} from '../server/src/friends/store.js';
import {createFriendIdentity} from '../server/src/friends/identity.js';
import {createFriendRetention,retryWindow} from '../server/src/friends/retention.js';
import {pairKey,requestLifetime,cooldownLifetime} from '../server/src/friends/relationship.js';

const require=createRequire(new URL('../server/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {getAuth}=require('firebase-admin/auth');

test('AR-022.3 private foundation: Firestore pair/receipt transactions, consent, caps, blocking and retries',async()=>{
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8088','Only isolated emulator allowed');
 const app=initializeApp({projectId:'demo-arcade-acceptance'},'friend-foundation-'+randomUUID()),db=getFirestore(app);
 let now=Date.UTC(2026,11,27);
 const store=createFriendStore(db,{clock:()=>now});
 const [a,b,c,d,e,f]=Array.from({length:6},()=>randomUUID());
 async function consent(uid,discoverable=true){
  await Promise.all([
   db.collection('arcadeSocialProfiles').doc(uid).set({displayName:'Same Name',revision:1}),
   db.collection('arcadeFriendPreferences').doc(uid).set({discoverable,revision:1}),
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
  assert.notEqual(winningId,id);
  assert.notEqual(winningId,reverse);
  for(const [actor,receipt] of [[a,one],[b,two]]){
   const page=await store.listSent(actor);
   assert.deepEqual(page,{items:[receipt],next:null});
  }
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
  // The sender's view has no incoming handle or target-dependent status;
  // blocking/acceptance do not alter its visible receipt.
  const all=await store.listSent(a);
  assert.equal(all.items.length,5);
  for(const item of all.items)assert.deepEqual(Object.keys(item).sort(),['createdAt','expiresAt','id']);
  assert.ok(all.items.some(item=>item.id===one.id));
  assert.deepEqual(await store.listSent(c),{items:[],next:null});
  const first=await store.listSent(a,{limit:2});
  const second=await store.listSent(a,{limit:2,cursor:first.next});
  const third=await store.listSent(a,{limit:2,cursor:second.next});
  assert.deepEqual([...first.items,...second.items,...third.items],all.items);
  assert.equal(third.next,null);
  await assert.rejects(store.listSent(a,{limit:100}),{status:400});
  await assert.rejects(store.listSent(a,null),{status:400});
  await assert.rejects(store.listSent(a,{uid:b}),{status:400});
  await assert.rejects(store.listSent(a,{cursor:{expiresAt:now,id:'bad'}}),{status:400});
  await store.cancel(a,missing.id);await store.cancel(a,missing.id);
  assert.equal((await store.listSent(a)).items.some(item=>item.id===missing.id),false);
  await store.change(a,b,{type:'unblock'});assert.deepEqual((await pair(a,b)).blockedBy,[b]);
  await store.change(b,a,{type:'unblock'});assert.deepEqual((await pair(a,b)).blockedBy,[]);
  now+=cooldownLifetime;
  const cancelled=await store.send(a,randomUUID(),b);
  await store.cancel(a,cancelled.id);
  assert.equal((await pair(a,b)).status,'none');
  const either=await store.send(c,randomUUID(),d); // opted-out sender can request
  assert.equal((await pair(c,d)).status,'pending');
  const received=(await pair(c,d)).request;
  assert.notEqual(received.id,either.id);
  await store.change(d,c,{type:'decline',requestId:received.id});
  assert.deepEqual(await store.listSent(c),{items:[either],next:null});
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
  const firstReceived=await store.listParticipants(inboundTarget,'received',{limit:3});
  const secondReceived=await store.listParticipants(inboundTarget,'received',{limit:3,cursor:firstReceived.next});
  const thirdReceived=await store.listParticipants(inboundTarget,'received',{limit:4,cursor:secondReceived.next});
  assert.equal(thirdReceived.next,null);
  assert.equal(new Set([...firstReceived.items,...secondReceived.items,...thirdReceived.items].map(item=>item.id)).size,10);
  assert.deepEqual(await store.listParticipants(senders[10],'received'),{items:[],next:null});
  now+=requestLifetime;
  assert.deepEqual(await store.listSent(a),{items:[],next:null});
  assert.deepEqual(await store.listParticipants(inboundTarget,'received'),{items:[],next:null});

 }finally{await db.terminate();await deleteApp(app);}
});

test('AR-022.3 private identity and consent: verified Auth accounts, explicit default-off and revisioned preference',async()=>{
 assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099','Only isolated emulator allowed');
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8088','Only isolated emulator allowed');
 const app=initializeApp({projectId:'demo-arcade-acceptance'},'friend-consent-'+randomUUID());
 const db=getFirestore(app),auth=getAuth(app),identity=createFriendIdentity(auth),store=createFriendStore(db);
 // The same token-to-actor step as friends/http.js, without its response delay.
 const as=(method,...bound)=>async(token,...args)=>store[method](await identity.actorForToken(token),...args,...bound);
 const self={getPreference:as('getPreference'),putPreference:as('putPreference'),listSent:as('listSent'),cancelSent:as('cancel'),
  listParticipants:as('listParticipants'),changeRelationship:as('changeByHandle',identity.isVerifiedAccount)};
 const password=randomUUID();
 async function account(verified=true){
  const email=randomUUID()+'@example.test';
  const user=await auth.createUser({email,password,emailVerified:verified});
  const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local-test',{
   method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})
  });
  assert.equal(response.status,200);
  return {uid:user.uid,email,token:(await response.json()).idToken};
 }
 try{
  const [a,b,c,d]=await Promise.all([account(),account(),account(false),account()]);
  assert.equal(await identity.actorForToken(a.token),a.uid);
  assert.equal(await identity.candidateForEmail(b.email),b.uid);
  assert.equal(await identity.candidateForEmail(c.email),null);
  await assert.rejects(identity.actorForToken(c.token),{status:401});
  assert.equal(await identity.candidateForEmail(randomUUID()+'@example.test'),null);
  assert.deepEqual(await self.getPreference(a.token),{discoverable:false,revision:0});
  await assert.rejects(self.getPreference(c.token),{status:401});
  assert.deepEqual(await self.getPreference(b.token),{discoverable:false,revision:0});
  await Promise.all([a,b].map(user=>db.collection('arcadeSocialProfiles').doc(user.uid).set({displayName:'Same Name',revision:1})));
  await assert.rejects(store.send(a.uid,randomUUID(),b.uid),{status:409});
  // Explicit opt-out is a saved choice but never permits inbound delivery.
  assert.deepEqual(await self.putPreference(a.token,{discoverable:false,baseRevision:0}),{discoverable:false,revision:1});
  await store.send(a.uid,randomUUID(),b.uid);
  assert.equal((await db.collection('arcadeFriendPairs').doc(pairKey(a.uid,b.uid)).get()).exists,false);
  const outcomes=await Promise.allSettled([true,false].map(discoverable=>self.putPreference(b.token,{discoverable,baseRevision:0})));
  assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,1);
  assert.deepEqual(outcomes.find(r=>r.status==='rejected').reason.code,'revision_conflict');
  const current=await self.getPreference(b.token);
  await self.putPreference(b.token,{discoverable:true,baseRevision:current.revision});
  const sent=await store.send(a.uid,randomUUID(),await identity.candidateForEmail(b.email));
  assert.deepEqual(Object.keys(sent).sort(),['createdAt','expiresAt','id']);
  assert.equal((await db.collection('arcadeFriendPairs').doc(pairKey(a.uid,b.uid)).get()).data().status,'pending');
  assert.deepEqual(await self.listSent(b.token),{items:[],next:null});
  await self.cancelSent(b.token,sent.id); // guessing another sender's receipt has no effect
  assert.ok((await self.listSent(a.token)).items.some(item=>item.id===sent.id));
  await assert.rejects(self.cancelSent(c.token,sent.id),{status:401});
  const received=await self.listParticipants(b.token,'received');
  assert.equal(received.items.length,1);
  const handle=received.items[0].id;
  assert.notEqual(handle,sent.id);
  assert.deepEqual(Object.keys(received.items[0]).sort(),['createdAt','displayName','expiresAt','id']);
  assert.equal(received.items[0].displayName,'Same Name');
  assert.deepEqual(await self.listParticipants(a.token,'received'),{items:[],next:null});
  assert.deepEqual(await self.listParticipants(d.token,'received'),{items:[],next:null});
  await self.changeRelationship(d.token,{type:'accept',id:handle});
  await self.changeRelationship(a.token,{type:'accept',id:handle});
  assert.deepEqual(await self.listParticipants(b.token,'received'),received);
  await assert.rejects(self.changeRelationship(b.token,{type:'accept',id:handle,uid:a.uid}),{status:400});
  await assert.rejects(self.listParticipants(c.token,'received'),{status:401});
  await Promise.all([self.changeRelationship(b.token,{type:'accept',id:handle}),self.changeRelationship(b.token,{type:'accept',id:handle})]);
  assert.deepEqual(await self.listParticipants(b.token,'received'),{items:[],next:null});
  for(const token of [a.token,b.token])assert.deepEqual(await self.listParticipants(token,'friends'),{items:[{id:handle,displayName:'Same Name'}],next:null});
  await db.collection('arcadeSocialProfiles').doc(b.uid).set({displayName:'Updated Name',revision:2});
  assert.deepEqual(await self.listParticipants(a.token,'friends'),{items:[{id:handle,displayName:'Updated Name'}],next:null});
  await self.changeRelationship(d.token,{type:'remove',id:handle});
  assert.equal((await self.listParticipants(a.token,'friends')).items.length,1);
  await self.changeRelationship(b.token,{type:'block',id:handle});
  assert.deepEqual(await self.listParticipants(a.token,'friends'),{items:[],next:null});
  assert.deepEqual(await self.listParticipants(a.token,'blocked'),{items:[],next:null});
  assert.deepEqual(await self.listParticipants(b.token,'blocked'),{items:[{id:handle,displayName:'Same Name'}],next:null});
  await self.changeRelationship(a.token,{type:'unblock',id:handle});
  assert.equal((await self.listParticipants(b.token,'blocked')).items.length,1);
  await self.changeRelationship(b.token,{type:'unblock',id:handle});
  assert.deepEqual(await self.listParticipants(b.token,'blocked'),{items:[],next:null});
  assert.deepEqual(await self.listParticipants(b.token,'friends'),{items:[],next:null});
  // Acceptance closed the sender's receipt; removal and blocking do not reopen it.
  assert.equal((await self.listSent(a.token)).items.some(item=>item.id===sent.id),false);
  await db.collection('arcadeSocialProfiles').doc(d.uid).set({displayName:'Third Friend',revision:1});
  await self.putPreference(d.token,{discoverable:false,baseRevision:0});
  await store.send(d.uid,randomUUID(),b.uid);
  const thirdHandle=(await self.listParticipants(b.token,'received')).items[0].id;
  await auth.updateUser(d.uid,{disabled:true});
  await self.changeRelationship(b.token,{type:'accept',id:thirdHandle});
  assert.equal((await self.listParticipants(b.token,'received')).items.length,1);
  await auth.updateUser(d.uid,{disabled:false});
  await self.changeRelationship(b.token,{type:'accept',id:thirdHandle});
  assert.equal((await self.listParticipants(b.token,'friends')).items.length,1);
  await self.changeRelationship(b.token,{type:'remove',id:thirdHandle});
  assert.deepEqual(await self.listParticipants(b.token,'friends'),{items:[],next:null});
  assert.deepEqual(await self.listParticipants(b.token,'blocked'),{items:[],next:null});
  await self.changeRelationship(b.token,{type:'block',id:thirdHandle});
  await self.changeRelationship(b.token,{type:'block',id:handle});
  const blockPage=await self.listParticipants(b.token,'blocked',{limit:1});
  const blockPage2=await self.listParticipants(b.token,'blocked',{limit:1,cursor:blockPage.next});
  assert.deepEqual(new Set([...blockPage.items,...blockPage2.items].map(item=>item.id)),new Set([thirdHandle,handle]));
  assert.equal(blockPage2.next,null);
  await self.changeRelationship(b.token,{type:'unblock',id:thirdHandle});
  await self.changeRelationship(b.token,{type:'unblock',id:handle});
  assert.deepEqual(await self.listParticipants(b.token,'blocked'),{items:[],next:null});
  const changed=randomUUID()+'@example.test';
  await auth.updateUser(b.uid,{email:changed,emailVerified:true});
  assert.equal(await identity.candidateForEmail(b.email),null);
  assert.equal(await identity.candidateForEmail(changed),b.uid);
  await assert.rejects(identity.actorForToken(b.token),{status:401});
  await assert.rejects(self.getPreference(b.token),{status:401});
  await auth.updateUser(a.uid,{disabled:true});
  await assert.rejects(identity.actorForToken(a.token),{status:401});
  await assert.rejects(self.listSent(a.token),{status:401});
  assert.equal(await identity.candidateForEmail(a.email),null);
 }finally{await db.terminate();await deleteApp(app);}
});


test('AR-022.3 retention: bounded private cleanup rechecks state and keeps accepted and blocked pairs',async()=>{
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8088','Only isolated emulator allowed');
 const app=initializeApp({projectId:'demo-arcade-acceptance'},'friend-retention-'+randomUUID()),db=getFirestore(app);
 let now=Date.UTC(2026,11,27),start=now;
 const store=createFriendStore(db,{clock:()=>now}),retention=createFriendRetention(db,{clock:()=>now});
 const [actor,accepted,blocked,pending,declined,cancelled,outsider]=Array.from({length:7},()=>randomUUID());
 const pair=target=>db.collection('arcadeFriendPairs').doc(pairKey(actor,target));
 try{
  await Promise.all([actor,accepted,blocked,pending,declined,cancelled,outsider].map(async uid=>{
   await db.collection('arcadeSocialProfiles').doc(uid).set({displayName:'Same Name',revision:1});
   await store.putPreference(uid,{discoverable:true,baseRevision:0});
  }));
  for(const target of [accepted,blocked,pending,declined,cancelled]){
   const receipt=await store.send(actor,randomUUID(),target);
   const handle=(await pair(target).get()).data().request.id;
   if(target===accepted)await store.change(target,actor,{type:'accept',requestId:handle});
   if(target===blocked)await store.change(target,actor,{type:'block',requestId:handle});
   if(target===declined)await store.change(target,actor,{type:'decline',requestId:handle});
   if(target===cancelled)await store.cancel(actor,receipt.id);
  }
  now=start+cooldownLifetime+retryWindow-1;
  assert.deepEqual(await retention.cleanupPairs(actor),{examined:0,removed:0});
  now++;
  assert.deepEqual(await retention.cleanupPairs(outsider),{examined:0,removed:0});
  assert.deepEqual(await retention.cleanupPairs(actor,1),{examined:1,removed:1});
  assert.deepEqual(await retention.cleanupPairs(actor),{examined:1,removed:1});
  assert.equal((await pair(declined).get()).exists,false);
  assert.equal((await pair(cancelled).get()).exists,false);
  assert.ok((await pair(pending).get()).exists);
  now=start+requestLifetime+retryWindow-1;
  assert.deepEqual(await retention.cleanupReceipts(actor),{examined:0,removed:0});
  assert.deepEqual(await retention.cleanupLedgers(actor),{examined:2,removed:1});
  now++;
  assert.deepEqual(await retention.cleanupReceipts(actor,2),{examined:2,removed:2});
  assert.deepEqual(await retention.cleanupReceipts(actor),{examined:3,removed:3});
  assert.deepEqual(await store.listSent(actor),{items:[],next:null});
  // Corrupted stale hints never delete an accepted or blocked relationship.
  await Promise.all([accepted,blocked].map(target=>pair(target).update({purgeAfter:now})));
  assert.deepEqual(await retention.cleanupPairs(actor),{examined:2,removed:0});
  assert.equal((await pair(accepted).get()).data().purgeAfter,null);
  assert.equal((await pair(blocked).get()).data().purgeAfter,null);
  now=start+requestLifetime+cooldownLifetime+retryWindow;
  assert.deepEqual(await retention.cleanupPairs(actor),{examined:1,removed:1});
  assert.equal((await pair(pending).get()).exists,false);
  assert.equal((await pair(accepted).get()).data().status,'friends');
  assert.equal((await pair(blocked).get()).data().blockedBy.length,1);
  await assert.rejects(retention.cleanupReceipts(actor,100),{status:400});
  await assert.rejects(retention.cleanupLedgers('nested/path'),{status:400});
  assert.equal((await db.collection('arcadeSocialProfiles').doc(actor).get()).exists,true);
 }finally{await db.terminate();await deleteApp(app);}
});

test('AR-022.3 private rate reservation: concurrent replay, cap and cancellation precede target lookup',async()=>{
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8088','Only isolated emulator allowed');
 assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099','Only isolated emulator allowed');
 const app=initializeApp({projectId:'demo-arcade-acceptance'},'friend-reservation-'+randomUUID());
 const db=getFirestore(app),auth=getAuth(app),store=createFriendStore(db),identity=createFriendIdentity(auth);
 try{
  const sender=await auth.createUser({email:randomUUID()+'@example.test',emailVerified:true});
  const recipient=await auth.createUser({email:randomUUID()+'@example.test',emailVerified:true});
  const other=await auth.createUser({email:randomUUID()+'@example.test',emailVerified:true});
  for(const uid of [sender.uid,recipient.uid,other.uid]){
   await db.collection('arcadeSocialProfiles').doc(uid).set({displayName:'Player',revision:1});
   await store.putPreference(uid,{discoverable:true,baseRevision:0});
  }
  let lookups=0;
  const resolve=async()=>{lookups++;return identity.candidateForEmail(recipient.email);};
  const id=randomUUID();
  const receipts=await Promise.all(Array.from({length:4},()=>store.sendWithLookup(sender.uid,id,resolve)));
  assert.equal(lookups,1);
  for(const receipt of receipts)assert.deepEqual(receipt,receipts[0]);
  const pair=await db.collection('arcadeFriendPairs').doc(pairKey(sender.uid,recipient.uid)).get();
  assert.equal(pair.data().request.expiresAt,receipts[0].expiresAt);
  const cancelledId=randomUUID();
  await store.sendWithLookup(sender.uid,cancelledId,async()=>{
   await store.cancel(sender.uid,cancelledId);
   lookups++;return identity.candidateForEmail(other.email);
  });
  assert.equal((await db.collection('arcadeFriendPairs').doc(pairKey(sender.uid,other.uid)).get()).exists,false);
  const burst=await Promise.allSettled(Array.from({length:5},()=>store.sendWithLookup(sender.uid,randomUUID(),resolve)));
  assert.equal(burst.filter(r=>r.status==='fulfilled').length,3);
  assert.ok(burst.filter(r=>r.status==='rejected').every(r=>r.reason.status===429));
  assert.equal(lookups,5);
  assert.equal((await store.listSent(sender.uid)).items.some(r=>r.id===cancelledId),false);
  assert.equal((await store.listParticipants(recipient.uid,'received')).items.length,1);
 }finally{await db.terminate();await deleteApp(app);}
});

test('AR-022.3 private deactivation: tombstone hides contacts, fences in-flight actions and bounds deletion',async()=>{
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8088','Only isolated emulator allowed');
 const {createFriendDeactivation}=await import('../server/src/friends/deactivation.js');
 const {createSocialProfileStore}=await import('../server/src/social-profile.js');
 const app=initializeApp({projectId:'demo-arcade-acceptance'},'friend-deactivation-'+randomUUID());
 const db=getFirestore(app),store=createFriendStore(db),deactivation=createFriendDeactivation(db),profiles=createSocialProfileStore(db);
 const [a,b,c,d,e]=Array.from({length:5},()=>randomUUID());
 try{
  for(const uid of [a,b,c,d,e]){
   await profiles.put(uid,{displayName:'Player',baseRevision:0});
   await store.putPreference(uid,{discoverable:true,baseRevision:0});
  }
  await store.send(a,randomUUID(),b);
  const friend=(await store.listParticipants(b,'received')).items[0];
  await store.changeByHandle(b,{type:'accept',id:friend.id},async()=>true);
  assert.equal((await store.listParticipants(b,'friends')).items.length,1);
  const incoming=await store.send(c,randomUUID(),a);
  await store.send(a,randomUUID(),d);
  const pending=(await store.listParticipants(d,'received')).items[0];
  await store.send(c,randomUUID(),d); // unrelated pair must survive cleanup
  const unrelated=await db.collection('arcadeFriendPairs').doc(pairKey(c,d)).get();
  await assert.rejects(deactivation.cleanup(a,1),{status:409});
  // Simulate the cross-service window: Auth verified just before deactivation.
  await store.changeByHandle(d,{type:'accept',id:pending.id},async()=>{await deactivation.begin(a);return true;});
  assert.equal((await db.collection('arcadeFriendPairs').doc(pairKey(a,d)).get()).data().status,'pending');
  await deactivation.begin(a); // idempotent
  assert.deepEqual(await store.listParticipants(b,'friends'),{items:[],next:null});
  assert.equal((await store.listParticipants(d,'received')).items.length,1);
  for(const operation of [
   ()=>profiles.put(a,{displayName:'Stale',baseRevision:0}),
   ()=>store.putPreference(a,{discoverable:true,baseRevision:0}),
   ()=>store.getPreference(a),()=>store.listSent(a),()=>store.listParticipants(a,'friends'),
   ()=>store.changeByHandle(a,{type:'remove',id:friend.id},async()=>true),
   ()=>store.cancel(a,randomUUID()),
   ()=>store.sendWithLookup(a,randomUUID(),()=>assert.fail('tombstoned sender resolution')),
  ])await assert.rejects(operation(),{status:401});
  // A target deactivated during external resolution must never receive a request.
  await store.sendWithLookup(e,randomUUID(),async()=>{await deactivation.begin(c);return c;});
  assert.equal((await db.collection('arcadeFriendPairs').doc(pairKey(c,e)).get()).exists,false);
  const oldReceipts=await store.listSent(e);
  assert.equal(oldReceipts.items.length,1);
  for(let i=0;i<3;i++){
   const batch=await deactivation.cleanup(a,1);
   assert.equal(batch.pairs.examined,1);assert.equal(batch.pairs.removed,1);
   assert.ok(batch.receipts.examined<=1);
  }
  assert.deepEqual(await deactivation.cleanup(a,1),{invitations:{examined:0,removed:0},pairs:{examined:0,removed:0},receipts:{examined:0,removed:0},ledgersRemoved:0});
  assert.equal((await db.collection('arcadeFriendTombstones').doc(a).get()).exists,true);
  assert.equal((await db.collection('arcadeSocialProfiles').doc(a).get()).exists,false);
  assert.equal((await db.collection('arcadeFriendPreferences').doc(a).get()).exists,false);
  assert.equal((await db.collection('arcadeFriendSenders').doc(c).collection('receipts').doc(incoming.id).get()).exists,true);
  assert.deepEqual((await db.collection('arcadeFriendPairs').doc(pairKey(c,d)).get()).data(),unrelated.data());
  assert.deepEqual(await store.listSent(e),oldReceipts);
 }finally{await db.terminate();await deleteApp(app);}
});
