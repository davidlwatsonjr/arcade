import { reject } from './matches.mjs';
const LONGEST_WAIT=3000;
// Resolves once the save has finished or failed, or after the longest wait.
function settled(save){
  return new Promise(resolve=>{
    const timer=setTimeout(resolve,LONGEST_WAIT), done=()=>{clearTimeout(timer);resolve();};
    save.then(done,done);
  });
}
export function createMatchStore(db){
  // A player's devices mark a turn read just as the next move arrives. Overlapping transactions on one
  // match block each other for seconds, so this server saves them in turn. Transactions still protect
  // the match from other server instances, and from a save that stops waiting for a stuck one.
  const waiting=new Map();
  function inTurn(id,save){
    const before=waiting.get(id), turn=before?settled(before).then(save):save();
    waiting.set(id,turn);
    const done=()=>{if(waiting.get(id)===turn)waiting.delete(id);};
    turn.then(done,done);
    return turn;
  }
  const matches=db.collection('arcadePilotMatches');
  const read=s=>{if(!s.exists)reject(404,'Match unavailable.');return s.data();};
  return {watch:(id,next,fail)=>matches.doc(id).onSnapshot(s=>s.exists?next(s.data()):fail(),fail),get:async id=>read(await matches.doc(id).get()),list:async uid=>(await matches.where('seats','array-contains',uid).get()).docs.map(d=>d.data()),
    rematch:(m,track=false)=>db.runTransaction(async tx=>{const ref=matches.doc(m.id),s=await tx.get(ref);if(s.exists)return track ? {match:s.data(), changed:false} : s.data();
      tx.create(ref,m);return track ? {match:m, changed:true} : m;}),
    create:m=>matches.doc(m.id).create(m),update:(id,change,track=false)=>inTurn(id,()=>db.runTransaction(async tx=>{
      const ref=matches.doc(id), before=read(await tx.get(ref)), revision=before.revision, readThrough=before.readThrough, invitationCipher=before.invitationCipher, tileDrafts=before.tileDrafts, m=change(before);
      const changed=m.revision!==revision;
      if(changed || m.readThrough!==readThrough || m.invitationCipher!==invitationCipher || m.tileDrafts!==tileDrafts)tx.set(ref,m);
      return track ? {match:m,changed} : m;
    }))};
}
