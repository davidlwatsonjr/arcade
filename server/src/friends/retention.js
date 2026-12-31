import {HttpError} from '../contracts.js';
import {cooldownLifetime,requestLifetime} from './relationship.js';

export const retryWindow=cooldownLifetime;
const timestamp=value=>Number.isSafeInteger(value)&&value>=0;
const plus=(time,duration)=>timestamp(time)&&Number.isSafeInteger(time+duration)?time+duration:null;

// Policy remains private and unscheduled; never infer eligibility from a stale
// index alone. Accepted contacts and either participant's explicit block survive.
export function pairPurgeAfter(pair){
  if(!Array.isArray(pair?.blockedBy)||pair.blockedBy.length!==0)return null;
  if(pair.status==='pending'&&pair.request)return plus(pair.request.expiresAt,cooldownLifetime+retryWindow);
  if(pair.status==='none'&&pair.request===null&&pair.cooldownUntil>0)return plus(pair.cooldownUntil,retryWindow);
  return null;
}
export const receiptPurgeAfter=receipt=>plus(receipt?.expiresAt,retryWindow);
export function ledgerExpired(ledger,now){
  return timestamp(now)&&Array.isArray(ledger?.attempts)&&ledger.attempts.length>0&&
    ledger.attempts.every(at=>timestamp(at)&&at<=now-requestLifetime);
}
const due=(when,now)=>when!==null&&when<=now;
const data=s=>s.exists?s.data():null;
const ownerId=owner=>{
  if(typeof owner!=='string'||!owner||owner.length>128||owner.includes('/')||owner==='.'||owner==='..')
    throw new HttpError(400,'bad_request','Invalid cleanup owner.');
  return owner;
};
const bound=limit=>{
  if(!Number.isSafeInteger(limit)||limit<1||limit>20)throw new HttpError(400,'bad_request','Invalid cleanup batch.');
  return limit;
};

// Owner-scoped maintenance, run in the background when that owner uses Friends.
// It is not a route, schedule, TTL policy or account-deletion endpoint.
export function createFriendRetention(db,{clock=Date.now}={}){
  const pairs=db.collection('arcadeFriendPairs'),senders=db.collection('arcadeFriendSenders'),recipients=db.collection('arcadeFriendRecipients');
  async function removeIfDue(ref,predicate){
    return db.runTransaction(async tx=>{
      const current=data(await tx.get(ref));
      if(!current||!predicate(current,clock()))return false;
      tx.delete(ref);
      return true;
    });
  }
  async function cleanupPairs(owner,limit=20){
    const now=clock(),count=bound(limit);
    const snapshot=await pairs.where('members','array-contains',ownerId(owner)).get();
    const candidates=snapshot.docs.filter(doc=>doc.data().purgeAfter>0&&doc.data().purgeAfter<=now)
      .sort((a,b)=>a.data().purgeAfter-b.data().purgeAfter).slice(0,count);
    let removed=0;
    for(const doc of candidates){
      const deleted=await db.runTransaction(async tx=>{
        const current=data(await tx.get(doc.ref));
        if(!current?.members.includes(owner))return false;
        const actual=pairPurgeAfter(current);
        if(due(actual,clock())){tx.delete(doc.ref);return true;}
        // Repair a stale hint so a preserved relationship cannot monopolize
        // every subsequent batch. Never alter the relationship itself.
        if(current.purgeAfter!==actual)tx.update(doc.ref,{purgeAfter:actual});
        return false;
      });
      if(deleted)removed++;
    }
    return {examined:candidates.length,removed};
  }
  async function cleanupReceipts(owner,limit=20){
    // Never use a global collection-group query that might touch another
    // subsystem's identically named collection.
    const snapshot=await senders.doc(ownerId(owner)).collection('receipts')
      .where('expiresAt','<=',clock()-retryWindow).orderBy('expiresAt').limit(bound(limit)).get();
    let removed=0;
    for(const doc of snapshot.docs)if(await removeIfDue(doc.ref,(record,now)=>due(receiptPurgeAfter(record),now)))removed++;
    return {examined:snapshot.size,removed};
  }
  async function cleanupLedgers(owner){
    const uid=ownerId(owner),refs=[senders.doc(uid),recipients.doc(uid)];
    return db.runTransaction(async tx=>{
      const snapshots=await Promise.all(refs.map(ref=>tx.get(ref))),now=clock();
      let removed=0;
      for(const snapshot of snapshots)if(ledgerExpired(data(snapshot),now)){tx.delete(snapshot.ref);removed++;}
      // Receipt subcollections intentionally remain; they have their own grace.
      return {examined:refs.length,removed};
    });
  }
  return {cleanupPairs,cleanupReceipts,cleanupLedgers};
}
