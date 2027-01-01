import {useConfirm} from '../../components/confirm';
import {GameSetupChoice} from '../../settings/GameSettings';
import { useEffect } from 'react';
import { usePersistentState } from '../../hooks/usePersistentState';
import { GameAction } from '../../components/GameFeedback';
import { LearningTip } from '../../learning/Learning';
import { useBoardFocus } from '../../hooks/useBoardFocus';
import { clock, conceal, fresh, resultText, reveal, sizes, statusText, tick, won, type Size } from './engine';
import { MemoryBoard } from './MemoryBoard';
import './style.css';

export function Memory({onBack}: {onBack:()=>void}) {const ask=useConfirm();
  const [state,set]=usePersistentState('arcade:memory:v1',()=>fresh());
  const focus=useBoardFocus(0,state.size);
  const missed=state.open.length===2;
  const complete=won(state), started=state.moves>0||state.open.length>0;
  useEffect(()=>{
    if(!missed)return;
    const timeout=window.setTimeout(()=>set(conceal),850);
    return ()=>clearTimeout(timeout);
  },[missed,set]);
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
    focus.restart();
  }
  const best=state.best[state.size];
  return <main className="arc-game memory-game" data-size={state.size}>
    <LearningTip tip={()=>complete?'Try a larger board or beat your best moves.':missed?'Remember both positions for later.':state.open.length===1?'Find the matching symbol. If you haven’t seen it yet, explore another tile.':'Reveal one tile, then find its matching symbol. Use the positions of previously revealed tiles.'}/>
    <GameSetupChoice label="Board size" value={state.size} options={sizes.map(value=>({value,label:value+" tiles"}))} onChange={reset}/>
    <div className="memory-score" aria-label="Game progress">
      <div><strong>{state.matched.length/2}/{state.size/2}</strong><span>Pairs</span></div>
      <div><strong>{state.moves}</strong><span>Attempts</span></div>
      <div><strong>{clock(state.seconds)}</strong><span>Time</span></div>
    </div>
    <div className="memory-progress" role="progressbar" aria-label="Pairs matched" aria-valuenow={state.matched.length/2} aria-valuemax={state.size/2} aria-valuemin={0}><span style={{width:state.matched.length/state.size*100+'%'}}/></div>
    <MemoryBoard focus={focus} tiles={state.cards.map((value,i)=>state.matched.includes(i)||state.open.includes(i)?value:null)} open={state.open} matched={i=>state.matched.includes(i)}
      resting={missed} complete={complete} blocked={i=>state.open.includes(i)||missed} onFlip={i=>set(s=>reveal(s,i))}/>
    <p className="memory-status" role="status">{statusText(state)}</p>
    <GameAction inProgress={started} result={complete?'You matched them all!':null} victory={complete} detail={resultText(state)} className="play arc-action" onClick={()=>reset(state.size)}>New game</GameAction>
    <div className="memory-best">{best?<><span>BEST · {state.size} TILES</span><strong>{resultText(best)} · {best.wins} {best.wins===1?"win":"wins"}</strong></>:<span>Complete this board to set your personal best.</span>}</div>
  </main>;
}
