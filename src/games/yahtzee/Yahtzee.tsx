import {useEffect,useRef} from 'react';
import {useConfirm} from '../../components/confirm';
import {LearningTip} from '../../learning/Learning';
import {GameAction} from '../../components/GameFeedback';
import {usePersistentState} from '../../hooks/usePersistentState';
import {categories,choose,fresh,hold,roll,score,total,type State} from './engine';
import {Dice,rollsLeft,Scorecard} from './parts';
import './style.css';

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
  const used=Object.keys(scores).length;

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
    :rolls?rollsLeft(3-rolls)+' Hold or score.'
    :(last&&scores[last]!==undefined?`Scored ${scores[last]}. `:'')+rollsLeft(3);

  return <main ref={root} className="arc-game yahtzee-game">
    <LearningTip tip={()=>advice(game)}/>
    <Dice dice={dice} held={held} disabled={!rolls||finished} onHold={i=>setGame(s=>hold(s,i))}/>
    {!finished&&<button type="button" className="play arc-action yh-roll" disabled={rolls>=3} onClick={()=>setGame(s=>roll(s))}>{rolls?'Roll again':'Roll dice'}</button>}
    <Scorecard label="Scorecard" card={game} last={last} dice={rolls>0&&!finished?dice:undefined} onChoose={c=>setGame(s=>choose(s,c))}/>
    <div className="arc-message" aria-live={finished?'off':'polite'}>{rolls>0&&<span className="sr-only">Rolled {dice.join(', ')}. </span>}{status}</div>
    <GameAction result={finished?'Final score: '+total(game):null} className="arc-secondary" onClick={async()=>{if(finished||await ask('Start a new Yahtzee game?','New game'))setGame(fresh());}}>New game</GameAction>
    <div className="arc-score">Total {total(game)} · {used}/13 categories</div>
  </main>;
}
