import {useEffect,type ReactNode} from 'react';
import {LobbySection} from './LobbySection';
import './style.css';
import {GameTile} from './GameTile';
import type {Match} from '../multiplayer/client';
import {progressEntries} from './progressEntries';
import {needsMove} from '../multiplayer/matchPresentation';
import type {LobbyCatalog} from './useLobbyCatalog';

export function Lobby({catalog,checkingSession,matches=[],online,onShare,playFriend}:{catalog:LobbyCatalog;checkingSession:boolean;matches?:readonly Match[];online:boolean;onShare:(match:Match,trigger:HTMLElement)=>void;playFriend?:ReactNode}){
 const {games, groups, pins, pin, filter, setFilter, filters, query, setQuery, layout, setLayout, order, setOrder, sectionOpen, setSectionOpen} = catalog;
 useEffect(()=>{if(location.hash)requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'}))},[]);
 return <section className="lobby" aria-label="Game library">
 <div className="lobby-toolbar"><fieldset disabled={checkingSession}><legend>View</legend><button type="button" aria-pressed={layout==='grid'} onClick={()=>setLayout('grid')}>▦ Grid</button><button type="button" aria-pressed={layout==='list'} onClick={()=>setLayout('list')}>☰ List</button></fieldset><fieldset disabled={checkingSession}><legend>Arrange All Games by</legend><button type="button" aria-pressed={order==='alphabetical'} onClick={()=>setOrder('alphabetical')}>A–Z</button><button type="button" aria-pressed={order==='category'} onClick={()=>setOrder('category')}>Category</button><button type="button" aria-pressed={order==='most-played'} onClick={()=>setOrder('most-played')}>Most Played</button></fieldset></div>
 {groups.map(group => {
   const isCatalog = group.title === 'All Games';
   const isProgress=group.title==='In Progress';
   const visible = group.games;
   const entries=isProgress?progressEntries(visible,games,matches):visible.map(game=>({game,match:undefined}));
   if(!isCatalog&&(checkingSession||entries.length===0))return null;
   const active=isProgress?entries.flatMap(entry=>entry.match?[entry.match]:[]):[];
   const yourTurn=active.filter(needsMove).length;
   const unread=active.reduce((n,m)=>n+(m.notifications?.length??0),0);
   const id=group.title.toLowerCase().replaceAll(" ","-");
   const open=sectionOpen[id]??true;
   const content=<>
     {isCatalog && <div className="lobby-search">
       <label htmlFor="game-search">Search games</label>
       <div>
         <input id="game-search" type="search" placeholder="Name or tag, like words or strategy" value={query}
           onChange={event => setQuery(event.target.value)} />
         {query && <button type="button" onClick={event => {
           event.currentTarget.parentElement?.querySelector('input')?.focus();
           setQuery('');
         }}>Clear</button>}
       </div>
       <div role="group" aria-label="Filter All Games" className="catalog-filters">
         {filters.map(f => <button type="button" aria-pressed={filter===f} key={f} onClick={()=>setFilter(f)}>{f}</button>)}
       </div>
       <span className="lobby-search-status" role="status">{(query || filter!=='All') && `${visible.length} games found`}</span>
     </div>}
     {entries.length > 0
       ? <div className={'library lobby-library ' + (layout === 'list' ? 'list-layout' : 'grid-layout')}>
           {entries.map(({game,match}) => <GameTile key={match?'match:'+match.id:'solo:'+game.slug} game={game} match={match} online={online} onShare={onShare}
             index={games.findIndex(g => g.slug === game.slug)} pinned={!checkingSession&&pins.includes(game.slug)} pinDisabled={checkingSession}
             onPin={() => pin(game.slug)} />)}
         </div>
       : <p className="lobby-empty">{isCatalog ? 'No games match your search.' : ''}</p>}
   </>;
   return isCatalog?<div key={id}><section id={id} className="lobby-group" aria-label={group.title}><div className="lobby-catalog-heading"><h2 className="lobby-group-title">{group.title} <small>{visible.length}</small></h2>{playFriend}</div>{content}</section></div>:
     <LobbySection key={id} title={group.title} id={id} icon={group.title==="Pinned"?"pin":"clock"} count={entries.length} summaryLabel={active.length?yourTurn+" your turn, "+unread+" unread":undefined}
       summary={active.length>0&&(yourTurn>0||unread>0||!online)?<span className="lobby-match-summary" aria-hidden="true">{!online?'Offline':<>{yourTurn>0&&<span>{yourTurn} your turn</span>}{unread>0&&<span>{unread} unread</span>}</>}</span>:undefined} open={open} onToggle={()=>setSectionOpen(old=>({...old,[id]:!(old[id]??true)}))}>{content}</LobbySection>;
 })}
 </section>
}
