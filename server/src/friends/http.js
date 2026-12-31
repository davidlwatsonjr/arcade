import {HttpError} from '../contracts.js';
import {createFriendIdentity,exactAddress} from './identity.js';

// Longer than a normal lookup and delivery, short enough to feel immediate.
export const submissionDelay=1500;
// How long an invitation response may wait for its alert, as for Match moves.
// Cloud Run can pause work that outlives the response.
const alertWait=1500;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const only=(body,...keys)=>{
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==keys.length||!keys.every(key=>Object.hasOwn(body,key)))
    throw new HttpError(400,'bad_request','Expected '+keys.join(' and ')+'.');
  return body;
};

// Authenticated Friends API. Every call re-verifies the account and acts only
// for that account; bodies never carry a UID.
export function createFriendsApi({auth,store,invitations,retention,crypto,resolveName,push,delay=submissionDelay,log=entry=>console.log(JSON.stringify(entry))}){
  const identity=createFriendIdentity(auth);
  // Aggregate counts only (#33): never an account, address or handle.
  const count=action=>log({event:'friends',action});
  const running=new Set();
  function background(name,work){
    const task=Promise.resolve().then(work).catch(error=>console.warn('Friends '+name+' failed',error?.code??'internal_error')).finally(()=>running.delete(task));
    running.add(task);
    return task;
  }
  const within=(task,ms)=>{
    let timer;
    return Promise.race([task,new Promise(resolve=>{timer=setTimeout(resolve,ms);})]).finally(()=>clearTimeout(timer));
  };
  const alert=uid=>push?.social('account-'+uid);

  async function deliver(actor,id,claim,address){
    const recipient=await store.deliver(actor,id,claim,()=>identity.candidateForEmail(address));
    if(recipient)await alert(recipient);
  }
  async function submit(actor,body){
    const {id,email}=only(body,'id','email'),address=exactAddress(email);
    if(!address)throw new HttpError(400,'invalid_email','Enter a complete email address.');
    const reservation=await store.reserve(actor,id,crypto.seal(actor,id,address));
    // Everything so far depends on the sender alone. The response follows after
    // a fixed delay whether delivery succeeds, fails, or is still running, so
    // neither its content nor its timing says anything about the address.
    if(reservation.fresh){
      count('request_sent');
      background('delivery',()=>deliver(actor,id,reservation.claim,address));
    }
    await sleep(delay);
    return reservation.receipt;
  }
  async function cancelRequest(actor,id){
    // Cancelling a delivered request does more work than cancelling one that
    // went nowhere. Answer on a coarse boundary to hide the difference.
    const started=performance.now();
    try{await store.cancel(actor,id);}
    finally{await sleep(delay-(performance.now()-started)%delay);}
  }
  // Expired records are removed while their owner uses Friends, about once a
  // day per server instance, so no scheduled job or TTL policy is needed.
  const swept=new Map();
  function sweep(actor){
    if(Date.now()-(swept.get(actor)??0)<86400000)return;
    if(swept.size>=10000)swept.clear();
    swept.set(actor,Date.now());
    background('cleanup',()=>Promise.all([retention.cleanupPairs(actor),retention.cleanupReceipts(actor),retention.cleanupLedgers(actor),invitations.cleanup(actor)]));
  }
  async function overview(actor){
    const [{view,interrupted},direct]=await Promise.all([store.overview(actor),invitations.list(actor)]);
    if(interrupted)background('recovery',async()=>{
      for(const {id,claim,submission} of await store.claimInterrupted(actor))await deliver(actor,id,claim,crypto.open(actor,id,submission));
    });
    sweep(actor);
    return {...view,invitations:direct};
  }
  async function answerInvitation(actor,id,body){
    const {type}=only(body,'type');
    if(type==='accept'){
      const {match,...result}=await invitations.accept(actor,id,resolveName);
      if(match){
        count('invitation_accepted');
        await within(background('notification',()=>push?.notify(match,'account-'+actor)),alertWait);
      }
      return result;
    }
    if(!['decline','cancel'].includes(type))throw new HttpError(400,'bad_request','Invalid invitation action.');
    await invitations.close(actor,id,type);
    return {ok:true};
  }

  async function handle({method,path,token,body}){
    const route=method+' '+path.slice('/v1/friends'.length);
    const actor=await identity.actorForToken(token);
    if(route==='GET ')return overview(actor);
    if(route==='PUT /preference')return store.putPreference(actor,await body());
    if(route==='POST /requests')return submit(actor,await body());
    if(route==='POST /actions'){
      const action=only(await body(),'type','id');
      if(await store.changeByHandle(actor,action,identity.isVerifiedAccount)&&action.type==='accept')count('request_accepted');
      return {ok:true};
    }
    if(route==='POST /invitations'){
      const result=await invitations.send(actor,only(await body(),'id','friend','game'));
      if(result.created){
        count('invitation_sent');
        await within(background('notification',()=>alert(result.recipient)),alertWait);
      }
      return {ok:true};
    }
    const cancelled=/^POST \/requests\/([a-f0-9-]{36})\/cancel$/.exec(route);
    if(cancelled){await cancelRequest(actor,cancelled[1]);return {ok:true};}
    const answered=/^POST \/invitations\/([a-f0-9-]{36})$/.exec(route);
    if(answered)return answerInvitation(actor,answered[1],await body());
    throw new HttpError(404,'not_found','Endpoint not found');
  }
  // For orderly shutdown and tests: resolves when no delivery is in flight.
  // `maintain` keeps the one-day limit on interrupted addresses.
  return {handle,maintain:()=>background('address erasure',()=>store.eraseExpiredSubmissions()),idle:async()=>{while(running.size)await Promise.all(running);}};
}
