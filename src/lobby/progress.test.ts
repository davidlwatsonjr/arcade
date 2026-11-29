import {describe,it,expect} from 'vitest';import {hasGameInProgress,inProgressSlugs} from './progress';
describe('save-based in-progress games',()=>{
 it('does not count a new puzzle or its history-only statistics',()=>{expect(hasGameInProgress('sudoku',{board:[1,2],puzzle:[1,2],notes:[[],[]],hints:0,won:false})).toBe(false);expect(hasGameInProgress('solitaire',{moves:0,wins:3})).toBe(false)});
 it('counts an active game but not a finished game',()=>{expect(hasGameInProgress('ultimate-tic-tac-toe',{moves:1,winner:null})).toBe(true);expect(hasGameInProgress('ultimate-tic-tac-toe',{moves:50,winner:'X'})).toBe(false);expect(hasGameInProgress('chess',{history:['e4'],complete:false})).toBe(true)});
 it('does not confuse game configuration with game progress',()=>expect(hasGameInProgress('snake',{speed:'fast',best:50})).toBe(false));
 it('ignores missing and invalid saved data',()=>{const store={getItem:(key:string)=>key.includes('chess')?'bad json':null};expect(inProgressSlugs(store,['chess','snake'])).toEqual([])});
 it('detects a running board from local storage',()=>{const store={getItem:(key:string)=>key==='arcade:ultimate-ttt:v1'?JSON.stringify({moves:3,winner:null}):null};expect(inProgressSlugs(store,['ultimate-tic-tac-toe','snake'])).toEqual(['ultimate-tic-tac-toe'])});
});
