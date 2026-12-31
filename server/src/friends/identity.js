import {HttpError,parseRevision} from '../contracts.js';

const validUid=uid=>typeof uid==='string'&&uid.length>0&&uid.length<=128;
export function exactAddress(value){
  if(typeof value!=='string'||/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value))return null;
  const address=value.trim();
  return address.length<=254&&/^[^\s@]+@[^\s@]+$/u.test(address)?address:null;
}
function sameAddress(a,b){
  const first=exactAddress(a),second=exactAddress(b);
  return first!==null&&second!==null&&first.toLowerCase()===second.toLowerCase();
}
const eligible=user=>validUid(user?.uid)&&user.emailVerified===true&&user.disabled!==true&&exactAddress(user.email)!==null;
// Admin failures are not evidence of a bad token; let the client retry later.
export const verificationOutages=new Set(['auth/insufficient-permission','auth/internal-error','app/network-error','app/invalid-credential','app/network-timeout']);
const unauthorized=()=>new HttpError(401,'unauthorized','A verified signed-in account is required.');

// No route may expose a candidate UID, availability, lookup error or lookup
// timing. friends/http.js answers submissions without waiting for the lookup.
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
      }catch(error){
        if(verificationOutages.has(error?.code)){
          console.error('Friend verification failed',error.code);
          throw new HttpError(503,'verification_unavailable','Account verification unavailable.');
        }
        throw unauthorized();
      }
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
