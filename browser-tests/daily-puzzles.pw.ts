import { expect, test } from '@playwright/test';
import { fresh as sudoku } from '../src/games/sudoku/engine';
import { fresh as sum } from '../src/games/sum-logic/engine';

const date='2026-12-19';
const word={answer:'STEAM',guesses:[],input:'',daily:date,wins:1,losses:0}, sdk=sudoku('Easy',undefined,date), math=sum('Easy',undefined,date);
const fixtures = [
  ['wordle','arcade:wordle:v1', {...word,guesses:[word.answer]},'New word'],
  ['sudoku','arcade:sudoku:v1', {...sdk,board:sdk.solution,won:true},'New puzzle'],
  ['sum-logic','arcade:sum-logic:v1', {...math,marks:math.puzzle.solution,won:true},'New puzzle'],
] as const;
for(const [slug,key,state,reset] of fixtures) {
  test(slug+' daily completion is retained when switching puzzles and resets at UTC midnight',async({page})=>{
    await page.clock.setFixedTime(new Date(date+'T23:59:59Z'));
    await page.addInitScript(({key,state})=>localStorage.setItem(key,JSON.stringify(state)),{key,state});
    await page.goto('/games/'+slug+'/');
    await page.locator('.round-finish[open]').getByRole('button',{name:'View game'}).click();
    const menu=page.getByRole('button',{name:'Game menu'});
    await menu.click();
    const daily=page.locator('#game-options .daily-action');
    await expect(daily).toContainText('Solved');
    await expect(daily).not.toContainText('UTC');
    await page.locator('#game-options').getByRole('button',{name:reset,exact:true}).click();
    await menu.click();
    await expect(daily).toContainText('Solved');
    await page.clock.setFixedTime(new Date('2026-12-20T00:00:01Z'));
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect(daily).toContainText('Not tried');
    await daily.click();
    await menu.click();
    await expect(daily).toContainText('Started');
  });
}
test('daily status is scoped to difficulty and survives reload after abandoning the daily board',async({page})=>{
  await page.clock.setFixedTime(new Date(date+'T12:00:00Z'));
  await page.goto('/games/sudoku/');
  const menu=page.getByRole('button',{name:'Game menu'});
  const daily=page.locator('#game-options .daily-action');
  await menu.click();
  await expect(daily).toContainText('Not tried');
  await daily.click();
  await menu.click();
  await expect(daily).toContainText('Started');
  await page.locator('#game-options').getByRole('button',{name:'New puzzle',exact:true}).click();
  await page.reload();
  await menu.click();
  await expect(daily).toContainText('Started');
  await page.locator('#game-options summary').filter({hasText:'Difficulty:'}).click();
  await page.getByRole('radio',{name:'Medium',exact:true}).check();
  await expect(daily).toContainText('Not tried');
  await page.getByRole('radio',{name:'Easy',exact:true}).check();
  await expect(daily).toContainText('Started');
});

test('a failed daily word is attempted, not solved',async({page})=>{
  await page.clock.setFixedTime(new Date(date+'T12:00:00Z'));
  await page.addInitScript(({word})=>localStorage.setItem('arcade:wordle:v1',JSON.stringify({...word,guesses:Array(6).fill('APPLE'),wins:0,losses:1})),{word});
  await page.goto('/games/wordle/');
  await page.locator('.round-finish[open]').getByRole('button',{name:'View game'}).click();
  await page.getByRole('button',{name:'Game menu'}).click();
  await expect(page.locator('#game-options .daily-action')).toContainText('Attempted');
});
