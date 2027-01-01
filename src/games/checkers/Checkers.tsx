import {useEffect} from 'react';
import {LearningTip} from '../../learning/Learning';
import {GameAction,Thinking} from '../../components/GameFeedback';
import {computerDelay} from '../../accessibility/preferences';
import {usePersistentState} from '../../hooks/usePersistentState';
import {useProfileState} from '../../hooks/useProfileState';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {advance,computerMove,fresh,type Level,type Game} from './engine';
import {Board,endReason,place,turnNote,useChoice} from './Board';

export function Checkers({onBack:_}:{onBack:()=>void}){
  const [game,setGame]=usePersistentState<Game>('arcade:checkers:v1',fresh);
  const [level]=useProfileState<Level>('arcade:checkers:level','medium');
  const focus=useBoardFocus(40);
  const {board,turn,forced,finished,record}=game;
  const yours=turn===1&&!finished;
  const choice=useChoice(game,yours,move=>setGame(old=>old===game?advance(old,move):old));
  const detail=endReason(game,'computer');
  const title=finished==='draw'?'Draw':finished===1?'You win!':finished?'Computer wins':undefined;

  useEffect(()=>{
    if(turn!==-1||finished)return;
    const timer=setTimeout(()=>setGame(old=>{
      if(old.turn!==-1||old.finished)return old;
      const move=computerMove(old.board,level,old.forced??undefined);
      return move?advance(old,move):old;
    }),computerDelay(390));
    return()=>clearTimeout(timer);
  },[board,turn,forced,finished,level,setGame]);

  function reset(){
    setGame(old=>({...fresh(),record:old.record}));
    choice.clear();focus.restart();
  }

  const status=title?`${title.replace(/!$/,'')}. ${detail}`:yours?turnNote(game,choice,'computer','Your move.'):'Computer is thinking…';
  const hint=()=>{
    if(finished)return 'Start another game to practice captures and promotion.';
    if(!yours)return null;
    const move=choice.legal.find(m=>choice.selected&&place(m.from)===place(choice.selected))??choice.legal[0];
    return move?`Move from ${place(move.from)} to ${place(move.to)}. `+(move.capture
      ?'Captures are mandatory; continue jumping if required.':'Advance toward the opposite side to promote a checker.'):'No legal moves remain.';
  };

  return <main className="arc-game checkers-game">
    <LearningTip tip={hint}/>
    {turn===-1&&!finished&&<span aria-hidden="true"><Thinking/></span>}
    <Board game={game} yours={yours} choice={choice} focus={focus} rival="computer"/>
    <div className="arc-message" aria-live={finished?'off':'polite'}>{status}</div>
    <GameAction inProgress={true} result={title} detail={detail??undefined} victory={finished===1} className="play arc-action" onClick={reset}>New game</GameAction>
    <div className="arc-score">Wins {record.wins} · Losses {record.losses} · Draws {record.draws??0}</div>
  </main>;
}
