import {useEffect,useState} from 'react';
import {LearningTip} from '../../learning/Learning';
import {GameAction,Thinking} from '../../components/GameFeedback';
import {computerDelay} from '../../accessibility/preferences';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {hasGameInProgress} from '../../lobby/progress';
import {WinningScore} from '../../components/WinningScore';
import {computerPlay,deal,drawn,gameWinner,names,newGame,nextRound,options,pass,pips,put,targetOf,targets,tileName,type DominoState,type End,type Tile} from './engine';
import {count,DominoBoard,DominoPlayer} from './DominoBoard';
import './style.css';

export function Dominoes({onBack:_}:{onBack:()=>void}){
  const [state,setState]=usePersistentState<DominoState>('arcade:dominoes:v1',deal);
  const [selected,setSelected]=useState<string|null>(null);
  const [note,setNote]=useState('');
  const {chain,left,right,turn,finished}=state,hand=state.hands[0];
  const focus=useBoardFocus(0,hand.length);
  const target=targetOf(state),winner=gameWinner(state);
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
    if(winner!==null)return null;
    if(over)return 'Review the remaining pips and start the next round.';
    if(!yours)return null;
    if(mustPass)return 'Pass. None of your tiles matches an open end.';
    const {tile,side}=moves.find(move=>move.tile.id===selected)??moves[0];
    return chain.length?`Try ${tileName(tile)} on the ${side} end. The matching pips fit the open end.`
      :`Try ${tileName(tile)}. Any tile is legal for the opening move.`;
  };
  const standing=names.map((name,seat)=>`${name} ${state.scores[seat]}`).join(' · ');
  const wins=(seat:number,what:string)=>`${names[seat]} ${seat===0?'win':'wins'} the ${what}!`;
  const restart=(to=target)=>{setState(newGame(to));focus.restart();};
  const message=note
    ||(choosing?tileName(choosing)+' fits both ends. Choose one.':'')
    ||state.history+(winner!==null?' '+wins(winner,'game'):!yours?'':mustPass?' No tile of yours fits, so pass.':' Your turn.');

  return <main className="arc-game arc-wide dom-game">
    <LearningTip tip={hint}/>
    <WinningScore targets={targets} target={target} scores={state.scores} restart={restart} change={to=>setState(old=>({...old,target:to}))}/>
    {!yours&&!over&&<span aria-hidden="true"><Thinking label={names[turn]+' is thinking'}/></span>}
    <div className="dom-players">{names.map((name,seat)=><DominoPlayer key={name} name={name} active={turn===seat&&!over}
      left={over?count(pips(state.hands[seat]),'pip'):count(state.hands[seat].length,'tile')} passes={state.passed?.[seat]??0}/>)}</div>
    <DominoBoard chain={chain} left={left} right={right} hand={hand} last={state.last} moves={moves} yours={yours} over={over} focus={focus}
      opening={turn===0?'You open the round. Choose any tile.':names[turn]+' opens the round.'} selected={selected} setSelected={setSelected}
      onPlace={place} onPass={()=>setState(old=>old===state?pass(old):old)} onNote={setNote}/>
    <div className="arc-message" aria-live={over?'off':'polite'}>{message}</div>
    {over&&winner===null&&<GameAction key="round" result={finished===drawn?'Round drawn':wins(finished,'round')} victory={finished===0}
      detail={`${state.history} First to ${target}: ${standing}.`} onClick={()=>{setState(old=>nextRound(old));focus.restart();}}>Next round</GameAction>}
    <GameAction key="game" result={winner!==null&&wins(winner,'game')} victory={winner===0} inProgress={hasGameInProgress('dominoes',state)}
      detail={`${state.history} Final scores: ${standing}.`} onClick={()=>restart()}>New game</GameAction>
    <div className="arc-score">Round {state.round} · {standing} · First to {target}</div>
  </main>;
}
