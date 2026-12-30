import {useConfirm} from '../../components/confirm';
import {GameSetupChoice} from '../../settings/GameSettings';
import { useEffect } from 'react';
import { usePersistentState } from '../../hooks/usePersistentState';
import { GameAction } from '../../components/GameFeedback';
import { LearningTip } from '../../learning/Learning';
import { conceal, fresh, names, reveal, sizes, symbols, tick, won, type Size } from './engine';
import './style.css';

const clock=(seconds:number)=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
export function Memory({onBack}: {onBack:()=>void}) {const ask=useConfirm();
  const [state,set]=usePersistentState('arcade:memory:v1',()=>fresh());
  const complete=won(state), started=state.moves>0||state.open.length>0;
  useEffect(()=>{
    if(state.open.length!==2)return;
    const timeout=window.setTimeout(()=>set(conceal),850);
    return ()=>clearTimeout(timeout);
  },[state.open,set]);
  useEffect(()=>{
    if(!started||complete)return;
    const timer=window.setInterval(()=>{
      if(!document.hidden&&document.hasFocus()&&!document.querySelector('dialog[open], [aria-modal=true], #game-menu[aria-expanded=true]')&&!document.documentElement.classList.contains('arcade-screensaver-open'))set(tick);
    },1000);
    return ()=>clearInterval(timer);
  },[started,complete,set]);
  async function reset(size:Size) {
    if(size!==state.size&&started&&!complete&&!await ask('Start a different Memory board? Current progress will be lost.','Change board'))return;
    set(old=>fresh(size,old.best));
  }
  const best=state.best[state.size];
  return <main className="arc-game memory-game">
    <LearningTip tip={()=>complete?'Try a larger board or beat your best moves.':state.open.length===2?'Remember both positions for later.':state.open.length===1?'Find the matching symbol. If you haven’t seen it yet, explore another tile.':'Reveal one tile, then find its matching symbol. Use the positions of previously revealed tiles.'}/>
    <div className="memory-heading"><div><h2>{complete?'Every pair found!':'Flip. Remember. Match.'}</h2></div><GameSetupChoice label="Board size" value={state.size} options={sizes.map(value=>({value,label:value+" tiles"}))} onChange={reset}/></div>
    <div className="memory-score" aria-label="Game progress">
      <div><strong>{state.matched.length/2}/{state.size/2}</strong><span>Pairs</span></div>
      <div><strong>{state.moves}</strong><span>Attempts</span></div>
      <div><strong>{clock(state.seconds)}</strong><span>Time</span></div>
    </div>
    <div className="memory-progress" role="progressbar" aria-label="Pairs matched" aria-valuenow={state.matched.length/2} aria-valuemax={state.size/2} aria-valuemin={0}><span style={{width:state.matched.length/state.size*100+'%'}}/></div>
    <div className="memory-board" data-size={state.size} role="group" aria-label="Memory board">
      {state.cards.map((value,i)=>{
        const matched=state.matched.includes(i), visible=matched||state.open.includes(i);
        return <button key={i} className="memory-tile" data-face={matched?'matched':visible?'open':'back'} type="button"
          disabled={matched||visible||state.open.length===2||complete}
          aria-label={'Tile '+(i+1)+(visible?', '+names[value]+(matched?', matched':''):', face down')}
          onClick={()=>set(s=>reveal(s,i))}>
          <span aria-hidden="true" className="memory-symbol">{visible?symbols[value]:'✦'}</span>{matched&&<span aria-hidden="true" className="memory-tick">✓</span>}
        </button>;
      })}
    </div>
    <p className="memory-status" role="status">{complete?'All pairs matched!':state.open.length===2?'Not a match — remember those tiles.':state.open.length===1?'Find the matching tile.':'Choose a face-down tile.'}</p>
    <GameAction inProgress={started} result={complete?'You matched them all!':null} victory={complete} detail={state.moves+' attempts · '+clock(state.seconds)} className="play arc-action" onClick={()=>reset(state.size)}>New game</GameAction>
    <div className="memory-best">{best?<><span>BEST · {state.size} TILES</span><strong>{best.moves} attempts · {clock(best.seconds)} · {best.wins} {best.wins===1?"win":"wins"}</strong></>:<span>Complete this board to set your personal best.</span>}</div>
  </main>;
}
