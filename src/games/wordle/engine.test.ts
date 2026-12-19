import {describe,it,expect} from 'vitest';import {evaluate,fresh,submit,dailyAnswer,valid,dictionarySize,answers} from './engine';describe('Wordle',()=>{it('allocates repeated letters only once',()=>expect(evaluate('APPLE','ALLEY')).toEqual(['exact','present','absent','present','absent']));it('marks exact positions',()=>expect(evaluate('APPLE','APPLE')).toEqual(Array(5).fill('exact')));it('daily deterministic',()=>expect(dailyAnswer('2026-11-22')).toBe(dailyAnswer('2026-11-22')));it('rejects nonwords',()=>expect(valid('ZZZZZ')).toBe(false));it('records win',()=>{const s=fresh();expect(submit({...s,input:s.answer}).wins).toBe(1)})});
it('accepts expanded dictionary and preserves common words',()=>{expect(dictionarySize).toBeGreaterThan(14000);for(const word of ['ROSSA','JETTY','CUPPA','APPLE','SLATE','WHOOP'])expect(valid(word)).toBe(true);expect(valid('ZZZZZ')).toBe(false)});

it('uses a broad, unique, valid answer pool',()=>{
  expect(answers.length).toBeGreaterThan(1500);
  expect(new Set(answers).size).toBe(answers.length);
  expect(answers.every(word=>/^[A-Z]{5}$/.test(word)&&valid(word))).toBe(true);
});
it('does not repeat random puzzles through a full cycle, including the cycle boundary',()=>{
  let s=fresh(3,2,null,undefined,()=>0);
  const played=new Set([s.answer]);
  for(let i=1;i<answers.length;i++){
    s=fresh(s.wins,s.losses,null,s,()=>0);
    expect(played.has(s.answer)).toBe(false);
    played.add(s.answer);
  }
  expect(played.size).toBe(answers.length);
  expect(s.seenAnswers).toHaveLength(answers.length);
  expect(JSON.stringify(s).length).toBeLessThan(65536);
  const next=fresh(s.wins,s.losses,null,s,()=>0);
  expect(next.answer).not.toBe(s.answer);
  expect(next.seenAnswers).toEqual([next.answer]);
  expect([next.wins,next.losses]).toEqual([3,2]);
});
it('migrates an old save and retains history when switching daily and random modes',()=>{
  const old={answer:'APPLE',guesses:['APPLE'],input:'',daily:null,wins:4,losses:2};
  const random=fresh(4,2,null,old,()=>0);
  expect(random.answer).not.toBe(old.answer);
  const daily=fresh(4,2,'2026-12-19',random,()=>0);
  expect(daily.answer).toBe('STEAM');
  const next=fresh(4,2,null,JSON.parse(JSON.stringify(daily)),()=>0);
  expect(next.seenAnswers).toEqual(expect.arrayContaining([old.answer,random.answer,daily.answer,next.answer]));
  expect([old.answer,random.answer,daily.answer]).not.toContain(next.answer);
});
it('preserves the prior daily and schedules each expanded answer once per full UTC cycle',()=>{
  expect(dailyAnswer('2026-12-19')).toBe('STEAM');
  const date=(day:number)=>new Date(Date.UTC(2026,11,20+day)).toISOString().slice(0,10);
  const scheduled=answers.map((_,i)=>dailyAnswer(date(i)));
  expect(new Set(scheduled)).toEqual(new Set(answers));
  expect(scheduled[0]).not.toBe(dailyAnswer('2026-12-19'));
  expect(dailyAnswer(date(answers.length))).toBe(scheduled[0]);
  expect(dailyAnswer(date(answers.length))).not.toBe(scheduled.at(-1));
});
