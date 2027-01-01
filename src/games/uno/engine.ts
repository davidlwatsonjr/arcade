import {advance as next,canPlay,deal,deck as shuffledDeck,drawCard,drawMany,passTurn,playCard,type Card,type Color,type Kind,type Table} from '../../../server/src/uno/engine.mjs';
export {canPlay,colors,type Card,type Color,type Kind} from '../../../server/src/uno/engine.mjs';
// The rules are shared with matches. This file adds the four solo seats, texts and records.
export type Side=0|1|2|3;
export type Four<T>=[T,T,T,T];
export const names=['You','West','North','East'] as const;
export const advance=(seat:Side,direction:1|-1,steps=1):Side=>next(seat,direction,steps,4) as Side;
export type State={hands:Four<Card[]>,stock:Card[],discard:Card[],color:Color,turn:Side,direction:1|-1,drawnId:number|null,winner:Side|null,wins:Four<number>,message:string,
  /** The color in play when each player last drew, which everyone at the table saw. It usually means they
   * hold none of it, though a player may draw by choice. Older saves have none. */
  lacks?:Four<Color|null>,
  /** A game of several rounds to 500 points. Without it, every round is a game of its own. */
  game?:PointsGame};
export type PointsGame={target:500,scores:Four<number>,round:number};
export const pointsGame=():PointsGame=>({target:500,scores:[0,0,0,0],round:1});
export const cardPoints=(c:Card)=>c.kind==='wild'||c.kind==='wild4'?50:c.kind==='skip'||c.kind==='reverse'||c.kind==='draw2'?20:Number(c.kind);
/** The seat that has won the game, or null while it goes on. In a points game, a round can have a winner before the game has. */
export const gameWinner=({winner,game}:Pick<State,'winner'|'game'>):Side|null=>winner===null||game&&game.scores[winner]<game.target?null:winner;
/** Ends the round for the player who emptied their hand, and counts it everywhere at once, so it cannot count twice. */
function settle(s:State,winner:Side):State{
  const points=s.hands.flat().reduce((sum,c)=>sum+cardPoints(c),0);
  const game=s.game&&{...s.game,scores:s.game.scores.map((score,i)=>i===winner?score+points:score) as Four<number>};
  const won=gameWinner({winner,game})!==null,verb=winner===0?'win':'wins';
  return {...s,winner,...game&&{game},wins:s.wins.map((wins,i)=>won&&i===winner?wins+1:wins) as Four<number>,
    message:game?`${names[winner]} ${verb} the round and ${winner===0?'score':'scores'} ${points}.`:`${names[winner]} ${verb}!`};
}
const sawDraw=(s:State,seat:Side,color:Color|null):Four<Color|null>=>(s.lacks??[null,null,null,null]).map((old,i)=>i===seat?color:old) as Four<Color|null>;
const words:Partial<Record<Kind,string>>={skip:'skip',reverse:'reverse',draw2:'draw two',wild:'wild',wild4:'wild draw four'};
/** How a card is spoken: "red 5", "blue draw two", "wild". */
export const cardName=(c:Card)=>(c.color?c.color+' ':'')+(words[c.kind]??c.kind);
export const label=(c:Card)=>c.kind==='draw2'?'+2':c.kind==='wild4'?'+4':c.kind==='reverse'?'↺':c.kind==='skip'?'⊘':c.kind==='wild'?'W':c.kind;
export const opening='Play a matching color or number.';
export const deck=(random=Math.random):Card[]=>shuffledDeck(random);
export const start=(wins:Four<number>=[0,0,0,0],random=Math.random,game?:PointsGame):State=>({...deal(4,random) as Pick<State,'hands'|'stock'|'discard'|'color'|'turn'|'direction'|'drawnId'>,winner:null,wins,message:opening,...game&&{game}});
/** Deals again with the same scores. A finished game has no next round. */
export const nextRound=(s:State,random=Math.random):State=>s.game&&s.winner!==null&&gameWinner(s)===null
  ?start(s.wins,random,{...s.game,round:s.game.round+1}):s;
/** What decides which cards can be played. */
export type Position=Pick<Table,'hands'|'discard'|'color'|'turn'|'drawnId'>;
/** Why the player to move cannot play a card, or null when they can. */
export function whyNot(s:Position,c:Card):string|null{
  if(canPlay(s,c))return null;
  if(s.drawnId!==null&&s.drawnId!==c.id)return 'Only the card you just drew can be played.';
  if(c.kind==='wild4')return `You can play a wild draw four only without a ${s.color} card.`;
  const last=s.discard[s.discard.length-1];
  const name=cardName(c),value=last.color===null?'':' or '+(words[last.kind]??last.kind);
  return `${name[0].toUpperCase()+name.slice(1)} does not match ${s.color}${value}.`;
}
export function play(s:State,id:number,choice?:Color):State{
 const played=s.winner===null?playCard(s,id,choice):null;
 if(!played)return s;
 const {card,penalty,table}=played,who=s.turn,other=played.other as Side,skip=card.kind==='skip';
 const done:State={...s,...table as typeof s,message:names[who]+' played '+cardName(card)+(choice&&card.color===null?' and chose '+choice:'')+'.'+(penalty?` ${names[other]} ${other===0?'draw':'draws'} ${penalty} and ${other===0?'miss':'misses'} a turn.`:card.kind==='reverse'?' Direction reversed.':skip?` ${names[other]} ${other===0?'miss':'misses'} a turn.`:'')};
 // The last card still makes the next player draw, and those cards count.
 const after=penalty?{...done,...drawMany(done,other,penalty,Math.random) as Pick<State,'hands'|'stock'|'discard'>,lacks:sawDraw(s,other,null)}:done;
 return table.hands[who].length===0?settle(after,who):after;
}
export function draw(s:State):State{
 const drawn=s.winner===null?drawCard(s,Math.random):null;
 if(!drawn)return s;
 const {card}=drawn,table=drawn.table as State,who=s.turn;
 if(!card)return {...table,message:'Stock empty; turn passed.'};
 const playable=table.drawnId!==null;
 return {...table,lacks:sawDraw(s,who,s.color),message:who!==0?names[who]+(playable?' drew a card.':' drew a card and passed.')
  :`You drew ${cardName(card)}. `+(playable?'Play it or pass.':'It cannot be played, so you passed.')};
}
export function pass(s:State):State{
 const passed=s.winner===null?passTurn(s):null;
 return passed?{...s,...passed as Pick<State,'turn'|'drawnId'>,lacks:sawDraw(s,s.turn,null),message:names[s.turn]+' passed after drawing.'}:s;
}
