import {legalBoards,legalMoves,lines,play,type State} from '../../../server/src/ultimate-tic-tac-toe/engine.mjs';
// The rules are shared with matches. This file adds the computer player and the texts.
export {fresh,legalBoards,legalMoves,outcome,overall,play,winningLines} from '../../../server/src/ultimate-tic-tac-toe/engine.mjs';
export type {Mark,Result,State} from '../../../server/src/ultimate-tic-tac-toe/engine.mjs';

export type Level='easy'|'medium'|'hard';
function score(s:State,index:number,random:()=>number){const next=play(s,index),b=Math.floor(index/9),their=s.turn==='X'?'O':'X';let value=random()*0.15;if(next.winner===s.turn)value+=100000;if(next.boards[b]===s.turn&&s.boards[b]===null)value+=80;if(index%9===4)value+=4;if([0,2,6,8].includes(index%9))value+=2;const responses=legalMoves(next);if(responses.some(i=>play(next,i).winner===their))value-=1000;const own=next.cells.slice(b*9,b*9+9);for(const [a,c,d] of lines)if([a,c,d].filter(i=>own[i]===s.turn).length===2&&[a,c,d].some(i=>own[i]===null))value+=8;return value}
export function computerMove(s:State,level:Level='medium',random=Math.random){const moves=legalMoves(s);if(!moves.length)return -1;if(level==='easy'||(level==='medium'&&random()<0.35))return moves[Math.floor(random()*moves.length)];let best=-Infinity,selected=moves[0];for(const i of moves){const v=score(s,i,random);if(v>best){best=v;selected=i}}return selected}

const boardNames=['top-left','top','top-right','left','center','right','bottom-left','bottom','bottom-right'];
export const boardName=(board:number)=>boardNames[board]+' board';
const cellName=(index:number)=>`row ${Math.floor(index%9/3)+1}, column ${index%3+1}`;
export const cellLabel=(index:number)=>{const name=boardName(Math.floor(index/9));return name[0].toUpperCase()+name.slice(1)+', '+cellName(index);};
/** The boards the other player may use after this move. */
export const sendsTo=(s:State,index:number)=>legalBoards(play(s,index));
/** Names the boards a player may use. */
export const where=(boards:number[])=>boards.length===1?'the '+boardName(boards[0]):'any open board';

/** Why the player may choose, when the last move led to a finished board. */
const freeChoice=(s:State)=>s.last!==undefined&&s.boards[s.last%9]?`The ${boardName(s.last%9)} is finished, so `:'';
/** What the other side is called. */
export type Rival='computer'|'opponent';
/** Says what the last move did and where the next one goes, to the player with this mark. */
export function describe(s:State,you:'X'|'O'='X',rival:Rival='computer'){
  if(s.winner)return s.winner==='draw'?'Draw. Every board is finished.':s.winner===you?'You win!':rival==='computer'?'Computer wins':'Opponent wins';
  const mine=s.turn===you,name=rival==='computer'?'Computer':'Opponent',next=where(legalBoards(s));
  if(!s.moves)return mine?'You start. Play in any board.':`${name} starts.`;
  if(s.last===undefined)return mine?`Your turn. Play in ${next}.`:`${name} plays in ${next}.`;
  const board=Math.floor(s.last/9),result=s.boards[board];
  const ended=result==='draw'?'drew':'won';
  const move=mine?`${name} played ${cellName(s.last)} of the ${boardName(board)}${result?` and ${ended} it`:''}. `
    :result?`You ${ended} the ${boardName(board)}. `:'';
  const why=freeChoice(s);
  return move+why+(mine?why?`play in ${next}.`:`Play in ${next}.`:`${why?'the '+rival:name} plays in ${next}.`);
}
/** Says why a cell cannot be played now. */
export function refuse(s:State,index:number){
  const why=freeChoice(s);
  return (s.boards[Math.floor(index/9)]?'That board is finished. ':s.cells[index]?'That cell is taken. ':'')+why+`${why?'play':'Play'} in ${where(legalBoards(s))}.`;
}
