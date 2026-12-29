import {HttpError,parseRevision} from './contracts.js';
import {friendTombstoneRef,assertSocialActive} from './friends/deactivation.js';

export function normalizeDisplayName(value) {
  // Reject controls and bidi formatting before trimming; preserve script joiners.
  if(typeof value!=='string'||/[\p{Cc}\p{Cs}]/u.test(value)||/\p{Cf}/u.test(value.replace(/[\u200c\u200d]/gu,''))||value.includes('@'))return null;
  const name=value.normalize('NFC').trim().replace(/\s+/gu,' ');
  return name && [...name].length<=32 ? name : null;
}

export function suggestedDisplayName(identity) {
  const google=identity.firebase?.sign_in_provider==='google.com'||identity.firebase?.identities?.['google.com']?.length;
  return (google && identity.email_verified===true && normalizeDisplayName(identity.name)) || 'Player';
}

export function validateDisplayNameRequest(body) {
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==2||!Object.hasOwn(body,'displayName')||!Object.hasOwn(body,'baseRevision'))
    throw new HttpError(400,'bad_request','Expected displayName and baseRevision');
  const displayName=normalizeDisplayName(body.displayName);
  if(!displayName)throw new HttpError(400,'invalid_display_name','Use 1–32 characters, without email addresses or control characters.');
  return {displayName,baseRevision:parseRevision(body.baseRevision)};
}

// This collection is independent of the legacy bulk profile-preferences document.
// All reads and writes require an already verified UID; no discovery/list endpoint.
export function createSocialProfileStore(db) {
  const ref=uid=>db.collection('arcadeSocialProfiles').doc(uid);
  const view=doc=>({displayName:doc.displayName,revision:doc.revision});
  return {
    async get(uid){
      const snap=await ref(uid).get();
      return snap.exists?view(snap.data()):null;
    },
    async put(uid,{displayName,baseRevision}){
      const doc=ref(uid);
      return db.runTransaction(async tx=>{
        const [snap,tombstone]=await Promise.all([tx.get(doc),tx.get(friendTombstoneRef(db,uid))]);
        assertSocialActive(tombstone);
        const revision=snap.exists?snap.data().revision:0;
        if(revision!==baseRevision)throw new HttpError(409,'revision_conflict','Display name changed on another device. Refresh and try again.');
        const value={displayName,revision:revision+1};
        tx.set(doc,value,{merge:true});
        return value;
      });
    },
  };
}

// Use the same trusted Google/neutral fallback for new Match snapshots.
export function createMatchNameResolver(store,auth) {
  return async uid=>{
    const profile=await store.get(uid);
    if(profile)return normalizeDisplayName(profile.displayName)??'Player';
    try{
      const user=await auth.getUser(uid);
      return suggestedDisplayName({name:user.displayName,email_verified:user.emailVerified,firebase:{identities:{'google.com':user.providerData.filter(p=>p.providerId==='google.com')}}});
    }catch(error){
      if(error.code==='auth/user-not-found')return 'Player';
      throw error;
    }
  };
}
