import {advance as step,apply,crowns,movesFor,start,type Board,type Move,type Play,type Side,type Square} from '../../../server/src/checkers/engine.mjs';
// The rules are shared with matches. This file adds the solo record and the computer player.
export {apply,initial,movesFor,position,quietLimit,winner} from '../../../server/src/checkers/engine.mjs';
export type {Board,Drawn,LastMove,Move,Side,Square} from '../../../server/src/checkers/engine.mjs';

export type Game=Play&{record:{wins:number;losses:number;draws?:number}};
export const fresh=():Game=>({...start(),record:{wins:0,losses:0}});
export function advance(game:Game,m:Move):Game{
  const next=step(game,m),{finished,record}=next;
  if(!finished||game.finished)return next;
  const tally=finished==='draw'?'draws':finished===1?'wins':'losses';
  return {...next,record:{...record,[tally]:(record[tally]??0)+1}};
}

function count(b:Board){return b.flat().reduce((n,p)=>n+(p<0?Math.abs(p)===2?2.7:1:p>0?Math.abs(p)===2?-2.7:-1:0),0)}
export function aiMove(b:Board,depth=3,forced?:[number,number]):Move|null{const options=movesFor(b,-1,forced);if(!options.length)return null;let best=-Infinity,pick=options[0];
function search(board:Board,side:Side,d:number,alpha:number,beta:number):number{const ms=movesFor(board,side);if(!ms.length)return side===-1?-1000:1000;if(d===0)return count(board);let value=side===-1?-Infinity:Infinity;for(const m of ms){const after=apply(board,m);const next=search(after,side===1?-1:1,d-1,alpha,beta);value=side===-1?Math.max(value,next):Math.min(value,next);if(side===-1)alpha=Math.max(alpha,value);else beta=Math.min(beta,value);if(beta<=alpha)break}return value}
for(const m of options){const after=apply(b,m);const value=search(after,1,depth-1,-Infinity,Infinity)+(m.capture?0.4:0);if(value>best){best=value;pick=m}}return pick}

export type Level='easy'|'medium'|'hard';
export function computerMove(b:Board,level:Level,forced?:Square,random:()=>number=Math.random):Move|null{
  if(level==='hard')return hardMove(b,forced);
  if(level==='easy'&&random()<.5){const options=movesFor(b,-1,forced);return options[Math.floor(random()*options.length)]??null;}
  return aiMove(b,level==='easy'?1:3,forced);
}

// Hard searches whole turns: a jump chain stays with the same side and costs no depth.
const nodeLimit=1500;
function rate(b:Board){
  let score=0,own=0,theirs=0;
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
    const p=b[r][c];if(!p)continue;
    const side=p<0?1:-1,king=Math.abs(p)===2,rows=p<0?r:7-r;
    if(p<0)own++;else theirs++;
    score+=side*(king?160-4*Math.max(Math.abs(r-3.5),Math.abs(c-3.5)):100+3*rows+(rows===0?8:0));
  }
  // Trading pieces helps the side that is ahead.
  return score+(own-theirs)*60/(own+theirs);
}
function hardMove(b:Board,forced?:Square):Move|null{
  const options=movesFor(b,-1,forced);
  if(options.length<2)return options[0]??null;
  let nodes=0;const stop={};
  const after=(board:Board,m:Move,side:Side,depth:number,alpha:number,beta:number)=>{
    const next=apply(board,m);
    return m.capture&&!crowns(board,next,m)&&movesFor(next,side,m.to).length
      ?search(next,side,depth,alpha,beta,m.to):search(next,-side as Side,depth-1,alpha,beta);
  };
  function search(board:Board,side:Side,depth:number,alpha:number,beta:number,only?:Square):number{
    if(++nodes>nodeLimit)throw stop;
    const moves=movesFor(board,side,only);
    if(!moves.length)return side*(100000+depth); // the side to move has lost; sooner is worth more
    if(depth<=0&&!moves[0].capture)return rate(board);
    let value=side*Infinity;
    for(const m of moves){
      const next=after(board,m,side,depth,alpha,beta);
      if(side===-1){value=Math.max(value,next);alpha=Math.max(alpha,value);}
      else{value=Math.min(value,next);beta=Math.min(beta,value);}
      if(beta<=alpha)break;
    }
    return value;
  }
  let order=options;
  try{
    for(let depth=1;depth<=20;depth++){
      let alpha=-Infinity;
      const scored=order.map(m=>{const value=after(b,m,-1,depth,alpha,Infinity);alpha=Math.max(alpha,value);return {m,value};});
      // Later moves may only have an upper bound, so a tie keeps the earlier move first.
      order=scored.sort((x,y)=>y.value-x.value).map(x=>x.m);
    }
  }catch(error){if(error!==stop)throw error;}
  return order[0];
}
