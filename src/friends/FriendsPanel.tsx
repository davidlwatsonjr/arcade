import {useEffect,useRef,useState,type FormEvent,type ReactNode} from 'react';
import type {User} from 'firebase/auth';
import type {Game} from '../lobby/organize';
import {Modal} from '../components/Modal';
import {NavigationIcon} from '../components/ArcadeNavigation';
import {useConfirm} from '../components/confirm';
import {requestName,type DisplayName} from '../cloud/displayName';
import {MatchGameIcon} from '../multiplayer/MatchGameIcon';
import {titles} from '../multiplayer/games';
import type {Friends} from './useFriends';
import {FriendsError,type Overview,type Person} from './client';
import '../multiplayer/pilot.css';
import './friends.css';

const day=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'});
const moment=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
/** A line can end only after a comma, so a time never splits from its AM or PM. */
const date=(format:Intl.DateTimeFormat,time:number)=>format.format(time).replace(/([^,])\s/g,'$1\u00a0');
const offlineReason='Offline — reconnect to use Friends';

function DiscoveryChoice({name,value,onChange,disabled}:{name:string;value:boolean|null;onChange:(value:boolean)=>void;disabled:boolean}){
  return <fieldset className="friend-discovery" disabled={disabled}>
    <legend>Who can send you friend requests?</legend>
    <label><input type="radio" name={name} checked={value===true} onChange={()=>onChange(true)}/>
      <span><strong>People who know my email address</strong><small>They must type the exact sign-in address. Arcade never confirms that it’s yours.</small></span></label>
    <label><input type="radio" name={name} checked={value===false} onChange={()=>onChange(false)}/>
      <span><strong>No one</strong><small>You can still send requests to others.</small></span></label>
  </fieldset>;
}

// First use: nothing social happens until the player saves a name and a choice.
function Setup({user,friends,online}:{user:User;friends:Friends;online:boolean}){
  const [name,setName]=useState<DisplayName|null>(null);
  const [saved,setSaved]=useState<DisplayName|null>(null);
  const [discoverable,setDiscoverable]=useState<boolean|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    if(!online)return;
    const controller=new AbortController();
    // Anything already typed survives a reload and is saved against the new revision.
    void requestName(user,controller.signal).then(profile=>{
      setSaved(profile);setName(previous=>previous?{...previous,revision:profile.revision}:profile);
    })
      .catch(()=>{if(!controller.signal.aborted)setError('Couldn’t load your display name. Try again.');});
    return ()=>controller.abort();
  },[user,online,attempt]);
  async function save(event:FormEvent){
    event.preventDefault();
    if(!name||discoverable===null||busy||!online)return;
    setBusy(true);setError('');
    try{
      if(!saved?.revision||saved.displayName!==name.displayName){
        const next=await requestName(user,new AbortController().signal,name);
        setName(next);setSaved(next);
      }
      await friends.act('/preference',{discoverable,baseRevision:friends.view?.preference.revision??0},'PUT');
    }catch(reason){
      const code=reason instanceof Error?reason.message:'';
      if(code==='conflict')setAttempt(attempt+1);
      setError(reason instanceof FriendsError?reason.message
        :code==='conflict'?'Your display name changed on another device. Save again to use the one shown here.'
        :code==='invalid'?'Use 1–32 characters, without email addresses or control characters.':'Couldn’t save. Try again.');
    }finally{setBusy(false);}
  }
  return <form className="friend-setup" onSubmit={save}>
    <p>Friends lets you invite people you know straight to a match. Choose what they see first.</p>
    <label className="friend-field">Display name
      <input autoComplete="nickname" value={name?.displayName??''} disabled={!name||busy||!online} onChange={event=>name&&setName({...name,displayName:event.target.value})}/>
      <small>Shown to friends, people you send requests to, and opponents.</small></label>
    <DiscoveryChoice name="friend-setup-discovery" value={discoverable} onChange={setDiscoverable} disabled={busy||!online}/>
    <p className="friend-note">You can change both later. <a href="/privacy/#friends">How Friends handles your data</a></p>
    <button type="submit" className="play" disabled={!online||busy||!name?.displayName.trim()||discoverable===null}>{busy?'Saving…':'Save and continue'}</button>
    {!name&&error&&<button type="button" onClick={()=>{setError('');setAttempt(attempt+1);}}>Retry</button>}
    <p role="alert" className="friend-error">{error}</p>
  </form>;
}

function Section({title,count,children}:{title:string;count?:number;children:ReactNode}){
  return <section aria-label={title}><h3 className="match-section-title">{title}{count?<span className="nav-count" aria-hidden="true">{count}</span>:null}</h3>{children}</section>;
}
// Every list: icon, title and detail, then the answer, with Remove and Block grouped at the far edge.
function Row({icon,title,detail,children,guard}:{icon:ReactNode;title:string;detail?:string;children:ReactNode;guard?:ReactNode}){
  return <li>{icon}<span className="match-list-text"><strong>{title}</strong>{detail&&<span className="match-list-detail">{detail}</span>}</span>
    <span className="friend-actions">{children}{guard&&<span className="friend-guard">{guard}</span>}</span></li>;
}
const personIcon=<span className="nav-icon" aria-hidden="true"><NavigationIcon name="profile"/></span>;

export function FriendsPanel({games,user,friends,checking,online,onClose,onSignIn,onPlay,onMatch}:{
  games:readonly Game[];user:User|null;friends:Friends;checking:boolean;online:boolean;
  onClose:()=>void;onSignIn:()=>void;onPlay:(friend:string)=>void;onMatch:(game:string,id:string)=>void;
}){
  const {view,error}=friends;
  return <Modal id="friends-panel" title="Friends" closeLabel="Close friends" footerLabel="Close" onClose={onClose}>
    <div className="settings-dialog-body friends-body" tabIndex={0} role="group" aria-label="Friends content">
      {checking?<p role="status">Checking sign-in status…</p>:!user?<div className="friend-setup">
        <p>Sign in to add friends and invite them straight to a match. You can still play anyone with an invite link, no account needed.</p>
        <button type="button" className="play" disabled={!online} title={online?undefined:offlineReason} onClick={onSignIn}>Sign in</button>
      </div>:<>
        {!online?<p role="status">Offline — reconnect to use Friends.</p>:error?<p role="status">{error} <button type="button" className="friend-retry" onClick={()=>void friends.refresh()}>Retry</button></p>
          :!view&&<p role="status">Loading friends…</p>}
        {view&&(view.ready?<Lists games={games} view={view} friends={friends} online={online} onPlay={onPlay} onMatch={onMatch}/>
          :<Setup user={user} friends={friends} online={online}/>)}
      </>}
    </div>
  </Modal>;
}

function Lists({games,view,friends,online,onPlay,onMatch}:{
  games:readonly Game[];view:Overview;friends:Friends;online:boolean;onPlay:(friend:string)=>void;onMatch:(game:string,id:string)=>void;
}){
  const ask=useConfirm();
  const [busy,setBusy]=useState('');
  const [message,setMessage]=useState('');
  const [email,setEmail]=useState('');
  const status=useRef<HTMLParagraphElement>(null);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  // Sending the same address again after a lost reply repeats the same request.
  const attempt=useRef<{email:string;id:string}>(undefined);
  const disabled=!online||Boolean(busy);
  const reason=online?undefined:offlineReason;

  // The row usually disappears, so its result and the focus move to one place.
  async function run(key:string,done:string,work:()=>Promise<unknown>){
    if(disabled)return;
    setBusy(key);setMessage('');
    let text=done;
    try{await work();}
    catch(error){text=error instanceof Error?error.message:'Couldn’t reach Friends. Try again.';}
    if(!mounted.current)return;
    setBusy('');setMessage(text);
    status.current?.focus();
  }
  // The server never says that a request was already withdrawn, so check the
  // reloaded list before claiming that someone is a friend.
  const act=(type:string,person:Person,done:string)=>run(person.id,done,async()=>{
    await friends.act('/actions',{type,id:person.id});
    if(type==='accept'&&!friends.newest()?.friends.some(item=>item.id===person.id))throw new FriendsError('friend_unavailable',404);
  });
  async function remove(person:Person){
    if(await ask('Remove '+person.displayName+' from Friends? Invitations between you are cancelled. Current matches continue, and they aren’t told.','Remove'))
      await act('remove',person,person.displayName+' was removed.');
  }
  async function block(person:Person){
    if(await ask('Block '+person.displayName+'? They can’t send you requests or match invitations, and aren’t told. Current matches continue.','Block'))
      await act('block',person,person.displayName+' is blocked.');
  }
  function add(event:FormEvent){
    event.preventDefault();
    const address=email.trim();
    if(!address)return;
    if(attempt.current?.email!==address)attempt.current={email:address,id:crypto.randomUUID()};
    const {id}=attempt.current;
    void run('add','Request sent. If '+address+' accepts requests, it’s waiting for them in Friends.',async()=>{
      await friends.act('/requests',{id,email:address});
      friends.remember(id,address);
      attempt.current=undefined;
      if(mounted.current)setEmail('');
    });
  }
  const received=view.invitations.filter(item=>item.direction==='received'),invited=view.invitations.filter(item=>item.direction==='sent');
  const waiting=invited.length+view.sent.length;
  const button=(label:string,name:string,onClick:()=>void,className?:string)=>
    <button type="button" className={className} aria-label={label+' '+name} disabled={disabled} title={reason} onClick={onClick}>{label}</button>;
  return <div className="friend-lists" aria-busy={Boolean(busy)}>
    <p role="status" className="friend-status" ref={status} tabIndex={-1}>{busy==='add'?'Sending request…':busy?'Working…':message}</p>
    {received.length>0&&<Section title="Direct match invitations" count={received.length}><ul className="match-list-rows friend-rows">{received.map(item=>{
      const game=titles[item.game];
      return <Row key={item.id} icon={<MatchGameIcon games={games} slug={item.game}/>} title={game??'New game'} detail={item.displayName+' · until '+date(moment,item.expiresAt)}>
        {game?button('Accept',game+' invitation from '+item.displayName,()=>void run(item.id,'Opening match…',async()=>{
          const match=await friends.act<{matchId:string;game:string}>('/invitations/'+item.id,{type:'accept'});
          if(mounted.current)onMatch(match.game,match.matchId);
        }),'play'):<span className="friend-note">Update Arcade to play</span>}
        {button('Decline',(game??'match')+' invitation from '+item.displayName,()=>void run(item.id,'Invitation declined.',()=>friends.act('/invitations/'+item.id,{type:'decline'})))}
      </Row>;
    })}</ul></Section>}
    {view.received.length>0&&<Section title="Friend requests" count={view.received.length}><ul className="match-list-rows friend-rows">{view.received.map(person=>
      <Row key={person.id} icon={personIcon} title={person.displayName} detail="Wants to be friends" guard={button('Block',person.displayName,()=>void block(person))}>
        {button('Accept',person.displayName,()=>void act('accept',person,person.displayName+' is now a friend.'),'play')}
        {button('Decline',person.displayName,()=>void act('decline',person,'Request declined.'))}
      </Row>)}</ul></Section>}
    <Section title="Your friends" count={view.friends.length}>{view.friends.length?<ul className="match-list-rows friend-rows">{view.friends.map(person=>
      <Row key={person.id} icon={personIcon} title={person.displayName}
        guard={<>{button('Remove',person.displayName,()=>void remove(person))}{button('Block',person.displayName,()=>void block(person))}</>}>
        {button('Play',person.displayName,()=>onPlay(person.id),'play')}
      </Row>)}</ul>:<p className="friend-note">No friends yet. Send a request to someone you know.</p>}</Section>
    <Section title="Add a friend"><form className="friend-add" onSubmit={add}>
      <label className="friend-field">Their Arcade sign-in email
        <input type="email" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={254} required aria-describedby="friend-add-note" value={email} disabled={disabled} onChange={event=>setEmail(event.target.value)}/></label>
      <p className="friend-note" id="friend-add-note">They see your display name, not your email. We can’t tell you whether an address uses Arcade.</p>
      <button type="submit" className="play" disabled={disabled||!email.trim()} title={reason}>{busy==='add'?'Sending…':'Send request'}</button>
    </form></Section>
    {waiting>0&&<Section title="Waiting for an answer" count={waiting}><ul className="match-list-rows friend-rows">
      {invited.map(item=><Row key={item.id} icon={<MatchGameIcon games={games} slug={item.game}/>} title={titles[item.game]??'Match'} detail={'Invited '+item.displayName+' · until '+date(moment,item.expiresAt)}>
        {button('Cancel',(titles[item.game]??'match')+' invitation to '+item.displayName,()=>void run(item.id,'Invitation cancelled.',()=>friends.act('/invitations/'+item.id,{type:'cancel'})))}</Row>)}
      {view.sent.map(item=>{
        const to=friends.sentTo[item.id];
        return <Row key={item.id} icon={personIcon} title={to??'Friend request'} detail={'Sent '+date(day,item.createdAt)+' · until '+date(day,item.expiresAt)}>
          {button('Cancel',to?'request to '+to:'request sent '+moment.format(item.createdAt),()=>void run(item.id,'Request cancelled.',()=>friends.act('/requests/'+item.id+'/cancel')))}</Row>;
      })}</ul></Section>}
    <Section title="Friends privacy">
      <DiscoveryChoice name="friend-discovery" value={view.preference.discoverable} disabled={disabled} onChange={discoverable=>void run('preference','Friends settings saved.',()=>friends.act('/preference',{discoverable,baseRevision:view.preference.revision},'PUT'))}/>
      {view.blocked.length>0&&<><h4>Blocked</h4><ul className="match-list-rows friend-rows">{view.blocked.map(person=>
        <Row key={person.id} icon={personIcon} title={person.displayName}>{button('Unblock',person.displayName,()=>void act('unblock',person,person.displayName+' is unblocked. You aren’t friends again unless one of you sends a request.'))}</Row>)}</ul></>}
      <p className="friend-note">Change your display name in Profile. <a href="/privacy/#friends">How Friends handles your data</a></p>
    </Section>
    {view.truncated&&<p className="friend-note">Only the first entries are shown. Remove or answer some to see the rest.</p>}
  </div>;
}
