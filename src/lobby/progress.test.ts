import {fresh,draw} from '../games/tonk/engine';
import {describe,it,expect} from 'vitest';import {hasGameInProgress,inProgressSlugs} from './progress';
describe('save-based in-progress games',()=>{
 it('does not count a new puzzle or its history-only statistics',()=>{expect(hasGameInProgress('sudoku',{board:[1,2],puzzle:[1,2],notes:[[],[]],hints:0,won:false})).toBe(false);expect(hasGameInProgress('solitaire',{moves:0,wins:3})).toBe(false)});
 it('counts an active game but not a finished game',()=>{expect(hasGameInProgress('ultimate-tic-tac-toe',{moves:1,winner:null})).toBe(true);expect(hasGameInProgress('ultimate-tic-tac-toe',{moves:50,winner:'X'})).toBe(false);expect(hasGameInProgress('chess',{history:['e4'],complete:false})).toBe(true);expect(hasGameInProgress('chess',{history:['e4'],complete:false,side:'b'})).toBe(false);expect(hasGameInProgress('chess',{history:['e4','e5'],complete:false,side:'b'})).toBe(true)});
 it('does not confuse game configuration with game progress',()=>expect(hasGameInProgress('snake',{speed:'fast',best:50})).toBe(false));
 it('ignores missing and invalid saved data',()=>{const store={getItem:(key:string)=>key.includes('chess')?'bad json':null};expect(inProgressSlugs(store,['chess','snake'])).toEqual([])});
 it('detects a running board from local storage',()=>{const store={getItem:(key:string)=>key==='arcade:ultimate-ttt:v1'?JSON.stringify({moves:3,winner:null}):null};expect(inProgressSlugs(store,['ultimate-tic-tac-toe','snake'])).toEqual(['ultimate-tic-tac-toe'])});
});

it('Tonk counts a game with points and no winner, also between rounds',()=>{
  const deal=fresh(()=>.5,[8,4],7),done={...deal,phase:'round-end',winner:0};
  expect(hasGameInProgress('tonk',deal)).toBe(true);
  expect(hasGameInProgress('tonk',done)).toBe(true);
  expect(hasGameInProgress('tonk',{...done,scores:[10,4]})).toBe(false);
  expect(hasGameInProgress('tonk',{...done,scores:[10,4],target:20})).toBe(true);
  expect(hasGameInProgress('tonk',{...done,target:5})).toBe(false);
  // Saves from before the winning score: the round is played out first, and a tie at the top plays on.
  expect(hasGameInProgress('tonk',{...deal,scores:[14,4]})).toBe(true);
  expect(hasGameInProgress('tonk',{...done,scores:[14,14]})).toBe(true);
});

it('Tonk without points counts once it is played, whatever its round number',()=>{
  const deal=fresh(()=>.5,[0,0],7);
  expect(deal.phase).toBe('draw');
  expect(hasGameInProgress('tonk',deal)).toBe(false);
  const active=draw(deal,'stock');
  expect(hasGameInProgress('tonk',active)).toBe(true);
  // Legacy saves do not have the started flag.
  const {started,...rest}=deal,legacy={...rest,message:'Draw from the deck or discard pile.'};
  expect(hasGameInProgress('tonk',legacy)).toBe(false);
  expect(hasGameInProgress('tonk',{...legacy,message:'Computer discarded 3♠.'})).toBe(true);
  expect(hasGameInProgress('tonk',{...legacy,started:true})).toBe(true);
});

it('excludes resigned Spider from In Progress while keeping a stuck or active save resumable', () => {
  expect(hasGameInProgress('spider-solitaire', {moves: 13, completed: 3})).toBe(true);
  expect(hasGameInProgress('spider-solitaire', {moves: 13, completed: 3, resigned: true})).toBe(false);
  expect(hasGameInProgress('spider-solitaire', {moves: 13, completed: 8})).toBe(false);
});

it('uses the current three-life preference when projecting Sum Logic saves',()=>{
  const active={marks:[1,-1,1],hints:0,mistakes:2,won:false};
  const lost={...active,mistakes:3};
  const store={getItem:(key:string)=>key==='arcade:sum-logic:v1'?JSON.stringify(lost):null};
  expect(hasGameInProgress('sum-logic',active,true)).toBe(true);
  expect(hasGameInProgress('sum-logic',lost,true)).toBe(false);
  expect(hasGameInProgress('sum-logic',{...lost,mistakes:4},true)).toBe(false);
  expect(hasGameInProgress('sum-logic',lost,false)).toBe(true);
  expect(hasGameInProgress('sum-logic',{...lost,won:true},true)).toBe(false);
  expect(hasGameInProgress('sum-logic',{...lost,won:true},false)).toBe(false);
  expect(hasGameInProgress('sum-logic',{marks:[0,0],mistakes:0,won:false},true)).toBe(false);
  expect(inProgressSlugs(store,['sum-logic'],true)).toEqual([]);
  expect(inProgressSlugs(store,['sum-logic'],false)).toEqual(['sum-logic']);
});

it('Gin Rummy removes all completed rounds, including a stock-exhaustion draw, and ignores untouched new rounds',()=>{
  const deal={phase:'draw',winner:null,round:3,stock:Array(31).fill(1),discard:[1],turn:0,message:'Draw from the stock or the discard pile.'};
  expect(hasGameInProgress('gin-rummy',deal)).toBe(false);
  expect(hasGameInProgress('gin-rummy',{...deal,phase:'discard',stock:[]})).toBe(true);
  expect(hasGameInProgress('gin-rummy',{...deal,turn:1})).toBe(true);
  expect(hasGameInProgress('gin-rummy',{...deal,message:'Next player draws.'})).toBe(true);
  for(const winner of [0,1,null])expect(hasGameInProgress('gin-rummy',{...deal,phase:'round-end',winner,discard:[1,2]})).toBe(false);
});

it('Gin Rummy counts a game with points and no winner, also between rounds',()=>{
  const deal={phase:'draw',winner:null,round:3,scores:[34,99],stock:Array(31).fill(1),discard:[1],turn:0,message:'Draw from the stock or the discard pile.'};
  const done={...deal,phase:'round-end',winner:1};
  expect(hasGameInProgress('gin-rummy',deal)).toBe(true);
  expect(hasGameInProgress('gin-rummy',done)).toBe(true);
  expect(hasGameInProgress('gin-rummy',{...done,winner:null})).toBe(true); // a void round
  for(const scores of [[34,100],[127,99]])expect(hasGameInProgress('gin-rummy',{...done,scores})).toBe(false);
  expect(hasGameInProgress('gin-rummy',{...deal,scores:[0,0]})).toBe(false);
  // Saves from before the winning score: the round is played out first, and a tie at the top plays on.
  expect(hasGameInProgress('gin-rummy',{...deal,scores:[134,99]})).toBe(true);
  expect(hasGameInProgress('gin-rummy',{...done,scores:[134,134]})).toBe(true);
});

it('Dominoes counts a game with points and no winner, also between rounds',()=>{
  const scores=[10,20,30,99];
  for(const finished of [null,-1,0,3])expect(hasGameInProgress('dominoes',{finished,chain:[],round:3,scores})).toBe(true);
  expect(hasGameInProgress('dominoes',{finished:3,scores:[10,20,30,100]})).toBe(false);
  expect(hasGameInProgress('dominoes',{finished:3,scores:[10,20,30,100],target:150})).toBe(true);
  // Saves from before the winning score: the round is played out first, and a tie at the top plays on.
  expect(hasGameInProgress('dominoes',{finished:null,scores:[10,20,30,140]})).toBe(true);
  expect(hasGameInProgress('dominoes',{finished:3,scores:[10,140,30,140]})).toBe(true);
});

it('Dominoes ignores a round number until there are points or a tile is played',()=>{
  const deal={finished:null,chain:[],round:3,scores:[0,0,0,0]};
  expect(hasGameInProgress('dominoes',deal)).toBe(false);
  const opened={...deal,chain:[{a:1,b:2}],hands:[Array(7).fill({a:0,b:0})]};
  expect(hasGameInProgress('dominoes',opened)).toBe(false);
  expect(hasGameInProgress('dominoes',{...opened,passed:[1,0,0,0]})).toBe(true);
  expect(hasGameInProgress('dominoes',{...opened,hands:[Array(6).fill({a:0,b:0})]})).toBe(true);
  for(const finished of [-1,0,1,2,3])expect(hasGameInProgress('dominoes',{...deal,chain:[{a:1,b:2}],finished})).toBe(false);
});

it('keeps unfinished multi-hand matches resumable between hands, but not their final results',()=>{
  for(const slug of ['cribbage','euchre']){
    expect(hasGameInProgress(slug,{round:2,phase:'round-end',winner:null})).toBe(true);
    expect(hasGameInProgress(slug,{round:2,phase:'match-end',winner:0})).toBe(false);
  }
  expect(hasGameInProgress('hearts',{round:2,stage:'hand-end'})).toBe(true);
  expect(hasGameInProgress('hearts',{round:2,stage:'game-over'})).toBe(false);
  expect(hasGameInProgress('spades',{handNumber:2,stage:'hand-end'})).toBe(true);
  expect(hasGameInProgress('spades',{handNumber:2,stage:'game-over'})).toBe(false);
});

it('Rock, Paper, Scissors counts a locked choice until the reveal',()=>{
  const score={wins:1,losses:0,draws:2};
  expect(hasGameInProgress('rock-paper-scissors',{score})).toBe(false);
  expect(hasGameInProgress('rock-paper-scissors',{score,pending:{player:0,computer:2}})).toBe(true);
  expect(hasGameInProgress('rock-paper-scissors',{score,round:{player:0,computer:2}})).toBe(false);
});

it('Rock, Paper, Scissors counts a series with a won round and no winner',()=>{
  const series=(...wins:number[])=>({score:{wins:9,losses:9,draws:9},series:{length:5,wins}});
  expect(hasGameInProgress('rock-paper-scissors',series(0,0))).toBe(false);
  expect(hasGameInProgress('rock-paper-scissors',series(0,1))).toBe(true);
  expect(hasGameInProgress('rock-paper-scissors',{...series(2,2),round:{player:0,computer:2}})).toBe(true);
  for(const wins of [[3,1],[0,3]])expect(hasGameInProgress('rock-paper-scissors',series(...wins))).toBe(false);
});

it('Uno counts a points game with points and no winner, also between rounds',()=>{
  const fresh={winner:null,discard:[1],hands:[Array(7).fill(1)]};
  const points=(...scores:number[])=>({...fresh,game:{target:500,scores,round:2}});
  expect(hasGameInProgress('uno',fresh)).toBe(false);
  expect(hasGameInProgress('uno',points(0,0,0,0))).toBe(false);
  expect(hasGameInProgress('uno',points(0,40,0,0))).toBe(true);
  expect(hasGameInProgress('uno',{...points(0,499,0,0),winner:1})).toBe(true);
  expect(hasGameInProgress('uno',{...points(0,500,0,0),winner:1})).toBe(false);
  expect(hasGameInProgress('uno',{...fresh,discard:[1,2],winner:1})).toBe(false);
});
