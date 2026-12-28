import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/app.js';

const records=new Map();
const socialProfileStore={
 async get(uid){return records.get(uid)??null},
 async put(uid,{displayName,baseRevision}){
  const current=records.get(uid);
  if((current?.revision??0)!==baseRevision)throw Object.assign(new Error('Conflict'),{code:'revision_conflict',revision:current?.revision??0});
  const next={displayName,revision:baseRevision+1};records.set(uid,next);return next;
 }
};
const verifyToken=async token=>{
 if(token==='google')return {uid:'a',name:'Google Person',email:'private@example.test',email_verified:true,firebase:{sign_in_provider:'google.com'}};
 if(token==='linked')return {uid:'a',email:'private@example.test',email_verified:true,firebase:{sign_in_provider:'password'}};
 if(token==='email')return {uid:'b',name:'private@example.test',email:'private@example.test',email_verified:true,firebase:{sign_in_provider:'password'}};
 if(token==='anonymous')return {uid:'d',firebase:{sign_in_provider:'anonymous'}};
 if(token==='unsafe')return {uid:'c',name:'private@example.test',email_verified:true,firebase:{sign_in_provider:'google.com'}};
 throw Error('Invalid token');
};
const server=createApp({verifyToken,store:{},socialProfileStore});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
after(()=>server.close());
const base='http://127.0.0.1:'+server.address().port;
async function call(token='google',body,path='/v1/profile/display-name',headers={}){
 const r=await fetch(base+path,{method:body===undefined?'GET':'PUT',headers:{authorization:token?'Bearer '+token:'',...(body!==undefined?{'content-type':'application/json'}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:r.status,data:await r.json(),headers:r.headers};
}
test('private display name defaults, explicit revisioned edits and same UID across providers',async()=>{
 assert.deepEqual((await call()).data,{displayName:'Google Person',revision:0});
 assert.deepEqual((await call('email')).data,{displayName:'Player',revision:0});
 assert.deepEqual((await call('unsafe')).data,{displayName:'Player',revision:0});
 const saved=await call('google',{displayName:'  María  李  ',baseRevision:0});
 assert.equal(saved.status,200);assert.deepEqual(saved.data,{displayName:'María 李',revision:1});
 assert.deepEqual((await call('linked')).data,saved.data);
 assert.deepEqual((await call('email')).data,{displayName:'Player',revision:0});
 const duplicate=await call('email',{displayName:'María 李',baseRevision:0});assert.equal(duplicate.status,200);
 const conflict=await call('linked',{displayName:'stale',baseRevision:0});assert.equal(conflict.status,409);
 assert.deepEqual((await call()).data,saved.data);
 assert.equal((await call()).headers.get('cache-control'),'no-store');
});
test('reject unauthorized access, guessed account routes, malformed payloads and unsafe names',async()=>{
 for(const token of [null,'expired','Guest abc','anonymous'])assert.equal((await call(token)).status,401);
 assert.equal((await call('google',undefined,'/v1/profile/display-name/b')).status,404);
 assert.equal((await call('google',{displayName:'Other',baseRevision:1,uid:'b'})).status,400);
 for(const displayName of ['', ' '.repeat(3),'x'.repeat(33),'a\nname','a\u202Ename','a\u0000name','\uD800','x@example.test',null]){
  assert.equal((await call('google',{displayName,baseRevision:1})).status,400);
 }
 assert.equal((await call('google',{displayName:'x',baseRevision:-1})).status,400);
 assert.equal((await call('google',undefined,'/v1/profile/display-name',{origin:'https://evil.example'})).status,403);
});
