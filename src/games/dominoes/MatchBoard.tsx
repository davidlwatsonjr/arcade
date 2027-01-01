import {useEffect,useState} from 'react';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {options} from '../../../server/src/dominoes/engine.mjs';
import type {Action,View} from '../../../server/src/dominoes/match.mjs';
import {count,DominoBoard,DominoPlayer} from './DominoBoard';
import {tileName,type End,type Tile} from './engine';
import './style.css';

export default function DominoesMatchBoard({view,seat,names,canAct,over,submit,status,next}:MatchBoardProps<View,Action>){
  const {turn,hand,other,chain,left,right,last,pips}=view,opponent=names[2-seat];
  const [selected,setSelected]=useState<string|null>(null),[note,setNote]=useState('');
  const focus=useBoardFocus(0,hand.length),position=JSON.stringify(view);
  useEffect(()=>{setNote('');setSelected(null);},[position]);
  const moves=canAct?options(view,hand):[],choosing=canAct&&hand.find(tile=>tile.id===selected);

  async function place(tile:Tile,end:End){
    const at=hand.indexOf(tile);
    await submit({kind:'play',tile:tile.id,end});
    // The tile and its button are gone once it was placed. The tile next to it takes the focus.
    requestAnimationFrame(()=>{
      if(!document.activeElement||document.activeElement===document.body)focus.focus(Math.max(0,Math.min(at,hand.length-2)));
    });
  }

  function latest(){
    if(!last)return null;
    const who=last.seat===seat?'You':opponent;
    if(last.kind==='pass')return `${who} passed`;
    const placed=chain.find(tile=>tile.id===last.tile)!;
    return `${who} played ${tileName(placed)}${chain.length>1?` on the ${last.end}`:''}`;
  }
  const blocked=pips&&last?.kind==='pass'?`Blocked with ${pips[seat-1]} to ${pips[2-seat]} pips`:null;
  const text=over?[latest(),blocked,status]
    // Sending or offline on your own turn: the last tile was already told.
    :[canAct||turn!==seat?latest():null,canAct&&!moves.length?'No tile of yours fits, so pass':status];
  const remains=(tiles:number,at:number)=>pips?count(pips[at-1],'pip'):count(tiles,'tile');

  return <div className="dom-game dom-match">
    <div className="dom-players">
      <DominoPlayer name="You" active={turn===seat&&!over} left={remains(hand.length,seat)}/>
      <DominoPlayer name={opponent} active={turn!==seat&&!over} left={remains(other,3-seat)}/>
    </div>
    <DominoBoard chain={chain} left={left} right={right} hand={hand} last={last?.kind==='play'?last.tile:undefined} moves={moves} yours={canAct} over={over} focus={focus}
      opening={over?'No tile was played.':turn===seat?'You open the round. Choose any tile.':`${opponent} opens the round.`} selected={selected} setSelected={setSelected}
      onPlace={(tile,end)=>void place(tile,end)} onPass={()=>void submit({kind:'pass'})} onNote={text=>setNote(canAct?text:'')}/>
    <MatchMessage position={position} status={canAct?undefined:status} over={over}>
      {note||(choosing?`${tileName(choosing)} fits both ends. Choose one.`:text.filter(Boolean).join('. ')+'.')}
    </MatchMessage>
    {next(view.result?blocked??latest()??undefined:undefined)}
  </div>;
}
