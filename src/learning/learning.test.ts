import {describe,expect,it} from 'vitest';
import catalog from '../game-catalog.json';
import {lessons, practiceScenarios} from './lessons';
import {backgammonTip, cribbageTip, spadesTip, ticTacToeTip, connectFourTip} from './hints';
import {fresh as backgammon} from '../games/backgammon/engine';
import {startHand} from '../games/spades/engine';
import {start as cribbage} from '../games/cribbage/engine';
import {initial,drop} from '../games/connect-four/engine';
import {logicalDeduction, type Puzzle} from '../games/sum-logic/engine';
import {fresh as freeCell} from '../games/freecell/engine';
import {fresh as spider} from '../games/spider/engine';
import {freeCellTip,spiderTip} from './stackHints';

describe('learning content and public guidance',()=>{
  it('covers every catalog game with a tutorial, distinct practice and strategy',()=>{
    for(const {slug} of catalog){
      const l=lessons[slug],p=practiceScenarios[slug];
      expect(l.steps).toHaveLength(2);
      expect(l.strategy).toBeTruthy();
      for(const e of [l.exercise,p]) {
        expect(e.correct).toBeGreaterThanOrEqual(0);
        expect(e.correct).toBeLessThan(e.choices.length);
        expect(e.explanation).toBeTruthy();
      }
      expect(p.situation).not.toBe(l.exercise.situation);
    }
  });
  it('finds immediate wins and blocks on public boards',()=>{
    expect(ticTacToeTip(['X','X',null,'O','O',null,null,null,null],false)).toContain('row 1, column 3');
    expect(ticTacToeTip(['O','O',null,'X',null,null,'X',null,null],false)).toContain('row 1, column 3');
    let b=initial();for(let i=0;i<3;i++)b=drop(b,1,2)!;
    expect(connectFourTip(b,false)).toContain('column 2');
    expect(connectFourTip(b,true)).toBeNull();
  });
  it('gives legal bar-entry advice and does not mutate game state',()=>{
    const s=backgammon();s.bar[0]=1;s.board[23]--;s.rolled=true;s.dice=[3];
    const before=JSON.stringify(s);
    expect(backgammonTip(s,null)).toContain('bar');
    expect(backgammonTip(s,null)).toContain('point 22');
    expect(JSON.stringify(s)).toBe(before);
  });
  it('uses no concealed opponent hand when guiding bidding or discards',()=>{
    const s=startHand();s.stage='bidding';s.currentPlayer=0;
    const one=spadesTip(s,false,null);
    const other={...s,hands:[s.hands[0],[],[],[]] as typeof s.hands};
    expect(spadesTip(other,false,null)).toBe(one);
    const c=cribbage();const before=cribbageTip(c,[]);
    c.hands[1]=[];c.deck=[];c.crib=[];
    expect(cribbageTip(c,[])).toBe(before);
  });
  it('recommends a visible 31 pegging move and waits during other turns',()=>{
    const s=cribbage();s.phase='peg';s.turn=0;s.count=27;
    s.hands[0]=[{id:'H4',rank:4,suit:'H'},{id:'H5',rank:5,suit:'H'}];
    expect(cribbageTip(s,[])).toContain('31 for two points');
    s.turn=1;expect(cribbageTip(s,[])).toBeNull();
  });
  it('sum guidance takes only visible constraints, not stored solution',()=>{
    const p: Omit<Puzzle,'solution'>={size:2,values:[1,2,3,4],rows:[1,0],cols:[1,0],regions:[]};
    expect(logicalDeduction(p,[0,0,0,0])).toMatchObject({index:0,mark:1});
  });
  it('does not mutate exposed stack state or undo history',()=>{
    const f=freeCell(0,()=>.3),s=spider(1,0,()=>.3);
    const before=JSON.stringify([f,s]);
    expect(freeCellTip(f,null)).toBeTruthy();expect(spiderTip(s,null)).toBeTruthy();
    expect(JSON.stringify([f,s])).toBe(before);
  });
});
