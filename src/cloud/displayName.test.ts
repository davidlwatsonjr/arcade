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

it.each([undefined,{displayName:'New',revision:4}])('refreshes once after 401 and preserves the request for %j',async body=>{
  const getIdToken=vi.fn(async(force?:boolean)=>force?'fresh':'cached');
  const fetch=vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(new Response(null,{status:401}))
    .mockResolvedValueOnce(Response.json({displayName:'Google Person',revision:5}));
  vi.stubGlobal('fetch',fetch);
  await expect(requestName({getIdToken} as unknown as User,new AbortController().signal,body))
    .resolves.toEqual({displayName:'Google Person',revision:5});
  const [first,retry]=fetch.mock.calls.map(call=>call[1]!);
  expect(new Headers(first.headers).get('Authorization')).toBe('Bearer cached');
  expect(new Headers(retry.headers).get('Authorization')).toBe('Bearer fresh');
  expect(retry.method).toBe(first.method);
  expect(retry.body).toBe(first.body);
});

it.each([[401,2],[503,1]])('limits retries for HTTP %i',async(status,count)=>{
  const fetch=vi.fn(async()=>new Response(null,{status}));
  vi.stubGlobal('fetch',fetch);
  await expect(requestName(user,new AbortController().signal)).rejects.toThrow('unavailable');
  expect(fetch).toHaveBeenCalledTimes(count);
});

it('does not retry a cancelled request after token refresh',async()=>{
  const controller=new AbortController();
  const getIdToken=async(force?:boolean)=>{
    if(force)controller.abort();
    return 'fixture';
  };
  const fetch=vi.fn(async()=>new Response(null,{status:401}));
  vi.stubGlobal('fetch',fetch);
  await expect(requestName({getIdToken} as User,controller.signal)).rejects.toMatchObject({name:'AbortError'});
  expect(fetch).toHaveBeenCalledTimes(1);
});
