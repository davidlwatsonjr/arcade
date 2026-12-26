import {createCipheriv,createDecipheriv,randomBytes,timingSafeEqual} from 'node:crypto';
import {canReinvite,digest,invitationExpired,matchHost,recordMatchEvent,reject} from './matches.mjs';

// Versioned authenticated encryption; bind ciphertext to the specific match and creator.
export function invitationCrypto(keyHex) {
  // Secret Manager values may end with a shell-generated newline. Only trim
  // surrounding whitespace; reject any malformed or incorrectly sized key.
  const normalized=typeof keyHex==='string'?keyHex.trim():'';
  if(!/^[a-f0-9]{64}$/i.test(normalized))throw new Error('ARCADE_INVITE_KEY must contain 32 random bytes encoded as hex.');
  const key=Buffer.from(normalized,'hex');
  const aad=match=>Buffer.from(JSON.stringify([match.id,match.seats[0]]));
  return {
    seal(match,token){
      const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
      cipher.setAAD(aad(match));
      const data=Buffer.concat([cipher.update(token,'utf8'),cipher.final()]);
      return ['v1',iv.toString('base64url'),cipher.getAuthTag().toString('base64url'),data.toString('base64url')].join(':');
    },
    open(match){
      const [version,iv,tag,data]=match.invitationCipher.split(':');
      if(version!=='v1')throw new Error('Unsupported invitation encryption version.');
      const decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(iv,'base64url'));
      decipher.setAAD(aad(match));decipher.setAuthTag(Buffer.from(tag,'base64url'));
      const token=Buffer.concat([decipher.update(Buffer.from(data,'base64url')),decipher.final()]).toString('utf8');
      if(!matchesToken(match,token))throw new Error('Invitation integrity check failed.');
      return token;
    },
  };
}
function matchesToken(match,token) {
  return typeof token==='string'&&/^[a-f0-9]{48}$/.test(token)&&/^[a-f0-9]{64}$/.test(match.invite??'')&&
    timingSafeEqual(Buffer.from(digest(token),'hex'),Buffer.from(match.invite,'hex'));
}

// Run against the authoritative document inside its transaction. No revisions or
// gameplay changes are needed for saving the original token.
export function recoverInvitation(match,uid,request,crypto) {
  if(!uid.startsWith('account-')||match.seats[0]!==uid)reject(404,'Invitation unavailable.');
  if(match.seats.length!==1||match.outcome!==null||!match.invite)reject(404,'This invitation is no longer pending.');
  if(invitationExpired(match))reject(410,'This invitation expired after 48 hours.');
  if(match.invitationCipher)return match;
  if(matchesToken(match,request.original)){
    match.invitationCipher=crypto.seal(match,request.original);
  }else if(request.replace===true){
    // Only legacy hash-only matches can be replaced, and only after confirmation.
    // Keep the original expiry and match identity. The previous URL stops working.
    const token=randomBytes(24).toString('hex');
    match.invite=digest(token);match.invitationCipher=crypto.seal(match,token);
  }else reject(409,'The original link is not available here. Open the browser that created it, or replace the invitation link.');
  return match;
}

// Issue a fresh credential only for the original host of an expired, unclaimed
// invitation. Preserve creation time and match identity; never restore an old token.
export function renewInvitation(match,uid,request,token,crypto) {
  if(match.seats.length!==1||match.seats[0]!==uid||match.outcome!==null||!match.invite)reject(404,'Invitation unavailable.');
  if(request.revision!==match.revision||!invitationExpired(match))reject(409,'Invitation changed. Review the latest match.');
  if(uid.startsWith('account-')&&!crypto)reject(503,'Invitation creation is temporarily unavailable.');
  match.invite=digest(token);
  if(uid.startsWith('account-'))match.invitationCipher=crypto.seal(match,token);
  else delete match.invitationCipher;
  match.invitationExpires=Date.now()+48*60*60*1000;
  match.updated=Date.now();match.revision++;
  return match;
}

// Separate authenticated-encryption domain from ordinary invitations. Bind
// to the host, match and exact reserved seat; the digest authorizes the claim.
const replacementEnvelope = match => ({
  id:match.id+':guest-seat:'+match.replacement.seat,
  seats:[matchHost(match)],invite:match.replacement.invite,
  invitationCipher:match.replacement.cipher,
});
export function openReinvitation(match,crypto) {
  return crypto.open(replacementEnvelope(match));
}
export function reinviteGuest(match,uid,request,crypto) {
  if(!canReinvite(match,uid))reject(404,'Guest seat re-invitation unavailable.');
  if(request.type==='recover'){
    if(!match.replacement)reject(404,'No re-invitation is pending.');
    if(Date.now()>=match.replacement.expires)reject(410,'This re-invitation expired. Create a new link.');
    return match;
  }
  if(request.type!=='issue'||request.confirm!==true)reject(400,'Confirm that the guest seat will be reassigned.');
  if(request.revision!==match.revision)reject(409,'Match changed. Review the latest board.');
  const seat=2-match.seats.indexOf(uid), previous=match.replacement?.previous??match.seats[seat-1];
  const token=randomBytes(24).toString('hex');
  match.host=uid;
  match.replacement={seat,previous,invite:digest(token),expires:Date.now()+48*60*60*1000};
  match.replacement.cipher=crypto.seal(replacementEnvelope(match),token);
  // Keep arrays and all gameplay state intact; null explicitly reserves the seat.
  match.seats[seat-1]=null;
  match.revision++;match.updated=Date.now();
  recordMatchEvent(match,uid,'seat-invited');
  return match;
}
