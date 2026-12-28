import {createHash} from 'node:crypto';

const day=86400000;
export const requestLifetime=30*day;
export const cooldownLifetime=7*day;
const validUid=uid=>typeof uid==='string'&&uid.length>0&&uid.length<=128;
const validId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
function members(a,b){
  if(!validUid(a)||!validUid(b)||a===b)throw new TypeError('Distinct account identities required');
  return [a,b].sort();
}
export const pairKey=(a,b)=>createHash('sha256').update(JSON.stringify(members(a,b))).digest('hex');
export function newPair(a,b){
  return {members:members(a,b),status:'none',request:null,lastReceived:null,contactId:null,blockedBy:[],cooldownUntil:0};
}
export const blocksNewInteractions=pair=>Boolean(pair?.blockedBy.length);
export function friendFor(pair,actor){
  return pair.status==='friends'&&!blocksNewInteractions(pair)&&pair.members.includes(actor)
    ? pair.members.find(uid=>uid!==actor) : null;
}
export function receivedRequest(pair,actor,now){
  const r=pair.request;
  return pair.status==='pending'&&!blocksNewInteractions(pair)&&r?.to===actor&&now<r.expiresAt?r:null;
}
function finish(pair,at){
  return {...pair,status:'none',request:null,cooldownUntil:Math.max(pair.cooldownUntil,at+cooldownLifetime)};
}
function expire(pair,now){
  return pair.status==='pending'&&now>=pair.request.expiresAt?finish(pair,pair.request.expiresAt):pair;
}

// Internal reducer, not an API. Callers must authenticate verified accounts,
// gate send eligibility, use server time and resolve opaque authorized handles.
// No response may expose the private pair or whether send changed it.
export function transition(previous,actor,action,now){
  if(!previous.members.includes(actor)||!Number.isSafeInteger(now)||now<0)return previous;
  const pair=expire(previous,now),other=pair.members.find(uid=>uid!==actor);
  const request=pair.request,matching=Boolean(request&&request.id===action.requestId);
  switch(action.type){
    case 'send':
      if(blocksNewInteractions(pair)||pair.status!=='none'||now<pair.cooldownUntil||!validId(action.requestId))return pair;
      return {...pair,status:'pending',lastReceived:{id:action.requestId,to:other},request:{id:action.requestId,from:actor,to:other,createdAt:now,expiresAt:now+requestLifetime}};
    case 'accept':
      if(!matching||request.to!==actor||blocksNewInteractions(pair))return pair;
      return {...pair,status:'friends',contactId:request.id,request:null,cooldownUntil:0};
    case 'decline':
      return matching&&request.to===actor?finish(pair,now):pair;
    case 'cancel':
      return matching&&request.from===actor?finish(pair,now):pair;
    case 'remove':
      return pair.status==='friends'&&pair.contactId===action.requestId?finish(pair,now):pair;
    case 'block': {
      // Only known contacts: received request or mutually accepted relationship.
      // Retain the opaque contact ID privately so simultaneous block actions
      // against an already-consented contact can both succeed.
      const known=Boolean(pair.lastReceived?.to===actor&&pair.lastReceived.id===action.requestId)||Boolean(pair.contactId&&pair.contactId===action.requestId);
      if(!known||pair.blockedBy.includes(actor))return pair;
      return {...finish(pair,now),blockedBy:[...pair.blockedBy,actor].sort()};
    }
    case 'unblock':
      if(!pair.blockedBy.includes(actor))return pair;
      return {...pair,blockedBy:pair.blockedBy.filter(uid=>uid!==actor)};
    default:
      return pair;
  }
}
