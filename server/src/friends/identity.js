import {HttpError,parseRevision} from '../contracts.js';

const validUid=uid=>typeof uid==='string'&&uid.length>0&&uid.length<=128;
function exactAddress(value){
  if(typeof value!=='string'||/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value))return null;
  const address=value.trim();
  return address.length<=254&&/^[^\s@]+@[^\s@]+$/u.test(address)?address:null;
}
function sameAddress(a,b){
  const first=exactAddress(a),second=exactAddress(b);
  return first!==null&&second!==null&&first.toLowerCase()===second.toLowerCase();
}
const eligible=user=>validUid(user?.uid)&&user.emailVerified===true&&user.disabled!==true&&exactAddress(user.email)!==null;
const unauthorized=()=>new HttpError(401,'unauthorized','A verified signed-in account is required.');

// Private boundary only. No route may expose candidate UID, availability,
// lookup errors or timing. Auth lookups must precede no public response until
// the sender-rate and uniform submission controls have been validated.
export function createFriendIdentity(auth){
  return {
    async actorForToken(token){
      try{
        const claims=await auth.verifyIdToken(token,true);
        if(!validUid(claims?.uid)||claims.email_verified!==true||!claims.firebase?.sign_in_provider||
           claims.firebase.sign_in_provider==='anonymous'||!exactAddress(claims.email))throw unauthorized();
        // The token may predate an email or verification change.
        const current=await auth.getUser(claims.uid);
        if(!eligible(current)||current.uid!==claims.uid||!sameAddress(current.email,claims.email))throw unauthorized();
        return claims.uid;
      }catch{throw unauthorized();}
    },
    async isVerifiedAccount(uid){
      try{
        const current=await auth.getUser(uid);
        return eligible(current)&&current.uid===uid;
      }catch{return false;}
    },
    async candidateForEmail(input){
      const email=exactAddress(input);
      if(!email)return null;
      try{
        const current=await auth.getUserByEmail(email);
        // Do not accept aliases, stale addresses, disabled or unverified accounts.
        return eligible(current)&&sameAddress(current.email,email)?current.uid:null;
      }catch(error){
        if(['auth/user-not-found','auth/invalid-email'].includes(error?.code))return null;
        // Never propagate vendor messages that might include email addresses.
        throw new HttpError(503,'social_unavailable','Friend request service unavailable.');
      }
    },
  };
}

export function validateDiscoveryPreference(body){
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==2||
     typeof body.discoverable!=='boolean'||!Object.hasOwn(body,'discoverable')||!Object.hasOwn(body,'baseRevision'))
    throw new HttpError(400,'bad_request','Expected discoverable and baseRevision.');
  return {discoverable:body.discoverable,baseRevision:parseRevision(body.baseRevision)};
}
