import { LearningTip } from '../../learning/Learning';
import { ticTacToeTip } from '../../learning/hints';
import {useLastPlacement} from '../../hooks/useLastPlacement';
import { GameAction, Thinking } from '../../components/GameFeedback';
import { computerDelay } from '../../accessibility/preferences';
import { useProfileState } from '../../hooks/useProfileState';
import { useEffect } from 'react';
import { usePersistentState } from '../../hooks/usePersistentState';
import { useBoardFocus } from '../../hooks/useBoardFocus';
import { Board as Cells } from './Board';
import { computerMove, outcome, type Board, type Difficulty } from './logic';

export function TicTacToe({onBack}:{onBack:()=>void}) {
  const [board,setBoard]=usePersistentState<Board>('arcade.tictactoe.board.v1',()=>Array(9).fill(null));
  const [difficulty]=useProfileState<Difficulty>('arcade.tictactoe.difficulty.v1','medium');
  const [scores,setScores]=useProfileState('arcade.tictactoe.scores.v1',{wins:0,losses:0,draws:0});
  const lastPlacement=useLastPlacement(board,'tic-tac-toe');
  const focus=useBoardFocus(0);
  const result=outcome(board);
  const computerTurn=!result&&board.filter(c=>c==='X').length>board.filter(c=>c==='O').length;
  useEffect(()=>{
    if(!computerTurn)return;
    const timer=window.setTimeout(()=>{
      const move=computerMove(board,difficulty);
      if(move<0)return;
      const next=[...board];next[move]='O';setBoard(next);
      const end=outcome(next);
      if(end)setScores(s=>({...s,[end==='O'?'losses':'draws']:s[end==='O'?'losses':'draws']+1}));
    },computerDelay(420));
    return ()=>window.clearTimeout(timer);
  },[board,computerTurn,difficulty,setBoard,setScores]);
  const play=(i:number)=>{
    if(computerTurn||result||board[i])return;
    const next=[...board];next[i]='X';setBoard(next);
    const end=outcome(next);
    if(end)setScores(s=>({...s,[end==='X'?'wins':'draws']:s[end==='X'?'wins':'draws']+1}));
  };
  const reset=()=>{setBoard(Array(9).fill(null));focus.restart();};
  return <main className="game-screen"><LearningTip tip={()=>ticTacToeTip(board,computerTurn)}/>{computerTurn && <span aria-hidden="true"><Thinking /></span>}<div className="game-panel"><div className="eyebrow">SINGLE PLAYER · {difficulty.toUpperCase()}</div>
    <Cells cells={board} last={lastPlacement} focus={focus} canPlay={!result&&!computerTurn} play={play}/>
    <div className="status" aria-live={result?'off':'polite'}>{result?(result==='X'?'You win! 🎉':result==='O'?'Computer wins!':"It's a draw!")+' You start the next round.':computerTurn?'Computer is thinking…':'Your move'}</div>
    <GameAction inProgress={board.some(Boolean)} result={result ? result==='X'?'You win!':result==='O'?'Computer wins':'Draw' : null} victory={result==='X'} detail="You start the next round." className="restart" onClick={reset}>{result ? 'Play again' : 'New round'}</GameAction>
    <div className="scoreboard"><div><strong>{scores.wins}</strong><span>YOU</span></div><div><strong>{scores.draws}</strong><span>DRAWS</span></div><div><strong>{scores.losses}</strong><span>COMPUTER</span></div></div></div></main>;
}
