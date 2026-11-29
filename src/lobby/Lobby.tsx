import {useEffect,useState} from 'react';
import './style.css';
import {GameTile} from './GameTile';
import {inProgressSlugs} from './progress';
import {readPlayCounts} from './playStats';
import {usePersistentState} from '../hooks/usePersistentState';
import {organize,togglePin,type Game,type Layout,type Order} from './organize';
export function Lobby({games}:{games:Game[]}){
 const [layout,setLayout]=usePersistentState<Layout>('arcade:lobby:layout','grid');
 const [order,setOrder]=usePersistentState<Order>('arcade:lobby:order','alphabetical');
 const [counts,setCounts]=useState(()=>readPlayCounts(localStorage));
 const [pins,setPins]=usePersistentState<string[]>('arcade:lobby:pins',[]);
 const [progress,setProgress]=useState<string[]>(()=>inProgressSlugs(localStorage,games.map(g=>g.slug)));
 useEffect(()=>{const refresh=()=>{setProgress(inProgressSlugs(localStorage,games.map(g=>g.slug)));setCounts(readPlayCounts(localStorage))};window.addEventListener('storage',refresh);window.addEventListener('pageshow',refresh);return()=>{window.removeEventListener('storage',refresh);window.removeEventListener('pageshow',refresh)}},[games]);
 const groups=organize(games,pins,order,progress,counts);
 return <section className="lobby" aria-label="Game library">
 <div className="lobby-toolbar"><fieldset><legend>View</legend><button type="button" aria-pressed={layout==='grid'} onClick={()=>setLayout('grid')}>▦ Grid</button><button type="button" aria-pressed={layout==='list'} onClick={()=>setLayout('list')}>☰ List</button></fieldset><fieldset><legend>Arrange All Games by</legend><button type="button" aria-pressed={order==='alphabetical'} onClick={()=>setOrder('alphabetical')}>A–Z</button><button type="button" aria-pressed={order==='category'} onClick={()=>setOrder('category')}>Category</button><button type="button" aria-pressed={order==='most-played'} onClick={()=>setOrder('most-played')}>Most Played</button></fieldset></div>
 {groups.map(group=><section className="lobby-group" key={group.title} aria-label={group.title}><h2 className="lobby-group-title">{group.title} <small>{group.games.length}</small></h2>{group.games.length>0?<div className={'library lobby-library '+(layout==='list'?'list-layout':'grid-layout')}>{group.games.map(game=><GameTile key={game.slug} game={game} index={games.findIndex(g=>g.slug===game.slug)} pinned={pins.includes(game.slug)} onPin={()=>setPins(old=>togglePin(old,game.slug))}/>)}</div>:<p className="lobby-empty">{group.title==='Pinned'?'Pin a favorite game to keep it here.':'Games you have started and not yet finished will appear here.'}</p>}</section>)}
 </section>
}
