import {createFriendIdentity} from './identity.js';

// The eventual HTTP adapter receives a token and action data, never a caller-
// supplied UID. Private actor-scoped operations only; no HTTP route or send
// submission until the complete privacy and timing contract is verified.
export function createFriendSelfService(auth,store){
  const identity=createFriendIdentity(auth);
  return {
    async getPreference(token){return store.getPreference(await identity.actorForToken(token));},
    async putPreference(token,body){return store.putPreference(await identity.actorForToken(token),body);},
    async listSent(token,page){return store.listSent(await identity.actorForToken(token),page);},
    async cancelSent(token,receiptId){await store.cancel(await identity.actorForToken(token),receiptId);},
    async listParticipants(token,kind,page){return store.listParticipants(await identity.actorForToken(token),kind,page);},
    async changeRelationship(token,action){await store.changeByHandle(await identity.actorForToken(token),action,identity.isVerifiedAccount);},
  };
}
