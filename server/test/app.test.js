import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/app.js';
import {validSaveKey} from '../src/contracts.js';

const items=new Map();
const store={
 async get(uid,key){return items.get(uid+':'+key)||null},
 async list(uid){return [...items].filter(([k])=>k.startsWith(uid+':')).map(([k,v])=>({key:k.slice(uid.length+1),revision:v.revision,updatedAt:v.updatedAt,bytes:v.bytes}))},
 async put(uid,key,{value,baseRevision,bytes}){const k=uid+':'+key,old=items.get(k);if((old?.revision||0)!==baseRevision)throw Object.assign(new Error('conflict'),{code:'revision_conflict',revision:old?.revision||0});const doc={value,revision:baseRevision+1,bytes,updatedAt:'2026-11-29T00:00:00.000Z'};items.set(k,doc);return doc},
 async delete(uid,key,baseRevision){const k=uid+':'+key,old=items.get(k);if(!old||old.revision!==baseRevision)throw Object.assign(new Error('conflict'),{code:'revision_conflict',revision:old?.revision||0});items.delete(k);return {deleted:true,revision:baseRevision}}
};
const server=createApp({verifyToken: async token=>{if(!['alice','bob'].includes(token))throw Error();return {uid:token}},store,allowedOrigins:['https://arcade.davidlwatsonjr.com']});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
after(()=>server.close());
const base='http://127.0.0.1:'+server.address().port;
const go=async(path,{method='GET',token='alice',body,origin}={})=>{
 const headers={};if(token)headers.authorization='Bearer '+token;if(body!==undefined)headers['content-type']='application/json';if(origin)headers.origin=origin;
 const res=await fetch(base+path,{method,headers,body:body!==undefined?JSON.stringify(body):undefined});
 return {status:res.status,json:res.status===204?null:await res.json(),headers:res.headers};
};

test('public health endpoint but saves require a valid ID token',async()=>{
 for(const path of ['/healthz','/v1/health']){
  const health=await go(path,{token:null});
  assert.equal(health.status,200,path);
  assert.deepEqual(health.json,{status:'ok',service:'arcade-api'});
 }
 assert.equal((await go('/v1/saves',{token:null})).status,401);
 assert.equal((await go('/v1/saves',{token:'invalid'})).status,401);
});
test('create, read, list and optimistic concurrency',async()=>{
 const path='/v1/saves/game-chess';
 let r=await go(path,{method:'PUT',body:{baseRevision:0,value:{fen:'start'}}});assert.equal(r.status,200);assert.equal(r.json.revision,1);
 r=await go(path);assert.equal(r.json.value.fen,'start');
 r=await go('/v1/saves');assert.equal(r.json.saves[0].key,'game-chess');
 r=await go(path,{method:'PUT',body:{baseRevision:0,value:{fen:'old'}}});assert.equal(r.status,409);assert.equal(r.json.revision,1);
 r=await go(path,{method:'PUT',body:{baseRevision:1,value:{fen:'new'}}});assert.equal(r.json.revision,2);
 r=await go(path,{token:'bob'});assert.equal(r.status,404);
 r=await go(path,{method:'DELETE',body:{baseRevision:1}});assert.equal(r.status,409);
 r=await go(path,{method:'DELETE',body:{baseRevision:2}});assert.equal(r.json.deleted,true);
 assert.equal((await go(path)).status,404);
});
test('reject invalid IDs, JSON and excessive payloads',async()=>{
 assert.ok(validSaveKey('profile-lobby'));assert.ok(validSaveKey('game-freecell-solitaire'));assert.ok(!validSaveKey('game-../alice'));
 assert.equal((await go('/v1/saves/xyz')).status,400);
 assert.equal((await go('/v1/saves/game-uno',{method:'PUT',body:{value:[1,2]}})).status,400);
 assert.equal((await go('/v1/saves/game-uno',{method:'PUT',body:{baseRevision:0,value:'X'.repeat(70_000)}})).status,413);
});
test('strict origin allowlist and preflight',async()=>{
 const bad=await go('/v1/saves',{origin:'https://evil.example'});assert.equal(bad.status,403);
 const ok=await go('/v1/saves',{origin:'https://arcade.davidlwatsonjr.com'});assert.equal(ok.status,200);assert.equal(ok.headers.get('access-control-allow-origin'),'https://arcade.davidlwatsonjr.com');
 const options=await go('/v1/saves',{method:'OPTIONS',token:null,origin:'https://arcade.davidlwatsonjr.com'});assert.equal(options.status,204);
});

test('large schema-v1 saves round-trip without dropping history or weakening revision protection',async()=>{
 const path='/v1/saves/game-spider-solitaire';
 const value={schemaVersion:1,storageKey:'arcade:spider:v1',json:JSON.stringify({undo:'x'.repeat(830_000)})};
 const saved=await go(path,{method:'PUT',body:{baseRevision:0,value}});
 assert.equal(saved.status,200);
 assert.equal(saved.json.revision,1);
 assert.deepEqual((await go(path)).json.value,value);
 assert.equal((await go(path,{token:'bob'})).status,404);
 assert.equal((await go(path,{method:'PUT',body:{baseRevision:0,value}})).status,409);
 assert.equal((await go(path,{method:'PUT',body:{baseRevision:1,value:{...value,json:'x'.repeat(950_000)}}})).status,413);
 assert.deepEqual((await go(path)).json.value,value);
});
