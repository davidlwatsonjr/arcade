import {normalizeDisplayName} from '../social-profile.js';
import { randomBytes } from 'node:crypto';
import {recoverInvitation,renewInvitation,reinviteGuest,openReinvitation} from './invitations.mjs';
import { deal } from './registry-match.mjs';
import { change, digest, listMatches, newMatch, recordMatchEvent, reject, rematchId, view } from './matches.mjs';

// How long a move response may wait for its push to be handed over.
const deliveryWait = 1500;

// Resolves true once the player has read this revision, or false after ms.
function readWithin(store, match, uid, ms) {
  return new Promise(resolve => {
    let stop, done = false;
    const finish = read => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      stop?.();
      resolve(read);
    };
    const timer = setTimeout(finish, ms, false);
    stop = store.watch(match.id, current => {
      if ((current.readThrough?.[uid] ?? -1) >= match.revision) finish(true);
    }, () => finish(false));
    if (done) stop();
  });
}

export function matchHandler(store, origin, verifyAccount, push, invitationCrypto, resolveAccountName=async()=>'Player') {
  async function nameFor(uid,guestName){
    return uid.startsWith('account-') ? normalizeDisplayName(await resolveAccountName(uid.slice(8)))??'Player' : guestName;
  }
  return async(req,res)=>{
    function send(status,value){res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(value));}
    try {
      if(req.headers.origin && req.headers.origin!==origin) reject(403,'Origin unavailable.');
      res.setHeader('Access-Control-Allow-Origin',origin);
      res.setHeader('Access-Control-Allow-Headers','Authorization,Content-Type,If-None-Match');
      res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
      if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
      const auth=req.headers.authorization??'';
      let uid;
      if(/^Guest [a-f0-9]{64}$/.test(auth)) uid='guest-'+digest(auth.slice(6));
      else if(auth.startsWith('Bearer ') && verifyAccount) uid='account-'+await verifyAccount(auth.slice(7));
      else reject(401,'Player identity unavailable.');
      const path=new URL(req.url,'http://localhost').pathname.replace(/^\/v1\/pilot/, '');
      const pushRoute = Boolean(push && path === '/push');
      async function sendMatch(result, notify) {
        const match = push ? result.match : result;
        if (push && result.changed && notify && match.events?.at(-1)?.revision === match.revision) {
          let deadline, expire, late = false;
          const expired = new Promise(resolve => { expire = resolve; });
          const allow = ms => { clearTimeout(deadline); deadline = setTimeout(() => { late = true; expire(); }, ms); };
          allow(deliveryWait);
          try {
            await Promise.race([
              push.notify(match, uid, store.watch && (async (reader, ms) => {
                // Once the response is sent, deliver at once instead of waiting.
                if (late) return false;
                // Waiting for a read has its own limit; delivery keeps its full allowance.
                allow(ms + deliveryWait);
                const read = await readWithin(store, match, reader, ms);
                allow(deliveryWait);
                return read;
              })),
              expired,
            ]);
          } catch (error) {
            console.warn('Arcade push delivery failed', error.code);
          } finally {
            clearTimeout(deadline);
          }
        }
        send(200, view(match, uid));
      }
      if(path==='/matches' && req.method==='GET') return send(200,listMatches(await store.list(uid),uid));
      const route=/^\/matches\/([a-f0-9-]{36})$/.exec(path);
      const invitationRoute=/^\/matches\/([a-f0-9-]{36})\/invitation$/.exec(path);
      const replacementRoute=/^\/matches\/([a-f0-9-]{36})\/reinvitation$/.exec(path);
      if(route && req.method==='GET'){
        const id=route[1], current=view(await store.get(id),uid);
        const since=req.headers['if-none-match'];
        if(since!==String(current.revision) || !store.watch) return send(200,current);
        // They may have left while the match loaded, before anything here could notice.
        if(res.destroyed)return;
        void push?.watching(uid,id);
        // A bounded wait closes on change, disconnect, or timeout. Revalidate seat on every response.
        let stop=()=>{}, timer;
        const cleanup=()=>{clearTimeout(timer);stop();};
        res.once('close',cleanup);
        function respond(m){if(res.destroyed||res.writableEnded)return;try{send(200,view(m,uid));}catch(e){send(e.status??503,{error:e.status?e.message:'Refresh unavailable.'});}}
        timer=setTimeout(async()=>{cleanup();try{respond(await store.get(id));}catch(e){if(!res.destroyed&&!res.writableEnded)send(e.status??503,{error:e.status?e.message:'Refresh unavailable.'});}},20000);
        stop=store.watch(id,m=>{
          if(res.destroyed || res.writableEnded || m.revision===current.revision)return;
          cleanup();respond(m);
        },()=>{cleanup();if(!res.destroyed && !res.writableEnded)send(503,{error:'Refresh unavailable.'});});
        return;
      }
      if(req.method!=='POST'||(!route && !invitationRoute && !replacementRoute && path!=='/matches' && !pushRoute)) reject(404,'Unavailable.');
      let body='';
      for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>4096)reject(413,'Request too large.');}
      let a;try{a=JSON.parse(body)}catch{reject(400,'Invalid request.');}
      if(!a || typeof a!=='object')reject(400,'Invalid request.');
      if(pushRoute){await push.configure(uid,a);return send(200,{ok:true});}
      if(replacementRoute){
        if(!invitationCrypto)reject(503,'Guest seat re-invitation is temporarily unavailable.');
        const match=await store.update(replacementRoute[1],m=>reinviteGuest(m,uid,a,invitationCrypto));
        return send(200,{invite:openReinvitation(match,invitationCrypto),match:view(match,uid)});
      }
      if(invitationRoute){
        if(a.renew===true){
          const invite=randomBytes(24).toString('hex');
          const match=await store.update(invitationRoute[1],m=>renewInvitation(m,uid,a,invite,invitationCrypto));
          return send(200,{invite,match:view(match,uid)});
        }
        if(!uid.startsWith('account-'))reject(404,'Invitation unavailable.');
        if(!invitationCrypto)reject(503,'Invitation recovery is temporarily unavailable.');
        const match=await store.update(invitationRoute[1],m=>recoverInvitation(m,uid,a,invitationCrypto));
        return send(200,{invite:invitationCrypto.open(match)});
      }
      if(!route){
        const invite=randomBytes(24).toString('hex');
        const m=newMatch(a.game,uid,await nameFor(uid,a.name),invite);
        if(uid.startsWith('account-')){
          if(!invitationCrypto)reject(503,'Invitation creation is temporarily unavailable.');
          m.invitationCipher=invitationCrypto.seal(m,invite);
        }
        await store.create(m);return send(201,{...view(m,uid),invite});
      }
      if(a.type==='rematch'){
        const old=await store.get(route[1]);view(old,uid);
        if(old.outcome===null || old.seats.length!==2 || !old.seats.every(Boolean))reject(409,'Finish the match first.');
        const existingId=rematchId(old.id);
        const existing=await Promise.resolve().then(()=>store.get(existingId)).catch(error=>{if(error.status!==404)throw error;});
        if(existing)return send(200,view(existing,uid));
        const names=await Promise.all(old.seats.map((seat,index)=>nameFor(seat,old.names[index])));
        const next=newMatch(old.game,uid,names[old.seats.indexOf(uid)],'');
        // One rematch for each completed match, including simultaneous requests.
        next.id=rematchId(old.id);
        next.seats=[...old.seats].reverse();next.names=names.reverse();next.invite=null;
        deal(next, next.revision);
        recordMatchEvent(next, uid, 'rematch');
        return await sendMatch(await store.rematch(next, Boolean(push)), true);
      }
      if(a.type==='join' && uid.startsWith('account-'))a={...a,name:await nameFor(uid)};
      await sendMatch(await store.update(route[1],m=>change(m,uid,a),Boolean(push)), a.type!=='markRead');
    } catch(e){send(e.status??500,{error:e.status?e.message:'Match service unavailable.'});}
  };
}
