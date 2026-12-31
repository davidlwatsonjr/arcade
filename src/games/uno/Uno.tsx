import {useEffect,useRef,useState} from 'react';
import {useConfirm} from '../../components/confirm';
import {LearningTip} from '../../learning/Learning';
import {Modal} from '../../components/Modal';
import {GameAction,Thinking} from '../../components/GameFeedback';
import {computerDelay} from '../../accessibility/preferences';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {useCardDrag} from '../../hooks/useCardDrag';
import {usePersistentState} from '../../hooks/usePersistentState';
import {useProfileState} from '../../hooks/useProfileState';
import {canPlay,cardName,colors,draw,label,names,opening,pass,play,start,whyNot,type Card,type Color,type State} from './engine';
import {act,computer,type Level,type Move} from './computer';
import type {Question} from './computer.worker';
import './style.css';

const upper=(text:string)=>text[0].toUpperCase()+text.slice(1);
/** The printed card. Its spoken name comes from the button or text around it. */
const Face=({card}:{card:Card})=><span aria-hidden="true" className={'ex-uno-card '+(card.color||'wild')}><b>{label(card)}</b><small>{card.color||'WILD'}</small></span>;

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
  const table=useRef<HTMLDivElement>(null),wildTrigger=useRef<HTMLElement|null>(null);
  const {hands,turn,winner,drawnId,direction,color}=game,hand=hands[0];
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

  const wildCard=wild===null?undefined:hand.find(card=>card.id===wild&&card.color===null);
  const choosing=yours&&!!wildCard&&canPlay(game,wildCard);
  function closeWild(played=false){
    setWild(null);
    requestAnimationFrame(()=>{
      const trigger=wildTrigger.current;
      if(!played&&trigger?.isConnected)trigger.focus({preventScroll:true});
      else table.current?.focus({preventScroll:true});
      wildTrigger.current=null;
    });
  }
  useEffect(()=>{if(wild!==null&&!choosing)closeWild(true);},[wild,choosing]);

  function choose(card:Card){
    if(over)return;
    const reason=yours?whyNot(game,card):'Wait for your turn.';
    if(reason){setNote(reason);return;}
    if(card.color===null){
      wildTrigger.current=document.querySelector<HTMLElement>(`[data-uno-card="${card.id}"]`);
      setWild(card.id);
      return;
    }
    // The played card leaves the hand, so its neighbor takes the focus.
    const place=Math.max(0,Math.min(hand.indexOf(card),hand.length-2));
    const focused=!!document.activeElement?.closest('.ex-uno-hand,.uno-play-drawn');
    setGame(old=>old===game?play(old,card.id):old);
    focus.setActive(place);
    if(focused)requestAnimationFrame(()=>focus.focus(place));
  }
  const drag=useCardDrag<Card>((card,target)=>{if(target==='discard')choose(card);});
  function step(change:(state:State)=>State){setGame(old=>old===game?change(old):old);}

  const hint=()=>{
    if(over)return 'Review remaining cards before playing again.';
    if(!yours)return null;
    if(wild!==null)return 'Choose the color most common in your remaining hand.';
    const cards=hand.filter(card=>canPlay(game,card)),card=cards.find(c=>c.color!==null)??cards[0];
    return card?`Try ${cardName(card)}. Match the current color or value, or use a legal wild.`
      :'Draw a card; no card in your hand matches the active play.';
  };
  const seat=(who:1|2|3)=>{
    const count=hands[who].length,active=turn===who&&!over;
    return <div key={who} className={'uno-seat '+(active?'active':'')}>
      <strong>{names[who]}</strong><small>{count} {count===1?'card':'cards'}</small>
      <span className="ex-uno-backs" aria-hidden="true">{hands[who].slice(0,4).map(card=><i key={card.id}>✦</i>)}</span>
      {count===1?<b>UNO!</b>:active&&<em>Playing</em>}
    </div>;
  };
  const arrow=<span className="uno-arrow" aria-hidden="true">{direction===1?'→':'←'}</span>;

  return <main className="arc-game arc-wide uno-game">
    <LearningTip tip={hint}/>
    {!yours&&!over&&<span aria-hidden="true"><Thinking label={names[turn]+' is thinking'}/></span>}
    <div className="arc-score uno-turn">{over?winner===0?'You win':names[winner]+' wins':yours?'Your turn':names[turn]+"'s turn"} · {direction===1?'Clockwise ↻':'Counterclockwise ↺'}</div>
    <div className="ex-uno-table" tabIndex={-1} ref={table} role="group" aria-label="Uno table">
      <div className="uno-opponents">{seat(1)}{arrow}{seat(2)}{arrow}{seat(3)}</div>
      <div className="ex-uno-center" {...drag.target('discard',yours&&wild===null)}>
        <Face card={game.discard[game.discard.length-1]}/>
        <span className="sr-only">Top card: {cardName(game.discard[game.discard.length-1])}.</span>
        <p>Current color: <strong className={'uno-now '+color}>{color.toUpperCase()}</strong></p>
        <small>{game.stock.length} cards in stock</small>
      </div>
    </div>
    <h2 className="arc-subtitle">Your cards · {hand.length}{hand.length===1?' · UNO!':''}</h2>
    <div ref={focus.board} className="ex-uno-hand" role="group" aria-label="Your cards. Use the arrow keys to move between cards.">
      {hand.map((card,i)=>{
        const open=yours&&canPlay(game,card),justDrawn=card===drawn;
        return <button type="button" key={card.id} data-uno-card={card.id} {...drag.source(card,open&&wild===null)}
          {...focus.square(i)} aria-disabled={!open||undefined}
          className={!yours?undefined:open?'open play-tick':'closed'}
          onClick={()=>{focus.setActive(i);choose(card);}}><Face card={card}/>
          <span className="sr-only">{upper(cardName(card))+(justDrawn?', just drawn':'')+(yours?open?', can be played':', cannot be played':'')}</span></button>;
      })}
    </div>
    {choosing&&wildCard&&<Modal id="uno-color-picker" title="Choose the new color" closeLabel="Cancel color choice" footerLabel="Cancel" onClose={()=>closeWild()}>
      <div className="settings-dialog-body uno-color-body">
        <div className="uno-choice-preview"><Face card={wildCard}/><p>Choose the color for the next player.</p></div>
        <div className="uno-color-options">{colors.map(choice=><button type="button" key={choice} className={'uno-color-option '+choice}
          onClick={()=>{step(old=>play(old,wildCard.id,choice as Color));closeWild(true);}}><span aria-hidden="true" className="uno-color-dot"/>{choice}</button>)}</div>
      </div>
    </Modal>}
    {!over&&<div className="ex-actions">
      {drawn&&<button type="button" className="uno-play-drawn" onClick={()=>choose(drawn)}>Play {cardName(drawn)}</button>}
      {/* One button in both steps, so it never drops the keyboard focus. */}
      <button type="button" aria-disabled={!yours||undefined} onClick={()=>{if(yours)step(drawn?pass:draw);}}>{drawn?'Pass':'Draw one'}</button>
    </div>}
    <div className="arc-message" aria-live={over?'off':'polite'}>{note||game.message+(yours&&!drawn&&game.message!==opening?' Your turn.':'')}</div>
    <GameAction result={over?winner===0?'You win!':names[winner]+' wins':null} victory={winner===0} detail={game.message} className="arc-secondary"
      onClick={async()=>{if(over||await ask('Start a new Uno game?','New game')){setGame(old=>start(old.wins));setWild(null);focus.restart();}}}>New game</GameAction>
    <div className="arc-score game-record">{game.wins.map((wins,i)=>names[i]+' '+wins+(wins===1?' win':' wins')).join(' · ')}</div>
  </main>;
}
