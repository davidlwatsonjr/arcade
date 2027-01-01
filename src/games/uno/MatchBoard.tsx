import {useEffect,useRef,useState} from 'react';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import type {Action,Event,View} from '../../../server/src/uno/match.mjs';
import {cardName,type Card,type Color} from './engine';
import {UnoBoard,UnoSeat} from './UnoBoard';
import './style.css';

export default function UnoMatchBoard({view,seat,names,canAct,over,submit,status,next}:MatchBoardProps<View,Action>){
  const {turn,hand,other,stock,top,color,drawnId,last,result}=view,opponent=names[2-seat];
  const [wild,setWild]=useState<number|null>(null),[note,setNote]=useState('');
  const focus=useBoardFocus(0,hand.length),position=JSON.stringify(view);
  useEffect(()=>setNote(''),[position]);

  // A player can act several times in a row. Tell only what is new since the board last changed.
  const told=useRef<{position:string;from:number;last:Event[]}>({position:'',from:0,last:[]}),before=told.current;
  if(before.position!==position){
    // This device can have missed turns. Then the list is a new one, even when the same player made it.
    const more=last.length>before.last.length&&before.last.every((event,i)=>JSON.stringify(event)===JSON.stringify(last[i]));
    told.current={position,from:more?before.last.length:0,last};
  }

  async function play(card:Card,chosen?:Color){
    const at=hand.indexOf(card);
    await submit({kind:'play',card:card.id,...(chosen&&{color:chosen})});
    // The card and its button are gone once it was played. The card next to it takes the focus.
    requestAnimationFrame(()=>{
      if(!document.activeElement||document.activeElement===document.body)focus.focus(Math.max(0,Math.min(at,hand.length-2)));
    });
  }

  function tell(event:Event){
    const yours=event.seat===seat,who=yours?'You':opponent,missing=yours?`${opponent} misses a turn`:'You miss a turn';
    if(event.kind==='pass')return `${who} passed`;
    if(event.kind==='draw'){
      const drawn=hand.find(card=>card.id===event.cards?.[0]);
      if(!event.drew)return `${who} could not draw, because no cards are left`;
      if(!yours)return `${who} drew a card${event.passed?' and passed':''}`;
      return `You drew ${drawn?cardName(drawn):'a card'}${event.passed?'. It cannot be played':''}`;
    }
    const {card,drew}=event,played=`${who} played ${cardName(card)}${card.color===null?` and chose ${event.color}`:''}`;
    if(drew!==undefined)return `${played}. ${yours?`${opponent} draws ${drew} and misses a turn`:`You draw ${drew} and miss a turn`}`;
    return !result&&(card.kind==='skip'||card.kind==='reverse')?`${played}. ${missing}`:played;
  }
  const news=last.slice(told.current.from).map(tell),latest=last[last.length-1];
  if(latest?.kind==='play'&&(latest.seat===seat?hand.length:other)===1)news.push(latest.seat===seat?'You have one card left':`${opponent} has one card left`);
  const text=over?[...news,status]
    // Sending or offline on your own turn: the latest cards were already told.
    :[...(canAct||turn!==seat?news:[]),canAct&&drawnId!==null?'Play it or pass':status];

  return <div className="uno-game uno-match">
    <UnoBoard game={{hands:[hand],discard:[top],color,turn:0,drawnId}} stock={stock} yours={canAct} over={over} focus={focus} wild={wild} setWild={setWild}
      opponents={<UnoSeat name={opponent} count={other} active={turn!==seat&&!over}/>}
      onPlay={(card,chosen)=>void play(card,chosen)} onDraw={()=>void submit({kind:'draw'})} onPass={()=>void submit({kind:'pass'})}
      onRefused={reason=>setNote(reason??'')}/>
    <MatchMessage position={position} status={canAct?undefined:status} over={over}>{note||text.join('. ')+'.'}</MatchMessage>
    {next(result&&latest?tell(latest):undefined)}
  </div>;
}
