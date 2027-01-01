import type { MatchBoardProps } from '../../multiplayer/boards';
import { MatchMessage } from '../../multiplayer/MatchMessage';
import { useBoardFocus } from '../../hooks/useBoardFocus';
import type { Action, View } from '../../../server/src/memory/match.mjs';
import { names as symbolNames } from './engine';
import { MemoryBoard } from './MemoryBoard';
import './style.css';

export default function MemoryMatchBoard({view,seat,names,canAct,over,submit,status,next}: MatchBoardProps<View,Action>) {
  const {turn,tiles,open,pairs,last}=view,other=3-seat,opponent=names[other-1];
  const focus=useBoardFocus(0,tiles.length);
  const name=(tile:number)=>symbolNames[tiles[tile]!],count=(at:number)=>pairs[at-1].length/2;
  const wonBy=(tile:number)=>pairs.findIndex(won=>won.includes(tile))+1;

  function latest() {
    if(open.length===1)return turn===seat?`Tile ${open[0]+1} is ${name(open[0])}. Find its match`:`${opponent} turned over ${name(open[0])}`;
    if(!last)return null;
    const who=last.seat===seat?'You':opponent,[first,second]=last.tiles;
    if(last.pair)return `${who} found the ${name(first)} pair`;
    return `${who} turned over ${name(first)} and ${name(second)}, no match`;
  }
  const totals=`${count(seat)} to ${count(other)} pairs`;
  const text=over?[status,totals]
    // Sending or offline on your own turn: the last tiles were already told.
    :[canAct||turn!==seat?latest():null,canAct&&open.length===1?null:canAct&&last?.pair&&last.seat===seat?'Your turn again':status];
  return <div className="memory-game memory-match" data-size={tiles.length}>
    <div className="memory-score" role="group" aria-label="Pairs">{[seat,other].map(at=>
      <div key={at} data-turn={!over&&turn===at||undefined}><strong>{count(at)}</strong><span>{at===seat?'You':opponent}{!over&&turn===at?' · turn':''}</span></div>)}</div>
    <MemoryBoard focus={focus} tiles={tiles} open={open} matched={i=>wonBy(i)>0} complete={over}
      owner={i=>wonBy(i)===seat?{name:'you',mark:'✓'}:{name:opponent,mark:[...opponent][0].toUpperCase()}}
      blocked={i=>!canAct||open.length===1&&open[0]===i} onFlip={tile=>void submit({kind:'flip',tile})}/>
    <MatchMessage position={JSON.stringify(view)} status={canAct?undefined:status} over={over}>{text.filter(Boolean).join('. ')}.</MatchMessage>
    {next(totals)}
  </div>;
}
