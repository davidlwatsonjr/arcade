import {useEffect,useState,type ReactNode} from 'react';
import {LobbySection} from './LobbySection';
import './style.css';
import {GameTile} from './GameTile';
import type {LobbyCatalog} from './useLobbyCatalog';

export function Lobby({catalog,checkingSession,multiplayer}:{catalog:LobbyCatalog;checkingSession:boolean;multiplayer?:ReactNode}){
 const [sectionOpen,setSectionOpen]=useState<Record<string,boolean>>({});
 const {games, groups, pins, pin, filter, setFilter, filters, query, setQuery, layout, setLayout, order, setOrder} = catalog;
 useEffect(()=>{if(location.hash)requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'}))},[]);
 return <section className="lobby" aria-label="Game library">
 <div className="lobby-toolbar"><fieldset disabled={checkingSession}><legend>View</legend><button type="button" aria-pressed={layout==='grid'} onClick={()=>setLayout('grid')}>▦ Grid</button><button type="button" aria-pressed={layout==='list'} onClick={()=>setLayout('list')}>☰ List</button></fieldset><fieldset disabled={checkingSession}><legend>Arrange All Games by</legend><button type="button" aria-pressed={order==='alphabetical'} onClick={()=>setOrder('alphabetical')}>A–Z</button><button type="button" aria-pressed={order==='category'} onClick={()=>setOrder('category')}>Category</button><button type="button" aria-pressed={order==='most-played'} onClick={()=>setOrder('most-played')}>Most Played</button></fieldset></div>
 {groups.map(group => {
   const isCatalog = group.title === 'All Games';
   const pending=checkingSession&&!isCatalog;
   const visible = pending?[]:group.games;
   const id=group.title.toLowerCase().replaceAll(" ","-");
   const open=sectionOpen[id]??visible.length>0;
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
     {pending?<p className="lobby-empty" role="status">Checking saved games…</p>:visible.length > 0
       ? <div className={'library lobby-library ' + (layout === 'list' ? 'list-layout' : 'grid-layout')}>
           {visible.map(game => <GameTile key={game.slug} game={game}
             index={games.findIndex(g => g.slug === game.slug)} pinned={!checkingSession&&pins.includes(game.slug)} pinDisabled={checkingSession}
             onPin={() => pin(game.slug)} />)}
         </div>
       : <p className="lobby-empty">{isCatalog ? 'No games match your search.' :
         group.title === 'Pinned' ? 'Pin a favorite game to keep it here.' :
         'Games you have started and not yet finished will appear here.'}</p>}
   </>;
   return isCatalog?<div key={id}>{multiplayer}<section id={id} className="lobby-group" aria-label={group.title}><h2 className="lobby-group-title">{group.title} <small>{visible.length}</small></h2>{content}</section></div>:
     <LobbySection key={id} title={group.title} id={id} icon={group.title==="Pinned"?"pin":"clock"} count={pending?undefined:visible.length} open={open} onToggle={()=>setSectionOpen(old=>({...old,[id]:!open}))}>{content}</LobbySection>;
 })}
 </section>
}
