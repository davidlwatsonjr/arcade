import {useConfirm} from '../../components/confirm';
import {GameSetupChoice} from '../../settings/GameSettings';
import { LearningTip } from '../../learning/Learning';
import { GameAction } from '../../components/GameFeedback';
import { DailyAction } from '../../daily/DailyAction';
import { useProfileState } from '../../hooks/useProfileState';
import './style.css';
import {useEffect,useRef,useState} from 'react';
import {usePersistentState} from '../../hooks/usePersistentState';
import {fresh,levels,mark,history,totals,deduction,logicalDeduction,sumLogicLost,type State,type Level,type Mark} from './engine';
const clock=(n:number)=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
export function SumLogic({onBack}:{onBack:()=>void}){const ask=useConfirm();
 const [s,set]=usePersistentState<State>('arcade:sum-logic:v1',()=>fresh());
 const [mode,setMode]=useState<Mark>(1),[auto]=useProfileState('arcade:sum-logic:auto',false),[challenge]=useProfileState('arcade:sum-logic:challenge',false),[msg,setMsg]=useState('');
 const drag=useRef<{pointer:number,value:Mark,seen:Set<number>}|null>(null);
 const lost=sumLogicLost(s,challenge);
 useEffect(()=>{if(s.won||lost)return;const t=setInterval(()=>{if(!document.hidden&&!document.documentElement.classList.contains('arcade-screensaver-open'))set(x=>({...x,seconds:x.seconds+1}))},1000);return()=>clearInterval(t)},[s.won,lost,set]);
 const n=s.puzzle.size,ts=totals(s.puzzle,s.marks);
 function apply(i:number,v:Mark){if(!lost)set(x=>sumLogicLost(x,challenge)?x:mark(x,i,v,auto));setMsg('')}
 async function next(l:Level,daily=false){if(!s.won&&!lost&&s.undo.length&&!await ask('Replace this puzzle?','Replace puzzle'))return;set(x=>fresh(l,x.stats,daily?new Date().toISOString().slice(0,10):null));setMsg('')}
 function hint(){const h=deduction(s.puzzle,s.marks);if(!h||lost||s.won)return;set(x=>mark({...x,hints:x.hints+1},h.index,h.mark,auto));setMsg(h.reason)}
 function target(v:number,goal:number){return <span className={'sum-target '+(v===goal?'met':v>goal?'over':'')}><b>{goal}</b><small>{v}/{goal}</small></span>}
 return <main className="arc-game sum-game"><LearningTip tip={()=>s.won||lost?'Start a new puzzle to practice sum deductions.':(()=>{const h=logicalDeduction(s.puzzle,s.marks);return h?'Row '+(Math.floor(h.index/s.puzzle.size)+1)+', column '+(h.index%s.puzzle.size+1)+': '+(h.mark===1?'Circle':'Cross out')+' this value. '+h.reason:'Compare each row, column and region target with its remaining possible total.'})()}/>
 <GameSetupChoice label="Difficulty" value={s.level} options={levels.map(value=>({value,label:value}))} onChange={l=>{if(l!==s.level)next(l)}}/><div className="arc-score">{s.level} · {n}×{n} <span className="game-timer">· {clock(s.seconds)}</span> · Hints {s.hints} · {challenge?'Lives '+Math.max(0,3-s.mistakes):'Mistakes '+s.mistakes}</div>
 <div className="sum-playfield"><div className="sum-grid" style={{gridTemplateColumns:'repeat('+(n+1)+',minmax(0,1fr))'}} onPointerMove={e=>{const a=drag.current;if(!a||a.pointer!==e.pointerId)return;const cell=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-sum-cell]');if(!cell)return;const i=Number(cell.dataset.sumCell);if(!a.seen.has(i)){a.seen.add(i);apply(i,a.value)}}} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}} onLostPointerCapture={()=>{drag.current=null}}>
 <span/>{s.puzzle.cols.map((v,c)=><span key={'c'+c}>{target(ts[n+c],v)}</span>)}
 {s.puzzle.rows.map((v,r)=><div className="sum-row" key={r}><span>{target(ts[r],v)}</span>{Array.from({length:n},(_,c)=>{const i=r*n+c,reg=s.puzzle.regions.find(x=>x.cells.includes(i)),m=s.marks[i];return <button key={i} data-sum-cell={i} className={'sum-cell '+(m===1?'kept':m===-1?'erased':'')} style={reg?{backgroundColor:['#373054','#294b4b','#58423d','#3a405e','#513855','#344d3d'][reg.id%6]}:undefined} disabled={s.won||lost} aria-label={'Row '+(r+1)+' column '+(c+1)+', '+s.puzzle.values[i]+', row total '+ts[r]+' of '+v+', column total '+ts[n+c]+' of '+s.puzzle.cols[c]+(reg?', region '+(reg.id+1)+' total '+ts[2*n+reg.id]+' of '+reg.target:'')+(m===1?', circled':m===-1?', erased':'')} onPointerDown={e=>{if(!e.isPrimary||e.button!==0)return;const value=m===mode?0:mode;drag.current={pointer:e.pointerId,value,seen:new Set([i])};e.currentTarget.setPointerCapture(e.pointerId);apply(i,value)}} onClick={e=>{if(e.detail===0)apply(i,m===mode?0:mode)}}>{reg&&<small className="sum-region-id">{reg.id+1}</small>}<span>{s.puzzle.values[i]}</span></button>})}</div>)}
 </div>
 <div className="sum-side">{s.puzzle.regions.length>0&&<div className="sum-regions" tabIndex={0} role="group" aria-label="Region targets">{s.puzzle.regions.map((r,i)=><span key={r.id}>Region {r.id+1} {target(ts[2*n+i],r.target)}</span>)}</div>}
 <div className="sum-controls sum-play-actions"><button aria-pressed={mode===1} className={mode===1?'active':''} onClick={()=>setMode(1)}>◯ Circle</button><button aria-pressed={mode===-1} className={mode===-1?'active':''} onClick={()=>setMode(-1)}>× Erase</button><button disabled={!s.undo.length||s.won||lost} onClick={()=>set(x=>history(x))}>Undo</button><button disabled={!s.redo.length||s.won||lost} onClick={()=>set(x=>history(x,true))}>Redo</button><button disabled={s.won||lost} onClick={hint}>Hint</button></div>
 </div></div><div className="arc-message" aria-live="polite">{s.won?'Solved in '+clock(s.seconds)+'!':lost?'Out of lives. Start a new puzzle.':msg||'Tap or drag across numbers to mark them.'}</div><DailyAction label="Daily puzzle" variant={'sum-logic:'+s.level} activeDate={s.daily} status={s.won?3:lost?2:1} onClick={()=>next(s.level,true)}/><GameAction result={s.won||lost ? s.won?'Puzzle solved!':'Out of lives' : null} victory={s.won} detail={'Time '+clock(s.seconds)} onClick={()=>next(s.level)}>New puzzle</GameAction>{s.daily&&<p>Daily challenge: {s.daily}</p>}<div className="arc-info"><h2>Statistics</h2>{levels.map(l=><p key={l}>{l}: {s.stats[l].completed} solved · Best {s.stats[l].best===null?'—':clock(s.stats[l].best!)}</p>)}</div></main>
}
