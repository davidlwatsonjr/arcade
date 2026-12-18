import { LearningTip } from '../../learning/Learning';
import {usePersistentState} from '../../hooks/usePersistentState';
import { GameAction } from '../../components/GameFeedback';
import { useProfileState } from '../../hooks/useProfileState';
import {CustomSelect} from '../../components/CustomSelect';
import {useEffect,useRef,useState} from 'react';import {SIZE,advance,fresh,steer,toggle,same,type Direction,type Game} from './engine';import './style.css';
export function Snake({onBack}:{onBack:()=>void}){const [saved, checkpoint] = usePersistentState<Game>('arcade:snake:checkpoint:v1',fresh);
const [g,set]=useState<Game>(saved);
const latest=useRef(g);
latest.current=g;
useEffect(()=>{
  if(g.status!=='playing'){checkpoint(g);return;}
  const pause=()=>{if(document.hidden)set(old=>old.status==='playing'?toggle(old):old)};
  const timer=setInterval(()=>checkpoint({...latest.current,status:'paused'}),5000);
  document.addEventListener('visibilitychange',pause);
  return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',pause)};
},[g.status,checkpoint]);
const [best,setBest]=useProfileState('arcade:snake:best',0);const [speed,setSpeed]=useProfileState('arcade:snake:speed','normal');const ref=useRef<HTMLDivElement>(null);const touch=useRef<{x:number;y:number}|null>(null);
useEffect(()=>{if(g.status!=='playing')return;const id=window.setInterval(()=>{if(document.querySelector('#game-menu[aria-expanded=true], dialog[open], [aria-modal=true]'))set(old=>old.status==='playing'?toggle(old):old);else if(!document.documentElement.classList.contains('arcade-screensaver-open'))set(old=>advance(old))},speed==='slow'?190:speed==='fast'?85:125);return()=>clearInterval(id)},[g.status,speed]);
useEffect(()=>{if(g.score>best)setBest(g.score)},[g.score,best,setBest]);
function turn(d:Direction){set(old=>steer(old,d))}
function reset(){set(fresh())}
function onKey(e:React.KeyboardEvent){const keys:Record<string,Direction>={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',w:'up',s:'down',a:'left',d:'right'};const direction=keys[e.key];if(direction){e.preventDefault();turn(direction)}else if(e.code==='Space'){e.preventDefault();set(toggle)}}
const message=g.status==='lost'?'Game over — wall or tail collision':g.status==='won'?'You filled the board!':g.status==='paused'?'Paused':g.status==='ready'?'Press Start or Space to begin':'Playing · use arrow keys, WASD or touch controls';
return <main className="arc-game snake-game" data-play-paused={g.status!=='playing'}><LearningTip tip={()=>g.status==='ready'?'Start when ready. Steer toward food, and leave a clear path back out.':g.status==='paused'?'Plan a clear path to the food, then resume.':g.status==='lost'||g.status==='won'?'Start again and practice leaving room to turn.':'Leave room to turn before approaching food. Avoid walls and your own tail.' }/><div className="arc-score">Score {g.score} · Best {best}</div><div className="difficulty"><CustomSelect label="Speed" value={speed} onChange={setSpeed}
 options={[{value:'slow',label:'Slow'},{value:'normal',label:'Normal'},{value:'fast',label:'Fast'}]}/></div><div ref={ref} tabIndex={0} role="group" aria-label="Snake playfield. Arrow keys or WASD to steer; Space to pause." onKeyDown={onKey} onTouchStart={e=>{const t=e.changedTouches[0];touch.current={x:t.clientX,y:t.clientY}}} onTouchEnd={e=>{const a=touch.current,t=e.changedTouches[0];touch.current=null;if(!a)return;const dx=t.clientX-a.x,dy=t.clientY-a.y;if(Math.max(Math.abs(dx),Math.abs(dy))<20)return;turn(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up')}} className="snake-field">{Array.from({length:SIZE*SIZE},(_,i)=>{const p={x:i%SIZE,y:Math.floor(i/SIZE)},body=g.snake.findIndex(c=>same(c,p)),food=same(g.food,p);return <span key={i} aria-hidden="true" className={'snake-square '+(body===0?'head':body>0?'body':food?'food':'')}/>} )}</div><div className="snake-actions"><button className="play" onClick={()=>{set(toggle);ref.current?.focus()}} disabled={g.status==='lost'||g.status==='won'}>{g.status==='playing'?'Pause':g.status==='paused'?'Resume':'Start'}</button><GameAction inProgress={g.status==='playing'||g.status==='paused'} result={g.status==='won'||g.status==='lost' ? g.status==='won'?'You win!':'Game over' : null} victory={g.status==='won'} detail={ 'Score '+g.score+' · Best '+Math.max(best,g.score)} className="arc-secondary" onClick={()=>{reset();ref.current?.focus()}}>New game</GameAction></div><div className="snake-pad" role="group" aria-label="Snake directional controls"><button aria-label="Steer up" className="up" onClick={()=>{turn('up');ref.current?.focus()}}>↑</button><button aria-label="Steer left" className="left" onClick={()=>{turn('left');ref.current?.focus()}}>←</button><button aria-label="Steer down" className="down" onClick={()=>{turn('down');ref.current?.focus()}}>↓</button><button aria-label="Steer right" className="right" onClick={()=>{turn('right');ref.current?.focus()}}>→</button></div><div className="arc-message" aria-live="polite">{message}</div><p className="snake-instructions">Current direction: {g.direction}. Food is at column {g.food.x+1}, row {g.food.y+1}.</p></main>}
