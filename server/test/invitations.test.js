import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomBytes,randomUUID} from 'node:crypto';
import {matchHandler} from '../src/pilot/server.mjs';
import {invitationCrypto,recoverInvitation} from '../src/pilot/invitations.mjs';
import {newMatch,change,view,digest,listMatches} from '../src/pilot/matches.mjs';
import {createMatchStore} from '../src/pilot/firestore.mjs';

test('creator-only encrypted recovery across sessions, without leaking through normal responses',async()=>{
  const key=randomBytes(32).toString('hex'),crypto=invitationCrypto(key);
  const matches=new Map();
  const store={
    create:m=>matches.set(m.id,structuredClone(m)),get:id=>structuredClone(matches.get(id)),
    list:uid=>[...matches.values()].filter(m=>m.seats.includes(uid)),
    update:(id,fn)=>{const m=fn(structuredClone(matches.get(id)));matches.set(id,m);return m;}
  };
  const server=createServer(matchHandler(store,'http://localhost',async token=>{
    if(token==='host-a'||token==='host-b')return 'host';
    if(token==='other')return 'other';
    throw Object.assign(new Error('Unauthorized'),{status:401});
  },undefined,crypto));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port+'/v1/pilot/matches';
  const req=(path,auth,body)=>fetch(base+path,{method:body?'POST':'GET',headers:{authorization:auth,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
  const host='Bearer host-a',other='Bearer other',guest='Guest '+'a'.repeat(64);
  try{
    const creation=await req('',host,{game:'tic-tac-toe',name:'Host'});
    assert.equal(creation.status,201);
    const {id,invite}=await creation.json(),path='/'+id,recover=path+'/invitation',saved=matches.get(id);
    assert.equal(saved.invite,digest(invite));
    assert.ok(saved.invitationCipher.startsWith('v1:'));assert.ok(!JSON.stringify(saved).includes(invite));
    assert.equal(invitationCrypto(key).open(saved),invite);
    assert.throws(()=>invitationCrypto(randomBytes(32).toString('hex')).open(saved));
    assert.throws(()=>crypto.open({...saved,id:randomUUID()}));
    for(const normal of ['',path]){
      const data=JSON.stringify(await (await req(normal,host)).json());
      for(const value of [invite,saved.invite,saved.invitationCipher,'invitationCipher'])assert.ok(!data.includes(value));
    }
    for(const auth of [other,guest,'Bearer invalid']){
      assert.ok([401,404].includes((await req(recover,auth,{replace:true})).status));
    }
    const recovered=await req(recover,'Bearer host-b',{});
    assert.equal(recovered.status,200);assert.equal(recovered.headers.get('cache-control'),'no-store');
    assert.deepEqual(await recovered.json(),{invite});
    assert.deepEqual(await (await req(recover,host,{replace:true})).json(),{invite}); // no rotation of recoverable tokens
    assert.equal((await req(path,guest,{type:'join',name:'Guest',invite})).status,200);
    assert.equal(matches.get(id).invitationCipher,undefined);
    assert.equal((await req(recover,host,{})).status,404);
    assert.equal((await req(recover,guest,{})).status,404);
    // Renewal is a distinct, host-only mutation, not recovery of an expired secret.
    for(const auth of [host,guest]){
      const original=await (await req('',auth,{game:'reversi',name:'Host'})).json();
      const path='/'+original.id, renew=path+'/invitation';
      const pending=matches.get(original.id);
      assert.equal((await req(renew,auth,{renew:true,revision:0})).status,409);
      pending.created-=172800001;
      assert.equal((await req(renew,other,{renew:true,revision:0})).status,404);
      assert.equal((await req(renew,auth,{renew:true,revision:1})).status,409);
      const response=await req(renew,auth,{renew:true,revision:0});
      assert.equal(response.status,200);
      const {invite:nextToken,match}=await response.json();
      assert.notEqual(nextToken,original.invite);
      assert.equal(match.id,original.id);assert.equal(match.created,pending.created);
      assert.equal(match.revision,1);assert.ok(match.invitationExpires>Date.now()+172790000);
      assert.ok(!JSON.stringify(match).includes(nextToken));
      assert.equal((await req(renew,auth,{renew:true,revision:0})).status,409);
      const joiner='Guest '+'b'.repeat(64);
      assert.equal((await req(path,joiner,{type:'join',name:'Guest',invite:original.invite})).status,404);
      if(auth===host)assert.deepEqual(await (await req(renew,host,{})).json(),{invite:nextToken});
      else assert.equal((await req(renew,guest,{})).status,404);
      assert.equal((await req(path,joiner,{type:'join',name:'Guest',invite:nextToken})).status,200);
      assert.equal((await req(renew,auth,{renew:true,revision:2})).status,404);
    }
    const guestMatch=await (await req('',guest,{game:'reversi',name:'Guest'})).json();
    assert.equal(matches.get(guestMatch.id).invitationCipher,undefined);
    assert.equal((await req('/'+guestMatch.id+'/invitation',guest,{})).status,404);
  }finally{await new Promise(resolve=>server.close(resolve));}
});

test('legacy link migration preserves the digest and transactional persistence; replacement requires explicit consent',async()=>{
  const crypto=invitationCrypto(randomBytes(32).toString('hex')),token=randomBytes(24).toString('hex'),uid='account-host';
  let stored=newMatch('reversi',uid,'Host',token),writes=0;
  const before=structuredClone(stored);
  const store=createMatchStore({
    collection:()=>({doc:()=>({})}),
    runTransaction:fn=>fn({get:async()=>({exists:true,data:()=>structuredClone(stored)}),set:(_ref,m)=>{stored=structuredClone(m);writes++;}})
  });
  assert.throws(()=>recoverInvitation(structuredClone(stored),uid,{original:'invalid'},crypto),{status:409});
  await store.update(stored.id,m=>recoverInvitation(m,uid,{original:token},crypto));
  assert.equal(writes,1);assert.equal(stored.invite,before.invite);assert.equal(stored.revision,before.revision);
  assert.equal(crypto.open(stored),token);assert.equal(view(stored,uid).invitationCipher,undefined);
  assert.equal(listMatches([stored],uid)[0].invitationCipher,undefined);
  await store.update(stored.id,m=>recoverInvitation(m,uid,{},crypto));assert.equal(writes,1);
  const legacy=structuredClone(before);
  recoverInvitation(legacy,uid,{replace:true},crypto);
  const replacement=crypto.open(legacy);
  assert.notEqual(replacement,token);assert.equal(legacy.created,before.created);assert.equal(legacy.id,before.id);
  assert.throws(()=>change(legacy,'guest-joiner',{type:'join',invite:token,name:'Guest'}),{status:404});
  change(legacy,'guest-joiner',{type:'join',invite:replacement,name:'Guest'});
  assert.equal(legacy.invitationCipher,undefined);
});

test('expired, cancelled, resigned or guest invitations cannot be recovered',()=>{
  const crypto=invitationCrypto(randomBytes(32).toString('hex')),uid='account-owner',token=randomBytes(24).toString('hex');
  for(const type of ['remove','resign']){
    const m=newMatch('hangman',uid,'Host',token);m.invitationCipher=crypto.seal(m,token);
    change(m,uid,{type,revision:m.revision,actionId:randomUUID(),confirmActive:true});
    assert.equal(m.invitationCipher,undefined);
    assert.throws(()=>recoverInvitation(m,uid,{},crypto),{status:404});
  }
  const m=newMatch('connect-four',uid,'Host',token);m.invitationCipher=crypto.seal(m,token);m.created-=172800001;
  assert.throws(()=>recoverInvitation(m,uid,{replace:true},crypto),{status:410});
  assert.throws(()=>recoverInvitation(m,'account-other',{original:token},crypto),{status:404});
  assert.throws(()=>recoverInvitation(m,'guest-owner',{original:token},crypto),{status:404});
  assert.throws(()=>invitationCrypto('bad'));
});

test('Secret Manager key accepts surrounding whitespace but no malformed bytes',()=>{
  const key=randomBytes(32).toString('hex'),token=randomBytes(24).toString('hex');
  const match=newMatch('tic-tac-toe','account-owner','Host',token);
  match.invitationCipher=invitationCrypto(key+'\n').seal(match,token);
  assert.equal(invitationCrypto(key).open(match),token);
  assert.equal(invitationCrypto(' '+key+'\r\n').open(match),token);
  for(const invalid of [undefined,key+'x',key.slice(1),key.slice(0,32)+'\n'+key.slice(32),key.slice(0,63)+'g']){
    assert.throws(()=>invitationCrypto(invalid),/ARCADE_INVITE_KEY/);
  }
});
