import {useEffect,useState} from 'react';
import type {User} from 'firebase/auth';
import {Modal} from '../components/Modal';
import {MatchRequestError,recoverMatchInvitation,matchReinvitation,titles,type Match} from './client';

export function isPendingInvitation(match:Match):boolean {
  return match.outcome===null&&(match.replacementPending?Boolean(match.canReinvite):match.seat===1&&match.names.length===1);
}

function invitationLink(match:Match,token:string):string {
  return token?location.origin+'/games/'+match.game+'/#match='+encodeURIComponent(match.id)+'&invite='+encodeURIComponent(token)+(match.replacementPending?'&rejoin=1':''):'';
}
export function ShareIcon(){
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V3m-5 5 5-5 5 5M5 12v8h14v-8"/></svg>;
}

export function ShareInvitationButton({match,online,onShare}:{match:Match;online:boolean;onShare:(match:Match,trigger:HTMLElement)=>void}){
  if(!isPendingInvitation(match))return null;
  const label='Share '+titles[match.game]+' invitation';
  return <button type="button" className="invitation-share-icon" aria-label={label} title={online?label:'Offline — reconnect to share invitations'} disabled={!online}
    onClick={event=>onShare(match,event.currentTarget)}><ShareIcon/></button>;
}

export function InvitationActions({match,user,online,busy=false,inline=false}:{match:Match;user:User|null;online:boolean;busy?:boolean;inline?:boolean}){
  const [feedback,setFeedback]=useState('');
  const [copied,setCopied]=useState(false);
  const [attempt,setAttempt]=useState({count:0,replace:false});
  const [recovery,setRecovery]=useState<{id:string;account:string;token?:string;error?:string;legacy?:boolean}>();
  const replacement=Boolean(match.replacementPending);
  const expires=match.replacementPending?.expires??(match.created? match.created+172800000:undefined);
  const [expired,setExpired]=useState(()=>Boolean(expires&&Date.now()>=expires));
  const account=user?.uid??'guest';
  const remote=Boolean(user||replacement);
  useEffect(()=>{
    if(!expires){setExpired(false);return;}
    const remaining=expires-Date.now();
    setExpired(remaining<=0);
    if(remaining<=0)return;
    const timer=setTimeout(()=>setExpired(true),remaining+1);
    return()=>clearTimeout(timer);
  },[expires]);
  useEffect(()=>{
    if(!remote||!online||expired)return;
    const controller=new AbortController();
    setRecovery(undefined);
    setCopied(false);setFeedback('');
    const request=replacement?matchReinvitation(user,match,'recover',controller.signal).then(result=>result.invite):recoverMatchInvitation(user!,match.id,attempt.replace,controller.signal);
    void request.then(token=>{
      if(!controller.signal.aborted)setRecovery({id:match.id,account,token});
    }).catch(error=>{
      if(!controller.signal.aborted)setRecovery({id:match.id,account,error:error instanceof Error?error.message:'Invitation link unavailable.',legacy:!replacement&&error instanceof MatchRequestError&&error.status===409});
    });
    return()=>controller.abort();
  },[user,match.id,replacement,expires,remote,account,online,expired,attempt]);
  const current=recovery?.id===match.id&&recovery.account===account?recovery:undefined;
  const token=expired?'':remote?(current?.token??''):(localStorage.getItem('arcade:invite:'+match.id)??'');
  const link=invitationLink(match,token);
  const loading=Boolean(remote&&online&&!expired&&!current);
  const disabled=!online||busy||expired||loading;
  const retry=()=>setAttempt(old=>({count:old.count+1,replace:false}));
  const replace=()=>{
    if(window.confirm('Replace this invitation link? The previous link will stop working.'))setAttempt(old=>({count:old.count+1,replace:true}));
  };
  async function copy(){
    try{await navigator.clipboard.writeText(link);setCopied(true);setFeedback('Link copied.');}
    catch{setFeedback('Select the link to copy it manually.');}
  }
  async function share(){
    try{await navigator.share({title:titles[match.game],url:link});}
    catch(error){if(!(error instanceof Error&&error.name==='AbortError'))setFeedback('Use Copy invite link instead.');}
  }
  return <div className={'invitation-actions'+(inline?' invitation-inline':'')} aria-busy={loading||undefined}>
    {inline&&<div className="invitation-waiting"><span aria-hidden="true"/>{replacement?'Waiting for re-invited guest':'Waiting for opponent'}</div>}
    {(link||loading)?<><label>Invite link<input readOnly value={link} placeholder={loading?'Retrieving invitation…':undefined} disabled={loading} onFocus={event=>event.target.select()} /></label>
      <div className="invitation-buttons">
        <button type="button" className="play" disabled={disabled} title={!online?'Offline — reconnect to share invitations':undefined} onClick={()=>void copy()}>{copied?'Copied':'Copy invite link'}</button>
        {typeof navigator.share==='function'&&<button type="button" className="access-settings" disabled={disabled} onClick={()=>void share()}><ShareIcon/>Share link</button>}
      </div>
      <p className="invitation-note">{replacement?'Private, single-use link · expires 48 hours after issue':'Private link · expires 48 hours after creation'}</p>
    </>:expired?<p className="invitation-note">{replacement?'This re-invitation expired. Open the match menu to create a new link.':'This invitation expired after 48 hours.'}</p>:remote?
      <div className="invitation-recovery">
        <p role="status" className="invitation-note">{!online?'Reconnect to retrieve your invitation.':current?.error??'Retrieving invitation…'}</p>
        {current?.error&&online&&<div className="invitation-buttons">
          <button type="button" className="play" disabled={disabled} onClick={retry}>Try again</button>
          {current.legacy&&<button type="button" disabled={disabled} onClick={replace}>Replace link</button>}
        </div>}
      </div>:<p className="invitation-note">The link is available in the browser that created the match.</p>}
    {!online?<p role="status" className="invitation-feedback">Offline — reconnect to share.</p>:<p role="status" className="invitation-feedback">{feedback}</p>}
  </div>;
}

export function InvitationDialog({match,user,online,onClose}:{match:Match|undefined;user:User|null;online:boolean;onClose:()=>void}){
  return <Modal id="share-invitation-panel" title={match?.replacementPending?'Re-invite guest':'Invite a friend'} closeLabel="Close invitation" onClose={onClose}>
    <div className="settings-dialog-body">
      {match&&isPendingInvitation(match)?<><strong>{titles[match.game]}</strong><InvitationActions key={match.id+':'+(user?.uid??'guest')+':'+(match.replacementPending?match.revision:'original')} match={match} user={user} online={online}/></>
        :<p role="status">This invitation is no longer pending.</p>}
    </div>
  </Modal>;
}
