import test from 'node:test';
import assert from 'node:assert/strict';
import {createFriendIdentity,validateDiscoveryPreference} from '../src/friends/identity.js';

const verified={uid:'alice',email:'Alice@example.test',emailVerified:true,disabled:false};
const claims={uid:'alice',email:'Alice@example.test',email_verified:true,firebase:{sign_in_provider:'google.com'}};
function auth({token=claims,user=verified,candidate=verified,lookupError}={}){
  return {
    async verifyIdToken(value,checkRevoked){
      assert.equal(value,'token');assert.equal(checkRevoked,true);return token;
    },
    async getUser(uid){assert.equal(uid,'alice');return user;},
    async getUserByEmail(email){
      assert.equal(email,'Alice@example.test');
      if(lookupError)throw lookupError;
      return candidate;
    },
  };
}
test('social identity requires a current, verified, non-anonymous account and revocation check',async()=>{
  assert.equal(await createFriendIdentity(auth()).actorForToken('token'),'alice');
  for(const [token,user] of [
    [{...claims,email_verified:false},verified],
    [{...claims,firebase:{sign_in_provider:'anonymous'}},verified],
    [{...claims,email:'old@example.test'},verified],
    [claims,{...verified,emailVerified:false}],
    [claims,{...verified,disabled:true}],
    [claims,{...verified,uid:'wrong'}],
  ])await assert.rejects(createFriendIdentity(auth({token,user})).actorForToken('token'),{status:401,code:'unauthorized'});
  const revoked=auth();revoked.verifyIdToken=async()=>{throw Error('revoked')};
  await assert.rejects(createFriendIdentity(revoked).actorForToken('token'),{status:401});
});
test('exact email resolution fails closed and never returns profile data or lookup errors',async()=>{
  assert.equal(await createFriendIdentity(auth()).candidateForEmail(' Alice@example.test '),'alice');
  for(const candidate of [
    {...verified,emailVerified:false},{...verified,disabled:true},{...verified,email:'alias@example.test'},{...verified,uid:''},
  ])assert.equal(await createFriendIdentity(auth({candidate})).candidateForEmail('Alice@example.test'),null);
  const missing=Object.assign(Error('private address'),{code:'auth/user-not-found'});
  assert.equal(await createFriendIdentity(auth({lookupError:missing})).candidateForEmail('Alice@example.test'),null);
  const bad=Object.assign(Error('secret provider response'),{code:'auth/internal-error'});
  await assert.rejects(createFriendIdentity(auth({lookupError:bad})).candidateForEmail('Alice@example.test'),{status:503,message:'Friend request service unavailable.'});
  assert.equal(await createFriendIdentity(auth()).candidateForEmail('Alice'),null);
});
test('discovery preference is an explicit boolean and revision, not a truthy or client identity field',()=>{
  assert.deepEqual(validateDiscoveryPreference({discoverable:false,baseRevision:0}),{discoverable:false,baseRevision:0});
  for(const body of [null,{discoverable:'false',baseRevision:0},{discoverable:true,baseRevision:-1},{discoverable:true,baseRevision:1,uid:'other'}, {discoverable:true}])
    assert.throws(()=>validateDiscoveryPreference(body),{status:400});
});

test('self service resolves the actor for each operation; no caller-supplied UID',async()=>{
  const {createFriendSelfService}=await import('../src/friends/self-service.js');
  const calls=[];
  const store={
    async getPreference(uid){calls.push(['get',uid]);return {discoverable:false,revision:0};},
    async putPreference(uid,body){calls.push(['put',uid,body]);return {discoverable:body.discoverable,revision:1};},
    async listSent(uid,page){calls.push(['list',uid,page]);return {items:[],next:null};},
    async cancel(uid,id){calls.push(['cancel',uid,id]);},
    async listParticipants(uid,kind,page){calls.push(['participants',uid,kind,page]);return {items:[],next:null};},
    async changeByHandle(uid,action,verifyOther){calls.push(['change',uid,action]);assert.equal(typeof verifyOther,'function');},
  };
  const stub=auth(),self=createFriendSelfService(stub,store);
  await self.getPreference('token');
  await self.putPreference('token',{discoverable:false,baseRevision:0});
  await self.listSent('token',{limit:2});
  await self.cancelSent('token','receipt');
  await self.listParticipants('token','friends',{limit:2});
  const action={type:'remove',id:'opaque'};
  await self.changeRelationship('token',action);
  assert.deepEqual(calls,[['get','alice'],['put','alice',{discoverable:false,baseRevision:0}],['list','alice',{limit:2}],['cancel','alice','receipt'],['participants','alice','friends',{limit:2}],['change','alice',action]]);
  stub.getUser=async()=>({...verified,disabled:true});
  for(const call of [()=>self.getPreference('token'),()=>self.putPreference('token',{}),()=>self.listSent('token'),()=>self.cancelSent('token','receipt'),()=>self.listParticipants('token','friends'),()=>self.changeRelationship('token',action)])
    await assert.rejects(call(),{status:401});
  assert.equal(calls.length,6);
});
