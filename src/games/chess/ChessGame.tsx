import {useEffect,useMemo} from 'react';
import {Chess,type Color} from 'chess.js';
import {LearningTip} from '../../learning/Learning';
import {GameAction,Thinking} from '../../components/GameFeedback';
import {computerDelay} from '../../accessibility/preferences';
import {usePersistentState} from '../../hooks/usePersistentState';
import {useProfileState} from '../../hooks/useProfileState';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {Board,MoveList,describe,glyph,home,sides,useChoice} from './Board';
import {advance,chessResult,computerMove,fresh,lastMove,replay,restoreChess,finish,sideOf,undo,undoSteps,type Game,type Level} from './engine';
import type {Question} from './computer.worker';
import './style.css';

export function ChessGame({onBack:_}:{onBack:()=>void}){
  const [state,setState]=usePersistentState<Game>('arcade:chess:v1',fresh);
  const [level]=useProfileState<Level>('arcade:chess:level','medium');
  const side=sideOf(state);
  const focus=useBoardFocus(home(side));

  const {replayed,chess,last}=useMemo(()=>{
    const replayed=replay(state.fen,state.history),chess=replayed??new Chess(state.fen);
    return {replayed,chess,last:replayed&&lastMove(replayed)};
  },[state.fen,state.history]);
  const terminal=chessResult(chess,side),complete=!!terminal||state.complete;
  const yours=chess.turn()===side&&!complete,check=chess.isCheck();
  const choice=useChoice(chess,side,yours,focus,(from,to,promotion)=>setState(old=>old===state?advance(old,{from,to,promotion}):old));
  const {selected,legal}=choice;
  const canUndo=undoSteps(state,replayed)>0;
  const started=state.history.length>(side==='b'?1:0);
  const choosing=!!replayed&&!started&&!complete;

  useEffect(()=>{
    if(terminal&&!state.complete){setState(old=>old===state?finish(old,chess):old);return;}
    if(chess.turn()===side||complete)return;
    // The computer searches during its pause, so the pause never adds to a long search.
    // Undo, a new game and leaving all end this effect, so a late answer is never played.
    let worker:Worker|undefined,answer:string|undefined,ready=false;
    const play=()=>{if(ready&&answer){const san=answer;setState(old=>old===state?advance(old,san):old);}};
    const answered=(san?:string)=>{answer=san;play();};
    const local=()=>answered(computerMove(restoreChess(state.fen,state.history),level==='hard'?'medium':level)?.san);
    const timer=setTimeout(()=>{ready=true;play();},computerDelay(440));
    try{
      worker=new Worker(new URL('./computer.worker.ts',import.meta.url),{type:'module'});
      worker.onmessage=event=>answered(event.data);
      worker.onerror=local;
      worker.postMessage({fen:state.fen,history:state.history,level} satisfies Question);
    }catch{local();}
    return()=>{clearTimeout(timer);worker?.terminate();};
  },[state,chess,side,complete,terminal,level,setState]);

  function begin(next:Color){
    setState(old=>({...fresh(next),record:old.record}));
    choice.clear();focus.restart(home(next));
  }
  function takeBack(){
    const previous=undo(state);
    setState(old=>old===state?previous:old);
    choice.clear();
    if(!undoSteps(previous,replay(previous.fen,previous.history)))focus.focus(home(side));
  }

  const result=terminal??(state.complete?'Draw':null);
  const status=result??(!yours?'Computer is thinking…'
    :choice.refused?.text||(last?`Computer: ${describe(last)}. `:'')+(check?'You are in check.':'Your move.'));
  const hint=()=>{
    if(complete)return 'Review the result and start another game.';
    if(!yours)return null;
    const options=selected?legal:chess.moves({verbose:true});
    const move=options.find(m=>m.san.includes('#'))??options.find(m=>m.captured)??options.find(m=>/^[ed][45]$/.test(m.to))??options[0];
    if(!move)return 'Select another piece with a legal move.';
    return `Consider ${move.from} to ${move.to} (${move.san}). `+(check?'This is a legal response to check.':move.san.includes('#')?'This delivers checkmate.'
      :move.captured?'This captures a piece; consider whether the square is defended.':'Develop pieces and contest the center.');
  };

  return <main className="arc-game chess-game">
    <LearningTip tip={hint}/>
    {!yours&&!complete&&<span aria-hidden="true"><Thinking/></span>}
    <Board chess={chess} side={side} yours={yours} marked={[last?.from,last?.to??state.last]} choice={choice} focus={focus}/>
    <div className="arc-message" aria-live={complete?'off':'polite'}>{status}</div>
    <GameAction inProgress={started} result={result} victory={!!terminal?.startsWith('You win')} className="play arc-action" onClick={()=>begin(side)}>New game</GameAction>
    <div className="chess-history">
      {choosing
        ?<fieldset className="chess-sides"><legend>Play as</legend>{(['w','b'] as const).map(color=>
          <label key={color}><input type="radio" name="chess-side" checked={side===color} onChange={()=>begin(color)}/><span>{glyph(color,'k')}</span>{sides[color]}</label>)}</fieldset>
        :<MoveList moves={state.history}/>}
      {!complete&&!choosing&&<button type="button" className="arc-secondary" disabled={!canUndo} onClick={takeBack}><span aria-hidden="true">↶</span> Undo</button>}
    </div>
    <div className="arc-score">Wins {state.record.wins} · Draws {state.record.draws} · Losses {state.record.losses}</div>
  </main>;
}
