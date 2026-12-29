import {randomUUID} from 'node:crypto';
import {HttpError} from '../contracts.js';
import {normalizeDisplayName} from '../social-profile.js';
import {validateDiscoveryPreference} from './identity.js';
import {newPair,pairKey,transition,requestLifetime} from './relationship.js';
import {canAct,participantView,parseParticipantPage,validHandle} from './participants.js';
import {pairPurgeAfter} from './retention.js';
import {friendTombstoneRef,assertSocialActive} from './deactivation.js';

const day=86400000;
const senderLimit={day:5,month:20},recipientLimit={day:10,month:50};
const validId=validHandle;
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
  const tombstone=uid=>friendTombstoneRef(db,uid);

  // A missing or legacy/unconfirmed record is OFF, not explicit consent.
  // Revision zero lets the first choice be made transactionally.
  async function getPreference(actor){
    return db.runTransaction(async tx=>{
      const [snapshot,removed]=await Promise.all([tx.get(preferences.doc(actor)),tx.get(tombstone(actor))]);
      assertSocialActive(removed);
      return preferenceView(data(snapshot));
    },{readOnly:true});
  }
  async function putPreference(actor,body){
    const {discoverable,baseRevision}=validateDiscoveryPreference(body);
    const ref=preferences.doc(actor);
    return db.runTransaction(async tx=>{
      const [snapshot,removed]=await Promise.all([tx.get(ref),tx.get(tombstone(actor))]);
      assertSocialActive(removed);
      const current=preferenceView(data(snapshot));
      if(current.revision!==baseRevision)throw new HttpError(409,'revision_conflict','Discovery preference changed on another device. Refresh and try again.');
      const next={discoverable,revision:current.revision+1};
      tx.set(ref,next);
      return next;
    });
  }

  // Commit sender-only capacity and the generic receipt before any candidate
  // lookup. Exactly one invocation owns the in-memory delivery attempt.
  // Do not expose this path publicly: a process failure after reservation has
  // no durable lookup material, and timing/error parity is not yet verified.
  async function sendWithLookup(actor,requestId,resolveTarget){
    if(!validId(requestId))throw new HttpError(400,'bad_request','Invalid request ID.');
    if(typeof resolveTarget!=='function')throw new TypeError('Internal target resolver required');
    const now=clock(),receiptRef=receipt(actor,requestId),senderRef=senders.doc(actor),claim=randomUUID();
    const reservation=await db.runTransaction(async tx=>{
      const [existing,profile,prefs,sender,removed]=await Promise.all([
        tx.get(receiptRef),tx.get(profiles.doc(actor)),tx.get(preferences.doc(actor)),tx.get(senderRef),tx.get(tombstone(actor)),
      ]);
      assertSocialActive(removed);
      if(!confirmed(data(profile),data(prefs)))throw new HttpError(409,'social_confirmation_required','Confirm your display name and discovery preference.');
      if(existing.exists)return {fresh:false,record:data(existing)};
      const attempts=prune(data(sender),now);
      if(capped(attempts,senderLimit,now))throw new HttpError(429,'request_limit','Too many requests. Try again later.');
      const record={id:requestId,createdAt:now,expiresAt:now+requestLifetime,cancelled:false,submissionClaim:claim};
      tx.create(receiptRef,record);
      tx.set(senderRef,{attempts:[...attempts,now]});
      return {fresh:true,record};
    });
    if(!reservation.fresh)return receiptView(reservation.record);
    // External Auth resolution is outside Firestore's retryable callback.
    let target;
    try{target=await resolveTarget();}
    catch{throw new HttpError(503,'social_unavailable','Friend request service unavailable.');}
    const candidate=target&&target!==actor?target:null;
    const relationshipId=randomUUID();
    await db.runTransaction(async tx=>{
      const [existing,profile,prefs,removed]=await Promise.all([
        tx.get(receiptRef),tx.get(profiles.doc(actor)),tx.get(preferences.doc(actor)),tx.get(tombstone(actor)),
      ]);
      const record=data(existing),at=clock();
      if(removed.exists||record?.submissionClaim!==claim||record.cancelled||record.expiresAt<=at)return;
      let link=null,writePair=null,writeRecipient=null;
      if(candidate&&confirmed(data(profile),data(prefs))){
        const ref=pairRef(actor,candidate),recipientRef=recipients.doc(candidate);
        const [targetProfile,targetPrefs,current,recipient,targetRemoved]=await Promise.all([
          tx.get(profiles.doc(candidate)),tx.get(preferences.doc(candidate)),tx.get(ref),tx.get(recipientRef),tx.get(tombstone(candidate)),
        ]);
        const counterpart=prune(data(recipient),at);
        const resolvedPrefs=data(targetPrefs);
        if(!targetRemoved.exists&&confirmed(data(targetProfile),resolvedPrefs)&&resolvedPrefs.discoverable===true&&!capped(counterpart,recipientLimit,at)){
          const before=data(current)??{...newPair(actor,candidate),listId:randomUUID()};
          const after=transition(before,actor,{type:'send',requestId:relationshipId},at);
          if(after!==before){
            if(after.request?.id===relationshipId&&after.request?.from===actor){
              // Receipt and delivered request share the same expiry, even if
              // resolution or transaction contention took extra time.
              after.request={...after.request,createdAt:record.createdAt,expiresAt:record.expiresAt};
              link=ref.id;
              writeRecipient={ref:recipientRef,attempts:[...counterpart,at]};
            }
            writePair={ref,value:withPairMetadata(before,after)};
          }
        }
      }
      tx.update(receiptRef,{submissionClaim:null,...(link?{pair:link,relationshipId}:{})});
      if(writePair)tx.set(writePair.ref,writePair.value);
      if(writeRecipient)tx.set(writeRecipient.ref,{attempts:writeRecipient.attempts});
    });
    return receiptView(reservation.record);
  }

  // Existing internal fixture seam, never caller-supplied target identity.
  function send(actor,requestId,target=null){
    return sendWithLookup(actor,requestId,async()=>target);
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
    return db.runTransaction(async tx=>{
      const [snapshot,removed]=await Promise.all([tx.get(query.limit(limit+1)),tx.get(tombstone(actor))]);
      assertSocialActive(removed);
      const items=snapshot.docs.slice(0,limit).map(doc=>receiptView(doc.data()));
      const last=items.at(-1);
      return {items,next:snapshot.docs.length>limit?{expiresAt:last.expiresAt,id:last.id}:null};
    },{readOnly:true});
  }

  async function cancel(actor,requestId){
    if(!validId(requestId))throw new HttpError(400,'bad_request','Invalid request ID.');
    const now=clock(),ref=receipt(actor,requestId);
    return db.runTransaction(async tx=>{
      const [snapshot,removed]=await Promise.all([tx.get(ref),tx.get(tombstone(actor))]);
      assertSocialActive(removed);
      const record=data(snapshot);
      if(!record||record.cancelled||record.expiresAt<=now)return;
      let pair=null,pairDoc=null;
      if(record.pair){
        pairDoc=pairs.doc(record.pair);pair=data(await tx.get(pairDoc));
      }
      const other=pair?.members.find(uid=>uid!==actor);
      if(pair&&other&&!(await tx.get(tombstone(other))).exists){
        const next=transition(pair,actor,{type:'cancel',requestId:record.relationshipId??record.id},now);
        if(next!==pair)tx.set(pairDoc,withPairMetadata(pair,next));
      }
      tx.update(ref,{cancelled:true});
    });
  }
  // Bounded, participant-only read models. Names are resolved live from the
  // private social profile collection; neither pair keys nor UIDs leave here.
  async function listParticipants(actor,kind,page){
    const {limit,cursor}=parseParticipantPage(kind,page),now=clock();
    let query;
    if(kind==='received'){
      query=pairs.where('request.to','==',actor).where('status','==','pending')
        .where('request.expiresAt','>',now).orderBy('request.expiresAt').orderBy('request.id');
      if(cursor)query=query.startAfter(cursor.expiresAt,cursor.id);
    }else if(kind==='friends'){
      query=pairs.where('members','array-contains',actor).where('status','==','friends').orderBy('contactId');
      if(cursor)query=query.startAfter(cursor.id);
    }else{
      query=pairs.where('blockedBy','array-contains',actor).orderBy('listId');
      if(cursor)query=query.startAfter(cursor.id);
    }
    return db.runTransaction(async tx=>{
      const [snapshot,removed]=await Promise.all([tx.get(query.limit(limit+1)),tx.get(tombstone(actor))]);
      assertSocialActive(removed);
      const records=snapshot.docs.slice(0,limit).map(doc=>doc.data());
      const items=(await Promise.all(records.map(async pair=>{
        // Check authorization before even reading the counterpart profile.
        // Query and name lookup share a read snapshot, not a later profile
        // change after a concurrent block/removal.
        if(!participantView(pair,actor,kind,now,null))return null;
        const other=pair.members.find(uid=>uid!==actor);
        const [profile,removedOther]=await Promise.all([tx.get(profiles.doc(other)),tx.get(tombstone(other))]);
        return removedOther.exists?null:participantView(pair,actor,kind,now,data(profile));
      }))).filter(Boolean);
      const last=records.at(-1);
      const next=snapshot.docs.length>limit
        ? kind==='received'?{id:last.request.id,expiresAt:last.request.expiresAt}
          : {id:kind==='friends'?last.contactId:last.listId}
        : null;
      return {items,next};
    },{readOnly:true});
  }

  // Only an opaque handle from an authorized view can select a relationship.
  // The two limited queries are actor scoped; recheck canonical state in the
  // write transaction, so stale handles and concurrent removal cannot grant access.
  async function changeByHandle(actor,action,verifyOther){
    if(!action||typeof action!=='object'||Array.isArray(action)||Object.keys(action).length!==2||
      !['accept','decline','remove','block','unblock'].includes(action.type)||!validHandle(action.id))
      throw new HttpError(400,'bad_request','Invalid relationship action.');
    const {id,type}=action;
    assertSocialActive(await tombstone(actor).get());
    const scoped=pairs.where('members','array-contains',actor);
    const [received,contact]=await Promise.all([
      scoped.where('lastReceived.to','==',actor).where('lastReceived.id','==',id).limit(2).get(),
      scoped.where('contactId','==',id).limit(2).get(),
    ]);
    const matches=new Map([...received.docs,...contact.docs].map(doc=>[doc.id,doc]));
    if(matches.size!==1)return;
    const doc=matches.values().next().value,prior=doc.data();
    if(!canAct(prior,actor,type,id,clock()))return;
    // Auth is checked outside Firestore's retried transaction. Revalidate the
    // relationship after it; cross-service deletion/revocation handling remains
    // a release gate. No provider error or target data reaches the client.
    if(type==='accept'&&(!verifyOther||!await verifyOther(prior.members.find(uid=>uid!==actor))))return;
    return db.runTransaction(async tx=>{
      const [snapshot,removed]=await Promise.all([tx.get(doc.ref),tx.get(tombstone(actor))]);
      assertSocialActive(removed);
      const current=data(snapshot),now=clock();
      if(!canAct(current,actor,type,id,now))return;
      if((await tx.get(tombstone(current.members.find(uid=>uid!==actor)))).exists)return;
      const next=transition(current,actor,{type,requestId:id},now);
      if(next!==current)tx.set(doc.ref,withPairMetadata(current,next));
    });
  }

  // Retention is recomputed on every state change. Stable random pair
  // paging order is independent of either participant's
  // block lifecycle. Unblock/reblock cannot expose the other actor's block.
  function withPairMetadata(prior,next){
    return {...next,listId:prior.listId??randomUUID(),purgeAfter:pairPurgeAfter(next)};
  }
  // Internal only: the eventual API must resolve a server-authorized received,
  // friend or own-block handle and never accept a client-supplied target UID.
  async function change(actor,target,action){
    if(!['accept','decline','remove','block','unblock'].includes(action.type))throw new TypeError('Unsupported relationship action');
    const ref=pairRef(actor,target),now=clock();
    return db.runTransaction(async tx=>{
      const [snapshot,removed,targetRemoved]=await Promise.all([tx.get(ref),tx.get(tombstone(actor)),tx.get(tombstone(target))]);
      assertSocialActive(removed);
      const prior=data(snapshot);
      if(!prior||targetRemoved.exists)return null;
      const next=transition(prior,actor,action,now);
      if(next!==prior)tx.set(ref,withPairMetadata(prior,next));
      return next;
    });
  }
  return {getPreference,putPreference,send,sendWithLookup,listSent,cancel,change,listParticipants,changeByHandle};
}
