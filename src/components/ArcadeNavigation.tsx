import { replaceModalRoute } from '../modal-history.js';
import {useState, type MouseEvent, type ReactNode} from 'react';
import type {LobbyCatalog} from '../lobby/useLobbyCatalog';
import type {Game} from '../lobby/organize';
import {recentSectionTitle} from '../lobby/recent';
import {GameSearch} from './GameSearch';
import type {MatchDirectory} from '../multiplayer/useMatchDirectory';
import {ShareInvitationButton} from '../multiplayer/Invitation';
import type {Match} from '../multiplayer/client';
import {progressEntries} from '../lobby/progressEntries';
import {needsMove, matchStatus} from '../multiplayer/matchPresentation';
import {Modal} from './Modal';
import type {LiveStatus} from '../cloud/live';
import './navigation.css';
import {GameGlyph} from './GameGlyph';
import {UnreadDot} from './UnreadDot';
import {DisclosureChevron} from './DisclosureChevron';

export type Panel='help'|'settings'|'account'|'navigation'|'statistics'|'matches'|'friends';
export function SyncIndicator({online,state}:{online:boolean;state:LiveStatus}){
 const status=!online?'Saved locally':{checking:'Checking progress…',saving:'Saving…',current:'Synced',conflict:'Save conflict — open Profile to choose which save to keep',retrying:'Saved locally · retrying'}[state];
 const kind=!online?'offline':state;
 return <span className="live-save" role="status" data-state={state} data-sync={kind} title={status}>
   <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
     {kind==='offline'?<path d="M3 3l18 18M20 16a4 4 0 0 0-2-7 6 6 0 0 0-10-3M15 18H6a4 4 0 0 1-2-7"/>:
     kind==='conflict'||kind==='retrying'?<><path d="M12 3L2 21h20L12 3zM12 9v5"/><path d="M12 17h.01"/></>:
     <><path d="M3 12a9 9 0 0 1 15.36-6.36L21 8m0-6v6h-6"/><path d="M21 12a9 9 0 0 1-15.36 6.36L3 16m0 6v-6h6"/></>}
   </svg><span className="sync-label">{status}</span>
 </span>;
}

const icons:Record<string,string>={
 home:'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
 sparkles:'M12 3l2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3L12 3M19 2v6M16 5h6',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 pin:'M9 3h6l-1 6 4 4v2H6v-2l4-4-1-6zM12 15v6',
 clock:'M12 7v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 players:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21v-3a6 6 0 0 1 12 0v3M17 3a4 4 0 0 1 0 8M17 14a6 6 0 0 1 5 6',
 friends:'M8.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2 20v-1.5a6.5 6.5 0 0 1 9-6M17 20.5l-4.2-4a2.6 2.6 0 0 1 3.7-3.7l.5.5.5-.5a2.6 2.6 0 0 1 3.7 3.7z',
 link:'M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L12 5.6M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2',
 stats:'M4 20V10h4v10M10 20V4h4v16M16 20v-6h4v6M2 20h20',
 help:'M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 4M12 18h.01',
 settings:'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10 2h4l.6 3a8 8 0 0 1 2 .9l2.7-1.5 2 3.5-2.2 2.1a8 8 0 0 1 0 4l2.2 2.1-2 3.5-2.7-1.5a8 8 0 0 1-2 .9l-.6 3h-4l-.6-3a8 8 0 0 1-2-.9l-2.7 1.5-2-3.5 2.2-2.1a8 8 0 0 1 0-4L2.7 7.9l2-3.5 2.7 1.5a8 8 0 0 1 2-.9z',
 offline:'M3 3l18 18M2 8.8a16 16 0 0 1 3-2.2M8.5 5.2A16 16 0 0 1 22 8.8M5 12a11 11 0 0 1 4-2.3M13.5 9.9A11 11 0 0 1 19 12M8.5 15.5a5 5 0 0 1 5-1M12 20h.01',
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
function NavIcon({name,unread=false}:{name:string;unread?:boolean}){
 return <span className="nav-icon" aria-hidden="true"><NavigationIcon name={name}/>{unread&&<UnreadDot className="nav-unread-dot"/>}</span>;
}
type Navigate = (event: MouseEvent<HTMLAnchorElement>, href: string) => void;
function Disclosure({id, icon, label, count, open, onToggle, children, disabled=false, reason}: {
 id: string; icon: string; label: string; count?: number; open: boolean; onToggle: () => void; children: ReactNode; disabled?:boolean; reason?:string;
}){
 return <div className="nav-section">
   <button type="button" className="nav-disclosure" aria-expanded={open} aria-controls={id} disabled={disabled} title={reason}
     aria-description={count === undefined ? undefined : count + (count === 1 ? ' item' : ' items')} onClick={onToggle}>
     <NavIcon name={icon}/><span className="nav-section-label">{label}</span>
     {count !== undefined && <span className="nav-count" aria-hidden="true">{count}</span>}
     <DisclosureChevron/>
   </button>
   <div id={id} className="nav-section-content" hidden={!open}>{open && children}</div>
 </div>;
}

function GameIcon({game,index}:{game:Game;index:number}){
 return <span className={'nav-game-icon game-icon icon-'+(index%8)} aria-hidden="true"><GameGlyph game={game}/></span>;
}

function GameLinks({games, catalog, go, empty}:{games:Game[];catalog:LobbyCatalog;go:Navigate;empty:string}){
 if(!games.length)return <p className="nav-empty">{empty}</p>;
 return <ul className="nav-game-list">{games.map(game=>{
   const href='/games/'+game.slug+'/';
   return <li key={game.slug}><a href={href} onClick={event=>go(event,href)}>
     <GameIcon game={game} index={catalog.games.indexOf(game)}/><span>{game.name}</span>
   </a></li>;
 })}</ul>;
}

function ProgressLinks({entries,catalog,go,online,onShare,loading,error}:{entries:ReturnType<typeof progressEntries>;catalog:LobbyCatalog;go:Navigate;online:boolean;onShare:(match:Match,trigger:HTMLElement)=>void;loading:boolean;error:boolean}){
 return <>
   {online&&error&&<p className="nav-empty" role="status">Couldn’t load matches. Retrying…</p>}
   {loading&&<p className="nav-empty" role="status">Loading matches…</p>}
   {!entries.length&&!loading&&!error&&<p className="nav-empty">No games in progress.</p>}
   <ul className="nav-game-list">{entries.map(({game,match})=>{
     const href='/games/'+game.slug+'/'+(match?'#match='+encodeURIComponent(match.id):'');
     const opponent=match?.names[match.seat===1?1:0];
     const unread=match?.notifications?.length??0;
     const disabled=Boolean(match&&!online);
     return <li key={match?'match:'+match.id:'solo:'+game.slug} className={match?'nav-match-row':undefined}>
       <a href={disabled?undefined:href} role="link" aria-disabled={disabled||undefined} onClick={event=>disabled?event.preventDefault():go(event,href)}>
         <GameIcon game={game} index={catalog.games.indexOf(game)}/>
         {match?<span className="nav-match-text"><span className="nav-match-title">{game.name}<NavigationIcon name="players"/>{unread>0&&<UnreadDot/>}</span>
           {opponent&&<span className="nav-match-detail">vs {opponent}</span>}
           <span className="nav-match-status" data-turn={needsMove(match)}>{matchStatus(match)}{unread>0?' · '+unread+' unread':''}{disabled?' · Offline':''}</span>
         </span>:<span>{game.name}</span>}
       </a>{match&&<ShareInvitationButton match={match} online={online} onShare={onShare}/>}
     </li>;
   })}</ul>
 </>;
}

export function Navigation({onClose,onPanel,online,signedIn,photo,onPhotoError,catalog,showMatches,directory,checkingSession,profilePending,onShare,showFriends,friendActions}:{
 showFriends:boolean;friendActions:number;onClose:()=>void;onPanel:(panel:Panel)=>void;online:boolean;catalog:LobbyCatalog;showMatches:boolean;
 directory:MatchDirectory;checkingSession:boolean;profilePending:boolean;onShare:(match:Match,trigger:HTMLElement)=>void;
}&ProfileAppearance){
 const [expanded,setExpanded]=useState<string[]>([]);
 const unread=directory.matches?.reduce((n,m)=>n+(m.notifications?.length??0),0)??0;
 const lobby=!location.pathname.replace(/\/index\.html$|\/$/g,'');
 const normalize=(path:string)=>path.replace(/\/index\.html$|\/$/g,'');
 const sections=[
   {title:'In Progress',label:'In Progress',icon:'clock',id:'nav-progress',empty:'No games in progress.'},
   {title:'Pinned',label:'Pinned',icon:'pin',id:'nav-pinned',empty:'No pinned games yet.'},
   {title:recentSectionTitle,label:recentSectionTitle,icon:'sparkles',id:'nav-new-improved',empty:''},
   {title:'All Games',label:'All Games',icon:'grid',id:'nav-all-games',empty:'No games match your search.'},
 ];
 function go(event:MouseEvent<HTMLAnchorElement>,href:string){
   if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;
   const target=new URL(href,location.origin);
   if(normalize(target.pathname)!==normalize(location.pathname))return;
   event.preventDefault();
   onClose();
   if(lobby){
     if(!target.hash){replaceModalRoute(null,'',target.pathname,()=>requestAnimationFrame(()=>window.scrollTo(0,0)));return;}
     replaceModalRoute(null,'',target.hash,()=>requestAnimationFrame(()=>document.getElementById(target.hash.slice(1))?.scrollIntoView({block:'start'})));
     return;
   }
   // Hash-only links on a game route would otherwise leave the previous match mounted.
   // Reload only on an explicit change of the selected game/match, not when closing the menu.
   const selectingMatch=new URLSearchParams(target.hash.slice(1)).has('match');
   const leavingMatch=new URLSearchParams(location.hash.slice(1)).has('match');
   if(target.hash!==location.hash&&(selectingMatch||leavingMatch)){
     replaceModalRoute(null,'',target.pathname+target.hash,()=>location.reload());
   }
 }
 return <Modal id="navigation-panel" title="Arcade" closeLabel="Close navigation" onClose={onClose}>
   <nav className="settings-dialog-body arcade-navigation" aria-label="Arcade navigation">
     <div className="nav-items">
       <a href="/" onClick={event=>go(event,'/')}><NavIcon name="home"/>Lobby</a>
       {catalog.groups.map(({title,games})=>{
         const section=sections.find(item=>item.title===title);
         if(!section)return null;
         const open=expanded.includes(section.id);
         const isRecent=section.title===recentSectionTitle;
         if(isRecent&&!games.length)return null;
         const pending=profilePending&&section.title!=='All Games'&&!isRecent;
         const progress=section.title==='In Progress'?progressEntries(games,catalog.games,directory.matches??[]):undefined;
         return <Disclosure key={section.id} id={section.id} label={section.label} icon={section.icon}
           count={pending?undefined:progress?.length??games.length} open={open}
           onToggle={()=>setExpanded(old=>open?old.filter(id=>id!==section.id):[...old,section.id])}>
           {section.title==='All Games'&&<>
             <a className="nav-browse" href="/#all-games" onClick={event=>go(event,'/#all-games')}>Browse game library <span aria-hidden="true">↗</span></a>
             <div className="nav-search">
               <label className="sr-only" htmlFor="nav-game-search">Search all games</label>
               <GameSearch id="nav-game-search" query={catalog.query} onChange={catalog.setQuery} placeholder="Search games"/>
               {catalog.filter!=='All'&&<button type="button" onClick={()=>catalog.setFilter('All')}>Clear {catalog.filter} filter</button>}
             </div>
           </>}
           {pending?<p className="nav-empty" role="status">Checking saved games…</p>
             :progress?<ProgressLinks entries={progress} catalog={catalog} go={go} online={online&&!checkingSession} onShare={onShare} loading={showMatches&&online&&!checkingSession&&!directory.matches&&!directory.error} error={directory.error}/>:<GameLinks games={games} catalog={catalog} go={go} empty={section.empty}/>}
         </Disclosure>;
       })}
       {showMatches&&<button type="button" className="nav-my-matches" aria-haspopup="dialog" disabled={!online||checkingSession}
         title={!online?"Offline — reconnect to see matches":checkingSession?"Checking sign-in status…":undefined}
         aria-description={!checkingSession&&unread?unread+" unread match updates":undefined}
         onClick={()=>onPanel('matches')}><NavIcon name="players" unread={!checkingSession&&unread>0}/><span className="nav-section-label">My matches</span>{!checkingSession&&unread>0&&<span className="nav-unread" aria-hidden="true">{unread} unread</span>}</button>}
       {showFriends&&<button type="button" className="nav-friends" aria-haspopup="dialog" disabled={!online||checkingSession}
         title={!online?"Offline — reconnect to see friends":checkingSession?"Checking sign-in status…":undefined}
         aria-description={friendActions?friendActions+" waiting for your answer":undefined}
         onClick={()=>onPanel('friends')}><NavIcon name="friends" unread={friendActions>0}/><span className="nav-section-label">Friends</span>{friendActions>0&&<span className="nav-unread" aria-hidden="true">{friendActions} waiting</span>}</button>}
     </div>
     <div className="nav-items nav-secondary">
       <button type="button" onClick={()=>onPanel('statistics')}><NavIcon name="stats"/>Statistics</button>
       <button type="button" onClick={()=>onPanel('help')}><NavIcon name="help"/>How to Play</button>
       <button type="button" onClick={()=>onPanel('settings')}><NavIcon name="settings"/>Settings</button>
       <button type="button" disabled={checkingSession||!online&&!signedIn} aria-busy={checkingSession||undefined}
         title={!online&&!signedIn?'Offline — reconnect to sign in':checkingSession?'Checking sign-in status…':undefined}
         onClick={()=>onPanel('account')}><span className="nav-icon" aria-hidden="true">{!online?<NavigationIcon name="offline"/>:checkingSession?null:<ProfileIcon signedIn={signedIn} photo={photo} onPhotoError={onPhotoError}/>}</span>{!online?'Offline':checkingSession?'Checking account…':signedIn?'Profile':'Sign In'}</button>
     </div>
   </nav>
 </Modal>
}
