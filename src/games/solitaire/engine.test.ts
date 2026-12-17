import {it,expect} from 'vitest';
import {fresh,reveal,move,canStack,foundationMoves,foundationSlots,changeDrawCount,undo,canUndo,hint,autoComplete,statistics,historyLimit,newDeal,isStarted,isComplete,type Card,type State,type Suit,type Pile} from './engine';
it('deals 28 tableau cards and 24 stock cards',()=>{const s=fresh();expect(s.tableau.map(p=>p.length)).toEqual([1,2,3,4,5,6,7]);expect(s.stock).toHaveLength(24)});
it('reveals the next card from stock',()=>{const s=reveal(fresh());expect(s.stock).toHaveLength(23);expect(s.waste.at(-1)?.up).toBe(true)});
it('enforces alternating colors',()=>{const c=(rank:number,suit:'H'|'S'):Card=>({rank,suit,up:true,id:''});expect(canStack(c(6,'S'),[c(7,'H')])).toBe(true);expect(canStack(c(6,'H'),[c(7,'H')])).toBe(false)});
it('does not move invalid stack',()=>{const s=fresh();expect(move(s,{kind:'waste',index:0},{kind:'tableau',index:0})).toBe(s)});


const card = (suit:Suit,rank:number,up=true):Card => ({id:suit+rank,suit,rank,up});
const fixture = (...exposed:Card[]):State => ({
  stock:[],waste:[],tableau:Array.from({length:7},(_,i)=>exposed[i]?[exposed[i]]:[]),
  foundations:{S:[],H:[],D:[],C:[]},moves:0,wins:0
});
const tableau = (index:number,offset?:number):Pile => ({kind:'tableau',index,offset});
const foundation = (index:number):Pile => ({kind:'foundation',index});
const waste: Pile = {kind:'waste',index:0};

it('allows every ace in every empty foundation position',()=>{
  for (const suit of ['S','H','D','C'] as const) {
    const s=fixture(card(suit,1));
    expect(foundationMoves(s,tableau(0))).toEqual([0,1,2,3]);
    for (let i=0;i<4;i++) {
      const next=move(s,tableau(0),foundation(i));
      expect(foundationSlots(next)[i]).toBe(suit);
      expect(next.foundations[suit]).toEqual([card(suit,1)]);
      expect(next.tableau[0]).toEqual([]);
      expect(next.moves).toBe(1);
    }
    expect(s.moves).toBe(0);
  }
});

it('extends the assigned suit in order and rejects wrong suits, gaps and unopened foundations',()=>{
  const s=fixture(card('H',1),card('H',2),card('S',1),card('H',4));
  const next=move(s,tableau(0),foundation(3));
  expect(foundationMoves(next,tableau(1))).toEqual([3]);
  expect(move(next,tableau(1),foundation(0))).toBe(next);
  expect(move(next,tableau(2),foundation(3))).toBe(next);
  expect(move(next,tableau(3),foundation(3))).toBe(next);
  expect(foundationMoves(next,tableau(2))).toEqual([0,1,2]);
  const built=move(next,tableau(1),foundation(3));
  expect(built.foundations.H.map(c=>c.rank)).toEqual([1,2]);
});

it('releases a foundation position when its last card returns to the tableau',()=>{
  const s=fixture(card('H',1),card('S',2),card('D',1));
  const assigned=move(s,tableau(0),foundation(0));
  const returned=move(assigned,foundation(0),tableau(1));
  expect(returned.tableau[1]).toEqual([card('S',2),card('H',1)]);
  expect(foundationSlots(returned)).toEqual([null,null,null,null]);
  expect(foundationSlots(move(returned,tableau(2),foundation(0)))).toEqual(['D',null,null,null]);
});

it('loads old suit-keyed saves and persists an arbitrary new position without reordering piles',()=>{
  const old=fixture(card('H',1),card('S',3));
  old.foundations.S=[card('S',1),card('S',2)];
  expect(foundationSlots(old)).toEqual(['S',null,null,null]);
  expect(foundationMoves(old,tableau(1))).toEqual([0]);
  const added=move(old,tableau(0),foundation(2));
  const restored=JSON.parse(JSON.stringify(added)) as State;
  expect(foundationSlots(restored)).toEqual(['S',null,'H',null]);
  expect(restored.foundations.S).toEqual(old.foundations.S);
});

it('allows only exposed single cards from tableau and waste and reveals the card below',()=>{
  const s=fixture(card('H',1));
  s.tableau[0]=[card('S',3,false),card('H',1)];
  s.tableau[1]=[card('D',1),card('C',2)];
  expect(foundationMoves(s,tableau(0,0))).toEqual([]);
  expect(foundationMoves(s,tableau(1,0))).toEqual([]);
  const next=move(s,tableau(0,1),foundation(2));
  expect(next.tableau[0]).toEqual([card('S',3)]);
  next.waste=[card('D',2),card('C',1)];
  expect(foundationMoves(next,waste)).toEqual([0,1,3]);
  expect(move(next,waste,foundation(1)).waste).toEqual([card('D',2)]);
});

it('recognizes a win with foundations in any order',()=>{
  const s=fixture(card('H',13));
  for (const suit of ['S','H','D','C'] as const) {
    s.foundations[suit]=Array.from({length:suit==='H'?12:13},(_,i)=>card(suit,i+1));
  }
  s.foundationSlots=['H','D','S','C'];
  expect(move(s,tableau(0),foundation(0)).wins).toBe(1);
});


it('defaults old deals to draw one and draws up to three cards in stock order',()=>{
  const s=fixture();
  s.stock=[card('H',1,false),card('C',1,false),card('D',1,false),card('S',1,false)];
  const single=reveal(s);
  expect(single.waste.map(c=>c.suit)).toEqual(['S']);
  const three=changeDrawCount(s,3);
  expect(three.stock).toEqual(s.stock);
  const first=reveal(three);
  expect(first.waste.map(c=>c.suit)).toEqual(['S','D','C']);
  expect(first.waste.every(c=>c.up)).toBe(true);
  expect(first.moves).toBe(1);
  expect(first.stock).toHaveLength(1);
  const last=reveal(first);
  expect(last.waste.map(c=>c.suit)).toEqual(['S','D','C','H']);
  const recycled=reveal(last);
  expect(recycled.waste).toEqual([]);
  expect(recycled.stock).toEqual(s.stock);
  expect(reveal(recycled).waste.map(c=>c.suit)).toEqual(['S','D','C']);
});

it('draw three exposes only the top waste card for legal moves',()=>{
  const s=fixture();
  s.drawCount=3;
  s.stock=[card('C',1,false),card('H',2,false),card('S',1,false)];
  const drawn=reveal(s);
  const moved=move(drawn,waste,foundation(3));
  expect(moved.foundations.C).toEqual([card('C',1)]);
  expect(moved.waste).toEqual([card('S',1),card('H',2)]);
  expect(foundationMoves(moved,waste)).toEqual([]);
});

it('changing a started draw mode resets the board and timer while preserving wins',()=>{
  const s=fixture(card('H',1));
  s.stock=[card('C',1,false)];
  s.wins=7;
  const started={...reveal(s),seconds:42};
  const switched=changeDrawCount(started,3,()=>0.5);
  expect(switched.drawCount).toBe(3);
  expect(switched.seconds).toBe(0);
  expect(switched.moves).toBe(0);
  expect(switched.wins).toBe(7);
  expect(switched.waste).toEqual([]);
  expect(switched.stock).toHaveLength(24);
  expect(changeDrawCount(switched,3)).toBe(switched);
});

it('undoes single and three-card draws, recycling, and restores the exact card order without rewinding time',()=>{
  const s=fixture();
  s.drawCount=3;
  s.stock=['S','H','D','C'].map(suit=>card(suit as Suit,1,false));
  const dealt=reveal(s);
  const last=reveal(dealt);
  const recycled=reveal({...last,score:35,seconds:44});
  expect(recycled.score).toBe(15);
  const beforeRecycle=undo(recycled);
  expect(beforeRecycle.waste).toEqual(last.waste);
  expect(beforeRecycle.stock).toEqual(last.stock);
  expect(beforeRecycle.seconds).toBe(44);
  expect(beforeRecycle.score).toBe(35);
  const beforeLast=undo(beforeRecycle);
  expect(beforeLast.stock).toEqual(dealt.stock);
  expect(beforeLast.waste).toEqual(dealt.waste);
  const beforeDraw=undo(beforeLast);
  expect(beforeDraw.stock).toEqual(s.stock);
  expect(beforeDraw.waste).toEqual([]);
  expect(beforeDraw.moves).toBe(0);
  expect(isStarted(beforeDraw)).toBe(true);
  expect(statistics(beforeDraw)[3].played).toBe(1);
  expect(canUndo(beforeDraw)).toBe(false);
  expect(changeDrawCount(beforeDraw,1).stock).toHaveLength(24);
});

it('undoes a move, including a flipped card, score, and flexible foundation positions',()=>{
  const s=fixture(card('H',1),card('S',2));
  s.tableau[0].unshift(card('D',8,false));
  s.score=20;
  const next=move(s,tableau(0,1),foundation(3));
  expect(next.score).toBe(35);
  expect(next.tableau[0][0].up).toBe(true);
  const back=move(next,foundation(3),tableau(1));
  expect(back.score).toBe(20);
  const undoBack=undo(back);
  expect(undoBack.foundations).toEqual(next.foundations);
  expect(foundationSlots(undoBack)).toEqual(foundationSlots(next));
  expect(undoBack.score).toBe(35);
  const restored=undo(undoBack);
  expect(restored.tableau).toEqual(s.tableau);
  expect(restored.foundations).toEqual(s.foundations);
  expect(restored.score).toBe(20);
  expect(restored.moves).toBe(0);
});

it('undoes multi-card tableau moves and waste-to-tableau moves',()=>{
  const s=fixture(card('H',7),card('C',8));
  s.tableau[0].push(card('S',6));
  s.waste=[card('D',5)];
  const next=move(s,tableau(0,0),tableau(1));
  expect(next.tableau[1]).toHaveLength(3);
  const withWaste=move(next,waste,tableau(1));
  expect(withWaste.score).toBe(5);
  expect(undo(withWaste).waste).toEqual(s.waste);
  expect(undo(undo(withWaste)).tableau).toEqual(s.tableau);
});

it('keeps undo history within the cloud save limit, restores it from JSON, and rejects stale history',()=>{
  let s=fixture(card('H',1),card('S',2));
  s.stock=(['S','H','D','C'] as Suit[]).flatMap(suit=>Array.from({length:13},(_,i)=>card(suit,i+1,false))).filter(c=>c.id!=='H1'&&c.id!=='S2');
  // Move the ace repeatedly between two legal destinations.
  for(let i=0;i<120;i++){
    s=move(s,tableau(i===0?0:1),foundation(3));
    s=move(s,foundation(3),tableau(1));
  }
  expect(s.history).toHaveLength(historyLimit);
  const encoded=JSON.stringify({schemaVersion:1,storageKey:'arcade:solitaire:v1',json:JSON.stringify(s)});
  expect(new TextEncoder().encode(encoded).length).toBeLessThan(65_536);
  const saved=JSON.parse(JSON.stringify(s)) as State;
  expect(undo(saved).foundations.H).toEqual([card('H',1)]);
  expect(canUndo({...saved,moves:saved.moves+1})).toBe(false);
});

function almostWon(drawCount:1|3=1):State {
  const s=fresh(()=>0.5,0,drawCount);
  s.stock=[]; s.waste=[];
  s.tableau=[[card('H',13)],[card('C',13)],[],[],[],[],[]];
  s.foundations=Object.fromEntries((['S','H','D','C'] as Suit[]).map(suit=>
    [suit,Array.from({length:suit==='H'||suit==='C'?12:13},(_,i)=>card(suit,i+1))])) as State['foundations'];
  s.foundationSlots=['C','D','S','H'];
  return s;
}

it('only offers an atomic legal auto-finish for an exposed and finishable board',()=>{
  const s=almostWon(3);
  s.tableau[0][0].up=false;
  expect(autoComplete(s)).toBe(s);
  s.tableau[0][0].up=true;
  const original=JSON.stringify(s);
  const done=autoComplete(s);
  expect(JSON.stringify(s)).toBe(original);
  expect(isComplete(done)).toBe(true);
  expect(done.moves).toBe(2);
  expect(done.score).toBe(20);
  expect(done.wins).toBe(1);
  expect(statistics(done)[3]).toEqual({played:1,wins:1,bestMoves:2,bestSeconds:0,bestScore:20});
  expect(undo(done)).toBe(done);
  expect(autoComplete(done)).toBe(done);
  expect(move(done,foundation(0),tableau(2))).toBe(done);
});

it('auto-finish handles the stock and stops at a repeated position when no finish is possible',()=>{
  const s=almostWon(3);
  s.stock=[{...s.tableau[1].pop()!,up:false},{...s.tableau[0].pop()!,up:false}];
  expect(isComplete(autoComplete(s))).toBe(true);
  const stuck=fixture(card('H',2));
  stuck.stock=[card('S',5,false)];
  expect(autoComplete(stuck)).toBe(stuck);
});

it('records wins per draw mode and preserves historical lifetime wins without inventing mode results',()=>{
  const old=fixture();
  old.wins=8; old.moves=4;
  expect(statistics(old)[1].played).toBe(1);
  expect(statistics(old)[1].wins).toBe(0);
  const one=autoComplete({...almostWon(),wins:old.wins,seconds:25});
  expect(statistics(one)[1].wins).toBe(1);
  const three=newDeal(one,()=>0.5,3);
  expect(three.wins).toBe(9);
  const wonThree=autoComplete({...almostWon(3),stats:three.stats,wins:three.wins,seconds:50});
  expect(wonThree.wins).toBe(10);
  expect(statistics(wonThree)[1].bestSeconds).toBe(25);
  expect(statistics(wonThree)[3].bestSeconds).toBe(50);
  const unfinished=reveal(newDeal(wonThree));
  expect(statistics(unfinished)[3].played).toBe(2);
  expect(statistics(unfinished)[3].wins).toBe(1);
});

it('hints identify legal exposed moves or a draw, and never mutate the board',()=>{
  const s=fixture(card('D',1));
  s.tableau[0].unshift(card('S',5,false));
  const before=JSON.stringify(s);
  expect(hint(s)).toEqual({kind:'move',src:tableau(0),dst:foundation(0)});
  expect(JSON.stringify(s)).toBe(before);
  const t=fixture(card('H',5),card('S',6));
  t.tableau[0].unshift(card('D',9,false));
  expect(hint(t)).toEqual({kind:'move',src:tableau(0,1),dst:tableau(1)});
  const unopened=fixture();
  unopened.stock=[card('H',1,false)];
  expect(hint(unopened)).toEqual({kind:'draw'});
  expect(hint(fixture())).toBeNull();
});

it('accounts for an untracked deal started by a client that did not understand statistics',()=>{
  const s=fresh(()=>0.5);
  s.moves=5;
  expect(statistics(s)[1].played).toBe(1);
  const next=reveal(s);
  expect(statistics(next)[1].played).toBe(1);
  expect(next.legacyDeal).toBe(true);
});
