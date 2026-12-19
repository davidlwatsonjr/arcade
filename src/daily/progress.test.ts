import { describe, expect, it } from 'vitest';
import { dailyEntry, dailyProgressKey, dailyStatus, mergeDailyProgress, utcDate } from './progress';
import { mergeProfile, readProfile } from '../cloud/profile';
import { dailyAnswer } from '../games/wordle/engine';
import { fresh as sudoku, levels as sudokuLevels, solve as solveSudoku } from '../games/sudoku/engine';
import { fresh as sum, levels as sumLevels, solve as solveSum } from '../games/sum-logic/engine';

const day = '2026-12-19', tomorrow = '2026-12-20';
describe('daily puzzles',()=>{
  it('uses UTC dates, including local evening rollover',()=>{
    expect(utcDate(new Date('2026-12-19T18:59:59-05:00'))).toBe(day);
    expect(utcDate(new Date('2026-12-19T19:00:00-05:00'))).toBe(tomorrow);
  });
  it('reproduces daily puzzles and generates different, unique solutions the next day at every difficulty',()=>{
    expect(dailyAnswer(day)).toBe(dailyAnswer(day));
    expect(dailyAnswer(day)).not.toBe(dailyAnswer(tomorrow));
    for(const level of sudokuLevels){
      const a=sudoku(level,undefined,day), b=sudoku(level,undefined,tomorrow);
      expect(sudoku(level,undefined,day).puzzle).toEqual(a.puzzle);
      expect(b.puzzle).not.toEqual(a.puzzle);
      expect(solveSudoku(a.puzzle).count).toBe(1);
      expect(solveSudoku(b.puzzle).count).toBe(1);
    }
    for(const level of sumLevels){
      const a=sum(level,undefined,day), b=sum(level,undefined,tomorrow);
      expect(sum(level,undefined,day).puzzle).toEqual(a.puzzle);
      expect(b.puzzle).not.toEqual(a.puzzle);
      expect(solveSum(a.puzzle).count).toBe(1);
      expect(solveSum(b.puzzle).count).toBe(1);
    }
  });
  it('merges monotonic status, dates and independent variants',()=>{
    const solved={wordle:dailyEntry(day,3),'sudoku:Easy':dailyEntry(day,3)};
    const attempted={wordle:dailyEntry(day,2),'sudoku:Hard':dailyEntry(day,1)};
    const merged=mergeDailyProgress(solved,attempted);
    expect(dailyStatus(merged,'wordle',day)).toBe(3);
    expect(dailyStatus(merged,'sudoku:Hard',day)).toBe(1);
    expect(dailyStatus(merged,'sudoku:Medium',day)).toBe(0);
    expect(dailyStatus(merged,'wordle',tomorrow)).toBe(0);
    const next=mergeDailyProgress(merged,{wordle:dailyEntry(tomorrow,1)});
    expect(dailyStatus(next,'wordle',tomorrow)).toBe(1);
    expect(mergeDailyProgress(next,solved)).toEqual(next);
  });
  it('retains completion through signed-in profile merge and readback',()=>{
    const profile=(progress:unknown)=>({settings:{[dailyProgressKey]:progress},devices:{},best:0});
    const local=profile({wordle:dailyEntry(day,1)});
    const remote=profile({wordle:dailyEntry(day,3)});
    expect(readProfile(JSON.stringify(mergeProfile(local,remote,local.settings,false)))).toEqual(remote);
    expect(mergeProfile(remote,local,{},false)).toEqual(remote);
  });
});
