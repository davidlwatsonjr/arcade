import {useEffect,useRef,type ReactNode} from 'react';
import {Modal} from '../../components/Modal';
import type {useBoardFocus} from '../../hooks/useBoardFocus';
import {useCardDrag} from '../../hooks/useCardDrag';
import {canPlay,cardName,colors,label,whyNot,type Card,type Color,type Position} from './engine';

const upper=(text:string)=>text[0].toUpperCase()+text.slice(1);
/** The printed card. Its spoken name comes from the button or text around it. */
const Face=({card}:{card:Card})=><span aria-hidden="true" className={'ex-uno-card '+(card.color||'wild')}><b>{label(card)}</b><small>{card.color||'WILD'}</small></span>;

/** Another player: the name, how many cards are left and whether it is their turn. */
export function UnoSeat({name,count,active}:{name:string;count:number;active:boolean}){
  return <div className={'uno-seat '+(active?'active':'')}>
    <strong>{name}</strong><small>{count} {count===1?'card':'cards'}</small>
    <span className="ex-uno-backs" aria-hidden="true">{Array.from({length:Math.min(count,4)},(_,i)=><i key={i}>✦</i>)}</span>
    {count===1?<b>UNO!</b>:active&&<em>Playing</em>}
  </div>;
}

/** The table, your hand and the turn's buttons, in solo and in a match. `game` has your hand as `hands[0]`. */
export function UnoBoard({game,stock,yours,over,focus,wild,setWild,opponents,onPlay,onDraw,onPass,onRefused}:{
  game:Position; stock:number; yours:boolean; over:boolean; focus:ReturnType<typeof useBoardFocus>; opponents:ReactNode;
  /** The wild card that waits for its color. */
  wild:number|null; setWild:(id:number|null)=>void;
  onPlay:(card:Card,color?:Color)=>void; onDraw:()=>void; onPass:()=>void;
  /** A card was chosen that cannot be played, with the reason, or null when it is not your turn. */
  onRefused:(reason:string|null)=>void;
}){
  const table=useRef<HTMLDivElement>(null),wildTrigger=useRef<HTMLElement|null>(null);
  const hand=game.hands[0],top=game.discard[game.discard.length-1];
  const drawn=yours?hand.find(card=>card.id===game.drawnId):undefined;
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
    const reason=yours?whyNot(game,card):null;
    if(!yours||reason){onRefused(reason);return;}
    if(card.color===null){
      wildTrigger.current=document.querySelector<HTMLElement>(`[data-uno-card="${card.id}"]`);
      setWild(card.id);
      return;
    }
    onPlay(card);
  }
  const drag=useCardDrag<Card>((card,target)=>{if(target==='discard')choose(card);});

  return <>
    <div className="ex-uno-table" tabIndex={-1} ref={table} role="group" aria-label="Uno table">
      <div className="uno-opponents">{opponents}</div>
      <div className="ex-uno-center" {...drag.target('discard',yours&&wild===null)}>
        <Face card={top}/>
        <span className="sr-only">Top card: {cardName(top)}.</span>
        <p>Current color: <strong className={'uno-now '+game.color}>{game.color.toUpperCase()}</strong></p>
        <small>{stock} cards in stock</small>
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
          onClick={()=>{onPlay(wildCard,choice);closeWild(true);}}><span aria-hidden="true" className="uno-color-dot"/>{choice}</button>)}</div>
      </div>
    </Modal>}
    {!over&&<div className="ex-actions">
      {drawn&&<button type="button" className="uno-play-drawn" onClick={()=>choose(drawn)}>Play {cardName(drawn)}</button>}
      {/* One button in both steps, so it never drops the keyboard focus. */}
      <button type="button" aria-disabled={!yours||undefined} onClick={()=>{if(yours)(drawn?onPass:onDraw)();}}>{drawn?'Pass':'Draw one'}</button>
    </div>}
  </>;
}
