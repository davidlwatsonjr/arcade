import {canPlay,colors,draw,pass,play,type Card,type State} from './engine';
import {bestMove,type Move} from './playouts';
export type {Move} from './playouts';
export type Level='easy'|'medium'|'hard';

// More playouts than this did not win more games.
const hardPlayouts=1000;
/** Carries out a move that was worked out for this position. */
export const act=(s:State,move:Move):State=>move==='draw'?draw(s):move==='pass'?pass(s):play(s,move.card.id,move.color);

/** What the player to move does next, from what that player could know. */
export function decide(s:State,level:Level='medium',random:()=>number=Math.random,playouts=hardPlayouts):Move{
  const hand=s.hands[s.turn],choices=hand.filter(card=>canPlay(s,card)),wait=s.drawnId===null?'draw':'pass';
  if(!choices.length)return wait;
  if(level==='hard')return bestMove(s,playouts,random);
  if(level==='easy'){
    // Easy now and then overlooks a card it could play, and otherwise picks any of them.
    if(wait==='draw'&&random()<.1)return wait;
    const card=choices[Math.floor(random()*choices.length)];
    return {card,color:card.color===null?colors[Math.floor(random()*4)]:undefined};
  }
  const attacks=(card:Card)=>card.kind==='draw2'||card.kind==='skip';
  const [card]=choices.sort((a,b)=>Number(b.color===s.color)-Number(a.color===s.color)||Number(attacks(b))-Number(attacks(a)));
  const held=(color:Card['color'])=>hand.filter(c=>c.color===color).length;
  return {card,color:card.color===null?[...colors].sort((a,b)=>held(b)-held(a))[0]:undefined};
}
/** A computer seat's turn. */
export const computer=(s:State,level:Level='medium',random?:()=>number,playouts?:number):State=>
  s.turn===0||s.winner!==null?s:act(s,decide(s,level,random,playouts));
