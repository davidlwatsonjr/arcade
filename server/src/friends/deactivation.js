import {HttpError} from '../contracts.js';

export const friendTombstoneRef=(db,uid)=>db.collection('arcadeFriendTombstones').doc(uid);
export function assertSocialActive(snapshot){
  if(snapshot.exists)throw new HttpError(401,'unauthorized','A verified signed-in account is required.');
}

const validOwner=uid=>{
  if(typeof uid!=='string'||!uid||uid.length>128||uid.includes('/')||uid==='.'||uid==='..')
    throw new HttpError(400,'bad_request','Invalid deactivation owner.');
  return uid;
};
const requireTombstone=snapshot=>{
  if(!snapshot.exists)throw new HttpError(409,'deactivation_required','Deactivate the account before cleanup.');
};

// First step of an operator-run deletion (server/scripts/delete-social-data.mjs).
// It is never reachable over HTTP.
// Retain the UID tombstone even after all social records are purged.
export function createFriendDeactivation(db,{clock=Date.now}={}){
  async function begin(uid){
    const ref=friendTombstoneRef(db,validOwner(uid));
    await db.runTransaction(async tx=>{
      const existing=await tx.get(ref);
      if(!existing.exists)tx.create(ref,{deactivatedAt:clock()});
      tx.delete(db.collection('arcadeSocialProfiles').doc(uid));
      tx.delete(db.collection('arcadeFriendPreferences').doc(uid));
    });
  }
  // Bounded, retryable cleanup. Other owners' generic receipts, Matches,
  // saves and Auth records are intentionally outside this adapter.
  async function cleanup(uid,limit=20){
    const ref=friendTombstoneRef(db,validOwner(uid));
    if(!Number.isSafeInteger(limit)||limit<1||limit>20)
      throw new HttpError(400,'bad_request','Invalid cleanup batch.');
    requireTombstone(await ref.get());
    const sender=db.collection('arcadeFriendSenders').doc(uid),
      recipient=db.collection('arcadeFriendRecipients').doc(uid);
    const [invitations,pairs,receipts]=await Promise.all([
      db.collection('arcadeDirectInvitations').where('members','array-contains',uid).limit(limit).get(),
      db.collection('arcadeFriendPairs').where('members','array-contains',uid).limit(limit).get(),
      sender.collection('receipts').limit(limit).get(),
    ]);
    async function remove(doc,authorized){
      return db.runTransaction(async tx=>{
        const [current,tombstone]=await Promise.all([tx.get(doc.ref),tx.get(ref)]);
        requireTombstone(tombstone);
        if(!current.exists||!authorized(current.data()))return false;
        tx.delete(doc.ref);
        return true;
      });
    }
    let pairsRemoved=0,receiptsRemoved=0,invitationsRemoved=0;
    for(const doc of invitations.docs)if(await remove(doc,invitation=>invitation.members?.includes(uid)))invitationsRemoved++;
    for(const doc of pairs.docs)if(await remove(doc,pair=>Array.isArray(pair.members)&&pair.members.includes(uid)))pairsRemoved++;
    for(const doc of receipts.docs)if(await remove(doc,()=>true))receiptsRemoved++;
    const ledgersRemoved=await db.runTransaction(async tx=>{
      const [tombstone,...ledgers]=await Promise.all([ref,sender,recipient].map(doc=>tx.get(doc)));
      requireTombstone(tombstone);
      for(const ledger of ledgers)if(ledger.exists)tx.delete(ledger.ref);
      return ledgers.filter(ledger=>ledger.exists).length;
    });
    return {invitations:{examined:invitations.size,removed:invitationsRemoved},pairs:{examined:pairs.size,removed:pairsRemoved},
      receipts:{examined:receipts.size,removed:receiptsRemoved},ledgersRemoved};
  }
  return {begin,cleanup};
}
