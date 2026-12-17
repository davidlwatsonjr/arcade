import { GameAction, SoloMenu } from '../../components/GameFeedback';
import {spokenCard} from '../../accessibility/cardSpeech';
import { useCardDrag } from '../../hooks/useCardDrag';
import {useContext, useEffect, useRef, useState, type MouseEvent} from 'react';
import {usePersistentState} from '../../hooks/usePersistentState';
import {createPortal} from 'react-dom';
import {SaveBlocked} from '../../cloud/local';
import {fresh,reveal,move,changeDrawCount,foundationSlots,foundationMoves,symbol,label,type Card,type State,type Pile} from './engine';

function Face({card}:{card:Card}) {
  return <span className={'sol-face '+(card.suit==='H'||card.suit==='D'?'red':'')}>
    <span>{label(card.rank)}{symbol(card.suit)}</span><b>{symbol(card.suit)}</b>
  </span>;
}

export function Solitaire({onBack}:{onBack:()=>void}) {
  const [game,setGame] = usePersistentState<State>('arcade:solitaire:v1',fresh);
  const [selected,setSelected] = useState<Pile|null>(null);
  const lastTap = useRef<{id:string; source:Pile; time:number}|null>(null);
  const slots = foundationSlots(game);
  const soloMenu = useContext(SoloMenu);
  const blocked = useContext(SaveBlocked);
  const drawCount = game.drawCount ?? 1;
  const nextDraw = drawCount===1 ? 3 : 1;
  const completed = Object.values(game.foundations).every(pile=>pile.length===13);
  const started = game.moves>0;
  const seconds = game.seconds ?? 0;
  useEffect(()=>{
    if (!started || completed || blocked) return;
    const timer = window.setInterval(()=>{
      if (document.hidden ||
          document.documentElement.classList.contains('arcade-screensaver-open') ||
          document.querySelector('dialog[open], [aria-modal="true"], #game-menu[aria-expanded="true"]')) return;
      setGame(old=>({...old,seconds:(old.seconds??0)+1}));
    },1000);
    return ()=>clearInterval(timer);
  },[started,completed,blocked,setGame]);

  function switchDrawCount() {
    if (started && !completed && !window.confirm('Start a new '+nextDraw+'-card draw deal? Current progress will be lost.')) return;
    lastTap.current = null;
    setSelected(null);
    setGame(old=>changeDrawCount(old,nextDraw));
  }

  function act(p:Pile):boolean {
    lastTap.current = null;
    if (selected) {
      const next = move(game,selected,p);
      if (next!==game) {
        setGame(next);
        setSelected(null);
        return true;
      }
      if (p.kind===selected.kind && p.index===selected.index) {
        setSelected(null);
        return false;
      }
    }
    const suit = slots[p.index];
    if ((p.kind==='waste' && game.waste.length) ||
        (p.kind==='tableau' && game.tableau[p.index][p.offset ?? game.tableau[p.index].length-1]?.up) ||
        (p.kind==='foundation' && suit)) setSelected(p);
    else setSelected(null);
    return false;
  }

  function clickCard(event:MouseEvent, source:Pile, card?:Card) {
    const previous = lastTap.current;
    const pointer = event.nativeEvent as MouseEvent['nativeEvent'] & {pointerType?:string};
    // Mobile browsers can report both taps as individual clicks.
    const isPointer = event.detail>0 || pointer.pointerType==='touch' || pointer.pointerType==='pen';
    const repeated = isPointer && card && previous?.id===card.id &&
      previous.source.kind===source.kind && previous.source.index===source.index &&
      previous.source.offset===source.offset &&
      (event.detail===2 || event.timeStamp-previous.time<=500);
    if (repeated) {
      const index = foundationMoves(game,source)[0];
      if (index!==undefined) {
        lastTap.current = null;
        setGame(move(game,source,{kind:'foundation',index}));
        setSelected(null);
        return;
      }
    }
    const moved = act(source);
    if (!moved && card && isPointer) {
      lastTap.current = {id:card.id,source,time:event.timeStamp};
    }
  }

  type DragValue = Pile | {kind:'stock'};
  const drag = useCardDrag<DragValue>((from,target) => {
    lastTap.current = null;
    if (from.kind==='stock') {
      if (target==='waste') setGame(reveal);
      setSelected(null);
      return;
    }
    const [kind,index] = target.split(':');
    if (kind!=='tableau' && kind!=='foundation') return;
    setGame(old => move(old,from,{kind,index:Number(index)}));
    setSelected(null);
  });

  const waste = game.waste.at(-1);
  const covered = drawCount===3 ? game.waste.slice(-3,-1) : [];
  const elapsed = Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  return <main className="arc-game arc-wide solitaire-game">
    <div className="arc-score">Moves {game.moves} · Games won {game.wins}
      <span className="sol-draw-count"> · Draw {drawCount}</span>
      <span className="game-timer" aria-label={'Time '+elapsed}> · {elapsed}</span>
    </div>
    {soloMenu && createPortal(
      <button type="button" className={started&&!completed?'end-match':undefined}
        disabled={blocked} onClick={switchDrawCount}>Switch to {nextDraw}-card draw</button>, soloMenu)}
    <div className="sol-top">
      <button {...drag.source({kind:'stock'},game.stock.length>0||game.waste.length>0)}
        className="sol-slot sol-stock" onClick={()=>{
          lastTap.current=null; setGame(reveal); setSelected(null);
        }} aria-label="Draw from stock">{game.stock.length?'✦':game.waste.length?'↻':'—'}</button>
      <button {...drag.target('waste')} {...drag.source({kind:'waste',index:0},!!waste)}
        className={'sol-slot '+(drawCount===3?'sol-waste-three ':'')+(selected?.kind==='waste'?'selected':'')}
        aria-label={waste?'Waste: '+spokenCard(waste.rank,waste.suit):'Empty waste'}
        onClick={event=>clickCard(event,{kind:'waste',index:0},waste)}>
        {waste && (drawCount===3 ? <span className="sol-waste-fan">
          {covered.map(card=><span key={card.id} className={'sol-waste-peek '+(card.suit==='H'||card.suit==='D'?'red':'')}>
            <span>{label(card.rank)}</span><span>{symbol(card.suit)}</span>
          </span>)}
          <span className="sol-waste-front"><Face card={waste}/></span>
        </span> : <Face card={waste}/>) }
      </button>
      <div className="sol-spacer"/>
      {slots.map((suit,i)=>{
        const card = suit ? game.foundations[suit].at(-1) : undefined;
        return <button {...drag.target('foundation:'+i)} {...drag.source({kind:'foundation',index:i},!!card)}
          key={i} className={'sol-slot '+(selected?.kind==='foundation'&&selected.index===i?'selected':'')}
          onClick={()=>act({kind:'foundation',index:i})}
          aria-label={'Foundation '+(i+1)+(card?', '+spokenCard(card.rank,card.suit):', empty')}>
          {card?<Face card={card}/>:<span aria-hidden="true">A</span>}
        </button>;
      })}
    </div>
    <div className="sol-tableau">
      {game.tableau.map((pile,col)=><div {...drag.target('tableau:'+col)} className="sol-column" key={col}>
        <button className="sol-empty" onClick={()=>act({kind:'tableau',index:col})} aria-label={'Empty tableau '+(col+1)}/>
        {pile.map((card,i)=><button {...drag.source({kind:'tableau',index:col,offset:i},card.up)}
          style={{top:i*27}} key={card.id}
          className={'sol-table-card '+(card.up?'':'down')+' '+(selected?.kind==='tableau'&&selected.index===col&&selected.offset===i?'selected':'')}
          onClick={event=>clickCard(event,{kind:'tableau',index:col,offset:i},card)}
          disabled={!card.up} aria-label={card.up?spokenCard(card.rank,card.suit):'Face down card'}>
          {card.up?<Face card={card}/>:<span>✦</span>}
        </button>)}
      </div>)}
    </div>
    <div className="arc-message" aria-live="polite">{completed?'You won!':selected?'Now choose a destination':'Select a card or draw from the deck'}</div>
    <GameAction inProgress={game.moves>0} result={completed?'You win!':null} victory={true}
      className="play arc-action" onClick={()=>{
        lastTap.current=null; setGame(fresh(Math.random,game.wins,drawCount)); setSelected(null);
      }}>New deal</GameAction>
  </main>;
}
