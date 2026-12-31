import {useEffect,useRef,useState} from 'react';
import type {User} from 'firebase/auth';
import type {Game} from '../lobby/organize';
import {Modal} from '../components/Modal';
import {CustomSelect} from '../components/CustomSelect';
import {GameGlyph} from '../components/GameGlyph';
import {multiplayerGames} from './games';
import {createMatch,type Match} from './client';
import type {Friends} from '../friends/useFriends';
import {NavigationIcon} from '../components/ArcadeNavigation';
import {MatchDisplayName,useMatchDisplayName} from './MatchDisplayName';

/** Opens with no friend picked, so nobody is invited by accident. */
export const chooseFriend='choose';

export function CreateMatchDialog({games,user,online,initialGame,friends,initialFriend='',onInvited,onCreated,onClose}:{games:Game[];user:User|null;online:boolean;initialGame:string;friends:Friends;initialFriend?:string;onInvited:(game:string)=>void;onCreated:(match:Match)=>void;onClose:()=>void}){
  const options=games.filter(game=>multiplayerGames.has(game.slug)).sort((a,b)=>a.name.localeCompare(b.name));
  const [selected,setSelected]=useState(options.some(g=>g.slug===initialGame)?initialGame:options[0].slug);
  const [nickname,setNickname]=useState(()=>localStorage.getItem('arcade:match-name')??'');
  const preview=useMatchDisplayName(user,online,true);
  const name=user?preview?.name??'Player':nickname.trim();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const submitting=useRef(false);
  const people=user?friends.view?.friends??[]:[];
  const [friend,setFriend]=useState(initialFriend);
  // Someone removed meanwhile falls back to the link.
  const invited=people.find(person=>person.id===friend);
  const choosing=friend===chooseFriend&&people.length>0;
  const [sentTo,setSentTo]=useState('');
  // Pressing Send again after a lost reply repeats the same invitation.
  const attempt=useRef<{key:string;id:string}>(undefined);
  const done=useRef<HTMLButtonElement>(null);
  useEffect(()=>{if(sentTo)done.current?.focus();},[sentTo]);
  async function submit(){
    if(!online||submitting.current||!name||choosing||!multiplayerGames.has(selected))return;
    submitting.current=true;setBusy(true);setError('');
    try{
      if(invited){
        const key=invited.id+' '+selected;
        if(attempt.current?.key!==key)attempt.current={key,id:crypto.randomUUID()};
        await friends.act('/invitations',{id:attempt.current.id,friend:invited.id,game:selected});
        attempt.current=undefined;
        onInvited(selected);setSentTo(invited.displayName);setBusy(false);submitting.current=false;
        return;
      }
      const match=await createMatch(user,selected,name);
      onCreated(match);
    }catch(e){
      setError(e instanceof Error?e.message:'Could not create your match. Try again.');
      submitting.current=false;setBusy(false);
    }
  }
  return <Modal id="create-match-panel" title="Play a friend" closeLabel="Close play a friend" dismissDisabled={busy} onClose={()=>{if(!busy)onClose()}}>
    {sentTo?<div className="settings-dialog-body create-match-form">
      <p role="status">Direct match invitation sent to <strong>{sentTo}</strong>. The match appears in My matches when they accept. They have 48 hours.</p>
      <button ref={done} type="button" className="play create-match-submit" onClick={onClose}>Done</button>
    </div>:<form className="settings-dialog-body create-match-form" onSubmit={event=>{event.preventDefault();void submit()}}>
      {people.length>0&&<CustomSelect className="friend-picker" label="Play with" value={invited?.id??(choosing?chooseFriend:'')} onChange={setFriend} disabled={busy||!online}
        options={[...(initialFriend===chooseFriend?[{value:chooseFriend,label:'Choose a friend',icon:<span className="nav-icon" aria-hidden="true"><NavigationIcon name="friends"/></span>}]:[]),{value:'',label:'Anyone with a link',icon:<span className="nav-icon" aria-hidden="true"><NavigationIcon name="link"/></span>},
          ...people.map(person=>({value:person.id,label:person.displayName,icon:<span className="nav-icon" aria-hidden="true"><NavigationIcon name="profile"/></span>}))]}/>}
      <CustomSelect className="multiplayer-game-picker" label="Game" value={selected} onChange={setSelected} disabled={busy||!online}
        options={options.map(game=>({value:game.slug,label:game.name,icon:<span className={'nav-game-icon game-icon icon-'+games.indexOf(game)%8} aria-hidden="true"><GameGlyph game={game}/></span>}))}/>
      {user?<MatchDisplayName result={preview} online={online}/>:<label>Nickname<input maxLength={32} autoComplete="nickname" value={nickname} disabled={busy} onChange={event=>setNickname(event.target.value)}/></label>}
      <button type="submit" className="play create-match-submit" disabled={!online||busy||!name||choosing}>{invited||choosing?busy?'Sending invitation…':'Send invitation':busy?'Creating match…':'Create match'}</button>
      {!online?<p role="status">Offline — reconnect to create a match.</p>:error&&<p role="alert">{error}</p>}
    </form>}
  </Modal>;
}
