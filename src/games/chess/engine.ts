import {Chess,type Color,type Move} from 'chess.js';
import {Board,type Level,type Limits} from './search';
export type {Level} from './search';

export type Record={wins:number;losses:number;draws:number};
export type Game={
  fen:string;history:string[];record:Record;complete:boolean;last?:string;
  /** The side you play. Older saves have none, and are White. */
  side?:Color;
};
export const fresh=(side:Color='w'):Game=>({fen:new Chess().fen(),history:[],record:{wins:0,losses:0,draws:0},complete:false,side});
export const sideOf=(game:Pick<Game,'side'>):Color=>game.side==='b'?'b':'w';

// Replaying a long game takes a while, so a new position is handed to the next caller instead. Only once: callers may change it.
let ready:{history:readonly string[];game:Chess}|null=null;

/** Replays the moves from the start, or null when they do not lead to the saved position. */
export function replay(fen:string,history:readonly string[]):Chess|null{
  if(ready?.history===history&&ready.game.fen()===fen){const {game}=ready;ready=null;return game;}
  try{
    const game=new Chess();
    for(const move of history)game.move(move);
    return game.fen()===fen?game:null;
  }catch{return null;}
}
/** Rebuild from SAN so repetition counts survive React renders and cloud recovery.
 * Fall back to the saved position for legacy/custom or invalid histories. */
export const restoreChess=(fen:string,history:readonly string[]):Chess=>replay(fen,history)??new Chess(fen);

/** Why the game ended, or null while it goes on. */
export function chessResult(game:Chess,side:Color='w'):string|null{
  if(game.isCheckmate())return game.turn()===side?'Computer wins by checkmate':'You win by checkmate';
  if(game.isStalemate())return 'Draw by stalemate';
  if(game.isInsufficientMaterial())return 'Draw by insufficient material';
  if(game.isThreefoldRepetition())return 'Draw by threefold repetition';
  if(game.isDrawByFiftyMoves())return 'Draw by fifty-move rule';
  return game.isDraw()?'Draw':null;
}
/** Marks a finished game complete and counts it once. */
export function finish(state:Game,game:Chess):Game{
  if(state.complete||!game.isGameOver())return state;
  const result=!game.isCheckmate()?'draws':game.turn()===sideOf(state)?'losses':'wins';
  return {...state,complete:true,record:{...state.record,[result]:state.record[result]+1}};
}
/** Plays one legal move; anything else leaves the game unchanged. */
export function advance(state:Game,move:string|{from:string;to:string;promotion?:string}):Game{
  if(state.complete)return state;
  const replayed=replay(state.fen,state.history),game=replayed??new Chess(state.fen);
  let played:Move;
  try{played=game.move(move);}catch{return state;}
  const next=finish({...state,fen:game.fen(),last:played.to,history:[...state.history,played.san]},game);
  if(replayed)ready={history:next.history,game};
  return next;
}
export function lastMove(game:Chess):Move|null{
  const move=game.undo();
  if(move)game.move(move.san);
  return move;
}
/** How many moves return to your previous turn: yours, and the computer's reply if it has made one. Zero when there is none. */
export function undoSteps(state:Game,game:Chess|null):number{
  if(state.complete||!game)return 0;
  const steps=game.turn()===sideOf(state)?2:1;
  return state.history.length<steps?0:steps;
}
export function undo(state:Game):Game{
  const game=replay(state.fen,state.history),steps=undoSteps(state,game);
  if(!game||!steps)return state;
  for(let i=0;i<steps;i++)game.undo();
  return {...state,fen:game.fen(),last:lastMove(game)?.to,history:state.history.slice(0,-steps)};
}

/** Medium is the strategy Chess has always had; Hard searches deeper and judges more. */
export const hardLimits:Limits={nodes:600000,ms:3500};
export function computerMove(game:Chess,level:Level='medium',limits:Limits=hardLimits):Move|null{
  const choices=game.moves({verbose:true});
  if(!choices.length||game.isGameOver())return null;
  const past=game.history({verbose:true}),board=new Board(past[0]?.before??game.fen());
  for(const move of past)board.play(board.find(move));
  const step=level==='hard'?board.deepen(choices,limits):board.fixed(choices,level==='easy'?0:2);
  return choices.find(m=>m.from===step.from&&m.to===step.to&&m.promotion===step.promotion)??choices[0];
}
