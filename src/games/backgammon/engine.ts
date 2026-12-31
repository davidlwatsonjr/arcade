export type Side=0|1;
export type Move={from:number|'bar';to:number|'off';die:number};
export type State={board:number[];bar:[number,number];off:[number,number];turn:Side;dice:number[];rolled:boolean;winner:Side|null;games:[number,number];turns:number;message:string;trail?:Trail};
type Position=Pick<State,'board'|'bar'|'off'|'dice'>;
/** The moves of the current turn, or of the last one until the next move. `after` is the board they led to:
 * an older version plays on without updating the trail, so a trail that does not match the board is ignored. */
export type Trail={side:Side;turns:number;from:Position;moves:Move[];after:string};
const sign=(side:Side)=>side===0?1:-1;
export function fresh():State{const board=Array(24).fill(0) as number[];
board[23]=2;board[12]=5;board[7]=3;board[5]=5;
board[0]=-2;board[11]=-5;board[16]=-3;board[18]=-5;
return {board,bar:[0,0],off:[0,0],turn:0,dice:[],rolled:false,winner:null,games:[0,0],turns:1,message:'Roll the dice to begin.'}}
export const pipCount=(s:State,side:Side):number=>s.board.reduce((sum,n,i)=>sum+(n*sign(side)>0?Math.abs(n)*(side===0?i+1:24-i):0),s.bar[side]*25);
const home=(s:State,side:Side):boolean=>s.bar[side]===0&&s.board.every((n,i)=>n*sign(side)<=0||(side===0?i<=5:i>=18));
const boardKey=(s:Position)=>[s.board,s.bar,s.off].join('|');
const position=({board,bar,off,dice}:State):Position=>({board,bar,off,dice});
function primitive(s:State):Move[]{if(!s.rolled||s.winner!==null||!s.dice.length)return [];
const moves:Move[]=[],side=s.turn,who=sign(side);
for(const die of [...new Set(s.dice)]){
 const froms:(number|'bar')[]=s.bar[side]>0?['bar']:s.board.flatMap((n,i)=>n*who>0?[i]:[]);
 for(const from of froms){
  const to=from==='bar'?(side===0?24-die:die-1):from+(side===0?-die:die);
  if(to>=0&&to<24){if(s.board[to]*who>=-1)moves.push({from,to,die});continue}
  if(from==='bar'||!home(s,side))continue;
  const distance=side===0?from+1:24-from;
  if(die<distance)continue;
  if(die>distance&&s.board.some((n,i)=>n*who>0&&(side===0?i>from:i<from)))continue;
  moves.push({from,to:'off',die});
 }
}
return moves;
}
function raw(s:State,m:Move):State{
 const board=s.board.slice(),bar:[number,number]=[...s.bar],off:[number,number]=[...s.off],games:[number,number]=[...s.games],who=sign(s.turn);
 if(m.from==='bar')bar[s.turn]--;else board[m.from]-=who;
 if(m.to==='off')off[s.turn]++;else {if(board[m.to]===-who){bar[(1-s.turn) as Side]++;board[m.to]=0}board[m.to]+=who}
 const dice=s.dice.slice(),ix=dice.indexOf(m.die);dice.splice(ix,1);
 const winner=off[s.turn]===15?s.turn:null;if(winner!==null)games[winner]++;
 return {...s,board,bar,off,dice,rolled:true,winner,games,message:m.from==='bar'?'Checker entered from the bar.':m.to==='off'?'Checker borne off!':'Moved '+(m.from+1)+' → '+(m.to+1)+'.'};
}
function signature(s:State){return s.board.join(',')+'|'+s.bar.join(',')+'|'+s.off.join(',')+'|'+s.dice.slice().sort().join(',')}
function longest(s:State,memo:Map<string,number>):number{
 if(s.winner!==null)return 0;
 const m=primitive(s);if(!m.length)return 0;
 const k=signature(s);const cached=memo.get(k);if(cached!==undefined)return cached;
 let max=0;for(const opt of m){max=Math.max(max,1+longest(raw(s,opt),memo))}
 memo.set(k,max);return max;
}
export function options(s:State):Move[]{
 const moves=primitive(s);if(!moves.length)return [];
 const memo=new Map<string,number>();
 const values=moves.map(m=>1+longest(raw(s,m),memo));
 const best=Math.max(...values);
 let result=moves.filter((_,i)=>values[i]===best);
 // If only one die can be used and both dice could play, the higher die is compulsory.
 if(best===1&&s.dice.length===2&&s.dice[0]!==s.dice[1]){
  const high=Math.max(...result.map(m=>m.die));
  result=result.filter(m=>m.die===high);
 }
 return result;
}
/** The moves of the last turn that moved or passed, which can be the current one. */
export const lastTurn=(s:State):Trail|null=>s.trail?.after===boardKey(s)&&Array.isArray(s.trail.moves)&&s.trail.from?s.trail:null;
const currentTurn=(s:State):Trail|null=>{const t=lastTurn(s);return s.rolled&&t?.side===s.turn&&t.turns===s.turns?t:null};
const startTrail=(s:State):Trail=>({side:s.turn,turns:s.turns,from:position(s),moves:[],after:boardKey(s)});
/** The dice as rolled, with the played ones marked. */
export function diceShown(s:State):{die:number;used:boolean}[]{
 const left=s.dice.slice();
 return (currentTurn(s)?.from.dice??s.dice).map(die=>{const at=left.indexOf(die);if(at>=0)left.splice(at,1);return {die,used:at<0}});
}
export function endTurn(s:State):State{
 if(s.winner!==null||!s.rolled||(s.dice.length&&options(s).length))return s;
 return {...s,turn:(1-s.turn) as Side,dice:[],rolled:false,turns:s.turn===1?s.turns+1:s.turns,message:'Next player rolls.',trail:currentTurn(s)??startTrail(s)};
}
export function roll(s:State,random=Math.random):State{
 if(s.rolled||s.winner!==null)return s;
 const a=Math.floor(random()*6)+1,b=Math.floor(random()*6)+1;
 return {...s,dice:a===b?[a,a,a,a]:[a,b],rolled:true,message:a===b?'Doubles! Four '+a+'s.':'Dice: '+a+' and '+b+'.'};
}
function step(s:State,m:Move):State{
 const next=raw(s,m),trail=currentTurn(s)??startTrail(s);
 return {...next,trail:{...trail,moves:[...trail.moves,m],after:boardKey(next)}};
}
/** Your turn stays open after its last move, so it can be undone. The computer's ends at once. */
export function play(s:State,m:Move):State{
 if(!options(s).some(x=>x.from===m.from&&x.to===m.to&&x.die===m.die))return s;
 const next=step(s,m);
 if(next.winner!==null)return {...next,message:(next.winner===0?'You win!':'Computer wins!')};
 return s.turn===1?endTurn(next):next;
}
const tookBack='Took back ';
export const canUndo=(s:State)=>s.winner===null&&!!currentTurn(s)?.moves.length;
/** Takes back the last move of this turn. The dice are never rolled again. */
export function undo(s:State):State{
 const trail=currentTurn(s);
 if(!canUndo(s)||!trail)return s;
 const back=trail.moves.slice(0,-1).reduce(step,{...s,...trail.from,trail:undefined});
 return {...back,message:tookBack+moveText(trail.moves.at(-1)!)+'.'};
}
export function computerStep(s:State,random=Math.random):State{
 if(s.turn!==1||s.winner!==null)return s;
 if(!s.rolled)return roll(s,random);
 const legal=options(s);if(!legal.length)return endTurn(s);
 let best=legal[0],rating=-Infinity;
 for(const m of legal){const target=m.to==='off'?0:s.board[m.to];const r=(m.to==='off'?20:0)+(target===1?10:0)+(target<0?3:0)+m.die*.25+random()*.6;
 if(r>rating){rating=r;best=m}}
 return play(s,best);
}

export type Rule='bar'|'none'|'high'|'most';
/** What limits this turn: a checker on the bar, no legal move, the higher die, or using as many dice as possible. */
export function rule(s:State):Rule|null{
 const legal=options(s);
 if(!legal.length)return s.rolled&&s.dice.length?'none':null;
 if(s.bar[s.turn])return 'bar';
 if(legal.length===primitive(s).length)return null;
 return legal.some(m=>options(raw(s,m)).length)?'most':'high';
}

const list=(words:string[])=>words.length>1?words.slice(0,-1).join(', ')+' and '+words.at(-1):words[0];
const place=(at:Move['from']|Move['to'])=>typeof at==='number'?String(at+1):at;
export const moveText=({from,to}:Move)=>place(from)+(to==='off'?' off':' to '+place(to));
const rolled=(dice:number[])=>dice.length>2?`double ${dice[0]}s`:list(dice.map(String));
const times=['','',' twice',' three times',' four times'];
/** Such as "Computer rolled 5 and 3 and moved 1 to 6 and 12 to 15, hitting your checker." */
export function describeTurn({side,from,moves}:Trail,only=0):string{
 let at:State={...fresh(),...from,turn:side,rolled:true},hits=0;
 moves.forEach((m,i)=>{const next=raw(at,m);if(i>=only)hits+=next.bar[1-side]-at.bar[1-side];at=next});
 const texts=moves.slice(only).map(moveText),names=[...new Set(texts)];
 const moved=list(names.map(text=>text+times[texts.filter(t=>t===text).length]));
 const hit=hits?`, hitting ${hits===1?'':hits+' of '}${side?'your':'the computer’s'} checker${hits===1?'':'s'}`:'';
 return side?`Computer rolled ${rolled(from.dice)} and ${moves.length?'moved '+moved+hit:'could not move'}.`:`You moved ${moved}${hit}.`;
}
/** What just happened and what to do next. */
export function describe(s:State):string{
 const last=lastTurn(s),now=currentTurn(s);
 if(s.turn===1)return s.rolled?`Computer rolled ${rolled(now?.from.dice??s.dice)}.`:'Computer’s turn.';
 if(!s.rolled)return last?.side===1?describeTurn(last)+' Roll your dice.':(s.turns===1?'You start. ':'Your turn. ')+'Roll your dice.';
 const limit=rule(s),{length}=s.dice,doubles=length===4;
 // An older version saves only the dice that are left.
 const whole=doubles||length===2&&s.dice[0]!==s.dice[1];
 const left=length&&limit!=='none'?` ${length} ${length===1?'die':'dice'} left.`:'';
 const done=s.message.startsWith(tookBack)?s.message+left:now?.moves.length?describeTurn(now,now.moves.length-1)+left
  :whole?`You rolled ${rolled(s.dice)}${doubles?', so you have four moves':''}.`:`Dice left: ${list(s.dice.map(String))}.`;
 return done+' '+(!s.dice.length?'End your turn or undo.':limit==='none'?`No legal move with ${list([...new Set(s.dice)].map(String))}. End your turn${canUndo(s)?' or undo':''}.`
  :limit==='bar'?'Enter your checker from the bar first.':limit==='high'?`Only one die can be played, so you must use the ${options(s)[0].die}.`
  :limit==='most'?'You must use as many dice as you can, so some moves are closed.':'Choose a checker.');
}
export function resultDetail(s:State):string{
 const last=lastTurn(s),side=s.winner??0,left=15-s.off[1-side];
 return (last?.moves.length?describeTurn(last,side?0:last.moves.length-1)+' ':'')+(side?`The computer took all 15 checkers off. You had ${left} left.`:`You took all 15 checkers off. The computer had ${left} left.`);
}
