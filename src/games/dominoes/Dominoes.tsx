import {useEffect,useRef,useState} from 'react';
import {LearningTip} from '../../learning/Learning';
import {GameAction,Thinking} from '../../components/GameFeedback';
import {computerDelay} from '../../accessibility/preferences';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {useCardDrag} from '../../hooks/useCardDrag';
import {usePersistentState} from '../../hooks/usePersistentState';
import {computerPlay,deal,drawn,names,options,pass,pips,put,tileName,whyNot,type DominoState,type Tile} from './engine';
import './style.css';

type End='left'|'right';
const count=(n:number,word:string)=>n+' '+word+(n===1?'':word==='pass'?'es':'s');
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

export function Dominoes({onBack:_}:{onBack:()=>void}){
  const [state,setState]=usePersistentState<DominoState>('arcade:dominoes:v1',deal);
  const [selected,setSelected]=useState<string|null>(null);
  const [note,setNote]=useState('');
  const {chain,left,right,turn,finished}=state,hand=state.hands[0];
  const focus=useBoardFocus(0,hand.length),leftEnd=useRef<HTMLButtonElement>(null);
  const over=finished!==null,yours=turn===0&&!over;
  const moves=yours?options(state):[];
  const mustPass=yours&&!moves.length;
  const choosing=yours?hand.find(tile=>tile.id===selected):undefined;

  useEffect(()=>{
    if(turn===0||over)return;
    const timer=setTimeout(()=>setState(old=>old===state?computerPlay(old):old),computerDelay(400));
    return()=>clearTimeout(timer);
  },[state,turn,over,setState]);
  useEffect(()=>{setNote('');setSelected(null);},[state]);
  // A tile that fits both ends asks for one of them.
  useEffect(()=>{if(choosing)leftEnd.current?.focus({preventScroll:true});},[choosing]);

  function place(tile:Tile,end:End){
    const at=Math.max(0,Math.min(hand.indexOf(tile),hand.length-2));
    const focused=!!document.activeElement?.closest('.dom-hand,.dom-ends');
    setState(old=>old===state?put(old,tile.id,end):old);
    focus.setActive(at);
    if(focused)requestAnimationFrame(()=>focus.focus(at));
  }
  function choose(tile:Tile){
    if(over)return;
    const reason=yours?whyNot(state,tile):'Wait for your turn.';
    if(reason){setSelected(null);setNote(reason);return;}
    const ends=moves.filter(move=>move.tile.id===tile.id);
    if(ends.length===1)place(tile,ends[0].side);
    else{setNote('');setSelected(selected===tile.id?null:tile.id);}
  }
  const drag=useCardDrag<Tile>((tile,target)=>{
    if(!yours)return;
    if(target==='chain'){choose(tile);return;}
    if(moves.some(move=>move.tile.id===tile.id&&move.side===target))place(tile,target as End);
    else setNote(`${tileName(tile)} does not match the ${target} end, ${target==='left'?left:right}.`);
  });
  function cancel(){
    const at=hand.findIndex(tile=>tile.id===selected);
    setSelected(null);
    if(at>=0)focus.focus(at);
  }

  const hint=()=>{
    if(over)return 'Review the remaining pips and start the next round.';
    if(!yours)return null;
    if(mustPass)return 'Pass. None of your tiles matches an open end.';
    const {tile,side}=moves.find(move=>move.tile.id===selected)??moves[0];
    return chain.length?`Try ${tileName(tile)} on the ${side} end. The matching pips fit the open end.`
      :`Try ${tileName(tile)}. Any tile is legal for the opening move.`;
  };
  const end=(side:End)=>{
    const value=side==='left'?left:right,arrow=<span aria-hidden="true">{side==='left'?'◀':'▶'}</span>;
    if(value===null)return null;
    const text=<>{side==='left'&&arrow} {choosing?'Place':''} {choosing?side:side==='left'?'Left end':'Right end'}: <b>{value}</b> {side==='right'&&arrow}</>;
    return choosing
      ?<button type="button" ref={side==='left'?leftEnd:undefined} onClick={()=>place(choosing,side)}>{text}</button>
      :<span className="dom-end" {...drag.target(side,yours)}>{text}</span>;
  };
  const message=note
    ||(choosing?tileName(choosing)+' fits both ends. Choose one.':'')
    ||state.history+(!yours?'':mustPass?' No tile of yours fits, so pass.':' Your turn.');

  return <main className="arc-game arc-wide dom-game">
    <LearningTip tip={hint}/>
    {!yours&&!over&&<span aria-hidden="true"><Thinking label={names[turn]+' is thinking'}/></span>}
    <div className="dom-players">{names.map((name,seat)=>{
      const active=turn===seat&&!over,passes=state.passed?.[seat]??0;
      return <div key={name} className={active?'active':''}>
        <strong>{active&&<><span aria-hidden="true">▸ </span><span className="sr-only">To play: </span></>}{name}</strong>
        <span>{count(state.hands[seat].length,'tile')}</span>
        <span>{over?count(pips(state.hands[seat]),'pip'):passes?count(passes,'pass'):'\u00a0'}</span>
      </div>;
    })}</div>
    <div className="dom-table" {...drag.target('chain',yours)}>
      {chain.length
        ?<div className="dom-chain" role="img" aria-label={`Chain of ${count(chain.length,'tile')}: ${chain.map(tileName).join(', ')}`}>
          {chain.map(tile=><span key={tile.id} className={'dom-tile small'+(tile.id===state.last?' last':'')}><Face tile={tile} flat/></span>)}
        </div>
        :<p className="dom-chain">{turn===0?'You open the round. Choose any tile.':names[turn]+' opens the round.'}</p>}
      <div className="dom-ends" onKeyDown={event=>{if(event.key==='Escape'&&choosing){event.stopPropagation();cancel();}}}>
        {end('left')}
        {mustPass&&<button type="button" className="play" onClick={()=>{setState(old=>old===state?pass(old):old);focus.focus(0);}}>Pass</button>}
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
    <div className="arc-message" aria-live={over?'off':'polite'}>{message}</div>
    <GameAction result={over?finished===drawn?'Round drawn':finished===0?'You win!':names[finished]+' wins':null} victory={finished===0}
      detail={state.history} onClick={()=>{setState(old=>({...deal(),round:old.round+1,scores:old.scores}));focus.restart();}}>Next round</GameAction>
    <div className="arc-score">Round {state.round} · {names.map((name,seat)=>`${name} ${state.scores[seat]}`).join(' · ')}</div>
    <GameAction inProgress className="arc-secondary" onClick={()=>{setState(deal());focus.restart();}}>Reset match</GameAction>
  </main>;
}
