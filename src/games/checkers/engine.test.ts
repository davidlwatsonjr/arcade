import {describe,it,expect} from 'vitest';
import {initial,movesFor,apply,fresh,advance,aiMove,computerMove,type Board,type Game,type Move,type Side} from './engine';

// '.' empty, m/k your man/king, c/q computer man/king. Row 1 is the computer's home row.
const board=(...rows:string[]):Board=>Array.from({length:8},(_,r)=>Array.from({length:8},(_,c)=>({m:1,k:2,c:-1,q:-2} as Record<string,number>)[rows[r]?.[c]]??0));
const at=(b:Board,turn:Side=1,extra:Partial<Game>={}):Game=>({...fresh(),board:b,turn,...extra});
const go=(game:Game,from:[number,number],to:[number,number]):Game=>{
  const move=movesFor(game.board,game.turn,game.forced??undefined).find(m=>String(m.from)===String(from)&&String(m.to)===String(to));
  if(!move)throw Error('Illegal '+from+' to '+to);
  return advance(game,move);
};
const targets=(moves:Move[])=>moves.map(m=>m.to.join()).sort();

it('starts with twelve pieces per side',()=>{const b=initial().flat();expect(b.filter(x=>x===1)).toHaveLength(12);expect(b.filter(x=>x===-1)).toHaveLength(12)});
it('requires captures',()=>{const b=initial().map(row=>row.map(()=>0));b[5][2]=1;b[4][3]=-1;expect(movesFor(b,1)).toEqual([{from:[5,2],to:[3,4],capture:[4,3]}]);expect(apply(b,movesFor(b,1)[0])[4][3]).toBe(0)});
it('crowns at opponent baseline',()=>{const b=initial().map(row=>row.map(()=>0));b[1][2]=1;const m=movesFor(b,1)[0];expect(Math.abs(apply(b,m)[m.to[0]][m.to[1]])).toBe(2)});
it('offers every mandatory capture and no quiet move',()=>{
  const b=board('........','........','........','........','.c...c..','m.....m.');
  expect(movesFor(b,1)).toEqual([{from:[5,0],to:[3,2],capture:[4,1]},{from:[5,6],to:[3,4],capture:[4,5]}]);
});
describe('jump chains',()=>{
  it('holds one piece through a three-jump chain, then passes the turn',()=>{
    let g=at(board('.......c','..c.....','........','..c.....','........','..c.....','.m......'));
    g=go(g,[6,1],[4,3]);expect([g.turn,g.forced]).toEqual([1,[4,3]]);expect(targets(movesFor(g.board,1,g.forced!))).toEqual(['2,1']);
    g=go(g,[4,3],[2,1]);expect([g.turn,g.forced]).toEqual([1,[2,1]]);
    g=go(g,[2,1],[0,3]);expect([g.turn,g.forced]).toEqual([-1,null]);
    expect(g.last).toEqual({side:1,path:[[6,1],[4,3],[2,1],[0,3]],captured:[[5,2],[3,2],[1,2]]});
  });
  it('lets the player choose at a branch',()=>{
    const g=go(at(board('.......c','........','........','..c.c...','........','..c.....','.m......')),[6,1],[4,3]);
    expect(targets(movesFor(g.board,1,g.forced!))).toEqual(['2,1','2,5']);
  });
  it('ends a chain when its piece is crowned, even with another jump available',()=>{
    let g=go(at(board('........','..c.c...','........','..c.....','...m....')),[4,3],[2,1]);
    expect(g.forced).toEqual([2,1]);
    g=go(g,[2,1],[0,3]);
    expect([g.board[0][3],g.turn,g.forced]).toEqual([2,-1,null]);
    expect(movesFor(g.board,1,[0,3])[0].capture).toEqual([1,4]);
  });
  it('ends the turn when a piece is crowned, even with another jump available',()=>{
    const g=go(at(board('........','..c.c...','.m......')),[2,1],[0,3]);
    expect([g.board[0][3],g.turn,g.forced]).toEqual([2,-1,null]);
    expect(movesFor(g.board,1,[0,3]).some(m=>m.capture)).toBe(true);
  });
});
describe('endings',()=>{
  it('is lost with no pieces left',()=>{
    const g=go(at(board('........','........','........','..c.....','.m......')),[4,1],[2,3]);
    expect([g.finished,g.record]).toEqual([1,{wins:1,losses:0}]);
  });
  it('is lost with pieces but no legal move',()=>{
    const g=go(at(board('........','........','........','........','........','c.......','.m......','..m...m.')),[7,6],[6,7]);
    expect(g.finished).toBe(1);
  });
  it('ignores moves after the end',()=>{const g=at(board('.k'),1,{finished:-1});expect(advance(g,{from:[0,1],to:[1,0]})).toBe(g);});
});
describe('draws',()=>{
  const kings=()=>at(board('.q......','........','........','........','........','........','........','......k.'));
  const lap=(g:Game)=>go(go(go(go(g,[7,6],[6,5]),[0,1],[1,2]),[6,5],[7,6]),[1,2],[0,1]);
  it('needs the third occurrence of a position with the same player to move',()=>{
    const second=lap(kings());expect(second.finished).toBe(0);
    let g=go(second,[7,6],[6,5]);g=go(g,[0,1],[1,2]);g=go(g,[6,5],[7,6]);expect(g.finished).toBe(0);
    g=go(g,[1,2],[0,1]);
    expect([g.finished,g.drawn,g.record]).toEqual(['draw','repetition',{wins:0,losses:0,draws:1}]);
  });
  it('comes after 40 quiet king moves by each side, not 39',()=>{
    const step=go({...kings(),quiet:77},[7,6],[6,5]);expect([step.quiet,step.finished]).toEqual([78,0]); // 39 each
    const forty=go(step,[0,1],[1,2]);expect([forty.quiet,forty.finished]).toEqual([79,0]); // your 40th
    const both=go(forty,[6,5],[5,4]);expect([both.finished,both.drawn]).toEqual(['draw','moves']);
  });
  it('starts again after a capture or an uncrowned move',()=>{
    const man=at(board('.q......','........','........','........','........','........','.......m','........'),1,{quiet:79});
    expect(go(man,[6,7],[5,6])).toMatchObject({quiet:0,finished:0});
    const capture=at(board('.q.....q','........','........','........','........','....c...','.....k..'),1,{quiet:79});
    expect(go(capture,[6,5],[4,3])).toMatchObject({quiet:0,finished:0});
    expect(Object.values(go(capture,[6,5],[4,3]).seen!)).toEqual([1]);
  });
  it('counts from the current position of a save without draw history',()=>{
    const old=kings();expect(old.seen).toBeUndefined();
    expect(lap(lap(old)).drawn).toBe('repetition');expect(lap(old).finished).toBe(0);
  });
  it('gives a win priority over the move limit',()=>{
    const g=go(at(board('........','........','........','........','........','c.......','.k......','..k...k.'),1,{quiet:79}),[7,6],[6,5]);
    expect(g.finished).toBe(1);
  });
});
describe('computer levels',()=>{
  const seeded=(seed:number)=>()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/2**32;};
  const flip=(b:Board)=>b.map(row=>row.map(p=>-p||0).reverse()).reverse();
  const back=(m:Move):Move=>{const f=([r,c]:[number,number]):[number,number]=>[7-r,7-c];return {from:f(m.from),to:f(m.to),...(m.capture?{capture:f(m.capture)}:{})};};
  it('keeps the original strategy for Medium',()=>{
    let g=fresh();const random=seeded(3);
    for(let i=0;i<40&&!g.finished;i++){
      if(g.turn===-1)expect(computerMove(g.board,'medium',g.forced??undefined)).toEqual(aiMove(g.board,3,g.forced??undefined));
      const moves=movesFor(g.board,g.turn,g.forced??undefined);g=advance(g,moves[Math.floor(random()*moves.length)]);
    }
  });
  it('Hard takes the capture that continues; Medium takes the single one',()=>{
    const b=board('........','........','.....c.m','....m...','.....c..','....m...');
    expect(computerMove(b,'medium')).toMatchObject({from:[4,5],to:[6,3]});
    expect(computerMove(b,'hard')).toMatchObject({from:[2,5],to:[4,3]});
    expect(movesFor(apply(b,{from:[2,5],to:[4,3],capture:[3,4]}),-1,[4,3])).toHaveLength(1);
  });
  for(const [stronger,weaker] of [['medium','easy'],['hard','medium']] as const)
    it(`${stronger} scores at least 60% against ${weaker} over 200 seeded games, all moves legal`,{timeout:60000},()=>{
      let points=0;
      for(let n=0;n<200;n++){
        // Each random opening is played twice, once from each side.
        const random=seeded(1000+(n>>1)),strongSide=(n%2?1:-1) as Side;let g=fresh();
        for(let i=0;i<4;i++){const ms=movesFor(g.board,g.turn,g.forced??undefined);g=advance(g,ms[Math.floor(random()*ms.length)]);}
        for(let ply=4;ply<400&&!g.finished;ply++){
          const level=g.turn===strongSide?stronger:weaker,mine=g.turn===-1,forced=g.forced??undefined;
          const move=mine?computerMove(g.board,level,forced,random):back(computerMove(flip(g.board),level,forced&&[7-forced[0],7-forced[1]],random)!);
          expect(movesFor(g.board,g.turn,forced)).toContainEqual(move);
          g=advance(g,move!);
        }
        points+=g.finished===strongSide?1:g.finished===-strongSide?0:.5;
      }
      console.info(`${stronger} v ${weaker}: ${points}/200`);
      expect(points/200).toBeGreaterThanOrEqual(.6);
    });
});
