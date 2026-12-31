export type Mark='X'|'O'|null;
export type Result='X'|'O'|'draw'|null;
export type State={cells:Mark[];boards:Result[];target:number|null;turn:'X'|'O';winner:Result;moves:number;
  /** The last cell played. A game saved by an older version has none. */
  last?:number};
export type Level='easy'|'medium'|'hard';
const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
export const fresh=():State=>({cells:Array(81).fill(null),boards:Array(9).fill(null),target:null,turn:'X',winner:null,moves:0});
export function outcome(cells:Mark[]):Result{for(const [a,b,c] of lines)if(cells[a]&&cells[a]===cells[b]&&cells[a]===cells[c])return cells[a];return cells.every(Boolean)?'draw':null}
export function overall(boards:Result[]):Result{for(const [a,b,c] of lines)if(boards[a]&&boards[a]!=='draw'&&boards[a]===boards[b]&&boards[a]===boards[c])return boards[a];return boards.every(Boolean)?'draw':null}
export const legalBoards=(s:State)=>s.winner?[]:s.target!==null&&!s.boards[s.target]?[s.target]:s.boards.flatMap((x,i)=>x===null?[i]:[]);
export const legalMoves=(s:State)=>legalBoards(s).flatMap(b=>Array.from({length:9},(_,i)=>b*9+i).filter(i=>!s.cells[i]));
export function play(s:State,index:number):State{if(s.winner||!Number.isInteger(index)||!legalMoves(s).includes(index))return s;const cells=[...s.cells];cells[index]=s.turn;const boards=[...s.boards],b=Math.floor(index/9);boards[b]=outcome(cells.slice(b*9,b*9+9));const winner=overall(boards),nextBoard=index%9;return {cells,boards,target:boards[nextBoard]?null:nextBoard,turn:s.turn==='X'?'O':'X',winner,moves:s.moves+1,last:index}}
function score(s:State,index:number,random:()=>number){const next=play(s,index),b=Math.floor(index/9),their=s.turn==='X'?'O':'X';let value=random()*0.15;if(next.winner===s.turn)value+=100000;if(next.boards[b]===s.turn&&s.boards[b]===null)value+=80;if(index%9===4)value+=4;if([0,2,6,8].includes(index%9))value+=2;const responses=legalMoves(next);if(responses.some(i=>play(next,i).winner===their))value-=1000;const own=next.cells.slice(b*9,b*9+9);for(const [a,c,d] of lines)if([a,c,d].filter(i=>own[i]===s.turn).length===2&&[a,c,d].some(i=>own[i]===null))value+=8;return value}
export function computerMove(s:State,level:Level='medium',random=Math.random){const moves=legalMoves(s);if(!moves.length)return -1;if(level==='easy'||(level==='medium'&&random()<0.35))return moves[Math.floor(random()*moves.length)];let best=-Infinity,selected=moves[0];for(const i of moves){const v=score(s,i,random);if(v>best){best=v;selected=i}}return selected}

const boardNames=['top-left','top','top-right','left','center','right','bottom-left','bottom','bottom-right'];
export const boardName=(board:number)=>boardNames[board]+' board';
const cellName=(index:number)=>`row ${Math.floor(index%9/3)+1}, column ${index%3+1}`;
export const cellLabel=(index:number)=>{const name=boardName(Math.floor(index/9));return name[0].toUpperCase()+name.slice(1)+', '+cellName(index);};
/** The three boards that won the game. One move can finish two lines. */
export const winningLines=(boards:Result[])=>lines.filter(([a,b,c])=>boards[a]&&boards[a]!=='draw'&&boards[a]===boards[b]&&boards[a]===boards[c]);
/** The boards the other player may use after this move. */
export const sendsTo=(s:State,index:number)=>legalBoards(play(s,index));
/** Names the boards a player may use. */
export const where=(boards:number[])=>boards.length===1?'the '+boardName(boards[0]):'any open board';

/** Why the player may choose, when the last move led to a finished board. */
const freeChoice=(s:State)=>s.last!==undefined&&s.boards[s.last%9]?`The ${boardName(s.last%9)} is finished, so `:'';
/** Says what the last move did and where the next one goes. */
export function describe(s:State){
  if(s.winner)return s.winner==='draw'?'Draw. Every board is finished.':s.winner==='X'?'You win!':'Computer wins';
  const mine=s.turn==='X',next=where(legalBoards(s));
  if(!s.moves)return 'You start. Play in any board.';
  if(s.last===undefined)return mine?`Your turn. Play in ${next}.`:`Computer plays in ${next}.`;
  const board=Math.floor(s.last/9),result=s.boards[board];
  const ended=result==='draw'?'drew':'won';
  const move=mine?`Computer played ${cellName(s.last)} of the ${boardName(board)}${result?` and ${ended} it`:''}. `
    :result?`You ${ended} the ${boardName(board)}. `:'';
  const why=freeChoice(s);
  return move+why+(mine?why?`play in ${next}.`:`Play in ${next}.`:`${why?'the computer':'Computer'} plays in ${next}.`);
}
/** Says why a cell cannot be played now. */
export function refuse(s:State,index:number){
  const why=freeChoice(s);
  return (s.boards[Math.floor(index/9)]?'That board is finished. ':s.cells[index]?'That cell is taken. ':'')+why+`${why?'play':'Play'} in ${where(legalBoards(s))}.`;
}
