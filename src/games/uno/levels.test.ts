import {afterEach,describe,expect,it} from 'vitest';
import {act,decide,type Level} from './computer';
import {deck,start,type Card,type State} from './engine';

// Replaced directly: a mock would record millions of calls.
const original=Math.random;
afterEach(()=>{Math.random=original;});
/** A repeatable random source (mulberry32). */
const seeded=(seed:number)=>()=>{
  seed=seed+0x6D2B79F5|0;
  let t=Math.imul(seed^seed>>>15,1|seed);
  t=t+Math.imul(t^t>>>7,61|t)^t;
  return ((t^t>>>14)>>>0)/4294967296;
};
/** Plays one seeded game, with `level` in one seat and `others` in the other three. */
function game(seed:number,level:Level,others:Level,seat:number,check?:(s:State)=>void){
  Math.random=seeded(seed*7919);
  let s=start();
  for(let turn=0;s.winner===null&&turn<3000;turn++){
    s=act(s,decide(s,s.turn===seat?level:others));
    check?.(s);
  }
  return s.winner;
}
/** Wins over games 1 to 400, with the seat moving round the table. */
const wins=(level:Level,others:Level)=>Array.from({length:400},(_,i)=>game(i+1,level,others,i%4)===i%4).filter(Boolean).length;

describe('Uno computer levels',()=>{
  it('keeps the same 108 cards after every turn of 200 games',()=>{
    const all=deck().map(c=>c.id).sort((a,b)=>a-b).join();
    for(let seed=1;seed<=200;seed++)expect(game(seed,(['easy','medium'] as const)[seed%2],'medium',0,s=>{
      const ids=[...s.hands.flat(),...s.stock,...s.discard].map(c=>c.id).sort((a,b)=>a-b).join();
      if(ids!==all)throw Error('cards changed in game '+seed);
    })).not.toBeNull();
  });
  // Four equal players win 25% each.
  it('Medium wins at least 30% of 400 games against three Easy players',()=>expect(wins('medium','easy')).toBeGreaterThanOrEqual(120));
  it('Hard wins at least 30% of 400 games against three Medium players',()=>expect(wins('hard','medium')).toBeGreaterThanOrEqual(120),300_000);

  it('Hard decides the same whatever the hidden cards are',()=>{
    Math.random=seeded(5);
    const s=start(),hidden=[...s.hands.slice(1).flat(),...s.stock].reverse();
    const swapped:State={...s,hands:[s.hands[0],...[0,1,2].map(()=>hidden.splice(0,7))] as State['hands'],stock:hidden};
    expect(decide(swapped,'hard',seeded(9))).toEqual(decide(s,'hard',seeded(9)));
  });
  it('Hard plays its last card, and picks the color it can go out with',()=>{
    const card=(id:number,kind:Card['kind'],color:Card['color']):Card=>({id,kind,color});
    const s:State={...start(),turn:1,color:'blue',discard:[card(200,'7','blue')],drawnId:null};
    s.hands[1]=[card(1,'3','blue')];
    expect(decide(s,'hard')).toEqual({card:s.hands[1][0],color:undefined});
    s.hands[1]=[card(2,'wild',null),card(3,'9','green')];
    s.hands[2]=[card(4,'9','red')];
    expect(decide(s,'hard',seeded(1))).toEqual({card:s.hands[1][0],color:'green'});
  });
});
