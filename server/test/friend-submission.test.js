import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createFriendStore} from '../src/friends/store.js';
import {requestLifetime} from '../src/friends/relationship.js';

// Minimal transaction seam for sequencing; real contention is exercised by
// the isolated Firestore acceptance test.
function fixture(){
  const records=new Map(),now=Date.UTC(2026,11,28);
  for(const uid of ['sender','recipient']){
    records.set('arcadeSocialProfiles/'+uid,{displayName:'Player',revision:1});
    records.set('arcadeFriendPreferences/'+uid,{discoverable:true,revision:1});
  }
  const collection=path=>({doc:id=>({id,path:path+'/'+id,collection:name=>collection(path+'/'+id+'/'+name)})});
  const db={collection,async runTransaction(fn){
    const writes=[];
    const result=await fn({
      get:async ref=>({exists:records.has(ref.path),data:()=>structuredClone(records.get(ref.path))}),
      create:(ref,value)=>{assert.equal(records.has(ref.path),false);writes.push([ref.path,value]);},
      set:(ref,value)=>writes.push([ref.path,value]),
      update:(ref,value)=>writes.push([ref.path,{...records.get(ref.path),...value}]),
    });
    for(const [path,value] of writes)records.set(path,structuredClone(value));
    return result;
  }};
  return {store:createFriendStore(db,{clock:()=>now}),records,now};
}

test('reserve sender budget before target resolution; retries and capped requests do not look up an address',async()=>{
  const {store,records,now}=fixture();
  let lookups=0;
  const lookup=async()=>{
    lookups++;
    assert.equal(records.get('arcadeFriendSenders/sender').attempts.length,lookups);
    return 'recipient';
  };
  const id=randomUUID(),receipt=await store.sendWithLookup('sender',id,lookup);
  assert.deepEqual(receipt,{id,createdAt:now,expiresAt:now+requestLifetime});
  assert.deepEqual(await store.sendWithLookup('sender',id,lookup),receipt);
  for(let i=0;i<4;i++)await store.sendWithLookup('sender',randomUUID(),lookup);
  await assert.rejects(store.sendWithLookup('sender',randomUUID(),lookup),{status:429});
  assert.equal(lookups,5);
});

test('cancellation during lookup prevents delivery and keeps the sender reservation spent',async()=>{
  const {store,records,now}=fixture();
  const id=randomUUID(),receipt=await store.sendWithLookup('sender',id,async()=>{
    await store.cancel('sender',id);
    return 'recipient';
  });
  assert.deepEqual(receipt,{id,createdAt:now,expiresAt:now+requestLifetime});
  assert.equal([...records.keys()].some(key=>key.startsWith('arcadeFriendPairs/')),false);
  assert.equal(records.get('arcadeFriendSenders/sender').attempts.length,1);
  assert.deepEqual(await store.sendWithLookup('sender',id,()=>assert.fail('retry must not look up')),receipt);
});

test('confirmation is checked before lookup and again before recipient delivery',async()=>{
  const {store,records}=fixture();
  records.delete('arcadeFriendPreferences/sender');
  await assert.rejects(store.sendWithLookup('sender',randomUUID(),()=>assert.fail('unconfirmed lookup')),{status:409});
  records.set('arcadeFriendPreferences/sender',{discoverable:false,revision:1});
  await store.sendWithLookup('sender',randomUUID(),async()=>{
    records.delete('arcadeFriendPreferences/sender');
    return 'recipient';
  });
  assert.equal([...records.keys()].some(key=>key.startsWith('arcadeFriendPairs/')),false);
});

test('provider interruption does not reopen lookup capacity for repeated receipt IDs',async()=>{
  const {store,records,now}=fixture();
  const id=randomUUID();
  await assert.rejects(store.sendWithLookup('sender',id,async()=>{throw Error('internal failure');}),{status:503,message:'Friend request service unavailable.'});
  assert.deepEqual(await store.sendWithLookup('sender',id,()=>assert.fail('retry must not look up')),
    {id,createdAt:now,expiresAt:now+requestLifetime});
  assert.equal(records.get('arcadeFriendSenders/sender').attempts.length,1);
  assert.equal([...records.keys()].some(key=>key.startsWith('arcadeFriendPairs/')),false);
});

test('a stale in-flight lookup cannot deliver through a replaced receipt generation',async()=>{
  const {store,records}=fixture();
  const id=randomUUID();
  await store.sendWithLookup('sender',id,async()=>{
    const path='arcadeFriendSenders/sender/receipts/'+id;
    records.set(path,{...records.get(path),submissionClaim:randomUUID()});
    return 'recipient';
  });
  assert.equal([...records.keys()].some(key=>key.startsWith('arcadeFriendPairs/')),false);
});
