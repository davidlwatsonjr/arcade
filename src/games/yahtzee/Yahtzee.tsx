import {useEffect,useRef} from 'react';
import {useConfirm} from '../../components/confirm';
import {LearningTip} from '../../learning/Learning';
import {GameAction} from '../../components/GameFeedback';
import {usePersistentState} from '../../hooks/usePersistentState';
import {categories,choose,fresh,hold,roll,score,total,upperBonus,upperGoal,upperTotal,type Category,type State} from './engine';
import './style.css';

const pips=['','⚀','⚁','⚂','⚃','⚄','⚅'];
const rollsLeft=(n:number)=>n===1?'1 roll left.':n+' rolls left.';

function advice(game:State){
  if(game.finished)return 'Review the scorecard before starting again.';
  if(!game.rolls)return 'Roll five dice. You may roll up to three times per turn.';
  const best=categories.filter(c=>game.scores[c]===undefined).map(c=>({c,p:score(c,game.dice)})).sort((a,b)=>b.p-a.p)[0];
  return best?`You can score ${best.p} in ${best.c} now. `+(game.rolls<3?'Alternatively hold useful dice and reroll the rest.':'Choose an unused category to finish the turn.'):'Choose an unused category.';
}

export function Yahtzee({onBack:_}:{onBack:()=>void}){
  const ask=useConfirm();
  const [game,setGame]=usePersistentState<State>('arcade:yahtzee:v1',fresh);
  const {dice,held,rolls,scores,finished,last}=game;
  const root=useRef<HTMLElement>(null);
  const upper=upperTotal(game),bonus=upperBonus(game),used=Object.keys(scores).length;

  // Rolling a third time or taking a score disables the control that was used; focus moves to the next step.
  // The scorecard itself takes focus, so repeated presses of Enter never score a category by accident.
  const turn=used+':'+rolls,previous=useRef(turn);
  useEffect(()=>{
    if(previous.current===turn)return;
    previous.current=turn;
    const active=document.activeElement;
    if(finished||active&&active!==document.body&&!active.matches('.yahtzee-game :disabled'))return;
    root.current?.querySelector<HTMLElement>(rolls===3?'.yh-scores':'.yh-roll')?.focus({preventScroll:true});
  },[turn,rolls,finished]);

  const status=finished?'Final score: '+total(game)
    :rolls===3?'Last roll. Choose a score.'
    :rolls?rollsLeft(3-rolls)+' Hold dice or score.'
    :(last&&scores[last]!==undefined?`${last}: ${scores[last]}. `:'')+rollsLeft(3);

  function category(c:Category){
    const taken=scores[c],open=taken===undefined,preview=open&&rolls>0&&!finished?score(c,dice):null;
    const state=!open?(taken?'used':'zero'):preview===null?'':preview?'ready':'scratch';
    const value=!open?taken:preview===null?null:preview||'Take 0';
    // The name starts with the visible text, so voice control can use it.
    const name=c+(value===null?', open':typeof value==='number'?` ${value} ${value===1?'point':'points'}`:' '+value)+(open?'':', used');
    return <button type="button" key={c} className={[state,!open&&last===c&&'last'].filter(Boolean).join(' ')} aria-label={name+(!open&&last===c?', last scored':'')}
      disabled={finished||!rolls||!open} onClick={()=>setGame(s=>choose(s,c))}><span>{c}</span> <b>{value}</b></button>;
  }

  return <main ref={root} className="arc-game yahtzee-game">
    <LearningTip tip={()=>advice(game)}/>
    <div className="yh-dice" role="group" aria-label="Dice">{dice.map((n,i)=><button type="button" key={i} aria-pressed={held[i]} aria-label={`Die ${i+1}, ${n||'not rolled'}${held[i]?', held':''}`}
      className={held[i]?'held':''} onClick={()=>setGame(s=>hold(s,i))} disabled={!rolls||finished}><span>{n?pips[n]:'?'}</span><small>{held[i]?'Held':'Die '+(i+1)}</small></button>)}</div>
    {!finished&&<button type="button" className="play arc-action yh-roll" disabled={rolls>=3} onClick={()=>setGame(s=>roll(s))}>{rolls?'Roll again':'Roll dice'}</button>}
    <div className="yh-scores" role="group" aria-label="Scorecard" tabIndex={-1}>
      {categories.slice(0,6).map(category)}
      <div className={'yh-bonus'+(bonus?' reached':'')}>
        <span>Upper bonus</span><b>{bonus?'✓ '+bonus:upper+'/'+upperGoal}</b>
        <i aria-hidden="true" style={{width:Math.min(100,upper/upperGoal*100)+'%'}}/>
      </div>
      {categories.slice(6).map(category)}
    </div>
    <div className="arc-message" aria-live={finished?'off':'polite'}>{rolls>0&&<span className="sr-only">Rolled {dice.join(', ')}. </span>}{status}</div>
    <GameAction result={finished?'Final score: '+total(game):null} className="arc-secondary" onClick={async()=>{if(finished||await ask('Start a new Yahtzee game?','New game'))setGame(fresh());}}>New game</GameAction>
    <div className="arc-score">Total {total(game)} · {used}/13 categories</div>
  </main>;
}
