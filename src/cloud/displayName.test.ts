import {afterEach, expect, it, vi} from 'vitest';
import type {User} from 'firebase/auth';
import {requestName} from './displayName';

vi.mock('./config',()=>({apiUrl:'https://api.example.test'}));
const user={getIdToken:async()=>'fixture'} as User;

afterEach(()=>{
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('loads a Google suggestion and saves with its revision without AbortSignal.any',async()=>{
  vi.stubGlobal('AbortSignal',{});
  const fetch=vi.fn<typeof globalThis.fetch>(async(_,init)=>Response.json(
    init?.method==='GET'?{displayName:'Google Person',revision:0}:{displayName:'New',revision:1}
  ));
  vi.stubGlobal('fetch',fetch);
  const {signal}=new AbortController();
  const profile=await requestName(user,signal);
  expect(profile).toEqual({displayName:'Google Person',revision:0});
  await requestName(user,signal,{...profile,displayName:'New'});
  expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({displayName:'New',baseRevision:0});
});

it.each(['cancel','timeout'])('aborts a pending name request on %s',async reason=>{
  vi.useFakeTimers();
  const controller=new AbortController();
  vi.stubGlobal('fetch',vi.fn<typeof globalThis.fetch>((_,init)=>new Promise((_,reject)=>{
    init?.signal?.addEventListener('abort',()=>reject(new Error('aborted')));
  })));
  const result=expect(requestName(user,controller.signal)).rejects.toThrow('aborted');
  await vi.advanceTimersByTimeAsync(0);
  if(reason==='cancel')controller.abort();
  else await vi.advanceTimersByTimeAsync(15000);
  await result;
  expect(vi.getTimerCount()).toBe(0);
});
