import {describe,expect,it} from 'vitest';
import {conceal,fresh,reveal,sizes,tick,won} from './engine';
describe('Memory',()=>{
 for(const size of sizes)it('contains exactly one pair of each symbol on a '+size+'-tile board',()=>{
  const s=fresh(size);expect(s.cards).toHaveLength(size);
  for(let i=0;i<size/2;i++)expect(s.cards.filter(v=>v===i)).toHaveLength(2);
 });
 it('counts attempts, prevents a third flip, and conceals mismatches',()=>{
  const s=fresh(),a=0,b=s.cards.findIndex(x=>x!==s.cards[a]);
  const next=reveal(reveal(s,a),b);expect(next.moves).toBe(1);expect(reveal(next,2)).toBe(next);expect(conceal(next).open).toEqual([]);
 });
 it('records a win and retains independent bests on replay',()=>{
  let s=fresh(12);s=tick(reveal(s,0));s=reveal(s,s.cards.findIndex((v,i)=>i!==0&&v===s.cards[0]));
  for(let i=0;i<s.size;i++)if(!s.matched.includes(i))s=reveal(reveal(s,i),s.cards.findIndex((v,j)=>j!==i&&v===s.cards[i]));
  expect(won(s)).toBe(true);expect(s.best[12]).toEqual({moves:6,seconds:1,wins:1});expect(tick(s)).toBe(s);expect(fresh(24,s.best).best).toEqual(s.best);
 });
});
