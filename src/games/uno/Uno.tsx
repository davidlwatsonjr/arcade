import {useEffect,useState} from 'react';
import {useConfirm} from '../../components/confirm';
import {LearningTip} from '../../learning/Learning';
import {GameAction,Thinking} from '../../components/GameFeedback';
import {computerDelay} from '../../accessibility/preferences';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {useProfileState} from '../../hooks/useProfileState';
import {canPlay,cardName,draw,names,opening,pass,play,start,type Card,type Color,type State} from './engine';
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

export function Uno({onBack:_}:{onBack:()=>void}){
  const ask=useConfirm();
  const [game,setGame]=usePersistentState<State>('arcade:uno:v2',first);
  const [level]=useProfileState<Level>('arcade:uno:level','medium');
  const [wild,setWild]=useState<number|null>(null);
  const [note,setNote]=useState('');
  const {hands,turn,winner,drawnId,direction}=game,hand=hands[0];
  const focus=useBoardFocus(0,hand.length);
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

  const hint=()=>{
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
    {!yours&&!over&&<span aria-hidden="true"><Thinking label={names[turn]+' is thinking'}/></span>}
    <div className="arc-score uno-turn">{over?winner===0?'You win':names[winner]+' wins':yours?'Your turn':names[turn]+"'s turn"} · {direction===1?'Clockwise ↻':'Counterclockwise ↺'}</div>
    <UnoBoard game={game} stock={game.stock.length} yours={yours} over={over} focus={focus} wild={wild} setWild={setWild}
      opponents={<>{seat(1)}{arrow}{seat(2)}{arrow}{seat(3)}</>}
      onPlay={playCard} onDraw={()=>step(draw)} onPass={()=>step(pass)} onRefused={reason=>setNote(reason??'Wait for your turn.')}/>
    <div className="arc-message" aria-live={over?'off':'polite'}>{note||game.message+(yours&&!drawn&&game.message!==opening?' Your turn.':'')}</div>
    <GameAction result={over?winner===0?'You win!':names[winner]+' wins':null} victory={winner===0} detail={game.message} className="arc-secondary"
      onClick={async()=>{if(over||await ask('Start a new Uno game?','New game')){setGame(old=>start(old.wins));setWild(null);focus.restart();}}}>New game</GameAction>
    <div className="arc-score game-record">{game.wins.map((wins,i)=>names[i]+' '+wins+(wins===1?' win':' wins')).join(' · ')}</div>
  </main>;
}
