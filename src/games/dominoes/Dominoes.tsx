import {useEffect,useState} from 'react';
import {LearningTip} from '../../learning/Learning';
import {GameAction,Thinking} from '../../components/GameFeedback';
import {computerDelay} from '../../accessibility/preferences';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {computerPlay,deal,drawn,names,options,pass,pips,put,tileName,type DominoState,type End,type Tile} from './engine';
import {count,DominoBoard,DominoPlayer} from './DominoBoard';
import './style.css';

export function Dominoes({onBack:_}:{onBack:()=>void}){
  const [state,setState]=usePersistentState<DominoState>('arcade:dominoes:v1',deal);
  const [selected,setSelected]=useState<string|null>(null);
  const [note,setNote]=useState('');
  const {chain,left,right,turn,finished}=state,hand=state.hands[0];
  const focus=useBoardFocus(0,hand.length);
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

  function place(tile:Tile,end:End){
    setState(old=>old===state?put(old,tile.id,end):old);
    focus.leave(hand.indexOf(tile),'.dom-hand,.dom-ends');
  }
  const hint=()=>{
    if(over)return 'Review the remaining pips and start the next round.';
    if(!yours)return null;
    if(mustPass)return 'Pass. None of your tiles matches an open end.';
    const {tile,side}=moves.find(move=>move.tile.id===selected)??moves[0];
    return chain.length?`Try ${tileName(tile)} on the ${side} end. The matching pips fit the open end.`
      :`Try ${tileName(tile)}. Any tile is legal for the opening move.`;
  };
  const message=note
    ||(choosing?tileName(choosing)+' fits both ends. Choose one.':'')
    ||state.history+(!yours?'':mustPass?' No tile of yours fits, so pass.':' Your turn.');

  return <main className="arc-game arc-wide dom-game">
    <LearningTip tip={hint}/>
    {!yours&&!over&&<span aria-hidden="true"><Thinking label={names[turn]+' is thinking'}/></span>}
    <div className="dom-players">{names.map((name,seat)=><DominoPlayer key={name} name={name} active={turn===seat&&!over}
      left={over?count(pips(state.hands[seat]),'pip'):count(state.hands[seat].length,'tile')} passes={state.passed?.[seat]??0}/>)}</div>
    <DominoBoard chain={chain} left={left} right={right} hand={hand} last={state.last} moves={moves} yours={yours} over={over} focus={focus}
      opening={turn===0?'You open the round. Choose any tile.':names[turn]+' opens the round.'} selected={selected} setSelected={setSelected}
      onPlace={place} onPass={()=>setState(old=>old===state?pass(old):old)} onNote={setNote}/>
    <div className="arc-message" aria-live={over?'off':'polite'}>{message}</div>
    {over&&<GameAction result={finished===drawn?'Round drawn':finished===0?'You win!':names[finished]+' wins'} victory={finished===0}
      detail={state.history} onClick={()=>{setState(old=>({...deal(),round:old.round+1,scores:old.scores}));focus.restart();}}>Next round</GameAction>}
    <div className="arc-score">Round {state.round} · {names.map((name,seat)=>`${name} ${state.scores[seat]}`).join(' · ')}</div>
    <GameAction inProgress className="arc-secondary" onClick={()=>{setState(deal());focus.restart();}}>Reset match</GameAction>
  </main>;
}
