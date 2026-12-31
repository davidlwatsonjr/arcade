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
// An unanswered lookup is retried after a minute and abandoned after a day.
const claimLifetime=60_000,submissionLifetime=day;
const listLimit=200;
const receiptView=r=>({id:r.id,createdAt:r.createdAt,expiresAt:r.expiresAt});
const data=s=>s.exists?s.data():null;
const compare=(a,b)=>{
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]<b[i]?-1:1;
  return 0;
};
function paged(records,order,after,limit){
  const rows=records.map(record=>({record,key:order(record)}))
    .filter(({key})=>!after||compare(key,after)>0).sort((a,b)=>compare(a.key,b.key));
  return {rows:rows.slice(0,limit).map(({record})=>record),more:rows.length>limit};
}

// Transactional store behind friends/http.js, which owns authentication and the
// uniform submission response. actor/target account UIDs must originate from a revocation-checked verified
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
  // lookup. Exactly one claim owns each delivery attempt. `submission` is the
  // encrypted lookup material that lets an interrupted delivery be retried.
  async function reserve(actor,requestId,submission=null){
    if(!validId(requestId))throw new HttpError(400,'bad_request','Invalid request ID.');
    const now=clock(),receiptRef=receipt(actor,requestId),senderRef=senders.doc(actor),claim=randomUUID();
    return db.runTransaction(async tx=>{
      const [existing,profile,prefs,sender,removed]=await Promise.all([
        tx.get(receiptRef),tx.get(profiles.doc(actor)),tx.get(preferences.doc(actor)),tx.get(senderRef),tx.get(tombstone(actor)),
      ]);
      assertSocialActive(removed);
      if(!confirmed(data(profile),data(prefs)))throw new HttpError(409,'social_confirmation_required','Confirm your display name and discovery preference.');
      if(existing.exists)return {fresh:false,receipt:receiptView(data(existing))};
      const attempts=prune(data(sender),now);
      if(capped(attempts,senderLimit,now))throw new HttpError(429,'request_limit','Too many requests. Try again later.');
      const record={id:requestId,createdAt:now,expiresAt:now+requestLifetime,cancelled:false,submissionClaim:claim,claimedAt:now,submission};
      tx.create(receiptRef,record);
      // The earliest time this sender may hold an address that is due for erasure.
      tx.set(senderRef,{attempts:[...attempts,now],sealedUntil:data(sender)?.sealedUntil??(submission===null?null:now+submissionLifetime)});
      return {fresh:true,claim,receipt:receiptView(record)};
    });
  }

  // Resolves to the recipient only when this attempt created a request, so the
  // caller can notify them. The result must never reach the sender.
  async function deliver(actor,requestId,claim,resolveTarget){
    const receiptRef=receipt(actor,requestId);
    // External Auth resolution is outside Firestore's retryable callback.
    let target;
    try{target=await resolveTarget();}
    catch{throw new HttpError(503,'social_unavailable','Friend request service unavailable.');}
    const candidate=target&&target!==actor?target:null;
    const relationshipId=randomUUID();
    return db.runTransaction(async tx=>{
      const [existing,profile,prefs,removed]=await Promise.all([
        tx.get(receiptRef),tx.get(profiles.doc(actor)),tx.get(preferences.doc(actor)),tx.get(tombstone(actor)),
      ]);
      const record=data(existing),at=clock();
      if(removed.exists||record?.submissionClaim!==claim||record.cancelled||record.expiresAt<=at)return null;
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
              after.request={...after.request,receipt:requestId,createdAt:record.createdAt,expiresAt:record.expiresAt};
              link=ref.id;
              writeRecipient={ref:recipientRef,attempts:[...counterpart,at]};
            }
            writePair={ref,value:withPairMetadata(before,after)};
          }
        }
      }
      tx.update(receiptRef,{submissionClaim:null,submission:null,...(link?{pair:link,relationshipId}:{})});
      if(writePair)tx.set(writePair.ref,writePair.value);
      if(writeRecipient)tx.set(writeRecipient.ref,{attempts:writeRecipient.attempts});
      return link?candidate:null;
    });
  }

  const interrupted=(record,now)=>Boolean(record?.submission&&!record.cancelled&&(record.claimedAt??0)<=now-claimLifetime);
  // Claim this sender's interrupted deliveries. Lookup material older than a
  // day is erased instead; the generic receipt is unaffected either way.
  async function claimInterrupted(actor){
    const now=clock();
    const snapshot=await senders.doc(actor).collection('receipts').where('expiresAt','>',now).get();
    const claims=[];
    for(const doc of snapshot.docs.filter(doc=>interrupted(doc.data(),now))){
      const claimed=await db.runTransaction(async tx=>{
        const record=data(await tx.get(doc.ref));
        if(!interrupted(record,now))return null;
        if(record.createdAt<=now-submissionLifetime){
          tx.update(doc.ref,{submission:null,submissionClaim:null});
          return null;
        }
        const claim=randomUUID();
        tx.update(doc.ref,{submissionClaim:claim,claimedAt:now});
        return {id:record.id,claim,submission:record.submission};
      });
      if(claimed)claims.push(claimed);
    }
    return claims;
  }

  // Erase day-old addresses of senders who never came back. Runs without a
  // player, through an automatic single-field index on the sender ledger.
  async function eraseExpiredSubmissions(){
    const now=clock();
    const due=await senders.where('sealedUntil','<=',now).limit(100).get();
    for(const {ref} of due.docs)await db.runTransaction(async tx=>{
      const [sender,receipts]=await Promise.all([tx.get(ref),tx.get(ref.collection('receipts').where('expiresAt','>',now))]);
      if(!sender.exists)return;
      const sealed=receipts.docs.filter(doc=>doc.data().submission),old=doc=>doc.data().createdAt<=now-submissionLifetime;
      for(const doc of sealed.filter(old))tx.update(doc.ref,{submission:null,submissionClaim:null});
      const left=sealed.filter(doc=>!old(doc)).map(doc=>doc.data().createdAt+submissionLifetime);
      tx.update(ref,{sealedUntil:left.length?Math.min(...left):null});
    });
    return due.size;
  }

  async function sendWithLookup(actor,requestId,resolveTarget){
    if(typeof resolveTarget!=='function')throw new TypeError('Internal target resolver required');
    const reservation=await reserve(actor,requestId);
    if(reservation.fresh)await deliver(actor,requestId,reservation.claim,resolveTarget);
    return reservation.receipt;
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
    return db.runTransaction(async tx=>{
      const [snapshot,removed]=await Promise.all([tx.get(receiptQuery(actor,clock())),tx.get(tombstone(actor))]);
      assertSocialActive(removed);
      const {rows,more}=paged(openReceipts(snapshot),byExpiry,cursor&&[cursor.expiresAt,cursor.id],limit);
      const items=rows.map(receiptView),last=items.at(-1);
      return {items,next:more?{expiresAt:last.expiresAt,id:last.id}:null};
    },{readOnly:true});
  }
  // The sender limit bounds unexpired receipts, and only automatic
  // single-field indexes are used, so filter and order in memory.
  const receiptQuery=(actor,now)=>senders.doc(actor).collection('receipts').where('expiresAt','>',now);
  const openReceipts=snapshot=>snapshot.docs.map(doc=>doc.data()).filter(record=>!record.cancelled);
  const byExpiry=record=>[record.expiresAt,record.id];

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
      tx.update(ref,{cancelled:true,submission:null});
    });
  }
  // Bounded, participant-only read models. Names are resolved live from the
  // private social profile collection; neither pair keys nor UIDs leave here.
  // Membership is the only query, served by an automatic single-field index.
  // Rate limits bound how quickly an account's pairs can grow.
  const memberPairs=actor=>pairs.where('members','array-contains',actor);
  const pairOrder={
    received:pair=>[pair.request.expiresAt,pair.request.id],
    friends:pair=>[pair.contactId],
    blocked:pair=>[pair.listId],
  };
  async function participants(tx,actor,records,kind,{limit,after=null},now){
    const visible=records.filter(pair=>participantView(pair,actor,kind,now,null));
    const {rows,more}=paged(visible,pairOrder[kind],after,limit);
    const items=(await Promise.all(rows.map(async pair=>{
      // Names share the relationship's read snapshot, never a later profile
      // change after a concurrent block or removal.
      const other=pair.members.find(uid=>uid!==actor);
      const [profile,removed]=await Promise.all([tx.get(profiles.doc(other)),tx.get(tombstone(other))]);
      return removed.exists?null:participantView(pair,actor,kind,now,data(profile));
    }))).filter(Boolean);
    return {items,last:rows.at(-1),more};
  }
  async function listParticipants(actor,kind,page){
    const {limit,cursor}=parseParticipantPage(kind,page),now=clock();
    const after=cursor&&(kind==='received'?[cursor.expiresAt,cursor.id]:[cursor.id]);
    return db.runTransaction(async tx=>{
      const [snapshot,removed]=await Promise.all([tx.get(memberPairs(actor)),tx.get(tombstone(actor))]);
      assertSocialActive(removed);
      const {items,last,more}=await participants(tx,actor,snapshot.docs.map(doc=>doc.data()),kind,{limit,after},now);
      const order=last&&pairOrder[kind](last);
      return {items,next:!more?null:kind==='received'?{id:order[1],expiresAt:order[0]}:{id:order[0]}};
    },{readOnly:true});
  }

  // Everything one account sees, from one snapshot. `interrupted` is for the
  // server only and must not reach the client.
  async function overview(actor){
    const now=clock();
    return db.runTransaction(async tx=>{
      const [profile,prefs,removed,members,sent]=await Promise.all([
        tx.get(profiles.doc(actor)),tx.get(preferences.doc(actor)),tx.get(tombstone(actor)),
        tx.get(memberPairs(actor)),tx.get(receiptQuery(actor,now)),
      ]);
      assertSocialActive(removed);
      const records=members.docs.map(doc=>doc.data());
      const lists=await Promise.all(['friends','received','blocked'].map(kind=>participants(tx,actor,records,kind,{limit:listLimit},now)));
      const byName=(a,b)=>a.displayName.localeCompare(b.displayName)||a.id.localeCompare(b.id);
      const [friends,received,blocked]=lists.map(list=>list.items);
      return {
        view:{
          ready:confirmed(data(profile),data(prefs)),
          preference:preferenceView(data(prefs)),
          friends:friends.sort(byName),received,blocked:blocked.sort(byName),
          sent:paged(openReceipts(sent),byExpiry,null,listLimit).rows.map(receiptView),
          truncated:lists.some(list=>list.more),
        },
        interrupted:sent.docs.some(doc=>interrupted(doc.data(),now)),
      };
    },{readOnly:true});
  }

  // Only an opaque handle from an authorized view can select a relationship.
  // Handles are server-generated and globally unique; membership is checked on
  // the result and canonical state again in the write transaction, so stale or
  // foreign handles and concurrent removal cannot grant access.
  async function changeByHandle(actor,action,verifyOther){
    if(!action||typeof action!=='object'||Array.isArray(action)||Object.keys(action).length!==2||
      !['accept','decline','remove','block','unblock'].includes(action.type)||!validHandle(action.id))
      throw new HttpError(400,'bad_request','Invalid relationship action.');
    const {id,type}=action;
    assertSocialActive(await tombstone(actor).get());
    const [received,contact]=await Promise.all([
      pairs.where('lastReceived.id','==',id).limit(2).get(),
      pairs.where('contactId','==',id).limit(2).get(),
    ]);
    const matches=new Map([...received.docs,...contact.docs].filter(doc=>doc.data().members.includes(actor)).map(doc=>[doc.id,doc]));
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
      // Acceptance is visible to the sender as a Friend, so close their receipt.
      const answered=type==='accept'&&current.request?.receipt?receipt(current.request.from,current.request.receipt):null;
      const closes=answered&&(await tx.get(answered)).exists;
      const next=transition(current,actor,{type,requestId:id},now);
      if(next===current)return;
      tx.set(doc.ref,withPairMetadata(current,next));
      if(closes)tx.update(answered,{cancelled:true});
      return true;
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
  return {getPreference,putPreference,reserve,deliver,claimInterrupted,eraseExpiredSubmissions,send,sendWithLookup,listSent,cancel,change,listParticipants,overview,changeByHandle};
}
