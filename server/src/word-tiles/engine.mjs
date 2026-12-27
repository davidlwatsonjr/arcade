import dictionary from './words.mjs';
import {chooseMove} from './strategy.mjs';
export const SIZE=11, CENTER=60, RACK=7;
export const values=Object.freeze({A:1,B:3,C:3,D:2,E:1,F:4,G:2,H:4,I:1,J:8,K:5,L:1,M:3,N:1,O:1,P:3,Q:10,R:1,S:1,T:1,U:2,V:4,W:4,X:8,Y:4,Z:10,'?':0});
const counts={A:8,B:2,C:2,D:4,E:11,F:2,G:3,H:2,I:8,J:1,K:1,L:4,M:2,N:5,O:7,P:2,Q:1,R:5,S:4,T:5,U:4,V:2,W:2,X:1,Y:2,Z:1,'?':2};
const words=new Set(dictionary.split(' '));
export function premium(i){
 const x=Math.abs(i%SIZE-5),y=Math.abs(Math.floor(i/SIZE)-5),a=Math.min(x,y),b=Math.max(x,y);
 if(a===0&&b===0)return 'DW';
 if(a===2&&b===5)return 'TW';
 if(a===3&&b===3)return 'DW';
 if(a===1&&b===4)return 'TL';
 if((a===0&&b===3)||(a===2&&b===2)||(a===4&&b===5))return 'DL';
 return '';
}
export function shuffle(items,random=Math.random){
 const result=[...items];for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}return result;
}
export function start(random=Math.random){
 const bag=shuffle(Object.entries(counts).flatMap(([letter,n])=>Array(n).fill(letter)),random);
 return {board:Array(SIZE*SIZE).fill(null),racks:[bag.splice(0,RACK),bag.splice(0,RACK)],bag,scores:[0,0],turn:1,outcome:null,passes:0,moves:0,last:null};
}
function neighbor(i,d){const n=i+d;return n>=0&&n<SIZE*SIZE&&(Math.abs(d)===SIZE||Math.floor(i/SIZE)===Math.floor(n/SIZE))?n:-1;}
function line(board,i,d){
 let first=i,p;while((p=neighbor(first,-d))>=0&&board[p])first=p;
 const cells=[];for(let j=first;j>=0&&board[j];j=neighbor(j,d))cells.push(j);return cells;
}
const bad=error=>({error,score:0,words:[]});
export function evaluate(board,rack,placements){
 if(!Array.isArray(placements)||placements.length<1||placements.length>RACK)return bad('Place one or more tiles.');
 const next=[...board],fresh=new Set(),used=new Set();
 for(const p of placements){
  if(!p||!Number.isInteger(p.cell)||p.cell<0||p.cell>=board.length||board[p.cell]||fresh.has(p.cell)||!Number.isInteger(p.slot)||p.slot<0||p.slot>=rack.length||used.has(p.slot))return bad('Choose unused tiles and empty squares.');
  const tile=rack[p.slot];if(!Object.hasOwn(values,tile)||typeof p.letter!=='string'||!/^[A-Z]$/.test(p.letter)||(tile!=='?'&&tile!==p.letter))return bad('Choose a letter for each blank.');
  fresh.add(p.cell);used.add(p.slot);next[p.cell]={letter:p.letter,blank:tile==='?'};
 }
 const ids=[...fresh],first=ids[0],sameRow=ids.every(i=>Math.floor(i/SIZE)===Math.floor(first/SIZE)),sameCol=ids.every(i=>i%SIZE===first%SIZE);
 if(!sameRow&&!sameCol)return bad('Place tiles in a single row or column.');
 const d=sameRow?1:SIZE;
 if(!ids.every(i=>line(next,first,d).includes(i)))return bad('Fill the gaps in your word.');
 if(!board.some(Boolean)){if(!fresh.has(CENTER))return bad('Cover the center star on the first turn.');}
 else if(!ids.some(i=>[1,-1,SIZE,-SIZE].some(dir=>board[neighbor(i,dir)])))return bad('Connect to a tile already on the board.');
 const runs=new Map();
 for(const i of ids)for(const dir of [1,SIZE]){const cells=line(next,i,dir);if(cells.length>1)runs.set(cells.join(','),cells);}
 if(!runs.size)return bad('Make a word of at least two letters.');
 let score=0;const formed=[];
 for(const cells of runs.values()){
  const word=cells.map(i=>next[i].letter).join('');if(!words.has(word))return bad(word+' is not in the dictionary.');
  let points=0,mult=1;
  for(const i of cells){const bonus=fresh.has(i)?premium(i):'',v=next[i].blank?0:values[next[i].letter];points+=v*(bonus==='DL'?2:bonus==='TL'?3:1);mult*=bonus==='DW'?2:bonus==='TW'?3:1;}
  score+=points*mult;formed.push(word);
 }
 return {score:score+(ids.length===RACK?40:0),words:formed,error:null,board:next};
}
export function play(state,action,random=Math.random){
 if(state.outcome!==null||!action||typeof action!=='object')return null;
 const seat=state.turn-1,rack=state.racks[seat],next={...state,racks:state.racks.map(r=>[...r]),bag:[...state.bag],scores:[...state.scores],moves:state.moves+1,turn:3-state.turn};
 let score=0,formed=[],cells=[];
 if(action.kind==='place'){
  const result=evaluate(state.board,rack,action.placements);if(result.error)return null;
  const slots=new Set(action.placements.map(p=>p.slot));next.board=result.board;score=result.score;formed=result.words;cells=action.placements.map(p=>p.cell);
  next.racks[seat]=rack.filter((_,i)=>!slots.has(i));next.racks[seat].push(...next.bag.splice(0,RACK-next.racks[seat].length));
 }else if(action.kind==='exchange'){
  const slots=action.slots;if(!Array.isArray(slots)||!slots.length||slots.length>next.bag.length||new Set(slots).size!==slots.length||slots.some(i=>!Number.isInteger(i)||i<0||i>=rack.length))return null;
  next.racks[seat]=rack.map((l,i)=>slots.includes(i)?next.bag.shift():l);next.bag=shuffle([...next.bag,...slots.map(i=>rack[i])],random);
 }else if(action.kind!=='pass')return null;
 next.scores[seat]+=score;next.passes=score>0?0:state.passes+1;
 next.last={seat:state.turn,kind:action.kind,score,words:formed,cells};
 const emptied=!next.bag.length&&!next.racks[seat].length;
 if(emptied||next.passes>=6){
  const deductions=next.racks.map(r=>r.reduce((sum,l)=>sum+values[l],0));
  next.scores=next.scores.map((s,i)=>s-deductions[i]+(emptied&&i===seat?deductions[1-seat]:0));
  next.outcome=next.scores[0]===next.scores[1]?'draw':next.scores[0]>next.scores[1]?1:2;
 }
 return next;
}
export function playerView(state,seat){
 return {board:state.board,rack:state.racks[seat-1],remaining:state.bag.length,opponentCount:state.racks[2-seat].length,scores:state.scores,turn:state.turn,outcome:state.outcome,last:state.last,moves:state.moves,passes:state.passes};
}
// Prefix-guided search only sees the current rack and public board. Enumerate
// legal connected words in both directions; cross words are checked by evaluate.
let trie;
function getTrie(){
 if(trie)return trie;trie=Object.create(null);
 for(const word of words){let node=trie;for(const c of word)node=node[c]??=Object.create(null);node.$=true;}return trie;
}
export function computerMove(state,difficulty='normal',random=Math.random){
 const {board,racks,turn}=state,rack=racks[turn-1],root=getTrie(),empty=!board.some(Boolean),anchors=new Set();
 if(empty)anchors.add(CENTER);else for(let i=0;i<board.length;i++)if(!board[i]&&[1,-1,SIZE,-SIZE].some(d=>board[neighbor(i,d)]))anchors.add(i);
 const candidates=new Map();let visited=0;
 for(const dir of [1,SIZE]){
  const starts=new Set(),cross=dir===1?SIZE:1,crossChecks=new Map();
  for(let i=0;i<board.length;i++){
   if(board[i])continue;
   const before=[],after=[];let j=neighbor(i,-cross);while(j>=0&&board[j]){before.unshift(board[j].letter);j=neighbor(j,-cross);}
   j=neighbor(i,cross);while(j>=0&&board[j]){after.push(board[j].letter);j=neighbor(j,cross);}
   if(before.length||after.length)crossChecks.set(i,new Set(Object.keys(values).filter(l=>l!=='?'&&words.has(before.join('')+l+after.join('')))));
  }
  for(const anchor of anchors){let i=anchor,holes=0;while(i>=0){if(!board[i])holes++;if(holes>rack.length)break;if(!board[neighbor(i,-dir)])starts.add(i);i=neighbor(i,-dir);}}
  for(const begin of starts){
   function walk(i,node,used,placements,connected){
    if(++visited>450000)return;
    if(node.$&&connected&&placements.length&&(i<0||!board[i])){
     // Identical tiles and one-tile crosses can be discovered by both directions.
     // Preserve blank identity but count each distinct board result only once.
     const key=placements.map(p=>p.cell+':'+p.letter+(rack[p.slot]==='?'?'?':'')).join(',');
     if(!candidates.has(key)){
      const result=evaluate(board,rack,placements);
      if(!result.error){
       const exposed=new Set();
       for(const p of placements)for(const d of [1,-1,SIZE,-SIZE]){
        const cell=neighbor(p.cell,d);
        if(cell>=0&&!result.board[cell]&&!anchors.has(cell)&&premium(cell))exposed.add(cell);
       }
       const exposure=[...exposed].reduce((sum,cell)=>sum+(premium(cell)==='TW'?4:premium(cell)==='DW'?2:1),0);
       candidates.set(key,{score:result.score,words:result.words,exposure,placements:[...placements]});
      }
     }
    }
    if(i<0)return;
    if(board[i]){const next=node[board[i].letter];if(next)walk(neighbor(i,dir),next,used,placements,connected);return;}
    const seen=new Set();
    for(let slot=0;slot<rack.length;slot++){if(used.has(slot)||seen.has(rack[slot]))continue;seen.add(rack[slot]);
     for(const letter of rack[slot]==='?'?Object.keys(node).filter(l=>l!=='$'):[rack[slot]]){
      if(!node[letter])continue;
      if(crossChecks.has(i)&&!crossChecks.get(i).has(letter))continue;
      used.add(slot);placements.push({cell:i,slot,letter});walk(neighbor(i,dir),node[letter],used,placements,connected||anchors.has(i));placements.pop();used.delete(slot);
     }
    }
   }
   walk(begin,root,new Set(),[],false);
  }
 }
 if(candidates.size){
  const choice=chooseMove(candidates.values(),rack,state.bag.length,values,difficulty,random);
  return {kind:'place',placements:choice.placements};
 }
 return state.bag.length?{kind:'exchange',slots:rack.map((_,i)=>i).slice(0,state.bag.length)}:{kind:'pass'};
}
