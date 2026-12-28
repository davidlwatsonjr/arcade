import type {User} from 'firebase/auth';
import {Modal} from '../components/Modal';
import type {Match} from './client';
import type {MatchDirectory} from './useMatchDirectory';
import {MatchList} from './MatchList';
import {MatchNotifications} from './MatchNotifications';
import './pilot.css';

export function MatchHistory({user,directory,online,checking,onShare,onClose,onOpen}:{
 user:User|null;directory:MatchDirectory;online:boolean;checking:boolean;
 onShare:(match:Match,trigger:HTMLElement)=>void;onClose:()=>void;onOpen:(match:Match)=>void;
}){
 const {matches,error,remove}=directory;
 return <Modal id="match-history-panel" title="My matches" closeLabel="Close matches" footerLabel="Close" onClose={onClose}>
   <div className="settings-dialog-body">
     {checking?<p role="status">Checking sign-in status…</p>:!online?<p role="status">Offline — reconnect to manage matches.</p>:error?<p role="status">Couldn’t load matches. Retrying…</p>:!matches?<p role="status">Loading matches…</p>:matches.length===0?<p>No multiplayer matches yet.</p>:null}
     {!checking&&matches&&<>
       <MatchNotifications matches={matches} online={online} onOpen={onOpen}/>
       <MatchList matches={matches} user={user} onRemoved={remove} online={online} onShare={onShare} onNavigate={onOpen}/>
     </>}
   </div>
 </Modal>;
}
