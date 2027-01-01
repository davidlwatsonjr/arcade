import {useEffect,useRef,useState} from 'react';
import type {User} from 'firebase/auth';
import {useConfirm} from '../components/confirm';
import {Modal} from '../components/Modal';
import {invitationExpiry,isInvitationExpired} from './matchPresentation';
import {MatchRequestError,recoverMatchInvitation,matchReinvitation,renewMatchInvitation,removeInvitation,type Match} from './client';
import {titles} from './games';

export function isPendingInvitation(match:Match):boolean {
  return match.outcome===null&&(Boolean(match.replacementPending)||match.seat===1&&match.names.length===1);
}

function invitationLink(match:Match,token:string):string {
  return token?location.origin+'/games/'+match.game+'/#match='+encodeURIComponent(match.id)+'&invite='+encodeURIComponent(token)+(match.replacementPending?'&rejoin=1':''):'';
}
export function ShareIcon(){
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V3m-5 5 5-5 5 5M5 12v8h14v-8"/></svg>;
}

export function ShareInvitationButton({match,online,onShare}:{match:Match;online:boolean;onShare:(match:Match,trigger:HTMLElement)=>void}){
  if(!isPendingInvitation(match))return null;
  const expired=isInvitationExpired(match);
  const label=(expired?'Manage ':'Share ')+titles[match.game]+' invitation';
  return <button type="button" className="invitation-share-icon" aria-label={label} title={online?label:'Offline — reconnect to manage invitations'} disabled={!online}
    onClick={event=>onShare(match,event.currentTarget)}>{expired?<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 7v5h-5M4 17v-5h5M5.4 8a7.5 7.5 0 0 1 12.8-2L20 8M4 16l1.8 2A7.5 7.5 0 0 0 18.6 16"/></svg>:<ShareIcon/>}</button>;
}

type InvitationUpdates={onRenewed:(match:Match)=>void;onRemoved:(id:string)=>void};
export function InvitationActions({match,user,online,busy=false,inline=false,onRenewed,onRemoved}:{match:Match;user:User|null;online:boolean;busy?:boolean;inline?:boolean}&InvitationUpdates){
  const [feedback,setFeedback]=useState('');
  const [copied,setCopied]=useState(false);
  const [mutation,setMutation]=useState<'renew'|'remove'>();
  const mounted=useRef(true);
  const focusAfterRenew=useRef(false);
  const copyButton=useRef<HTMLButtonElement>(null);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const [attempt,setAttempt]=useState({count:0,replace:false});
  const [recovery,setRecovery]=useState<{id:string;account:string;token?:string;error?:string;legacy?:boolean;expired?:boolean;expires?:number}>();
  const replacement=Boolean(match.replacementPending);
  const canRenew=!replacement||Boolean(match.canReinvite);
  const expires=invitationExpiry(match);
  const [,refreshExpiry]=useState(0);
  const current=recovery?.id===match.id&&recovery.account===(user?.uid??'guest')&&recovery.expires===expires?recovery:undefined;
  const expired=isInvitationExpired(match)||Boolean(current?.expired);
  const account=user?.uid??'guest';
  const remote=Boolean(user||replacement);
  useEffect(()=>{
    if(!expires)return;
    const remaining=expires-Date.now();
    if(remaining<=0)return;
    const timer=setTimeout(()=>refreshExpiry(tick=>tick+1),remaining+1);
    return()=>clearTimeout(timer);
  },[expires]);
  useEffect(()=>{
    if(!remote||!online||expired)return;
    const controller=new AbortController();
    setRecovery(undefined);
    setCopied(false);setFeedback('');
    const request=replacement?matchReinvitation(user,match,'recover',controller.signal).then(result=>result.invite):recoverMatchInvitation(user!,match.id,attempt.replace,controller.signal);
    void request.then(token=>{
      if(!controller.signal.aborted)setRecovery({id:match.id,account,expires,token});
    }).catch(error=>{
      if(!controller.signal.aborted)setRecovery({id:match.id,account,expires,expired:error instanceof MatchRequestError&&error.status===410,error:error instanceof Error?error.message:'Invitation link unavailable.',legacy:!replacement&&error instanceof MatchRequestError&&error.status===409});
    });
    return()=>controller.abort();
  },[user,match.id,replacement,expires,remote,account,online,expired,attempt]);
  const token=expired?'':remote?(current?.token??''):(localStorage.getItem('arcade:invite:'+match.id)??'');
  const link=invitationLink(match,token);
  const loading=Boolean(remote&&online&&!expired&&!current);
  useEffect(()=>{
    if(link&&focusAfterRenew.current){focusAfterRenew.current=false;copyButton.current?.focus({preventScroll:true});}
  },[link]);
  const unavailable=!online||busy||Boolean(mutation);
  const disabled=unavailable||expired||loading;
  const ask=useConfirm();
  const latest=useRef({unavailable,account,id:match.id});
  latest.current={unavailable,account,id:match.id};
  const confirmed=async(message:string,action:string)=>await ask(message,action)&&!latest.current.unavailable&&latest.current.account===account&&latest.current.id===match.id;
  const retry=()=>setAttempt(old=>({count:old.count+1,replace:false}));
  const replace=async()=>{
    if(await confirmed('Replace this invitation link? The previous link will stop working.','Replace link'))setAttempt(old=>({count:old.count+1,replace:true}));
  };
  async function manage(type:'renew'|'remove'){
    if(unavailable||(type==='renew'&&!canRenew))return;
    if(type==='remove'&&!await confirmed('Remove this invitation? '+(replacement?'The waiting match will end.':'It will disappear from your matches.'),'Remove invitation'))return;
    setMutation(type);setFeedback('');
    try{
      if(type==='renew'){
        const next=await renewMatchInvitation(user,match);
        if(mounted.current){focusAfterRenew.current=true;setRecovery(undefined);setCopied(false);onRenewed(next);}
      }else{
        await removeInvitation(user,match);if(mounted.current)onRemoved(match.id);
      }
    }catch(error){setFeedback(error instanceof Error?error.message:'Could not update the invitation. Try again.');}
    finally{setMutation(undefined);}
  }
  async function copy(){
    try{await navigator.clipboard.writeText(link);setCopied(true);setFeedback('Link copied.');}
    catch{setFeedback('Select the link to copy it manually.');}
  }
  async function share(){
    try{await navigator.share({title:titles[match.game],url:link});}
    catch(error){if(!(error instanceof Error&&error.name==='AbortError'))setFeedback('Use Copy invite link instead.');}
  }
  return <div className={'invitation-actions'+(inline?' invitation-inline':'')} aria-busy={loading||Boolean(mutation)||undefined}>
    {inline&&<div className="invitation-waiting" role="status"><span aria-hidden="true"/>{expired?'Invitation expired':replacement?'Waiting for re-invited guest':'Waiting for opponent'}</div>}
    {(link||loading)?<><label>Invite link<input readOnly value={link} placeholder={loading?'Retrieving invitation…':undefined} disabled={loading} onFocus={event=>event.target.select()} /></label>
      <div className="invitation-buttons">
        <button ref={copyButton} type="button" className="play" disabled={disabled} title={!online?'Offline — reconnect to share invitations':undefined} onClick={()=>void copy()}>{copied?'Copied':'Copy invite link'}</button>
        {typeof navigator.share==='function'&&<button type="button" className="access-settings" disabled={disabled} onClick={()=>void share()}><ShareIcon/>Share link</button>}
      </div>
      <p className="invitation-note">{replacement||match.invitationExpires?'Private, single-use link · expires 48 hours after issue':'Private link · expires 48 hours after creation'}</p>
    </>:expired?<div className="invitation-recovery">
      {!inline&&<strong role="status">Invitation expired</strong>}
      <p className="invitation-note">This link is no longer valid. {canRenew?'Create a new link or remove the invitation.':'This match is no longer eligible for re-invitation; you can remove it.'}{replacement&&canRenew?' A new link keeps your current game intact.':''}</p>
      <div className="invitation-buttons">
        {canRenew&&<button type="button" className="play" disabled={unavailable} title={!online?'Offline — reconnect to create an invitation':undefined} onClick={()=>void manage('renew')}>{mutation==='renew'?'Creating…':'Create new invitation'}</button>}
        <button type="button" className="access-settings" disabled={unavailable} title={!online?'Offline — reconnect to remove the invitation':undefined} onClick={()=>void manage('remove')}>{mutation==='remove'?'Removing…':'Remove invitation'}</button>
      </div>
    </div>:remote?
      <div className="invitation-recovery">
        <p role="status" className="invitation-note">{!online?'Reconnect to retrieve your invitation.':current?.error??'Retrieving invitation…'}</p>
        {current?.error&&online&&<div className="invitation-buttons">
          <button type="button" className="play" disabled={disabled} onClick={retry}>Try again</button>
          {current.legacy&&<button type="button" disabled={disabled} onClick={replace}>Replace link</button>}
        </div>}
      </div>:<p className="invitation-note">The link is available in the browser that created the match.</p>}
    {!online?<p role="status" className="invitation-feedback">Offline — reconnect to manage the invitation.</p>:<p role="status" className="invitation-feedback">{feedback}</p>}
  </div>;
}

export function InvitationDialog({match,user,online,onClose,onRenewed,onRemoved}:{match:Match|undefined;user:User|null;online:boolean;onClose:()=>void}&InvitationUpdates){
  return <Modal id="share-invitation-panel" title={match?.replacementPending?'Re-invite guest':'Invite a friend'} closeLabel="Close invitation" footerLabel="Close" onClose={onClose}>
    <div className="settings-dialog-body">
      {match&&isPendingInvitation(match)?<><strong>{titles[match.game]}</strong><InvitationActions key={match.id+':'+(user?.uid??'guest')+':'+(match.replacementPending?'replacement':'original')} match={match} user={user} online={online} onRenewed={onRenewed} onRemoved={onRemoved}/></>
        :<p role="status">This invitation is no longer pending.</p>}
    </div>
  </Modal>;
}
