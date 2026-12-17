import {it,expect} from 'vitest';
import {fresh,reveal,move,canStack,foundationMoves,foundationSlots,changeDrawCount,type Card,type State,type Suit,type Pile} from './engine';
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
