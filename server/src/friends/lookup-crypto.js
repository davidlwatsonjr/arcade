import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto';

// Holds an entered address only until its delivery settles (at most one day).
// The key is derived from the invitation secret in a separate domain, and each
// ciphertext is bound to its sender and request.
export function lookupCrypto(keyHex){
  const secret=typeof keyHex==='string'?keyHex.trim():'';
  if(!/^[a-f0-9]{64}$/i.test(secret))throw new Error('ARCADE_INVITE_KEY must contain 32 random bytes encoded as hex.');
  const key=Buffer.from(hkdfSync('sha256',Buffer.from(secret,'hex'),'','arcade-friend-lookup-v1',32));
  const aad=(actor,requestId)=>Buffer.from(JSON.stringify([actor,requestId]));
  return {
    seal(actor,requestId,address){
      const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
      cipher.setAAD(aad(actor,requestId));
      const body=Buffer.concat([cipher.update(address,'utf8'),cipher.final()]);
      return ['v1',...[iv,cipher.getAuthTag(),body].map(part=>part.toString('base64url'))].join(':');
    },
    open(actor,requestId,sealed){
      const [version,iv,tag,body]=sealed.split(':');
      if(version!=='v1')throw new Error('Unsupported lookup encryption version.');
      const decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(iv,'base64url'),{authTagLength:16});
      decipher.setAAD(aad(actor,requestId));decipher.setAuthTag(Buffer.from(tag,'base64url'));
      return Buffer.concat([decipher.update(Buffer.from(body,'base64url')),decipher.final()]).toString('utf8');
    },
  };
}
