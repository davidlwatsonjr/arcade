import {useContext,useEffect,useState} from 'react';
import './style.css';
import {matchesGame} from './tags';
import {multiplayerGames} from '../multiplayer/games';
import {gameStorageKey, SaveAccount, saveChanged, saveRestored} from '../cloud/local';
import {GameTile} from './GameTile';
import {inProgressSlugs} from './progress';
import {statsKey, readPlayCounts} from './playStats';
import {useProfileState} from '../hooks/useProfileState';
import {organize,togglePin,type Game,type Layout,type Order} from './organize';
export function Lobby({games}:{games:Game[]}){
 const [filter,setFilter]=useState('All');
 const filters=['All', ...Array.from(new Set(games.map(game=>game.category))).sort(), 'Multiplayer'];
 const [query,setQuery]=useState('');
 const [layout,setLayout]=useProfileState<Layout>('arcade:lobby:layout','grid');
 const [order,setOrder]=useProfileState<Order>('arcade:lobby:order','alphabetical');
 const [savedCounts]=useProfileState(statsKey, {});
 const counts=readPlayCounts({getItem:()=>JSON.stringify(savedCounts)});
 const [pins,setPins]=useProfileState<string[]>('arcade:lobby:pins',[]);
 const account = useContext(SaveAccount);
 const readProgress = () => inProgressSlugs({
   getItem: key => localStorage.getItem(gameStorageKey(account, key)),
 }, games.map(game => game.slug));
 const [progress,setProgress]=useState(readProgress);
 useEffect(() => {
   function refresh() {
     setProgress(readProgress());
   }
   refresh();
   const events = ['storage', 'pageshow', saveChanged, saveRestored];
   events.forEach(event => window.addEventListener(event, refresh));
   return () => events.forEach(event => window.removeEventListener(event, refresh));
 }, [account, games]);
 useEffect(()=>{if(location.hash)requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'}))},[]);
 const groups=organize(games,pins,order,progress,counts);
 return <section className="lobby" aria-label="Game library">
 <div className="lobby-toolbar"><fieldset><legend>View</legend><button type="button" aria-pressed={layout==='grid'} onClick={()=>setLayout('grid')}>▦ Grid</button><button type="button" aria-pressed={layout==='list'} onClick={()=>setLayout('list')}>☰ List</button></fieldset><fieldset><legend>Arrange All Games by</legend><button type="button" aria-pressed={order==='alphabetical'} onClick={()=>setOrder('alphabetical')}>A–Z</button><button type="button" aria-pressed={order==='category'} onClick={()=>setOrder('category')}>Category</button><button type="button" aria-pressed={order==='most-played'} onClick={()=>setOrder('most-played')}>Most Played</button></fieldset></div>
 {groups.map(group => {
   const isCatalog = group.title === 'All Games';
   const visible = isCatalog ? group.games.filter(game => {
     const multiplayer = multiplayerGames.has(game.slug);
     return (filter === 'All' || (filter === 'Multiplayer' ? multiplayer : game.category === filter))
       && matchesGame(game, query, multiplayer);
   }) : group.games;
   return <section id={group.title.toLowerCase().replaceAll(' ','-')} className="lobby-group" key={group.title} aria-label={group.title}>
     <h2 className="lobby-group-title">{group.title} <small>{visible.length}</small></h2>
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
     {visible.length > 0
       ? <div className={'library lobby-library ' + (layout === 'list' ? 'list-layout' : 'grid-layout')}>
           {visible.map(game => <GameTile key={game.slug} game={game}
             index={games.findIndex(g => g.slug === game.slug)} pinned={pins.includes(game.slug)}
             onPin={() => setPins(old => togglePin(old, game.slug))} />)}
         </div>
       : <p className="lobby-empty">{isCatalog ? 'No games match your search.' :
         group.title === 'Pinned' ? 'Pin a favorite game to keep it here.' :
         'Games you have started and not yet finished will appear here.'}</p>}
   </section>;
 })}
 </section>
}
