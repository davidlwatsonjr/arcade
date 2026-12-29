import test from 'node:test';
import assert from 'node:assert/strict';
import {selectVerified,pendingTimes} from './release-shadow.mjs';
const a='a'.repeat(40),b='b'.repeat(40),c='c'.repeat(40);
const run=(id,head_sha,conclusion='success',event='push')=>({id,head_sha,event,head_branch:'main',status:'completed',conclusion,created_at:new Date(1800000000000+id*60000).toISOString()});
const apiJob={name:'deploy',conclusion:'success',steps:[{name:'Verify deployed API',conclusion:'success'},{name:'Verify exact deployed API identity',conclusion:'success'}]};
const frontJob={name:'release',conclusion:'success',steps:[{name:'Verify production release identity',conclusion:'success'},{name:'Verify read-only production smoke',conclusion:'success'}]};
test('skipped API job does not advance deployed baseline',()=>assert.equal(selectVerified([run(2,b),run(1,a)],id=>id===2?[{name:'deploy',conclusion:'skipped'}]:[apiJob],'api',a).base,a));
test('failed or incomplete API attempt blocks shadow rather than treating old proof as current',()=>{
  assert.throws(()=>selectVerified([run(2,b,'failure'),run(1,a)],()=>[apiJob],'api'));
  assert.throws(()=>selectVerified([run(2,b)],()=>[{name:'deploy',conclusion:'success',steps:[]}],'api'));
});
test('API requires matching live build and exact identity verification, not historical health alone',()=>{
  assert.equal(selectVerified([run(1,a)],()=>[apiJob],'api',a).base,a);
  assert.throws(()=>selectVerified([run(1,a)],()=>[apiJob],'api',b));
  assert.throws(()=>selectVerified([run(1,a)],()=>[apiJob],'api'));
  const legacy={...apiJob,steps:apiJob.steps.slice(0,1)};
  assert.throws(()=>selectVerified([run(1,a)],()=>[legacy],'api',a));
});
test('frontend requires exact live build and verification step',()=>{
  assert.equal(selectVerified([run(1,a)],()=>[frontJob],'frontend',a).base,a);
  assert.throws(()=>selectVerified([run(1,a)],()=>[frontJob],'frontend',b));
});
test('push clock covers whole unreleased range, not just newest push',()=>{
  const rs=[run(1,a),run(2,b),run(3,c)];
  assert.deepEqual(pendingTimes([b,c],rs,1800001000000),{firstPendingAt:1800000120000,lastPendingAt:1800000180000});
  assert.throws(()=>pendingTimes([a,b],rs.slice(1),1800001000000));
  assert.throws(()=>pendingTimes([c],[run(3,c,'success','workflow_dispatch')],1800001000000));
});
