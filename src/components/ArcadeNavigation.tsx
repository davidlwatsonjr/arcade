import {Modal} from './Modal';
import type {LiveStatus} from '../cloud/live';
import './navigation.css';

export type Panel='help'|'settings'|'account'|'navigation'|'statistics';
export function SyncIndicator({online,state,onClick}:{online:boolean;state:LiveStatus;onClick:()=>void}){
 const status=!online?'Saved locally':{checking:'Checking progress…',saving:'Saving…',current:'Synced',conflict:'Choose which save to keep',retrying:'Saved locally · retrying'}[state];
 const kind=!online?'offline':state;
 return <button className="live-save" type="button" data-state={state} data-sync={kind} aria-label={status} title={status} onClick={onClick}>
   <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
     {kind==='offline'?<path d="M3 3l18 18M20 16a4 4 0 0 0-2-7 6 6 0 0 0-10-3M15 18H6a4 4 0 0 1-2-7"/>:
     kind==='conflict'||kind==='retrying'?<><path d="M12 3L2 21h20L12 3zM12 9v5"/><path d="M12 17h.01"/></>:
     <path d="M20 7v5h-5M4 17v-5h5M5.5 8A7.5 7.5 0 0 1 20 12M4 12a7.5 7.5 0 0 0 14.5 4"/>}
   </svg><span className="sync-label" role="status">{status}</span>
 </button>;
}

const paths=[['home','Lobby','/'],['grid','All Games','/#all-games'],['pin','Pinned Games','/#pinned'],['clock','In Progress','/#in-progress'],['players','Multiplayer Matches','/#multiplayer-matches']] as const;
const icons:Record<string,string>={
 home:'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 pin:'M9 3h6l-1 6 4 4v2H6v-2l4-4-1-6zM12 15v6',
 clock:'M12 7v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 players:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21v-3a6 6 0 0 1 12 0v3M17 3a4 4 0 0 1 0 8M17 14a6 6 0 0 1 5 6',
 stats:'M4 20V10h4v10M10 20V4h4v16M16 20v-6h4v6M2 20h20',
 help:'M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 4M12 18h.01',
 settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M10 2h4l1 4 3-1 2 3-2 3 2 3-2 3-3-1-1 4h-4l-1-4-3 1-2-3 2-3-2-3 2-3 3 1z',
 profile:'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21v-2a8 8 0 0 1 16 0v2'
};
export function NavigationIcon({name}:{name:string}){
 return <svg className="navigation-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]}/></svg>;
}
type ProfileAppearance={signedIn:boolean;photo?:string|null;onPhotoError?:()=>void};
export function ProfileIcon({signedIn,photo,onPhotoError}:ProfileAppearance){
 if(signedIn&&photo)return <img key={photo} className="profile-avatar" src={photo} alt="" referrerPolicy="no-referrer" onError={onPhotoError}/>;
 if(!signedIn)return <NavigationIcon name="profile"/>;
 return <svg className="navigation-icon" data-profile-state="signed-in" viewBox="0 0 24 24" aria-hidden="true">
   <circle cx="10" cy="7" r="5" fill="currentColor"/>
   <path d="M2 22v-2a8 8 0 0 1 13-6.2l-2.5 2.5 4 4-.8.7H2Z" fill="currentColor"/>
   <path d="m16 18 2 2 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
 </svg>;
}
function NavIcon({name}:{name:string}){
 return <span className="nav-icon" aria-hidden="true"><NavigationIcon name={name}/></span>;
}
export function Navigation({onClose,onPanel,online,signedIn,photo,onPhotoError}:{onClose:()=>void;onPanel:(panel:Panel)=>void;online:boolean}&ProfileAppearance){
 const lobby=!location.pathname.replace(/\/index\.html$|\/$/g,'');
 function go(event:React.MouseEvent<HTMLAnchorElement>,href:string){
  if(!lobby||!href.includes('#')||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();onClose();
  const hash=href.slice(href.indexOf('#'));history.replaceState(null,'',hash);
  requestAnimationFrame(()=>document.getElementById(hash.slice(1))?.scrollIntoView({block:'start'}));
  if(hash==='#multiplayer-matches')window.dispatchEvent(new Event('arcade:open-matches'));
 }
 return <Modal id="navigation-panel" title="Arcade" closeLabel="Close navigation" onClose={onClose}>
   <nav className="settings-dialog-body arcade-navigation" aria-label="Arcade navigation">
     <div className="nav-items">
       {paths.filter(([,label])=>label!=='Multiplayer Matches'||online).map(([icon,label,href])=><a key={href} href={href} onClick={e=>go(e,href)}><NavIcon name={icon}/>{label}</a>)}
     </div>
     <div className="nav-items nav-secondary">
       <button type="button" onClick={()=>onPanel('statistics')}><NavIcon name="stats"/>Statistics</button>
       <button type="button" onClick={()=>onPanel('help')}><NavIcon name="help"/>How to Play</button>
       <button type="button" onClick={()=>onPanel('settings')}><NavIcon name="settings"/>Settings</button>
       {(online||signedIn)&&<button type="button" onClick={()=>onPanel('account')}><span className="nav-icon" aria-hidden="true"><ProfileIcon signedIn={signedIn} photo={photo} onPhotoError={onPhotoError}/></span>{signedIn?'Profile':'Sign In'}</button>}
     </div>
   </nav>
 </Modal>
}
