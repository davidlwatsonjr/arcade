import type {User} from 'firebase/auth';
import type {Game} from '../lobby/organize';
import {Modal} from '../components/Modal';
import type {Match} from './client';
import type {MatchDirectory} from './useMatchDirectory';
import {MatchList} from './MatchList';
import {MatchNotifications} from './MatchNotifications';
import './pilot.css';

export function MatchHistory({games,user,directory,online,checking,profilePending,onShare,onClose,onOpen,onCreate}:{
 games:readonly Game[];user:User|null;directory:MatchDirectory;online:boolean;checking:boolean;profilePending:boolean;
 onShare:(match:Match,trigger:HTMLElement)=>void;onClose:()=>void;onOpen:(match:Match)=>void;onCreate:()=>void;
}){
 const {matches,error,remove,markRead}=directory;
 return <Modal id="match-history-panel" title="My matches" closeLabel="Close matches" footerLabel="Close" onClose={onClose}
   footerAction={<button type="button" disabled={!online||checking||profilePending} title={!online?'Offline — reconnect to create a match':checking||profilePending?'Checking account settings…':undefined} onClick={onCreate}>New match</button>}>
   <div className="settings-dialog-body">
     {checking?<p role="status">Checking sign-in status…</p>:!online?<p role="status">Offline — reconnect to manage matches.</p>:error?<p role="status">Couldn’t load matches. Retrying…</p>:!matches?<p role="status">Loading matches…</p>:matches.length===0?<p>No multiplayer matches yet.</p>:null}
     {!checking&&matches&&<>
       <MatchNotifications games={games} matches={matches} onRead={markRead} online={online} onOpen={onOpen}/>
       <MatchList games={games} matches={matches} user={user} onRemoved={remove} online={online} onShare={onShare} onNavigate={onOpen}/>
     </>}
   </div>
 </Modal>;
}
