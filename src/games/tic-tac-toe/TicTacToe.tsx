import { LearningTip } from '../../learning/Learning';
import { ticTacToeTip } from '../../learning/hints';
import {useLastPlacement} from '../../hooks/useLastPlacement';
import { GameAction, Thinking } from '../../components/GameFeedback';
import { computerDelay } from '../../accessibility/preferences';
import { useProfileState } from '../../hooks/useProfileState';
import {CustomSelect} from '../../components/CustomSelect';
import { useEffect } from 'react';
import { usePersistentState } from '../../hooks/usePersistentState';
import { computerMove, outcome, type Board, type Difficulty } from './logic';

export function TicTacToe({onBack}:{onBack:()=>void}) {
  const [board,setBoard]=usePersistentState<Board>('arcade.tictactoe.board.v1',()=>Array(9).fill(null));
  const [difficulty,setDifficulty]=useProfileState<Difficulty>('arcade.tictactoe.difficulty.v1','medium');
  const [scores,setScores]=useProfileState('arcade.tictactoe.scores.v1',{wins:0,losses:0,draws:0});
const lastPlacement = useLastPlacement(board);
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
  const reset=()=>setBoard(Array(9).fill(null));
  return <main className="game-screen"><LearningTip tip={()=>ticTacToeTip(board,computerTurn)}/>{computerTurn && <Thinking />}<div className="game-panel"><div className="eyebrow">SINGLE PLAYER · VS COMPUTER</div>
    <div className="difficulty"><CustomSelect label="Computer difficulty" value={difficulty}
  onChange={value=>{setDifficulty(value as Difficulty);}}
  options={[{value:'easy',label:'Easy'},{value:'medium',label:'Medium'},{value:'hard',label:'Hard'}]}/></div>
    <div className="board" role="group" aria-label="Tic-Tac-Toe board">{board.map((cell,i)=><button data-last={lastPlacement===i || undefined} key={i} className={'cell '+(cell==='X'?'human':cell==='O'?'computer':'')} aria-label={'Cell '+(i+1)+(cell?' '+cell:' empty')} disabled={!!cell||!!result||computerTurn} onClick={()=>play(i)}>{cell}</button>)}</div>
    <div className="status" aria-live="polite">{result==='X'?'You win! 🎉':result==='O'?'Computer wins!':result==='draw'?"It's a draw!":computerTurn?'Computer is thinking…':'Your move'}</div>
    <div className="scoreboard"><div><strong>{scores.wins}</strong><span>YOU</span></div><div><strong>{scores.draws}</strong><span>DRAWS</span></div><div><strong>{scores.losses}</strong><span>COMPUTER</span></div></div>
    <GameAction inProgress={board.some(Boolean)} result={result ? result==='X'?'You win!':result==='O'?'Computer wins':'Draw' : null} victory={result==='X'} className="restart" onClick={reset}>{result ? 'Play again' : 'New round'}</GameAction></div></main>;
}
