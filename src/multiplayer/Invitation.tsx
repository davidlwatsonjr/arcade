import {useState} from 'react';
import {Modal} from '../components/Modal';
import {titles,type Match} from './client';

export function isPendingInvitation(match:Match):boolean {
  return match.seat===1&&match.names.length===1&&match.outcome===null;
}

export function invitationLink(match:Match):string {
  if(!isPendingInvitation(match))return '';
  const token=localStorage.getItem('arcade:invite:'+match.id);
  if(!token)return '';
  return location.origin+'/games/'+match.game+'/#match='+encodeURIComponent(match.id)+'&invite='+encodeURIComponent(token);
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

export function InvitationActions({match,online,busy=false,inline=false}:{match:Match;online:boolean;busy?:boolean;inline?:boolean}){
  const link=invitationLink(match);
  const [feedback,setFeedback]=useState('');
  const [copied,setCopied]=useState(false);
  const disabled=!online||busy;
  async function copy(){
    try{await navigator.clipboard.writeText(link);setCopied(true);setFeedback('Link copied.');}
    catch{setFeedback('Select the link to copy it manually.');}
  }
  async function share(){
    try{await navigator.share({title:titles[match.game],url:link});}
    catch(error){if(!(error instanceof Error&&error.name==='AbortError'))setFeedback('Use Copy invite link instead.');}
  }
  return <div className={'invitation-actions'+(inline?' invitation-inline':'')}>
    {inline&&<div className="invitation-waiting"><span aria-hidden="true"/>Waiting for opponent</div>}
    {link?<><label>Invite link<input readOnly value={link} onFocus={event=>event.target.select()} /></label>
      <div className="invitation-buttons">
        <button type="button" className="play" disabled={disabled} title={!online?'Offline — reconnect to share invitations':undefined} onClick={()=>void copy()}>{copied?'Copied':'Copy invite link'}</button>
        {typeof navigator.share==='function'&&<button type="button" className="access-settings" disabled={disabled} onClick={()=>void share()}><ShareIcon/>Share link</button>}
      </div>
      <p className="invitation-note">Private link · expires 48 hours after creation</p>
    </>:<p className="invitation-note">The link is available in the browser that created the match.</p>}
    {!online?<p role="status" className="invitation-feedback">Offline — reconnect to share.</p>:<p role="status" className="invitation-feedback">{feedback}</p>}
  </div>;
}

export function InvitationDialog({match,online,onClose}:{match:Match|undefined;online:boolean;onClose:()=>void}){
  return <Modal id="share-invitation-panel" title="Invite a friend" closeLabel="Close invitation" onClose={onClose}>
    <div className="settings-dialog-body">
      {match&&isPendingInvitation(match)?<><strong>{titles[match.game]}</strong><InvitationActions key={match.id} match={match} online={online}/></>
        :<p role="status">This invitation is no longer pending.</p>}
    </div>
  </Modal>;
}
