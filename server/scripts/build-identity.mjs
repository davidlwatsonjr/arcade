// Only the public Git SHA and reconciled Cloud Run revision/URL are emitted.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const isSha=value=>typeof value==='string'&&value.length===40&&/^[a-f0-9]{40}$/.test(value);

export async function readApiBuild(base){
 const response=await fetch(new URL('/v1/version',base),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20_000)});
 assert(response.status===200,'API build identity unavailable');
 assert(response.headers.get('cache-control')?.split(',').some(v=>v.trim().toLowerCase()==='no-store'),'API build identity must not be cached');
 let body;
 try{body=await response.json();}catch{throw new Error('Invalid API build response');}
 assert(body&&Object.keys(body).length===1&&isSha(body.build),'Invalid API build response');
 return body.build;
}

export function verifyServiceTraffic(service,expected){
 assert(isSha(expected),'Missing or malformed expected API build');
 const {metadata,spec,status}=service;
 assert(metadata?.name==='arcade-api'&&status,'Unexpected Cloud Run service');
 assert(/^\d+$/.test(String(metadata.generation))&&String(metadata.generation)===String(status.observedGeneration),'Cloud Run service not reconciled');
 assert(status.conditions?.some(c=>c.type==='Ready'&&c.status==='True'),'Cloud Run service not ready');
 const revision=status.latestReadyRevisionName;
 assert(typeof revision==='string'&&/^arcade-api-[a-z0-9-]+$/.test(revision)&&status.latestCreatedRevisionName===revision,'Cloud Run revision not ready');
 const traffic=status.traffic;
 assert(Array.isArray(traffic)&&traffic.every(t=>t.percent===undefined||(Number.isInteger(t.percent)&&t.percent>=0&&t.percent<=100)),'Invalid Cloud Run traffic');
 const live=traffic.filter(t=>(t.percent??0)>0);
 assert(live.length===1&&live[0].percent===100&&live[0].revisionName===revision,'Latest ready API revision does not serve all normal traffic');
 const containers=spec?.template?.spec?.containers;
 assert(containers?.length===1&&containers[0].env?.filter(v=>v.name==='ARCADE_BUILD_SHA').length===1&&containers[0].env.find(v=>v.name==='ARCADE_BUILD_SHA').value===expected,'Cloud Run build stamp does not match candidate');
 const url=new URL(status.url);
 assert(url.protocol==='https:'&&!url.username&&!url.password&&url.pathname==='/'&&!url.search&&!url.hash,'Invalid Cloud Run service URL');
 return {revision,url:url.origin};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [command,arg,expected]=process.argv.slice(2);
 if(command==='traffic'){
  let service;
  try{service=JSON.parse(readFileSync(0,'utf8'));}catch{throw new Error('Invalid Cloud Run service response');}
  console.log(JSON.stringify(verifyServiceTraffic(service,arg)));
 }else if(command==='build'){
  assert(isSha(expected),'Missing or malformed expected API build');
  assert.equal(await readApiBuild(arg),expected,'Live API build does not match candidate');
  console.log('Verified live API build '+expected);
 }else throw new Error('Expected traffic SHA or build URL SHA');
}
