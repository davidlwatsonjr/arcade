import {HttpError} from '../contracts.js';
import {normalizeDisplayName} from '../social-profile.js';
import {friendFor,receivedRequest} from './relationship.js';

export const validHandle=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
const knownReceived=(pair,actor,id)=>pair.lastReceived?.to===actor&&pair.lastReceived.id===id;
const knownContact=(pair,id)=>pair.contactId===id;
const ownBlockHandle=(pair,actor)=>pair.blockedBy.includes(actor)
  ? pair.contactId??(pair.lastReceived?.to===actor?pair.lastReceived.id:null) : null;

export function canAct(pair,actor,type,id,now){
  if(!pair?.members.includes(actor)||!validHandle(id))return false;
  switch(type){
    case 'accept':case 'decline':return receivedRequest(pair,actor,now)?.id===id;
    case 'remove':return Boolean(friendFor(pair,actor))&&knownContact(pair,id);
    case 'block':return !pair.blockedBy.includes(actor)&&(knownContact(pair,id)||knownReceived(pair,actor,id));
    case 'unblock':return ownBlockHandle(pair,actor)===id;
    default:return false;
  }
}
export function participantView(pair,actor,kind,now,profile){
  if(!pair?.members.includes(actor))return null;
  const displayName=Number.isSafeInteger(profile?.revision)&&profile.revision>0
    ? normalizeDisplayName(profile.displayName)??'Player' : 'Player';
  if(kind==='received'){
    const request=receivedRequest(pair,actor,now);
    return request?{id:request.id,displayName,createdAt:request.createdAt,expiresAt:request.expiresAt}:null;
  }
  if(kind==='friends'&&friendFor(pair,actor))return {id:pair.contactId,displayName};
  if(kind==='blocked'){
    const id=ownBlockHandle(pair,actor);
    return id?{id,displayName}:null;
  }
  return null;
}
export function parseParticipantPage(kind,page={}){
  const invalid=()=>new HttpError(400,'bad_request','Invalid relationship page.');
  if(!['friends','received','blocked'].includes(kind)||!page||typeof page!=='object'||Array.isArray(page)||
    Object.keys(page).some(key=>!['limit','cursor'].includes(key)))throw invalid();
  const {limit=20,cursor=null}=page;
  if(!Number.isSafeInteger(limit)||limit<1||limit>20)throw invalid();
  if(cursor!==null){
    if(typeof cursor!=='object'||Array.isArray(cursor)||!validHandle(cursor.id))throw invalid();
    if(kind==='received'){
      if(Object.keys(cursor).length!==2||!Number.isSafeInteger(cursor.expiresAt)||cursor.expiresAt<0)throw invalid();
    }else if(Object.keys(cursor).length!==1)throw invalid();
  }
  return {limit,cursor};
}
