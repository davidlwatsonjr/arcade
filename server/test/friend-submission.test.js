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
  const snapshot=ref=>({ref,exists:records.has(ref.path),data:()=>structuredClone(records.get(ref.path))});
  const collection=path=>{
    const query=(filter=()=>true,bound=Infinity)=>({
      where:(field,operation,value)=>{
        const matches={'array-contains':found=>found?.includes(value),'==':found=>found===value,'>':found=>found>value}[operation];
        assert.ok(matches,'Unsupported fixture query');
        return query(record=>filter(record)&&matches(field.split('.').reduce((found,key)=>found?.[key],record)),bound);
      },
      limit:count=>query(filter,count),
      get:async()=>{
        const docs=[...records.entries()].filter(([key,value])=>
          key.startsWith(path+'/')&&!key.slice(path.length+1).includes('/')&&filter(value))
          .slice(0,bound).map(([key])=>snapshot(doc(key.slice(path.length+1))));
        return {docs,size:docs.length};
      },
    });
    const doc=id=>{const ref={id,path:path+'/'+id,collection:name=>collection(path+'/'+id+'/'+name)};return {...ref,get:async()=>snapshot(ref)};};
    return {doc,...query()};
  };
  const db={collection,async runTransaction(fn){
    const writes=[];
    const result=await fn({
      get:async ref=>ref.path?snapshot(ref):ref.get(),
      create:(ref,value)=>{assert.equal(records.has(ref.path),false);writes.push([ref.path,value]);},
      set:(ref,value)=>writes.push([ref.path,value]),
      update:(ref,value)=>writes.push([ref.path,{...records.get(ref.path),...value}]),
      delete:ref=>writes.push([ref.path,undefined]),
    });
    for(const [path,value] of writes){if(value===undefined)records.delete(path);else records.set(path,structuredClone(value));}
    return result;
  }};
  return {db,store:createFriendStore(db,{clock:()=>now}),records,now};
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


test('deactivation prevents stale profile and consent writes from restoring a removed account',async()=>{
  const {db,store,records,now}=fixture();
  const {createFriendDeactivation}=await import('../src/friends/deactivation.js');
  const {createSocialProfileStore}=await import('../src/social-profile.js');
  const cleanup=createFriendDeactivation(db,{clock:()=>now});
  await cleanup.begin('sender');
  await cleanup.begin('sender');
  await assert.rejects(store.putPreference('sender',{discoverable:true,baseRevision:0}),{status:401});
  await assert.rejects(createSocialProfileStore(db).put('sender',{displayName:'Player',baseRevision:0}),{status:401});
  await assert.rejects(store.sendWithLookup('sender',randomUUID(),()=>assert.fail('deactivated actor lookup')),{status:401});
  assert.equal(records.has('arcadeSocialProfiles/sender'),false);
  assert.equal(records.has('arcadeFriendPreferences/sender'),false);
});

test('in-flight lookup cannot deliver to or from a tombstoned account even with stale confirmation records',async()=>{
  const {createFriendDeactivation}=await import('../src/friends/deactivation.js');
  for(const uid of ['sender','recipient']){
    const {db,store,records}=fixture();
    const deactivation=createFriendDeactivation(db);
    await store.sendWithLookup('sender',randomUUID(),async()=>{
      await deactivation.begin(uid);
      // Simulate stale legacy records; the durable tombstone, not the
      // absence of these documents, must be the decisive guard.
      records.set('arcadeSocialProfiles/'+uid,{displayName:'Stale',revision:1});
      records.set('arcadeFriendPreferences/'+uid,{discoverable:true,revision:1});
      return 'recipient';
    });
    assert.equal([...records.keys()].some(key=>key.startsWith('arcadeFriendPairs/')),false);
  }
});

test('a tombstoned counterpart cannot be accepted, reblocked or have its relationship mutated by cancellation',async()=>{
  const {createFriendDeactivation}=await import('../src/friends/deactivation.js');
  const {pairKey}=await import('../src/friends/relationship.js');
  const {db,store,records}=fixture();
  const receipt=await store.send('sender',randomUUID(),'recipient');
  const key='arcadeFriendPairs/'+pairKey('sender','recipient');
  const initial=structuredClone(records.get(key));
  await createFriendDeactivation(db).begin('recipient');
  await assert.rejects(store.change('recipient','sender',{type:'accept',requestId:initial.request.id}),{status:401});
  assert.equal(await store.change('sender','recipient',{type:'block',requestId:initial.request.id}),null);
  await store.cancel('sender',receipt.id);
  assert.deepEqual(records.get(key),initial);
});


test('bounded deactivation cleanup requires a tombstone and preserves other owners’ receipts',async()=>{
  const {createFriendDeactivation}=await import('../src/friends/deactivation.js');
  const {db,store,records}=fixture();
  const cleanup=createFriendDeactivation(db);
  const incoming=await store.send('recipient',randomUUID(),'sender');
  await store.send('sender',randomUUID(),null);
  await store.send('sender',randomUUID(),null);
  await assert.rejects(cleanup.cleanup('sender',1),{status:409});
  await cleanup.begin('sender');
  const first=await cleanup.cleanup('sender',1);
  assert.deepEqual(first.pairs,{examined:1,removed:1});
  assert.deepEqual(first.receipts,{examined:1,removed:1});
  const second=await cleanup.cleanup('sender',1);
  assert.deepEqual(second.receipts,{examined:1,removed:1});
  assert.deepEqual(await cleanup.cleanup('sender',1),{invitations:{examined:0,removed:0},pairs:{examined:0,removed:0},receipts:{examined:0,removed:0},ledgersRemoved:0});
  assert.ok(records.has('arcadeFriendSenders/recipient/receipts/'+incoming.id));
  assert.ok(records.has('arcadeFriendTombstones/sender'));
  await assert.rejects(store.send('sender',randomUUID(),'recipient'),{status:401});
});

test('an interrupted delivery is retried once with its sealed address, then forgotten',async()=>{
  const {store,records,now}=fixture();
  const id=randomUUID(),path='arcadeFriendSenders/sender/receipts/'+id;
  const first=await store.reserve('sender',id,'sealed');
  await assert.rejects(store.deliver('sender',id,first.claim,async()=>{throw Error('outage');}),{status:503});
  assert.deepEqual(await store.claimInterrupted('sender'),[],'a fresh attempt still owns the claim');
  records.set(path,{...records.get(path),claimedAt:now-60_000});
  assert.equal((await store.overview('sender')).interrupted,true);
  const [retry]=await store.claimInterrupted('sender');
  assert.deepEqual([retry.id,retry.submission],[id,'sealed']);
  assert.equal(await store.deliver('sender',id,first.claim,async()=>'recipient'),null,'the abandoned attempt cannot deliver');
  assert.equal(await store.deliver('sender',id,retry.claim,async()=>'recipient'),'recipient');
  assert.equal(records.get(path).submission,null);
  assert.equal(await store.deliver('sender',id,retry.claim,async()=>'recipient'),null);
  assert.deepEqual(await store.claimInterrupted('sender'),[]);
});

test('sealed addresses are erased on cancellation and after a day',async()=>{
  const {store,records,now}=fixture();
  const cancelled=randomUUID(),old=randomUUID(),path=id=>'arcadeFriendSenders/sender/receipts/'+id;
  await store.reserve('sender',cancelled,'sealed');await store.reserve('sender',old,'sealed');
  await store.cancel('sender',cancelled);
  assert.equal(records.get(path(cancelled)).submission,null);
  records.set(path(old),{...records.get(path(old)),createdAt:now-86400000,claimedAt:now-86400000});
  assert.deepEqual(await store.claimInterrupted('sender'),[]);
  assert.equal(records.get(path(old)).submission,null);
  assert.deepEqual((await store.overview('sender')).view.sent.map(item=>item.id),[old]);
});

test('monthly limits stop the sender openly and the recipient silently',async()=>{
  const {store,records,now}=fixture(),day=86400000;
  const spread=(count)=>Array.from({length:count},(_,index)=>now-2*day-index*1000);
  records.set('arcadeFriendRecipients/recipient',{attempts:spread(50)});
  const first=await store.reserve('sender',randomUUID());
  assert.equal(await store.deliver('sender',first.receipt.id,first.claim,async()=>'recipient'),null);
  records.set('arcadeFriendRecipients/recipient',{attempts:spread(49)});
  const second=await store.reserve('sender',randomUUID());
  assert.equal(await store.deliver('sender',second.receipt.id,second.claim,async()=>'recipient'),'recipient');
  records.set('arcadeFriendSenders/sender',{attempts:spread(20)});
  await assert.rejects(store.reserve('sender',randomUUID()),{status:429});
  records.set('arcadeFriendSenders/sender',{attempts:[...spread(19),now-31*day]});
  await store.reserve('sender',randomUUID());
});
