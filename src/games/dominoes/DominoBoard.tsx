import {useEffect,useRef} from 'react';
import type {useBoardFocus} from '../../hooks/useBoardFocus';
import {useCardDrag} from '../../hooks/useCardDrag';
import {mismatch,tileName,type End,type Tile} from './engine';

export const count=(n:number,word:string)=>n+' '+word+(n===1?'':word==='pass'?'es':'s');
// Where the dots of each number sit in a 3 by 3 grid.
const dots=[[],[4],[2,6],[2,4,6],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
const half=(n:number,x:number,y:number)=>dots[n].map(at=><circle key={at} cx={x+7+at%3*8} cy={y+7+Math.floor(at/3)*8} r="2.9"/>);

/** A tile's picture: upright in a hand, lying down in the chain. */
function Face({tile,flat=false}:{tile:Tile;flat?:boolean}){
  return <svg className="dom-face" viewBox={flat?'0 0 61 30':'0 0 30 61'} aria-hidden="true">
    {half(tile.a,0,0)}{flat?half(tile.b,31,0):half(tile.b,0,31)}
    <path d={flat?'M30.5 4v22':'M4 30.5h22'}/>
  </svg>;
}

/** A player: the name, what is left in the hand and, in solo, how often they passed. */
export function DominoPlayer({name,active,left,passes}:{name:string;active:boolean;left:string;passes?:number}){
  return <div className={active?'active':''}>
    <strong>{active&&<><span aria-hidden="true">▸ </span><span className="sr-only">To play: </span></>}{name}</strong>
    <span>{left}</span>
    {passes!==undefined&&<span>{passes?count(passes,'pass'):'\u00a0'}</span>}
  </div>;
}

/** The chain, its two ends and your tiles, in solo and in a match. */
export function DominoBoard({chain,left,right,hand,last,moves,yours,over,opening,focus,selected,setSelected,onPlace,onPass,onNote}:{
  chain:Tile[]; left:number|null; right:number|null; hand:Tile[];
  /** The ID of the tile that was placed last. */
  last?:string;
  /** What you can place now. Empty when it is not your turn. */
  moves:{tile:Tile;side:End}[];
  yours:boolean; over:boolean; opening:string; focus:ReturnType<typeof useBoardFocus>;
  /** The tile that fits both ends and waits for one of them. */
  selected:string|null; setSelected:(id:string|null)=>void;
  onPlace:(tile:Tile,end:End)=>void; onPass:()=>void; onNote:(text:string)=>void;
}){
  const leftEnd=useRef<HTMLButtonElement>(null);
  const mustPass=yours&&!moves.length,choosing=yours?hand.find(tile=>tile.id===selected):undefined;
  // A tile that fits both ends asks for one of them. Every answer from the API has new tile objects, so go by the ID.
  useEffect(()=>{if(choosing)leftEnd.current?.focus({preventScroll:true});},[choosing?.id]);

  function choose(tile:Tile,toggle=true){
    if(over)return;
    const ends=moves.filter(move=>move.tile.id===tile.id);
    if(!ends.length){setSelected(null);onNote(yours?mismatch({left,right},tile):'Wait for your turn.');return;}
    if(ends.length===1)onPlace(tile,ends[0].side);
    else{onNote('');setSelected(toggle&&selected===tile.id?null:tile.id);}
  }
  const drag=useCardDrag<Tile>((tile,target)=>{
    if(!yours)return;
    if(target==='chain'){choose(tile,false);return;}
    if(moves.some(move=>move.tile.id===tile.id&&move.side===target))onPlace(tile,target as End);
    else onNote(`${tileName(tile)} does not match the ${target} end, ${target==='left'?left:right}.`);
  });
  function cancel(){
    const at=hand.findIndex(tile=>tile.id===selected);
    setSelected(null);
    if(at>=0)focus.focus(at);
  }
  const end=(side:End)=>{
    const value=side==='left'?left:right,arrow=<span aria-hidden="true">{side==='left'?'◀':'▶'}</span>;
    if(value===null)return null;
    const text=<>{side==='left'&&arrow} {choosing?'Place':''} {choosing?side:side==='left'?'Left end':'Right end'}: <b>{value}</b> {side==='right'&&arrow}</>;
    return choosing
      ?<button type="button" ref={side==='left'?leftEnd:undefined} {...drag.target(side)}
        onKeyDown={event=>{if(event.repeat&&event.key!=='Tab')event.preventDefault();}} onClick={()=>onPlace(choosing,side)}>{text}</button>
      :<span className="dom-end" {...drag.target(side,yours)}>{text}</span>;
  };

  return <>
    <div className="dom-table" {...drag.target('chain',yours)}>
      {chain.length
        ?<div className="dom-chain" role="img" aria-label={`Chain of ${count(chain.length,'tile')}: ${chain.map(tileName).join(', ')}`}>
          {chain.map(tile=><span key={tile.id} className={'dom-tile small'+(tile.id===last?' last':'')}><Face tile={tile} flat/></span>)}
        </div>
        :<p className="dom-chain">{opening}</p>}
      <div className="dom-ends" onKeyDown={event=>{if(event.key==='Escape'&&choosing){event.stopPropagation();cancel();}}}>
        {end('left')}
        {mustPass&&<button type="button" className="play" onClick={()=>{onPass();focus.focus(0);}}>Pass</button>}
        {end('right')}
      </div>
    </div>
    <h2 className="arc-subtitle">Your tiles</h2>
    <div ref={focus.board} className="dom-hand" role="group" aria-label="Your tiles. Use the arrow keys to move between tiles.">
      {hand.map((tile,i)=>{
        const fits=moves.some(move=>move.tile.id===tile.id);
        return <button type="button" key={tile.id} {...drag.source(tile,fits)} {...focus.square(i)}
          aria-disabled={!fits||undefined} aria-pressed={tile===choosing||undefined}
          className={'dom-tile'+(tile===choosing?' selected':'')+(!yours?'':fits?' fits play-tick':' closed')}
          onClick={()=>{focus.setActive(i);choose(tile);}}><Face tile={tile}/>
          <span className="sr-only">{tileName(tile)+(yours?fits?', can be played':', cannot be played':'')}</span></button>;
      })}
    </div>
  </>;
}
