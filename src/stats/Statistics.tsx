import {GameGlyph} from '../components/GameGlyph';
import {useState} from 'react';
import {GameSortControls} from '../components/GameSortControls';
import {defaultSort,metricValue,sortGames,sortLabels} from './gameSort';
import {useProfileState} from '../hooks/useProfileState';
import {statsKey} from '../lobby/playStats';
import type {Game} from '../lobby/organize';
import type {SortCriterion} from './gameSort';
import {formatPlayTime,playTimeKey} from './playTime';
import './statistics.css';

export function Statistics({games, signedIn, pending=false}:{games:Game[];signedIn:boolean;pending?:boolean}){
  const [time]=useProfileState<Record<string,number>>(playTimeKey,{});
  const [launches]=useProfileState<Record<string,number>>(statsKey,{});
  const [sort,setSort]=useState(defaultSort('time'));
  const rows=games.map(g=>({...g,seconds:pending?0:metricValue(time,g.slug),launches:pending?0:metricValue(launches,g.slug)}));
  const total=rows.reduce((n,g)=>n+g.seconds,0), totalLaunches=rows.reduce((n,g)=>n+g.launches,0);
  const sorted=sortGames(rows,sort,pending?{}:{time,launches});
  const ariaSort=(criterion:SortCriterion)=>sort.criterion===criterion?(sort.direction==='asc'?'ascending':'descending'):undefined;
  const barValue=(row:typeof rows[number])=>sort.criterion==='launches'?row.launches:row.seconds;
  const showBars=sort.criterion!=='name';
  const max=Math.max(1,...rows.map(barValue));
  return <div className="settings-dialog-body arcade-statistics" aria-busy={pending||undefined}>
    <div className="stats-summary"><div><small>{sortLabels.time}</small><strong>{pending?"—":formatPlayTime(total)}</strong></div><div><small>{sortLabels.launches}</small><strong>{pending?"—":totalLaunches.toLocaleString()}</strong></div></div>
    <p className="stats-note">{pending?'Checking statistics…':signedIn?'Synced across your devices.':'Stored on this device.'} Launches count game openings (not refreshes). Time Played counts active play and pauses when idle or away.</p>
    <div className="stats-sort"><h3>By game</h3><GameSortControls sort={sort} onChange={setSort} disabled={pending} statistics/></div>
    <div className="stats-table" role="table" aria-label="Per-game play statistics">
      <div className="stats-row stats-header" role="row"><span role="columnheader" aria-sort={ariaSort('name')}>Game</span><span role="columnheader" aria-sort={ariaSort('time')}>{sortLabels.time}</span><span role="columnheader" aria-sort={ariaSort('launches')}>{sortLabels.launches}</span></div>
      {sorted.map(g=><div className="stats-row" role="row" key={g.slug}>
        <span role="cell"><a href={'/games/'+g.slug+'/'}><span aria-hidden="true"><GameGlyph game={g}/></span> {g.name}</a><span aria-hidden="true" className="stats-bar" style={{visibility:showBars?undefined:'hidden'}} title={showBars?sortLabels[sort.criterion]:undefined}><i style={{width:barValue(g)/max*100+'%'}}/></span></span>
        <span role="cell">{pending?"—":formatPlayTime(g.seconds)}</span><span role="cell">{pending?"—":g.launches.toLocaleString()}</span>
      </div>)}
    </div>
  </div>;
}
