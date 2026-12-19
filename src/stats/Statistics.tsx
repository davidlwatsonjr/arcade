import {GameGlyph} from '../components/GameGlyph';
import {useState} from 'react';
import {useProfileState} from '../hooks/useProfileState';
import {statsKey} from '../lobby/playStats';
import type {Game} from '../lobby/organize';
import {formatPlayTime,playTimeKey} from './playTime';
import './statistics.css';

export function Statistics({games, signedIn, pending=false}:{games:Game[];signedIn:boolean;pending?:boolean}){
  const [time]=useProfileState<Record<string,number>>(playTimeKey,{});
  const [launches]=useProfileState<Record<string,number>>(statsKey,{});
  const [order,setOrder]=useState<'time'|'launches'|'name'>('time');
  const rows=games.map(g=>({...g,seconds:pending?0:time[g.slug]??0,launches:pending?0:launches[g.slug]??0}));
  const total=rows.reduce((n,g)=>n+g.seconds,0), visits=rows.reduce((n,g)=>n+g.launches,0);
  const sorted=rows.sort((a,b)=>(order==='time'?b.seconds-a.seconds:order==='launches'?b.launches-a.launches:0)||a.name.localeCompare(b.name));
  const max=Math.max(1,...rows.map(g=>g.seconds));
  return <div className="settings-dialog-body arcade-statistics" aria-busy={pending||undefined}>
    <div className="stats-summary"><div><small>ACTIVE PLAY TIME</small><strong>{pending?"—":formatPlayTime(total)}</strong></div><div><small>GAME LAUNCHES</small><strong>{pending?"—":visits.toLocaleString()}</strong></div></div>
    <p className="stats-note">{pending?'Checking statistics…':signedIn?'Synced across your devices.':'Stored on this device.'} Time tracking starts with this release and pauses after inactivity.</p>
    <div className="stats-sort"><h3>By game</h3><label>Sort <select value={order} onChange={e=>setOrder(e.target.value as typeof order)}><option value="time">Play time</option><option value="launches">Launches</option><option value="name">Name</option></select></label></div>
    <div className="stats-table" role="table" aria-label="Per-game play statistics">
      <div className="stats-row stats-header" role="row"><span role="columnheader">Game</span><span role="columnheader">Time</span><span role="columnheader">Launches</span></div>
      {sorted.map(g=><div className="stats-row" role="row" key={g.slug}>
        <span role="cell"><a href={'/games/'+g.slug+'/'}><span aria-hidden="true"><GameGlyph game={g}/></span> {g.name}</a><span aria-hidden="true" className="stats-bar"><i style={{width:g.seconds/max*100+'%'}}/></span></span>
        <span role="cell">{pending?"—":formatPlayTime(g.seconds)}</span><span role="cell">{pending?"—":g.launches}</span>
      </div>)}
    </div>
  </div>;
}
