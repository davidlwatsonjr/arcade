import type {User} from 'firebase/auth';
import {apiUrl} from './config';

export type DisplayName = {displayName:string; revision:number};

export async function requestName(user:User,signal:AbortSignal,body?:DisplayName):Promise<DisplayName> {
  const response=await fetch(new URL('/v1/profile/display-name',apiUrl),{
    method:body?'PUT':'GET',
    headers:{Authorization:'Bearer '+await user.getIdToken(),...(body?{'Content-Type':'application/json'}:{})},
    body:body?JSON.stringify({displayName:body.displayName,baseRevision:body.revision}):undefined,
    signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),
    cache:'no-store',
  });
  if(response.status===409)throw new Error('conflict');
  if(response.status===400)throw new Error('invalid');
  if(!response.ok)throw new Error('unavailable');
  const data=await response.json();
  if(typeof data.displayName!=='string'||!Number.isSafeInteger(data.revision)||data.revision<0)throw new Error('unavailable');
  return {displayName:data.displayName,revision:data.revision};
}
