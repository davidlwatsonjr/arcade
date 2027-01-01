import {describe,expect,it} from 'vitest';
import {computerPlay,deal,drawn,gameWinner,makeSet,newGame,nextRound,options,targetOf,targets,pass,pips,put,whyNot,type DominoState,type Tile} from './engine';
import saves from '../../../browser-tests/fixtures/dominoes-target-saves.json';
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

describe('A Dominoes game',()=>{
  const old=saves as unknown as Record<'below'|'playing'|'between',DominoState>;
  /** The other hands hold 14 pips. */
  const win=(seat:number,scores:number[],target?:number)=>{
    const hands=[[t(6,6)],[t(0,0)],[t(1,1)],[t(0,0)]] as Tile[][];hands.splice(seat,1,[t(1,2)]);
    return put(table([],{hands,scores,turn:seat as DominoState['turn'],...target&&{target}}),'1-2','left');
  };
  const points=(seat:number)=>win(seat,[0,0,0,0]).scores[seat];

  it.each(targets)('to %i goes to the first seat that reaches or passes it',target=>{
    for(const seat of [0,1,2,3])for(const [before,winner] of [[-1,null],[0,seat],[1,seat]] as const){
      const scores=[0,0,0,0];scores[seat]=target-points(seat)+before;
      const s=win(seat,scores,target);
      expect([s.scores[seat],gameWinner(s)]).toEqual([target+before,winner]);
      if(winner===null)expect(nextRound(s)).toMatchObject({round:2,scores:s.scores,target,finished:null});
      else expect([nextRound(s),computerPlay(s),pass(s)]).toEqual([s,s,s]);
    }
  });
  it('can end on a blocked round, and not on a draw below the target',()=>{
    const block=(hands:Tile[][],scores:number[])=>{let s=table([],{hands,scores});for(let i=0;i<4;i++)s=pass(s);return s;};
    const won=block([[t(6,6)],[t(0,1)],[t(3,3)],[t(4,4)]],[0,80,0,0]);
    expect([won.scores[1],gameWinner(won)]).toEqual([106,1]);
    const tied=block([[t(0,3)],[t(6,6)],[t(1,1),t(0,1)],[t(4,4)]],[99,0,0,0]);
    expect([tied.finished,gameWinner(tied)]).toEqual([drawn,null]);
    expect(nextRound(tied).scores).toEqual([99,0,0,0]);
  });
  it('starts again at zero and keeps its target',()=>{
    expect(newGame(150)).toMatchObject({target:150,round:1,scores:[0,0,0,0],finished:null});
  });
  it('plays another round when an older save has a tie at the top',()=>{
    const s=table([],{finished:0,scores:[120,120,3,0]});
    expect(gameWinner(s)).toBeNull();
    expect(nextRound(s).scores).toEqual([120,120,3,0]);
  });
  it('goes on from saves without a target',()=>{
    for(const s of Object.values(old))expect([s.target,targetOf(s)]).toEqual([undefined,100]);
    expect(gameWinner(old.below)).toBeNull();
    // Past the target in mid-round: the round is played to its end first.
    let s=old.playing;
    expect([Math.max(...s.scores)>100,gameWinner(s)]).toEqual([true,null]);
    while(s.finished===null){const next=computerPlay(s);expect(next).not.toBe(s);s=next;}
    expect(gameWinner(s)).not.toBeNull();
    expect(gameWinner(old.between)).toBe(2);
  });
  it('always ends, for each target',()=>{
    for(const target of targets){
      let s=newGame(target);
      for(let n=0;gameWinner(s)===null&&n<20000;n++)s=s.finished===null?computerPlay(s):nextRound(s);
      expect(s.scores[gameWinner(s)!]).toBe(Math.max(...s.scores));
      expect(s.scores.filter(score=>score>=target)).toHaveLength(1);
    }
  });
});
