import {blocked,deal as dealt,options as fitting,passTurn,pips,place,type End,type Tile} from '../../../server/src/dominoes/engine.mjs';
export {makeSet,pips,type End,type Tile} from '../../../server/src/dominoes/engine.mjs';
import {targetWinner} from '../winningScore';
// The rules are shared with matches. This file adds the four solo seats, texts, scores and the computer player.
export type Seat=0|1|2|3;export type DominoState={hands:Tile[][],chain:Tile[],left:number|null,right:number|null,turn:Seat,passes:number,round:number,scores:number[],/** The winning seat, or `drawn`. */finished:number|null,history:string,
  /** The tile placed last, and how often each seat has passed this round. Older saves have neither. */
  last?:string,passed?:number[],
  /** The winning score. Older saves have none and use the default. */
  target?:number};
export const targets=[50,100,150,200] as const;
export const targetOf=(s:Pick<DominoState,'target'>)=>s.target??100;
export const names=['You','West','North','East'];
/** `finished` for a blocked round that nobody wins. */
export const drawn=-1;
export const tileName=(t:Tile)=>t.a+'–'+t.b;
const listed=(words:string[])=>words.slice(0,-1).join(', ')+' and '+words[words.length-1];
export function deal(random=Math.random):DominoState{const table=dealt(4,random),turn=table.turn as Seat;return {...table,turn,round:1,scores:[0,0,0,0],finished:null,history:turn===0?'You lead.':names[turn]+' leads.'}}
/** The seat that has won the game, or null while it goes on. Always worked out from the scores. */
export const gameWinner=(s:Pick<DominoState,'finished'|'scores'|'target'>)=>s.finished===null?null:targetWinner(s.scores,targetOf(s));
export const newGame=(target:number,random=Math.random):DominoState=>({...deal(random),target});
/** Deals again with the same scores and target. A finished game has no next round. */
export const nextRound=(s:DominoState,random=Math.random):DominoState=>s.finished===null||gameWinner(s)!==null?s
  :{...deal(random),round:s.round+1,scores:s.scores,...s.target!==undefined&&{target:s.target}};
export const options=(s:DominoState,seat=s.turn):{tile:Tile,side:End}[]=>s.finished!==null?[]:fitting(s,s.hands[seat]);
export const mismatch=({left,right}:{left:number|null;right:number|null},tile:Tile)=>`${tileName(tile)} does not match ${left===right?left:`${left} or ${right}`}.`;
/** Why the player to move cannot place a tile, or null when they can. */
export const whyNot=(s:DominoState,tile:Tile):string|null=>options(s).some(x=>x.tile.id===tile.id)?null:mismatch(s,tile);
export function scoreRound(s:DominoState,winner:number,reason=''):DominoState{
  const points=s.hands.reduce((sum,hand,seat)=>sum+(seat===winner?0:pips(hand)),0);
  return {...s,scores:s.scores.map((score,seat)=>seat===winner?score+points:score),finished:winner,
    history:`${reason}${names[winner]} ${winner===0?'win':'wins'} the round and ${winner===0?'score':'scores'} ${points}.`};
}
export function put(s:DominoState,tileId:string,side:End):DominoState{
  const table=s.finished===null?place(s,tileId,side):null;
  if(!table)return s;
  const tile=s.hands[s.turn].find(t=>t.id===tileId)!,next={...s,...table,turn:table.turn as Seat,last:tileId,history:`${names[s.turn]} played ${tileName(tile)}.`};
  return next.hands[s.turn].length===0?scoreRound(next,s.turn):next;
}
export function pass(s:DominoState):DominoState{
  const passed=s.finished===null?passTurn(s):null;
  if(!passed)return s;
  const next:DominoState={...s,...passed,turn:passed.turn as Seat,passed:(s.passed??[0,0,0,0]).map((n,seat)=>n+(seat===s.turn?1:0)),history:names[s.turn]+' passed.'};
  const lowest=blocked(next);
  if(!lowest)return next;
  const low=pips(next.hands[lowest[0]]);
  if(lowest.length>1)return {...next,finished:drawn,history:`Blocked. ${listed(lowest.map(seat=>names[seat]))} tie on ${low} pips, so nobody scores.`};
  return scoreRound(next,lowest[0],`Blocked with ${low} ${low===1?'pip':'pips'} left. `);
}
export function computerPlay(s:DominoState):DominoState{const opts=options(s);if(!opts.length)return pass(s);const counts=(n:number)=>s.hands[s.turn].filter(t=>t.a===n||t.b===n).length;const score=({tile,side}:{tile:Tile,side:End})=>{const outer=s.left===null?tile.b:side==='left'?(tile.a===s.left?tile.b:tile.a):(tile.a===s.right?tile.b:tile.a);return tile.a+tile.b+counts(outer)*1.25+(tile.a===tile.b?2:0)};const choice=[...opts].sort((a,b)=>score(b)-score(a))[0];return put(s,choice.tile.id,choice.side)}
