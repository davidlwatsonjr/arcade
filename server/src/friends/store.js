import {HttpError} from '../contracts.js';
import {normalizeDisplayName} from '../social-profile.js';
import {newPair,pairKey,transition,requestLifetime} from './relationship.js';

const day=86400000;
const senderLimit={day:5,month:20},recipientLimit={day:10,month:50};
const validId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
const confirmed=(profile,prefs)=>Boolean(normalizeDisplayName(profile?.displayName)&&Number.isSafeInteger(profile.revision)&&profile.revision>0&&typeof prefs?.discoverable==='boolean');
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

  async function send(actor,requestId,target=null){
    if(!validId(requestId))throw new HttpError(400,'bad_request','Invalid request ID.');
    const now=clock(),receiptRef=receipt(actor,requestId),senderRef=senders.doc(actor);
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
          const after=transition(before,actor,{type:'send',requestId},now);
          if(after!==before){
            writePair={ref,value:after};
            if(after.request?.id===requestId&&after.request?.from===actor){
              link=ref.id;
              writeRecipient={ref:recipientRef,attempts:[...counterpart,now]};
            }
          }
        }
      }
      const record={id:requestId,createdAt:now,expiresAt:now+requestLifetime,cancelled:false,...(link?{pair:link}:{})};
      tx.create(receiptRef,record);
      tx.set(senderRef,{attempts:[...attempts,now]});
      if(writePair)tx.set(writePair.ref,writePair.value);
      if(writeRecipient)tx.set(writeRecipient.ref,{attempts:writeRecipient.attempts});
      return receiptView(record);
    });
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
        const next=transition(pair,actor,{type:'cancel',requestId},now);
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
  return {send,cancel,change};
}
