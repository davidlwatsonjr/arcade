import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/app.js';

test('profile verification fails closed and distinguishes Admin failures from rejected tokens',async t=>{
  const log=t.mock.method(console,'error',()=>{});
  const access=t.mock.fn();
  for(const [code,status] of [
    ['auth/insufficient-permission',503],['auth/internal-error',503],
    ['auth/id-token-expired',401],['auth/id-token-revoked',401],['auth/user-disabled',401],
  ]){
    const server=createApp({
      verifyToken:async()=>({uid:'valid-for-saves'}),
      verifyProfileToken:async()=>{throw Object.assign(new Error('private details'),{code});},
      socialProfileStore:{get:access,put:access},
    });
    for(const method of ['GET','PUT']){
      const req={method,url:'/v1/profile/display-name',headers:{authorization:'Bearer fixture'}};
      const response=await new Promise(resolve=>{
        const res={setHeader(){},writeHead(value){this.status=value;},end(body){resolve({status:this.status,body});}};
        server.emit('request',req,res);
      });
      assert.equal(response.status,status,code);
      assert.equal(JSON.parse(response.body).error,status===503?'verification_unavailable':'unauthorized');
      assert.doesNotMatch(response.body,/private details|fixture|auth\//);
    }
  }
  assert.equal(access.mock.callCount(),0);
  assert.deepEqual(log.mock.calls.map(call=>call.arguments),[
    ...Array(2).fill(['Profile verification failed','auth/insufficient-permission']),
    ...Array(2).fill(['Profile verification failed','auth/internal-error']),
  ]);
});
