import {useRef,useState} from 'react';
import type {User} from 'firebase/auth';
import type {Game} from '../lobby/organize';
import {Modal} from '../components/Modal';
import {CustomSelect} from '../components/CustomSelect';
import {GameGlyph} from '../components/GameGlyph';
import {multiplayerGames} from './games';
import {createMatch} from './client';
import {MatchDisplayName,useMatchDisplayName} from './MatchDisplayName';

export function CreateMatchDialog({games,user,online,initialGame,onCreated,onClose}:{games:Game[];user:User|null;online:boolean;initialGame:string;onCreated:(game:string)=>void;onClose:()=>void}){
  const options=games.filter(game=>multiplayerGames.has(game.slug)).sort((a,b)=>a.name.localeCompare(b.name));
  const [selected,setSelected]=useState(options.some(g=>g.slug===initialGame)?initialGame:options[0].slug);
  const [nickname,setNickname]=useState(()=>localStorage.getItem('arcade:match-name')??'');
  const preview=useMatchDisplayName(user,online,true);
  const name=user?preview?.name??'Player':nickname.trim();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const submitting=useRef(false);
  async function submit(){
    if(!online||submitting.current||!name||!multiplayerGames.has(selected))return;
    submitting.current=true;setBusy(true);setError('');
    try{
      const match=await createMatch(user,selected,name);
      onCreated(selected);
      // Only the non-secret match ID and one-time UI flag belong in the host URL.
      location.assign('/games/'+match.game+'/#match='+encodeURIComponent(match.id)+'&share=1');
    }catch(e){
      setError(e instanceof Error?e.message:'Could not create your match. Try again.');
      submitting.current=false;setBusy(false);
    }
  }
  return <Modal id="create-match-panel" title="Play a friend" closeLabel="Close play a friend" dismissDisabled={busy} onClose={()=>{if(!busy)onClose()}}>
    <form className="settings-dialog-body create-match-form" onSubmit={event=>{event.preventDefault();void submit()}}>
      <CustomSelect className="multiplayer-game-picker" label="Game" value={selected} onChange={setSelected} disabled={busy||!online}
        options={options.map(game=>({value:game.slug,label:game.name,icon:<span className={'nav-game-icon game-icon icon-'+games.indexOf(game)%8} aria-hidden="true"><GameGlyph game={game}/></span>}))}/>
      {user?<MatchDisplayName result={preview} online={online}/>:<label>Nickname<input maxLength={32} autoComplete="nickname" value={nickname} disabled={busy} onChange={event=>setNickname(event.target.value)}/></label>}
      <button type="submit" className="play create-match-submit" disabled={!online||busy||!name}>{busy?'Creating match…':'Create match'}</button>
      {!online?<p role="status">Offline — reconnect to create a match.</p>:error&&<p role="alert">{error}</p>}
    </form>
  </Modal>;
}
