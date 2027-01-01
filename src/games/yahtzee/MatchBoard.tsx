import {useEffect,useRef,useState} from 'react';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {total} from './engine';
import type {Action,View} from '../../../server/src/yahtzee/match.mjs';
import {Dice,rollsLeft,Scorecard} from './parts';
import './style.css';

export default function YahtzeeMatchBoard({view,seat,names,canAct,over,submit,status,next}:MatchBoardProps<View,Action>){
  const {turn,dice,rolls,cards,last}=view,other=3-seat,yours=turn===seat&&!over;
  const position=JSON.stringify(view);
  const [shown,setShown]=useState(seat);
  // Dice chosen to hold stay on this device until the next roll sends them.
  const [draft,setDraft]=useState<{from:string;held:boolean[]}>();
  const held=draft?.from===position&&yours?draft.held:view.held;
  const root=useRef<HTMLDivElement>(null);
  const choosing=yours&&rolls>0,locked=yours&&!canAct;

  // As in solo: the control that was used may be gone, so focus moves to the next step and never to a category.
  const step=turn+':'+rolls,previous=useRef(step);
  useEffect(()=>{
    if(previous.current===step)return;
    previous.current=step;
    const active=document.activeElement;
    if(over||active&&active!==document.body&&!active.matches('.yahtzee-match :is(:disabled,.yh-scores)'))return;
    root.current?.querySelector<HTMLElement>(yours&&rolls<3?'.yh-roll':'.yh-card[data-own] .yh-scores')?.focus({preventScroll:true});
  },[step,over,yours,rolls]);

  const who=(at:number)=>at===seat?'You':names[at-1];
  const scored=last&&`${who(last.seat)} scored ${cards[last.seat-1].scores[last.category]} in ${last.category} with ${last.dice.join(' ')}`;
  const totals=`${total(cards[seat-1])} to ${total(cards[other-1])}`;
  const left=rollsLeft(3-rolls).slice(0,-1);
  const text=canAct
    ?rolls?[`Rolled ${dice.join(' ')}`,rolls===3?'Last roll, choose a score':left+', hold or score']:[scored,'Your turn',left]
    :over?[status,totals]
    :[yours?null:rolls?`${who(turn)} rolled ${dice.join(' ')}, ${left}`:scored,status];

  return <div ref={root} className="arc-game yahtzee-game yahtzee-match" data-over={over||undefined}>
    <Dice label={yours||over?'Dice':`${who(turn)}’s dice`} dice={over&&!rolls&&last?last.dice:dice} held={held} disabled={!choosing||rolls>=3} locked={locked}
      onHold={i=>setDraft({from:position,held:held.map((value,at)=>at===i?!value:value)})}/>
    <div className="yh-controls">{!over&&<button type="button" className="play arc-action yh-roll" tabIndex={0} disabled={yours&&rolls>=3} aria-disabled={!canAct||undefined}
      onClick={()=>{if(!canAct)return;setShown(seat);void submit({kind:'roll',held});}}>{rolls?'Roll again':'Roll dice'}</button>}
    <div className="yh-switch" role="group" aria-label="Scorecard shown">{[seat,other].map(at=>
      <button type="button" key={at} aria-pressed={shown===at} onClick={()=>setShown(at)}><span>{who(at)}</span> <b>{total(cards[at-1])}</b></button>)}</div></div>
    <div className="yh-cards">{[seat,other].map(at=><section key={at} className="yh-card" data-own={at===seat||undefined} data-shown={shown===at||undefined}>
      <h3><span>{who(at)}</span> <b>{total(cards[at-1])}</b></h3>
      <Scorecard label={at===seat?'Your scorecard':`${who(at)}’s scorecard`} card={cards[at-1]} last={last?.seat===at?last.category:undefined}
        dice={at===seat&&choosing?dice:undefined} locked={locked} onChoose={category=>{if(canAct)void submit({kind:'score',category});}}/>
    </section>)}</div>
    <MatchMessage position={position} status={canAct?undefined:status} over={over}>{text.filter(Boolean).join('. ')+'.'}</MatchMessage>
    {next(totals)}
  </div>;
}
