import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createApp} from '../src/app.js';
import {createFriendsApi} from '../src/friends/http.js';
import {lookupCrypto} from '../src/friends/lookup-crypto.js';

const key='ab'.repeat(32);
const account={uid:'alice',email:'alice@example.test',emailVerified:true,disabled:false};
function fixture({lookup=async()=>account,store={},push,delay=120}={}){
  const logs=[];
  const auth={
    verifyIdToken:async(token,checkRevoked)=>{
      assert.equal(checkRevoked,true);
      if(token!=='alice')throw Error('rejected');
      return {uid:'alice',email:account.email,email_verified:true,firebase:{sign_in_provider:'google.com'}};
    },
    getUser:async()=>account,getUserByEmail:lookup,
  };
  const friends=createFriendsApi({auth,crypto:lookupCrypto(key),delay,push,log:entry=>logs.push(entry),
    invitations:{list:async()=>[],cleanup:async()=>0},retention:{cleanupPairs:async()=>{},cleanupReceipts:async()=>{},cleanupLedgers:async()=>{}},
    store:{reserve:async(actor,id)=>({fresh:true,claim:'claim',receipt:{id,createdAt:1,expiresAt:2}}),
      deliver:async(actor,id,claim,resolve)=>{await resolve();return null;},...store}});
  return {friends,logs};
}
async function serve(t,friends){
  const server=createApp({verifyToken:async()=>assert.fail('Friends must not use save verification'),store:{},friends,allowedOrigins:['https://arcade.example.test']});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  return (path,{method='GET',body,token='alice',origin}={})=>fetch('http://127.0.0.1:'+server.address().port+path,{method,
    headers:{...(token&&{authorization:'Bearer '+token}),...(body&&{'content-type':'application/json'}),...(origin&&{origin})},body:body&&JSON.stringify(body)});
}

test('a submission is answered on a fixed delay even when the account lookup never finishes',async t=>{
  let release;
  const {friends}=fixture({lookup:()=>new Promise(resolve=>{release=resolve;})});
  const call=await serve(t,friends),id=randomUUID(),started=performance.now();
  const response=await call('/v1/friends/requests',{method:'POST',body:{id,email:'someone@example.test'}});
  const elapsed=performance.now()-started;
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{id,createdAt:1,expiresAt:2});
  assert.ok(elapsed>=115,'answered early: '+elapsed);
  release(account);await friends.idle();
});
test('a failed lookup or push looks exactly like a delivered request',async t=>{
  const bodies=[],pushed=[];
  t.mock.method(console,'warn',()=>{});
  for(const options of [
    {lookup:async()=>{throw Object.assign(Error('alice@example.test'),{code:'auth/internal-error'});}},
    {store:{deliver:async()=>'bob'},push:{social:async uid=>{pushed.push(uid);throw Error('push down');}}},
    {store:{deliver:async()=>null},push:{social:async()=>assert.fail('nothing was delivered')}},
  ]){
    const {friends,logs}=fixture({...options,delay:5}),call=await serve(t,friends);
    const response=await call('/v1/friends/requests',{method:'POST',body:{id:'11111111-1111-4111-8111-111111111111',email:'someone@example.test'}});
    bodies.push([response.status,await response.text()]);await friends.idle();
    assert.deepEqual(logs,[{event:'friends',action:'request_sent'}]);
  }
  assert.deepEqual(pushed,['account-bob']);
  assert.equal(new Set(bodies.map(String)).size,1);
  assert.doesNotMatch(JSON.stringify(console.warn.mock.calls.map(entry=>entry.arguments)),/@/);
});
test('Friends rejects guests, bad tokens, malformed bodies and unknown routes, and disappears when switched off',async t=>{
  const {friends}=fixture({delay:0}),call=await serve(t,friends);
  assert.equal((await call('/v1/friends',{token:null})).status,401);
  assert.equal((await call('/v1/friends',{token:'mallory'})).status,401);
  for(const body of [{id:randomUUID(),email:'not-an-address'},{id:randomUUID()},{id:randomUUID(),email:'a@example.test',uid:'bob'},[]])
    assert.equal((await call('/v1/friends/requests',{method:'POST',body})).status,400);
  assert.equal((await call('/v1/friends/unknown')).status,404);
  assert.equal((await call('/v1/friendship')).status,404);
  assert.equal((await call('/v1/friends',{origin:'https://evil.example.test'})).status,403);
  const preflight=await call('/v1/friends/requests',{method:'OPTIONS',origin:'https://arcade.example.test'});
  assert.match(preflight.headers.get('access-control-allow-methods'),/POST/);
  const off=await serve(t,undefined);
  assert.equal((await off('/v1/friends')).status,404);
  assert.equal((await off('/v1/health')).status,200);
});
test('sealed addresses open only for the same sender and request',()=>{
  const crypto=lookupCrypto(key+'\n'),sealed=crypto.seal('alice','one','bob@example.test');
  assert.doesNotMatch(sealed,/bob/);
  assert.notEqual(sealed,crypto.seal('alice','one','bob@example.test'));
  assert.equal(crypto.open('alice','one',sealed),'bob@example.test');
  assert.throws(()=>crypto.open('alice','two',sealed));
  assert.throws(()=>crypto.open('mallory','one',sealed));
  assert.throws(()=>lookupCrypto('short'));
});
