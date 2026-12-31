import type {User} from 'firebase/auth';
import {accountRequest} from '../cloud/accountRequest';

export type Person = {id:string;displayName:string};
export type SentRequest = {id:string;createdAt:number;expiresAt:number};
export type DirectInvitation = {id:string;game:string;direction:'received'|'sent';friend:string;displayName:string;createdAt:number;expiresAt:number};
export type Overview = {
  ready:boolean;
  preference:{discoverable:boolean;revision:number};
  friends:Person[];received:Person[];blocked:Person[];
  sent:SentRequest[];invitations:DirectInvitation[];truncated:boolean;
};

const messages:Record<string,string>={
  invalid_email:'Enter a complete email address.',
  request_limit:'You’ve reached the limit for new friend requests. Try again later.',
  friend_unavailable:'That’s no longer available.',
  invitation_unavailable:'That invitation is no longer available.',
  already_invited:'You already have an invitation with this friend for that game. Accept or cancel it in Friends.',
  invitation_limit:'You’ve reached the limit for match invitations. Cancel one or try again later.',
  social_confirmation_required:'Choose your Friends settings first.',
  revision_conflict:'Your Friends settings changed on another device. Check them and try again.',
};

export class FriendsError extends Error {
  constructor(readonly code:string,readonly status:number){
    super(messages[code]??(status===401?'Sign in again to use Friends.':'Couldn’t reach Friends. Try again.'));
  }
}

export function friendsRequest<T=unknown>(user:User,path='',options:{method?:string;body?:object;signal?:AbortSignal}={}):Promise<T> {
  return accountRequest(user,'/v1/friends'+path,{...options,signal:options.signal??new AbortController().signal},async response=>{
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data)throw new FriendsError(data?.error??'unavailable',response.status);
    return data as T;
  });
}

/** Everything waiting for this player's own answer. */
export const actionable=(view:Overview|undefined)=>view
  ?view.received.length+view.invitations.filter(item=>item.direction==='received').length:0;
