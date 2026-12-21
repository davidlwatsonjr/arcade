import {test,expect,type Page} from '@playwright/test';

const saved=(page:Page,key:string)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)??'null'),key);
async function open(page:Page,slug:string){
 await page.goto('/games/'+slug+'/');
 await expect(page.locator('#account-trigger')).toBeEnabled();
}
for(const [slug,key,selector,occupied,initial] of [
 ['connect-four','arcade:connectfour:board','.connect-grid button:enabled','.connect-grid button.p1, .connect-grid button.p2',0],
 ['reversi','arcade:reversi:v1','.ex-reversi button:enabled','.ex-reversi button span',4],
] as const){
 test(slug+' settles a natural move and restores its exact board after reload',async({page})=>{
  await open(page,slug);
  await expect(page.locator(occupied)).toHaveCount(initial);
  await page.locator(selector).first().click();
  await expect.poll(()=>page.locator(occupied).count()).toBeGreaterThan(initial);
  await expect(page.locator(selector).first()).toBeEnabled();
  const state=await saved(page,key);
  const labels=await page.locator(slug==='reversi'?'.ex-reversi button':'.connect-grid button').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')));
  await page.reload();
  await expect(page.locator(selector).first()).toBeEnabled();
  expect(await saved(page,key)).toEqual(state);
  expect(await page.locator(slug==='reversi'?'.ex-reversi button':'.connect-grid button').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')))).toEqual(labels);
 });
}
test('I25 Yahtzee rolls, holds, scores and resumes without losing a category',async({page})=>{
 await open(page,'yahtzee');
 await page.getByRole('button',{name:'Roll dice',exact:true}).click();
 const die=page.locator('.yh-dice button').first();
 await die.click();await expect(die).toHaveAttribute('aria-pressed','true');
 await page.locator('.yh-scores button:enabled').first().click();
 await expect(page.locator('.arc-score')).toContainText('1/13 categories');
 const state=await saved(page,'arcade:yahtzee:v1');
 await page.reload();
 await expect(page.locator('.arc-score')).toContainText('1/13 categories');
 expect(await saved(page,'arcade:yahtzee:v1')).toEqual(state);
});
test('I26 Hangman retains a guess after reload',async({page})=>{
 await open(page,'hangman');
 const letter=page.getByRole('group',{name:'Letters'}).getByRole('button',{name:'A',exact:true});
 await letter.click();await expect(letter).toBeDisabled();
 await page.reload();await expect(letter).toBeDisabled();
 expect((await saved(page,'arcade:hangman:v1')).guesses).toContain('A');
});
test('A4/I32 Snake restores a paused board without advancing',async({page})=>{
 await open(page,'snake');
 await page.clock.install();
 await page.getByRole('button',{name:'Start',exact:true}).click();
 await page.clock.runFor(250);
 await page.getByRole('button',{name:'Pause',exact:true}).click();
 const checkpoint=()=>saved(page,'arcade:snake:checkpoint:v1');
 await expect.poll(async()=> (await checkpoint())?.status).toBe('paused');
 const state=await checkpoint();
 await page.reload();
 await expect(page.getByRole('button',{name:'Resume',exact:true})).toBeVisible();
 await page.clock.runFor(1000);
 expect(await checkpoint()).toEqual(state);
});
