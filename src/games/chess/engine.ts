import {Chess,type Move} from 'chess.js';const values:Record<string,number>={p:100,n:320,b:330,r:500,q:900,k:20000};
export function evaluate(game:Chess):number{if(game.isCheckmate())return game.turn()==='b'?-100000:100000;if(game.isDraw())return 0;let total=0;game.board().forEach((row,r)=>row.forEach((p,c)=>{if(!p)return;const center=3.5-Math.abs(3.5-c)+3.5-Math.abs(3.5-r);const bonus=p.type==='p'?(p.color==='b'?r:7-r)*3:p.type==='n'||p.type==='b'?center*5:0;total+=(values[p.type]+bonus)*(p.color==='b'?1:-1)}));return total}
function search(game:Chess,depth:number,alpha:number,beta:number):number{if(depth===0||game.isGameOver())return evaluate(game);const moves=game.moves({verbose:true}),maximizing=game.turn()==='b';let best=maximizing?-Infinity:Infinity;for(const move of moves){game.move(move);const score=search(game,depth-1,alpha,beta);game.undo();best=maximizing?Math.max(best,score):Math.min(best,score);if(maximizing)alpha=Math.max(alpha,best);else beta=Math.min(beta,best);if(beta<=alpha)break}return best}
export function aiMove(game:Chess):Move|null{if(game.turn()!=='b'||game.isGameOver())return null;const candidates=game.moves({verbose:true});if(!candidates.length)return null;let best=-Infinity,choice=candidates[0];for(const m of candidates){game.move(m);const score=search(game,2,-Infinity,Infinity)+(m.captured?values[m.captured]*.025:0);game.undo();if(score>best){best=score;choice=m}}return choice}

/** Rebuild from SAN so repetition counts survive React renders and cloud recovery.
 * Fall back to the saved position for legacy/custom or invalid histories. */
export function restoreChess(fen:string,history:string[]):Chess {
  try {
    const game=new Chess();
    for(const move of history)game.move(move);
    if(game.fen()===fen)return game;
  } catch {}
  return new Chess(fen);
}
export function chessResult(game:Chess):string|null {
  if(game.isCheckmate())return game.turn()==='w'?'Computer wins by checkmate':'You win by checkmate';
  if(game.isStalemate())return 'Draw by stalemate';
  if(game.isInsufficientMaterial())return 'Draw by insufficient material';
  if(game.isThreefoldRepetition())return 'Draw by threefold repetition';
  if(game.isDrawByFiftyMoves())return 'Draw by fifty-move rule';
  return game.isDraw()?'Draw':null;
}
