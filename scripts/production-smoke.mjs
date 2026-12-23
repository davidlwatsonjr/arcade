// Read-only production smoke: never create users or mutate saves/matches.
import assert from 'node:assert/strict';
const site='https://arcade.davidlwatsonjr.com';
const api='https://arcade-api-82074668769.us-east1.run.app';
async function get(url){
 const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(20000)});
 assert.equal(response.status,200,url);
 return response;
}
const first=await (await get(site+'/version.json?check='+Date.now())).json();
assert.match(first.version,/^\d+\.\d+\.\d+$/);
assert.match(first.build,/^[a-f0-9]{40}$/);
if(process.env.EXPECTED_BUILD)assert.equal(first.build,process.env.EXPECTED_BUILD);
for(const path of ['/','/games/tic-tac-toe/','/manifest.json','/sw.js'])await get(site+path);
assert.deepEqual(await (await get(api+'/v1/health')).json(),{status:'ok',service:'arcade-api'});
const denied=await fetch(api+'/v1/saves',{signal:AbortSignal.timeout(20000)});
assert.equal(denied.status,401);
const last=await (await get(site+'/version.json?check='+Date.now())).json();
assert.deepEqual(last,first,'Deployment changed during smoke; rerun');
console.log(JSON.stringify({version:first.version,build:first.build,health:'ok',anonymousSaves:'denied'}));
