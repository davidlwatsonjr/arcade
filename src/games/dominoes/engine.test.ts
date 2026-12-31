import {describe,expect,it} from 'vitest';
import {computerPlay,deal,drawn,makeSet,options,pass,pips,put,whyNot,type DominoState,type Tile} from './engine';
import save from '../../../browser-tests/fixtures/dominoes-save.json';

const t=(a:number,b:number):Tile=>({a,b,id:a+'-'+b});
/** Your turn, with the chain 2–4, 4–5, so the ends are 2 and 5. */
const table=(hand:Tile[],extra:Partial<DominoState>={}):DominoState=>({...deal(),chain:[t(2,4),t(4,5)],left:2,right:5,turn:0,
  hands:[hand,[t(6,6)],[t(0,0)],[t(1,1)]],...extra});
const chain=(s:DominoState)=>s.chain.map(x=>x.a+'-'+x.b).join(' ');

describe('Dominoes',()=>{
  it('has 28 unique tiles and deals seven to each seat',()=>{
    expect(new Set(makeSet().map(x=>x.id)).size).toBe(28);
    expect(deal().hands.map(h=>h.length)).toEqual([7,7,7,7]);
  });
  it('places the opening tile and advances the turn',()=>{
    const s=deal(()=>.5),next=put(s,options(s)[0].tile.id,'right');
    expect(next.chain).toHaveLength(1);
    expect(next.hands[s.turn]).toHaveLength(6);
    expect(next.turn).toBe((s.turn+1)%4);
  });
  it.each([
    ['the left end, as it lies',t(1,2),'left','1-2 2-4 4-5',1,5],
    ['the left end, turned',t(2,6),'left','6-2 2-4 4-5',6,5],
    ['the right end, as it lies',t(5,6),'right','2-4 4-5 5-6',2,6],
    ['the right end, turned',t(3,5),'right','2-4 4-5 5-3',2,3],
    ['a double on the left',t(2,2),'left','2-2 2-4 4-5',2,5],
    ['a double on the right',t(5,5),'right','2-4 4-5 5-5',2,5],
  ] as const)('places %s',(_,tile,side,result,left,right)=>{
    const next=put(table([tile,t(0,1)]),tile.id,side);
    expect([chain(next),next.left,next.right,next.last,next.turn]).toEqual([result,left,right,tile.id,1]);
  });
  it('lets a tile that fits both ends go to either',()=>{
    const s=table([t(2,5),t(0,1)]);
    expect(options(s).map(x=>x.side)).toEqual(['left','right']);
    expect(chain(put(s,'2-5','left'))).toBe('5-2 2-4 4-5');
    expect(chain(put(s,'2-5','right'))).toBe('2-4 4-5 5-2');
  });
  it('says why a tile cannot be played',()=>{
    const s=table([t(0,1),t(1,2)]);
    expect(whyNot(s,t(1,2))).toBeNull();
    expect(whyNot(s,t(0,1))).toBe('0–1 does not match 2 or 5.');
    expect(whyNot({...s,right:2},t(0,1))).toBe('0–1 does not match 2.');
    expect(put(s,'0-1','left')).toBe(s);
  });
  it('refuses a pass with a playable tile, and counts the others',()=>{
    const able=table([t(1,2)]);
    expect(pass(able)).toBe(able);
    const next=pass(table([t(0,1)]));
    expect([next.turn,next.passes,next.passed,next.history]).toEqual([1,1,[1,0,0,0],'You passed.']);
    expect(pass({...next,turn:0}).passed).toEqual([2,0,0,0]);
  });
  it('scores every other pip when a hand is empty',()=>{
    const next=put(table([t(1,2)],{scores:[10,0,0,0]}),'1-2','left');
    expect([next.finished,next.scores]).toEqual([0,[24,0,0,0]]);
    expect(next.history).toBe('You win the round and score 14.');
    expect(pass(next)).toBe(next);
  });

  const blocked=(hands:Tile[][])=>{
    let s=table(hands[0],{hands,scores:[1,2,3,4]});
    for(let i=0;i<4;i++)s=pass(s);
    return s;
  };
  it('ends after four passes, and the single lowest hand scores the rest',()=>{
    const s=blocked([[t(6,6)],[t(0,1)],[t(3,3)],[t(4,4)]]);
    expect(s.hands.map(pips)).toEqual([12,1,6,8]);
    expect([s.finished,s.scores]).toEqual([1,[1,28,3,4]]);
    expect(s.history).toBe('Blocked with 1 pip left. West wins the round and scores 26.');
  });
  it.each([
    ['two',[[t(0,3)],[t(6,6)],[t(1,1),t(0,1)],[t(4,4)]],'You and North tie on 3 pips'],
    ['three',[[t(6,6)],[t(0,4)],[t(1,3)],[t(0,1),t(0,3)]],'West, North and East tie on 4 pips'],
    ['four',[[t(0,6)],[t(3,3)],[t(0,0),t(0,6)],[t(1,1),t(1,3)]],'You, West, North and East tie on 6 pips'],
  ])('scores nothing for a %s-way tie on the lowest pips',(_,hands,text)=>{
    const s=blocked(hands);
    expect([s.finished,s.scores]).toEqual([drawn,[1,2,3,4]]);
    expect(s.history).toBe(`Blocked. ${text}, so nobody scores.`);
    expect(options(s)).toEqual([]);
  });

  it('keeps the same 28 tiles and a matching chain through 300 computer rounds',()=>{
    const all=makeSet().map(x=>x.id).sort().join();
    let blockedRounds=0;
    for(let round=0;round<300;round++){
      let s=deal();
      for(let n=0;s.finished===null&&n<200;n++)s=computerPlay(s);
      expect(s.finished).not.toBeNull();
      expect([...s.hands.flat(),...s.chain].map(x=>x.id).sort().join()).toBe(all);
      s.chain.forEach((tile,i)=>{if(i)expect(tile.a).toBe(s.chain[i-1].b);});
      if(s.passes===4)blockedRounds++;
    }
    expect(blockedRounds).toBeGreaterThan(0);
  });
  it('resumes a round saved by the previous build',()=>{
    const s=save as unknown as DominoState;
    expect(s).not.toHaveProperty('last');
    const next=computerPlay(s);
    expect(next).not.toBe(s);
    expect(next.scores).toEqual(s.scores);
  });
});
