import {createFriendIdentity} from './identity.js';

// The eventual HTTP adapter receives a token and action data, never a caller-
// supplied UID. Keep only self-scoped operations here until request submission
// and recipient-side authorization are independently privacy-reviewed.
export function createFriendSelfService(auth,store){
  const identity=createFriendIdentity(auth);
  return {
    async getPreference(token){return store.getPreference(await identity.actorForToken(token));},
    async putPreference(token,body){return store.putPreference(await identity.actorForToken(token),body);},
    async listSent(token,page){return store.listSent(await identity.actorForToken(token),page);},
    async cancelSent(token,receiptId){await store.cancel(await identity.actorForToken(token),receiptId);},
  };
}
