import {describe,it,expect} from 'vitest';
import {categories,choose,fresh,hold,roll,score,total,upperTotal,type Category,type State} from './engine';

const card=(scores:Partial<Record<Category,number>>):State=>({...fresh(),scores});
const rolled=(...dice:number[]):State=>({...fresh(),dice,rolls:1});
const play=(rounds:[Category,number[]][])=>rounds.reduce((s,[c,dice])=>choose({...s,dice,rolls:1},c),fresh());

describe('scoring',()=>{
  const cases:[Category,number[],number][]=[
    ['Ones',[1,1,3,4,1],3],['Ones',[2,3,4,5,6],0],
    ['Twos',[2,2,3,4,2],6],['Twos',[1,3,4,5,6],0],
    ['Threes',[3,3,1,2,4],6],['Threes',[1,2,4,5,6],0],
    ['Fours',[4,4,4,4,1],16],['Fours',[1,2,3,5,6],0],
    ['Fives',[5,1,2,3,4],5],['Fives',[1,2,3,4,6],0],
    ['Sixes',[6,6,6,6,6],30],['Sixes',[1,2,3,4,5],0],
    ['Three of a kind',[4,4,4,1,2],15],['Three of a kind',[4,4,1,1,2],0],['Three of a kind',[5,5,5,5,5],25],
    ['Four of a kind',[2,2,2,2,6],14],['Four of a kind',[2,2,2,5,6],0],['Four of a kind',[5,5,5,5,5],25],
    ['Full house',[2,2,3,3,3],25],['Full house',[2,2,3,3,4],0],['Full house',[3,3,3,3,3],0],['Full house',[3,3,3,3,2],0],
    ['Small straight',[1,2,3,4,4],30],['Small straight',[3,2,5,4,4],30],['Small straight',[3,4,5,6,1],30],['Small straight',[1,2,3,5,6],0],
    ['Large straight',[2,3,4,5,6],40],['Large straight',[5,4,3,2,1],40],['Large straight',[1,2,3,4,6],0],['Large straight',[1,2,3,4,4],0],
    ['Yahtzee',[6,6,6,6,6],50],['Yahtzee',[6,6,6,6,5],0],
    ['Chance',[1,2,4,6,6],19],
  ];
  it.each(cases)('%s with %j scores %i',(category,dice,points)=>expect(score(category,dice)).toBe(points));
  it('covers every category, each with a zero except Chance',()=>{
    expect(new Set(cases.map(([c])=>c))).toEqual(new Set(categories));
    for(const category of categories)if(category!=='Chance')expect(cases.some(([c,,points])=>c===category&&points===0),category).toBe(true);
  });
});
describe('totals',()=>{
  it('adds 35 at an upper total of 63, not 62',()=>{
    const short=card({Ones:2,Twos:6,Threes:9,Fours:12,Fives:15,Sixes:18}),reached=card({Ones:3,Twos:6,Threes:9,Fours:12,Fives:15,Sixes:18});
    expect([upperTotal(short),total(short)]).toEqual([62,62]);
    expect([upperTotal(reached),total(reached)]).toEqual([63,98]);
  });
  it('totals the maximum card without an extra five-of-a-kind bonus',()=>{
    const five=(n:number)=>Array(5).fill(n) as number[];
    const best=play([['Ones',five(1)],['Twos',five(2)],['Threes',five(3)],['Fours',five(4)],['Fives',five(5)],['Sixes',five(6)],
      ['Three of a kind',five(6)],['Four of a kind',five(6)],['Full house',[5,5,6,6,6]],['Small straight',[3,4,5,6,6]],['Large straight',[2,3,4,5,6]],['Yahtzee',five(6)],['Chance',five(6)]]);
    expect([best.finished,total(best)]).toEqual([true,375]);
  });
  it('totals an all-zero card',()=>{
    const zero=card(Object.fromEntries(categories.map(c=>[c,0])));
    expect([upperTotal(zero),total(zero)]).toEqual([0,0]);
  });
});
describe('turns',()=>{
  it('allows three rolls, not four',()=>{
    let s=fresh();for(let i=0;i<3;i++)s=roll(s,()=>i/6);
    expect([s.rolls,s.dice]).toEqual([3,[3,3,3,3,3]]);
    expect(roll(s,()=>0)).toBe(s);
  });
  it('keeps held dice and rerolls the rest',()=>expect(roll(hold(rolled(6,1,2,3,4),0),()=>.5).dice).toEqual([6,4,4,4,4]));
  it('refuses holds and scores before a roll',()=>{const s=fresh();expect(hold(s,0)).toBe(s);expect(choose(s,'Chance')).toBe(s);});
  it('uses each category once, including one used for zero',()=>{
    const s=choose(rolled(1,2,3,4,6),'Yahtzee');
    expect(s).toMatchObject({scores:{Yahtzee:0},last:'Yahtzee',rolls:0});
    const again={...s,dice:[6,6,6,6,6],rolls:1};
    expect(choose(again,'Yahtzee')).toBe(again);
  });
});
