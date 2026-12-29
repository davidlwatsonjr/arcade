import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readApiBuild, verifyServiceTraffic } from '../scripts/build-identity.mjs';

const sha='a'.repeat(40);
const service=()=>({
 metadata:{name:'arcade-api',generation:5},
 spec:{template:{spec:{containers:[{env:[{name:'ARCADE_BUILD_SHA',value:sha}]}]}}},
 status:{observedGeneration:5,conditions:[{type:'Ready',status:'True'}],latestCreatedRevisionName:'arcade-api-00005-abc',latestReadyRevisionName:'arcade-api-00005-abc',url:'https://arcade-api.example.run.app',traffic:[{revisionName:'arcade-api-00005-abc',percent:100,latestRevision:true}]}
});

test('exact API identity is usable only from a valid successful, uncached response',async()=>{
 let [status,body,headers]=[200,{build:sha},{'cache-control':'no-store'}];
 const server=createServer((req,res)=>{
  assert.equal(req.url,'/v1/version');
  res.writeHead(status,{'content-type':'application/json',...headers});
  res.end(JSON.stringify(body));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 try{
  assert.equal(await readApiBuild(base),sha);
  body={build:'a'.repeat(39)};await assert.rejects(readApiBuild(base));
  body={build:sha+'\n'};await assert.rejects(readApiBuild(base));
  body={build:sha,extra:'unexpected'};await assert.rejects(readApiBuild(base));
  body={build:sha};headers={};await assert.rejects(readApiBuild(base));
  headers={'cache-control':'no-store'};status=503;await assert.rejects(readApiBuild(base));
 }finally{await new Promise(resolve=>server.close(resolve));}
});

test('Cloud Run service must be reconciled, ready, stamped and route all normal traffic to the latest ready revision',()=>{
 const valid=service();
 valid.status.traffic.push({revisionName:'arcade-api-00004-zxy',tag:'previous'});
 assert.deepEqual(verifyServiceTraffic(valid,sha),{revision:'arcade-api-00005-abc',url:'https://arcade-api.example.run.app'});
 const invalid=[
  s=>s.metadata.generation=6,
  s=>s.status.conditions[0].status='False',
  s=>s.status.latestCreatedRevisionName='arcade-api-00006-def',
  s=>{s.status.traffic[0].percent=90;s.status.traffic.push({revisionName:'arcade-api-00004-zxy',percent:10});},
  s=>s.status.traffic[0].revisionName='arcade-api-00004-zxy',
  s=>s.status.traffic=[],
  s=>s.status.traffic[0].percent='100',
  s=>s.spec.template.spec.containers[0].env[0].value='b'.repeat(40),
 ];
 for(const mutate of invalid){const s=service();mutate(s);assert.throws(()=>verifyServiceTraffic(s,sha));}
});
