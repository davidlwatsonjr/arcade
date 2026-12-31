import type {User} from 'firebase/auth';
import {accountRequest} from './accountRequest';

export type DisplayName = {displayName:string; revision:number};

export function requestName(user:User,signal:AbortSignal,body?:DisplayName):Promise<DisplayName> {
  return accountRequest(user,'/v1/profile/display-name',{
    signal,...(body&&{method:'PUT',body:{displayName:body.displayName,baseRevision:body.revision}}),
  },async response=>{
    if(response.status===409)throw new Error('conflict');
    if(response.status===400)throw new Error('invalid');
    if(!response.ok)throw new Error('unavailable');
    const data=await response.json();
    if(typeof data.displayName!=='string'||!Number.isSafeInteger(data.revision)||data.revision<0)throw new Error('unavailable');
    return {displayName:data.displayName,revision:data.revision};
  });
}
