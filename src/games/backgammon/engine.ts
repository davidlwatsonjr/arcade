import * as rules from '../../../server/src/backgammon/engine.mjs';
import {options,single,type Board,type Move,type Side} from '../../../server/src/backgammon/engine.mjs';
// The rules are shared with matches. This file adds the record, the texts, undo and the computer player.
export {options} from '../../../server/src/backgammon/engine.mjs';
export type {Move,Side} from '../../../server/src/backgammon/engine.mjs';

/** You are side 0 and the computer is side 1. */
export type State=rules.State&{games:[number,number];turns:number;message:string;trail?:Trail};
type Position=Board&{dice:number[]};
/** The moves of the current turn, or of the last one until the next move. `after` is the board they led to:
 * an older version plays on without updating the trail, so a trail that does not match the board is ignored. */
export type Trail={side:Side;turns:number;from:Position;moves:Move[];after:string};
export const fresh=():State=>({...rules.fresh(),games:[0,0],turns:1,message:'Roll the dice to begin.'});
export const pipCount=(s:State,side:Side):number=>s.board.reduce((sum,n,i)=>sum+(side===0?Math.max(n,0)*(i+1):Math.max(-n,0)*(24-i)),s.bar[side]*25);
export const boardKey=(s:Board)=>[s.board,s.bar,s.off].join('|');
const position=({board,bar,off,dice}:State):Position=>({board,bar,off,dice});
function raw(s:State,m:Move):State{
 const next=rules.apply(s,m),games:[number,number]=[...s.games];
 if(next.winner!==null)games[next.winner]++;
 return {...next,games,message:m.from==='bar'?'Checker entered from the bar.':m.to==='off'?'Checker borne off!':'Moved '+(m.from+1)+' → '+(m.to+1)+'.'};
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
 const dice=rules.rollDice(random);
 return {...s,dice,rolled:true,message:dice.length===4?'Doubles! Four '+dice[0]+'s.':'Dice: '+dice[0]+' and '+dice[1]+'.'};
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

export type Rule='none'|'high'|'most';
/** What limits this turn: no legal move, the higher die, or using as many dice as possible. */
export function rule(s:State):Rule|null{
 const legal=options(s);
 if(!legal.length)return s.rolled&&s.dice.length?'none':null;
 if(legal.length===single(s).length)return null;
 return legal.some(m=>options(raw(s,m)).length)?'most':'high';
}

const capital=(text:string)=>text[0].toUpperCase()+text.slice(1);
const list=(words:string[])=>words.length>1?words.slice(0,-1).join(', ')+' and '+words.at(-1):words[0];
const place=(at:Move['from']|Move['to'])=>typeof at==='number'?String(at+1):at;
export const moveText=({from,to}:Move)=>place(from)+(to==='off'?' off':' to '+place(to));
const rolled=(dice:number[])=>dice.length>2?`double ${dice[0]}s`:list(dice.map(String));
const times=['','',' twice',' three times',' four times'];
/** What the texts call the other side. */
export type Rival={name:string;its:string;/** Before "home". */home:string;/** In the middle of a sentence. */inText:string};
export const bot:Rival={name:'Computer',its:'the computer’s',home:'Computer',inText:'the computer'};
/** How the first player of a match was chosen. Your die comes first. */
export function rolloff(opening:[number,number][],{name}:Rival):string{
 const ties=opening.slice(0,-1).map(([die])=>String(die)),[yours,theirs]=opening.at(-1)!;
 return (ties.length?`You both rolled ${ties.join(', then ')}. Then you`:'You')+` rolled ${yours} and ${name} rolled ${theirs}, so ${yours>theirs?'you start':name+' starts'} with these dice.`;
}
/** Such as "Computer rolled 5 and 3 and moved 1 to 6 and 12 to 15, hitting your checker." */
export function describeTurn({side,from,moves}:Trail,only=0,rival=bot):string{
 let at:State={...fresh(),...from,turn:side,rolled:true},hits=0;
 moves.forEach((m,i)=>{const next=raw(at,m);if(i>=only)hits+=next.bar[1-side]-at.bar[1-side];at=next});
 const texts=moves.slice(only).map(moveText),names=[...new Set(texts)];
 const moved=list(names.map(text=>text+times[texts.filter(t=>t===text).length]));
 const hit=hits?`, hitting ${hits===1?'':hits+' of '}${side?'your':rival.its} checker${hits===1?'':'s'}`:'';
 return side||!moves.length?`${side?rival.name:'You'} rolled ${rolled(from.dice)} and ${moves.length?'moved '+moved+hit:'could not move'}.`:`You moved ${moved}${hit}.`;
}
/** What just happened and what to do next. */
export function describe(s:State,rival=bot):string{
 const last=lastTurn(s),now=currentTurn(s);
 if(s.turn===1)return s.rolled?`${rival.name} rolled ${rolled(now?.from.dice??s.dice)}.`:'Computer’s turn.';
 if(!s.rolled)return last?.side===1?describeTurn(last,0,rival)+' Roll your dice.':(s.turns===1?'You start. ':'Your turn. ')+'Roll your dice.';
 const limit=rule(s),{length}=s.dice,doubles=length===4;
 // An older version saves only the dice that are left.
 const whole=doubles||length===2&&s.dice[0]!==s.dice[1];
 const left=length&&limit!=='none'?` ${length} ${length===1?'die':'dice'} left.`:'';
 const done=s.message.startsWith(tookBack)?s.message+left:now?.moves.length?describeTurn(now,now.moves.length-1,rival)+left
  :whole?`You rolled ${rolled(s.dice)}${doubles?', so you have four moves':''}.`:`Dice left: ${list(s.dice.map(String))}.`;
 return done+' '+(!s.dice.length?'End your turn or undo.':limit==='none'?`No legal move with ${list([...new Set(s.dice)].map(String))}. End your turn${canUndo(s)?' or undo':''}.`
  :(s.bar[0]?'Enter your checker from the bar first.':limit?'':'Choose a checker.')+(limit&&s.bar[0]?' ':'')+(limit==='high'?`Only one die can be played, so you must use the ${options(s)[0].die}.`
  :limit==='most'?'You must use as many dice as you can, so some moves are closed.':''));
}
export function resultDetail(s:State,rival=bot):string{
 const last=lastTurn(s),side=s.winner??0,left=15-s.off[1-side];
 return (last?.moves.length?describeTurn(last,side?0:last.moves.length-1,rival)+' ':'')+(side?`${capital(rival.inText)} took all 15 checkers off. You had ${left} left.`:`You took all 15 checkers off. ${capital(rival.inText)} had ${left} left.`);
}
