export type Side=1|-1;export type Board=number[][];export type Move={from:[number,number],to:[number,number],capture?:[number,number]};
export const initial=():Board=>Array.from({length:8},(_,r)=>Array.from({length:8},(_,c)=>(r+c)%2===1?(r<3?-1:r>4?1:0):0));
const inside=(r:number,c:number)=>r>=0&&r<8&&c>=0&&c<8;
export function movesFor(b:Board,side:Side,only?:[number,number]):Move[]{const moves:Move[]=[];for(let r=0;r<8;r++)for(let c=0;c<8;c++){if(only&&(only[0]!==r||only[1]!==c))continue;const p=b[r][c];if(!p||Math.sign(p)!==side)continue;const directions=Math.abs(p)===2?[-1,1]:[-side];for(const dr of directions)for(const dc of [-1,1]){const y=r+dr,x=c+dc;if(!inside(y,x))continue;if(b[y][x]===0&&!only)moves.push({from:[r,c],to:[y,x]});else if(b[y][x]&&Math.sign(b[y][x])===-side&&inside(y+dr,x+dc)&&b[y+dr][x+dc]===0)moves.push({from:[r,c],to:[y+dr,x+dc],capture:[y,x]})}}const jumps=moves.filter(m=>m.capture);return jumps.length?jumps:only?[]:moves}
export function apply(b:Board,m:Move):Board{const next=b.map(row=>[...row]);let p=next[m.from[0]][m.from[1]];next[m.from[0]][m.from[1]]=0;if(m.capture)next[m.capture[0]][m.capture[1]]=0;if(Math.abs(p)===1&&(m.to[0]===0||m.to[0]===7))p*=2;next[m.to[0]][m.to[1]]=p;return next}
export function winner(b:Board,turn:Side):Side|0{return movesFor(b,turn).length?0:(-turn) as Side}
function count(b:Board){return b.flat().reduce((n,p)=>n+(p<0?Math.abs(p)===2?2.7:1:p>0?Math.abs(p)===2?-2.7:-1:0),0)}
export function aiMove(b:Board,depth=3,forced?:[number,number]):Move|null{const options=movesFor(b,-1,forced);if(!options.length)return null;let best=-Infinity,pick=options[0];
function search(board:Board,side:Side,d:number,alpha:number,beta:number):number{const ms=movesFor(board,side);if(!ms.length)return side===-1?-1000:1000;if(d===0)return count(board);let value=side===-1?-Infinity:Infinity;for(const m of ms){const after=apply(board,m);const next=search(after,side===1?-1:1,d-1,alpha,beta);value=side===-1?Math.max(value,next):Math.min(value,next);if(side===-1)alpha=Math.max(alpha,value);else beta=Math.min(beta,value);if(beta<=alpha)break}return value}
for(const m of options){const after=apply(b,m);const value=search(after,1,depth-1,-Infinity,Infinity)+(m.capture?0.4:0);if(value>best){best=value;pick=m}}return pick}

export type Square=[number,number];
export type Drawn='repetition'|'moves';
export type LastMove={side:Side;path:Square[];captured:Square[]};
// Everything after `finished` is optional: saves made before the draw rule do not have it.
export type Game={board:Board;turn:Side;forced:Square|null;record:{wins:number;losses:number;draws?:number};finished:Side|0|'draw';
  drawn?:Drawn;seen?:Record<string,number>;quiet?:number;last?:LastMove};
export const fresh=():Game=>({board:initial(),turn:1,forced:null,record:{wins:0,losses:0},finished:0});
export const quietLimit=80; // 40 moves by each side
const marks:Record<string,string>={'0':'.','1':'m','2':'k','-1':'c','-2':'q'};
export const position=(b:Board,turn:Side)=>turn+b.flat().map(p=>marks[p]).join('');
const crowns=(before:Board,after:Board,m:Move)=>before[m.from[0]][m.from[1]]!==after[m.to[0]][m.to[1]];

export function advance(game:Game,m:Move):Game{
  if(game.finished)return game;
  const {board:before,turn}=game,board=apply(before,m);
  const last:LastMove={side:turn,path:game.forced&&game.last?[...game.last.path,m.to]:[m.from,m.to],
    captured:[...(game.forced&&game.last?game.last.captured:[]),...(m.capture?[m.capture]:[])]};
  // Crowning ends the turn, even when the new king could jump again.
  if(m.capture&&!crowns(before,board,m)&&movesFor(board,turn,m.to).length)return {...game,board,forced:m.to,last};
  const other=-turn as Side,irreversible=!!m.capture||Math.abs(before[m.from[0]][m.from[1]])===1;
  // A position from before a capture or an uncrowned move can never return, so the history restarts there.
  const seen=irreversible?{}:{...game.seen??{[position(before,turn)]:1}},key=position(board,other);
  seen[key]=(seen[key]??0)+1;
  const quiet=irreversible?0:(game.quiet??0)+1;
  const next:Game={...game,board,turn:other,forced:null,last,seen,quiet};
  const won=winner(board,other);
  if(won){const tally=won===1?'wins':'losses';return {...next,finished:won,record:{...game.record,[tally]:game.record[tally]+1}};}
  const drawn:Drawn|null=seen[key]>=3?'repetition':quiet>=quietLimit?'moves':null;
  return drawn?{...next,finished:'draw',drawn,record:{...game.record,draws:(game.record.draws??0)+1}}:next;
}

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
