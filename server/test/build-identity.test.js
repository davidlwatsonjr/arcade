import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

const sha='a'.repeat(40);
async function withApp(buildSha,run){
 const server=createApp({buildSha,verifyToken:async()=>{throw new Error('Unexpected auth');},store:{}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{await run('http://127.0.0.1:'+server.address().port);}
 finally{await new Promise(resolve=>server.close(resolve));}
}

test('API build identity is public, exact, uncached and does not change health or save authentication',async()=>{
 await withApp(sha,async base=>{
  const identity=await fetch(base+'/v1/version');
  assert.equal(identity.status,200);
  assert.equal(identity.headers.get('cache-control'),'no-store');
  assert.deepEqual(await identity.json(),{build:sha});
  const health=await fetch(base+'/v1/health');
  assert.deepEqual(await health.json(),{status:'ok',service:'arcade-api'});
  assert.equal((await fetch(base+'/v1/saves')).status,401);
  assert.equal((await fetch(base+'/v1/version',{method:'POST'})).status,405);
  assert.equal((await fetch(base+'/v1/version',{headers:{origin:'https://evil.example'}})).status,403);
 });
});

test('missing or malformed build identity is unavailable and its value is not exposed',async()=>{
 for(const bad of [undefined,'not-a-build','a'.repeat(39),'z'.repeat(40),sha+'\n']){
  await withApp(bad,async base=>{
   const res=await fetch(base+'/v1/version');
   assert.equal(res.status,503);
   assert.deepEqual(await res.json(),{error:'build_unavailable',message:'API build identity is unavailable'});
  });
 }
});
