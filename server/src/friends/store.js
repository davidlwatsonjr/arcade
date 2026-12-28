import {randomUUID} from 'node:crypto';
import {HttpError} from '../contracts.js';
import {normalizeDisplayName} from '../social-profile.js';
import {validateDiscoveryPreference} from './identity.js';
import {newPair,pairKey,transition,requestLifetime} from './relationship.js';

const day=86400000;
const senderLimit={day:5,month:20},recipientLimit={day:10,month:50};
const validId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
const preferenceView=prefs=>typeof prefs?.discoverable==='boolean'&&Number.isSafeInteger(prefs.revision)&&prefs.revision>0
  ? {discoverable:prefs.discoverable,revision:prefs.revision} : {discoverable:false,revision:0};
const confirmed=(profile,prefs)=>Boolean(normalizeDisplayName(profile?.displayName)&&Number.isSafeInteger(profile.revision)&&profile.revision>0&&preferenceView(prefs).revision>0);
const prune=(ledger,now)=>(ledger?.attempts??[]).filter(at=>at>now-requestLifetime);
const capped=(attempts,limit,now)=>attempts.length>=limit.month||attempts.filter(at=>at>now-day).length>=limit.day;
const receiptView=r=>({id:r.id,createdAt:r.createdAt,expiresAt:r.expiresAt});
const data=s=>s.exists?s.data():null;

// Private transactional foundation. Not wired to HTTP, Auth or UI.
// actor/target account UIDs must originate from a revocation-checked verified
// account and exact verified-email lookup respectively. A null target represents
// any unavailable address. Raw addresses are never accepted by this adapter.
export function createFriendStore(db,{clock=Date.now}={}){
  const pairs=db.collection('arcadeFriendPairs');
  const profiles=db.collection('arcadeSocialProfiles');
  const preferences=db.collection('arcadeFriendPreferences');
  const senders=db.collection('arcadeFriendSenders');
  const recipients=db.collection('arcadeFriendRecipients');
  const receipt=(actor,id)=>senders.doc(actor).collection('receipts').doc(id);
  const pairRef=(actor,target)=>pairs.doc(pairKey(actor,target));

  // A missing or legacy/unconfirmed record is OFF, not explicit consent.
  // Revision zero lets the first choice be made transactionally.
  async function getPreference(actor){
    return preferenceView(data(await preferences.doc(actor).get()));
  }
  async function putPreference(actor,body){
    const {discoverable,baseRevision}=validateDiscoveryPreference(body);
    const ref=preferences.doc(actor);
    return db.runTransaction(async tx=>{
      const current=preferenceView(data(await tx.get(ref)));
      if(current.revision!==baseRevision)throw new HttpError(409,'revision_conflict','Discovery preference changed on another device. Refresh and try again.');
      const next={discoverable,revision:current.revision+1};
      tx.set(ref,next);
      return next;
    });
  }

  async function send(actor,requestId,target=null){
    if(!validId(requestId))throw new HttpError(400,'bad_request','Invalid request ID.');
    const now=clock(),receiptRef=receipt(actor,requestId),senderRef=senders.doc(actor);
    // Keep the client-generated sender receipt independent of the server-generated
    // relationship handle. Different senders cannot deliberately collide handles.
    const relationshipId=randomUUID();
    const candidate=target&&target!==actor?target:null;
    return db.runTransaction(async tx=>{
      const [existing,profile,prefs,sender]=await Promise.all([
        tx.get(receiptRef),tx.get(profiles.doc(actor)),tx.get(preferences.doc(actor)),tx.get(senderRef),
      ]);
      if(!confirmed(data(profile),data(prefs)))throw new HttpError(409,'social_confirmation_required','Confirm your display name and discovery preference.');
      // Retrying the exact receipt does not consume another rate-limit slot.
      if(existing.exists)return receiptView(data(existing));
      const attempts=prune(data(sender),now);
      if(capped(attempts,senderLimit,now))throw new HttpError(429,'request_limit','Too many requests. Try again later.');
      let link=null,writePair=null,writeRecipient=null;
      if(candidate){
        const ref=pairRef(actor,candidate),recipientRef=recipients.doc(candidate);
        const [targetProfile,targetPrefs,current,recipient]=await Promise.all([
          tx.get(profiles.doc(candidate)),tx.get(preferences.doc(candidate)),tx.get(ref),tx.get(recipientRef),
        ]);
        const counterpart=prune(data(recipient),now);
        const resolvedPrefs=data(targetPrefs);
        if(confirmed(data(targetProfile),resolvedPrefs)&&resolvedPrefs.discoverable===true&&!capped(counterpart,recipientLimit,now)){
          const before=data(current)??newPair(actor,candidate);
          const after=transition(before,actor,{type:'send',requestId:relationshipId},now);
          if(after!==before){
            writePair={ref,value:after};
            if(after.request?.id===relationshipId&&after.request?.from===actor){
              link=ref.id;
              writeRecipient={ref:recipientRef,attempts:[...counterpart,now]};
            }
          }
        }
      }
      const record={id:requestId,createdAt:now,expiresAt:now+requestLifetime,cancelled:false,...(link?{pair:link,relationshipId}:{})};
      tx.create(receiptRef,record);
      tx.set(senderRef,{attempts:[...attempts,now]});
      if(writePair)tx.set(writePair.ref,writePair.value);
      if(writeRecipient)tx.set(writeRecipient.ref,{attempts:writeRecipient.attempts});
      return receiptView(record);
    });
  }
  // Only the sender's generic receipts are visible. The cursor is composed of
  // fields already visible in that sender's rows and does not encode any UID
  // or private relationship identifier. All queries are owner scoped.
  async function listSent(actor,page={}){
    if(!page||typeof page!=='object'||Array.isArray(page)||Object.keys(page).some(key=>!['limit','cursor'].includes(key)))
      throw new HttpError(400,'bad_request','Invalid receipt page.');
    const {limit=20,cursor=null}=page;
    if(!Number.isSafeInteger(limit)||limit<1||limit>20||
       (cursor!==null&&(typeof cursor!=='object'||Array.isArray(cursor)||Object.keys(cursor).length!==2||
        !Number.isSafeInteger(cursor?.expiresAt)||cursor.expiresAt<0||!validId(cursor.id))))
      throw new HttpError(400,'bad_request','Invalid receipt page.');
    let query=senders.doc(actor).collection('receipts')
      .where('cancelled','==',false).where('expiresAt','>',clock())
      .orderBy('expiresAt').orderBy('id');
    if(cursor)query=query.startAfter(cursor.expiresAt,cursor.id);
    const snapshot=await query.limit(limit+1).get();
    const items=snapshot.docs.slice(0,limit).map(doc=>receiptView(doc.data()));
    const last=items.at(-1);
    return {items,next:snapshot.docs.length>limit?{expiresAt:last.expiresAt,id:last.id}:null};
  }

  async function cancel(actor,requestId){
    if(!validId(requestId))throw new HttpError(400,'bad_request','Invalid request ID.');
    const now=clock(),ref=receipt(actor,requestId);
    return db.runTransaction(async tx=>{
      const snapshot=await tx.get(ref),record=data(snapshot);
      if(!record||record.cancelled||record.expiresAt<=now)return;
      let pair=null,pairDoc=null;
      if(record.pair){
        pairDoc=pairs.doc(record.pair);pair=data(await tx.get(pairDoc));
      }
      if(pair){
        const next=transition(pair,actor,{type:'cancel',requestId:record.relationshipId??record.id},now);
        if(next!==pair)tx.set(pairDoc,next);
      }
      tx.update(ref,{cancelled:true});
    });
  }
  // Internal only: the eventual API must resolve a server-authorized received,
  // friend or own-block handle and never accept a client-supplied target UID.
  async function change(actor,target,action){
    if(!['accept','decline','remove','block','unblock'].includes(action.type))throw new TypeError('Unsupported relationship action');
    const ref=pairRef(actor,target),now=clock();
    return db.runTransaction(async tx=>{
      const prior=data(await tx.get(ref));
      if(!prior)return null;
      const next=transition(prior,actor,action,now);
      if(next!==prior)tx.set(ref,next);
      return next;
    });
  }
  return {getPreference,putPreference,send,listSent,cancel,change};
}
