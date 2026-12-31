export type Tile={a:number,b:number,id:string};export type Seat=0|1|2|3;export type DominoState={hands:Tile[][],chain:Tile[],left:number|null,right:number|null,turn:Seat,passes:number,round:number,scores:number[],/** The winning seat, or `drawn`. */finished:number|null,history:string,
  /** The tile placed last, and how often each seat has passed this round. Older saves have neither. */
  last?:string,passed?:number[]};
export const names=['You','West','North','East'];
/** `finished` for a blocked round that nobody wins. */
export const drawn=-1;
export const tileName=(t:Tile)=>t.a+'–'+t.b;
export const pips=(hand:Tile[])=>hand.reduce((sum,t)=>sum+t.a+t.b,0);
const listed=(words:string[])=>words.slice(0,-1).join(', ')+' and '+words[words.length-1];
export const makeSet=()=>Array.from({length:7},(_,a)=>Array.from({length:7-a},(_,i)=>({a,b:a+i,id:`${a}-${a+i}`}))).flat();
export function deal(random=Math.random):DominoState{const deck=makeSet();for(let i=deck.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}const hands=[deck.slice(0,7),deck.slice(7,14),deck.slice(14,21),deck.slice(21,28)];const high=[6,5,4,3,2,1,0].find(n=>hands.some(h=>h.some(t=>t.a===n&&t.b===n)))!;const turn=hands.findIndex(h=>h.some(t=>t.a===high&&t.b===high)) as Seat;return {hands,chain:[],left:null,right:null,turn,passes:0,round:1,scores:[0,0,0,0],finished:null,history:turn===0?'You lead.':names[turn]+' leads.'}}
export function options(s:DominoState,seat=s.turn):{tile:Tile,side:'left'|'right'}[]{if(s.finished!==null)return [];const tiles=s.hands[seat];if(s.left===null)return tiles.map(tile=>({tile,side:'right' as const}));return tiles.flatMap(tile=>[...(tile.a===s.left||tile.b===s.left?[{tile,side:'left' as const}]:[]),...(tile.a===s.right||tile.b===s.right?[{tile,side:'right' as const}]:[])])}
/** Why the player to move cannot place a tile, or null when they can. */
export function whyNot(s:DominoState,tile:Tile):string|null{
  if(options(s).some(x=>x.tile.id===tile.id))return null;
  return `${tileName(tile)} does not match ${s.left===s.right?s.left:`${s.left} or ${s.right}`}.`;
}
export function scoreRound(s:DominoState,winner:number,reason=''):DominoState{
  const points=s.hands.reduce((sum,hand,seat)=>sum+(seat===winner?0:pips(hand)),0);
  return {...s,scores:s.scores.map((score,seat)=>seat===winner?score+points:score),finished:winner,
    history:`${reason}${names[winner]} ${winner===0?'win':'wins'} the round and ${winner===0?'score':'scores'} ${points}.`};
}
export function put(s:DominoState,tileId:string,side:'left'|'right'):DominoState{const entry=options(s).find(x=>x.tile.id===tileId&&x.side===side);if(!entry)return s;const {tile}=entry;const chain=[...s.chain];let left=s.left,right=s.right;if(left===null){left=tile.a;right=tile.b;chain.push(tile)}else if(side==='left'){const outer=tile.a===left?tile.b:tile.a;chain.unshift({...tile,a:outer,b:left});left=outer}else{const outer=tile.a===right?tile.b:tile.a;chain.push({...tile,a:right!,b:outer});right=outer}const hands=s.hands.map(h=>h.filter(t=>t.id!==tileId));const next={...s,chain,left,right,hands,passes:0,last:tileId,turn:((s.turn+1)%4) as Seat,history:`${names[s.turn]} played ${tileName(tile)}.`};return hands[s.turn].length===0?scoreRound(next,s.turn):next}
export function pass(s:DominoState):DominoState{
  if(s.finished!==null||options(s).length)return s;
  const next:DominoState={...s,passes:s.passes+1,passed:(s.passed??[0,0,0,0]).map((n,seat)=>n+(seat===s.turn?1:0)),
    turn:((s.turn+1)%4) as Seat,history:names[s.turn]+' passed.'};
  if(next.passes<4)return next;
  const totals=next.hands.map(pips),low=Math.min(...totals),lowest=names.filter((_,seat)=>totals[seat]===low);
  if(lowest.length>1)return {...next,finished:drawn,history:`Blocked. ${listed(lowest)} tie on ${low} pips, so nobody scores.`};
  return scoreRound(next,totals.indexOf(low),`Blocked with ${low} ${low===1?'pip':'pips'} left. `);
}
export function computerPlay(s:DominoState):DominoState{const opts=options(s);if(!opts.length)return pass(s);const counts=(n:number)=>s.hands[s.turn].filter(t=>t.a===n||t.b===n).length;const score=({tile,side}:{tile:Tile,side:'left'|'right'})=>{const outer=s.left===null?tile.b:side==='left'?(tile.a===s.left?tile.b:tile.a):(tile.a===s.right?tile.b:tile.a);return tile.a+tile.b+counts(outer)*1.25+(tile.a===tile.b?2:0)};const choice=[...opts].sort((a,b)=>score(b)-score(a))[0];return put(s,choice.tile.id,choice.side)}
