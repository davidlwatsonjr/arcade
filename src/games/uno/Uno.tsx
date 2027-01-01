import {useEffect,useState} from 'react';
import {useConfirm} from '../../components/confirm';
import {LearningTip} from '../../learning/Learning';
import {GameAction,Thinking} from '../../components/GameFeedback';
import {computerDelay} from '../../accessibility/preferences';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {useProfileState} from '../../hooks/useProfileState';
import {GameSetupChoice} from '../../settings/GameSettings';
import {hasGameInProgress} from '../../lobby/progress';
import {canPlay,cardName,draw,gameWinner,names,nextRound,opening,pass,play,pointsGame,start,type Card,type Color,type State} from './engine';
import {UnoBoard,UnoSeat} from './UnoBoard';
import {act,computer,type Level,type Move} from './computer';
import type {Question} from './computer.worker';
import './style.css';

/** A new game, keeping the wins of the older two-player version. */
function first(){
  let wins=0;
  try{
    const old=JSON.parse(localStorage.getItem('arcade:uno:v1')||'null');
    if(Number.isSafeInteger(old?.wins?.[0])&&old.wins[0]>=0)wins=old.wins[0];
  }catch{/* An unreadable old save has no wins to keep. */}
  return start([wins,0,0,0]);
}

const lengths=[{value:0,label:'Single round'},{value:500,label:'500 points'}];

export function Uno({onBack:_}:{onBack:()=>void}){
  const ask=useConfirm();
  const [game,setGame]=usePersistentState<State>('arcade:uno:v2',first);
  const [level]=useProfileState<Level>('arcade:uno:level','medium');
  const [wild,setWild]=useState<number|null>(null);
  const [note,setNote]=useState('');
  const {hands,turn,winner,drawnId,direction}=game,hand=hands[0];
  const focus=useBoardFocus(0,hand.length);
  const points=game.game,champion=gameWinner(game);
  const over=winner!==null,yours=turn===0&&!over;
  const drawn=yours?hand.find(card=>card.id===drawnId):undefined;

  useEffect(()=>{
    if(turn===0||over)return;
    // Hard thinks in a worker during the pause. Leaving or a new game ends this effect, so a late answer is never played.
    let worker:Worker|undefined,answer:Move|undefined,ready=false;
    const go=()=>{if(ready&&answer){const move=answer;setGame(old=>old===game?act(old,move):old);}};
    const local=()=>{worker=undefined;answer=undefined;if(ready)setGame(old=>old===game?computer(old):old);};
    const timer=setTimeout(()=>{
      ready=true;
      if(worker)go();else setGame(old=>old===game?computer(old,level==='hard'?'medium':level):old);
    },computerDelay(450));
    if(level==='hard')try{
      worker=new Worker(new URL('./computer.worker.ts',import.meta.url),{type:'module'});
      worker.onmessage=event=>{answer=event.data;go();};
      worker.onerror=local;
      worker.postMessage({state:game,level} satisfies Question);
    }catch{worker=undefined;}
    return()=>{clearTimeout(timer);worker?.terminate();};
  },[game,turn,over,level,setGame]);
  useEffect(()=>setNote(''),[game]);

  function playCard(card:Card,color?:Color){
    step(old=>play(old,card.id,color));
    if(!color)focus.leave(hand.indexOf(card),'.ex-uno-hand,.uno-play-drawn');
  }
  function step(change:(state:State)=>State){setGame(old=>old===game?change(old):old);}

  function restart(length=points?.target??0){
    setGame(old=>start(old.wins,Math.random,length?pointsGame():undefined));
    setWild(null);
    focus.restart();
  }
  async function setLength(length:number){
    if(!hasGameInProgress('uno',game)||await ask('Change the game length? A new game starts and current progress will be lost.','New game'))restart(length);
  }

  const wins=(seat:number,what='')=>`${names[seat]} ${seat===0?'win':'wins'}${what}!`;
  const standing=points&&names.map((name,i)=>`${name} ${points.scores[i]}`).join(' · ');
  const hint=()=>{
    if(points&&champion!==null)return null;
    if(over)return 'Review remaining cards before playing again.';
    if(!yours)return null;
    if(wild!==null)return 'Choose the color most common in your remaining hand.';
    const cards=hand.filter(card=>canPlay(game,card)),card=cards.find(c=>c.color!==null)??cards[0];
    return card?`Try ${cardName(card)}. Match the current color or value, or use a legal wild.`
      :'Draw a card; no card in your hand matches the active play.';
  };
  const seat=(who:1|2|3)=><UnoSeat name={names[who]} count={hands[who].length} active={turn===who&&!over}/>;
  const arrow=<span className="uno-arrow" aria-hidden="true">{direction===1?'→':'←'}</span>;

  return <main className="arc-game arc-wide uno-game">
    <LearningTip tip={hint}/>
    <GameSetupChoice label="Game length" value={points?.target??0} options={lengths} onChange={setLength}/>
    {!yours&&!over&&<span aria-hidden="true"><Thinking label={names[turn]+' is thinking'}/></span>}
    <div className="arc-score uno-turn">{over?(winner===0?'You win':names[winner]+' wins')+(points?champion===null?' the round':' the game':''):yours?'Your turn':names[turn]+"'s turn"}{points&&over?'':direction===1?' · Clockwise ↻':' · Counterclockwise ↺'}</div>
    <UnoBoard game={game} stock={game.stock.length} yours={yours} over={over} focus={focus} wild={wild} setWild={setWild}
      opponents={<>{seat(1)}{arrow}{seat(2)}{arrow}{seat(3)}</>}
      onPlay={playCard} onDraw={()=>step(draw)} onPass={()=>step(pass)} onRefused={reason=>setNote(reason??'Wait for your turn.')}/>
    <div className="arc-message" aria-live={over?'off':'polite'}>{note||game.message+(points&&champion!==null?' '+wins(champion,' the game'):yours&&!drawn&&game.message!==opening?' Your turn.':'')}</div>
    {points&&over&&champion===null&&<GameAction key="round" result={wins(winner,' the round')} victory={winner===0} detail={`${game.message} First to ${points.target}: ${standing}.`}
      className="arc-secondary" onClick={()=>{setGame(old=>nextRound(old));setWild(null);focus.restart();}}>Next round</GameAction>}
    <GameAction key="game" result={champion===null?null:points?wins(champion,' the game'):champion===0?'You win!':names[champion]+' wins'} victory={champion===0}
      detail={points?`${game.message} Final scores: ${standing}.`:game.message} className="arc-secondary"
      onClick={async()=>{if(champion!==null||await ask('Start a new Uno game?','New game'))restart();}}>New game</GameAction>
    {points&&<div className="arc-score uno-points">Round {points.round} · {standing} · First to {points.target}</div>}
    <div className="arc-score game-record">{game.wins.map((wins,i)=>names[i]+' '+wins+(wins===1?' win':' wins')).join(' · ')}</div>
  </main>;
}
