import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {fresh,movesFor,position,type Game} from '../src/games/checkers/engine';
import saves from './fixtures/checkers-saves.json' with {type:'json'};

const key='arcade:checkers:v1';
const board=(...rows:string[])=>Array.from({length:8},(_,r)=>Array.from({length:8},(_,c)=>({m:1,k:2,c:-1,q:-2} as Record<string,number>)[rows[r]?.[c]]??0));
const cell=(page:Page,row:number,column:number)=>page.locator('.check-cell').nth((row-1)*8+column-1);
const message=(page:Page)=>page.locator('.arc-message:visible');
const saved=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!) as Game,key);
const dialog=(page:Page)=>page.locator('dialog.round-finish[open]');
async function open(page:Page,state?:unknown){
  await page.addInitScript(([k,s])=>{if(s&&!localStorage.getItem(k as string))localStorage.setItem(k as string,JSON.stringify(s));},[key,state??null]);
  await page.goto('/games/checkers/');
  // The board remounts once when the account check settles.
  await expect(page.locator('#account-trigger')).toBeEnabled();
  await expect(page.locator('.checkers-grid')).toBeVisible();
}
const game=(rows:string[],extra:Partial<Game>={}):Game=>({...fresh(),board:board(...rows),...extra});
const captures=game(['.......c','........','........','........','.c...c..','m.....m.','...m....']);

test('checkers: a piece that cannot capture explains the rule and changes nothing',async({page})=>{
  await open(page,captures);
  await expect(message(page)).toHaveText('You must capture.');
  await expect(page.locator('.check-cell.must')).toHaveCount(2);
  await expect(cell(page,6,1)).toHaveAccessibleName('Row 6 column 1, your checker, must capture');
  const before=await saved(page);
  await cell(page,7,4).click();
  await expect(message(page)).toHaveText('You must capture. Choose a piece marked with an arrow.');
  await expect(page.locator('.check-cell.target,.check-cell.chosen')).toHaveCount(0);
  expect(await saved(page)).toEqual(before);
  await cell(page,6,1).click();
  await expect(cell(page,6,1)).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.check-cell.target')).toHaveCount(1);
  await expect(cell(page,4,3)).toHaveAccessibleName('Row 4 column 3, empty, legal destination');
});
test('checkers: a blocked piece says why',async({page})=>{
  await open(page);
  await cell(page,8,1).click();
  await expect(message(page)).toHaveText('That piece has no open square to move to.');
});
test('checkers: a mid-chain save from the previous version resumes with the same piece',async({page})=>{
  await open(page,saves.chain);
  await expect(message(page)).toHaveText('Keep jumping with the same piece.');
  await expect(cell(page,5,4)).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.check-cell.target')).toHaveCount(1);
  await expect(page.locator('.arc-score:visible')).toHaveText('Wins 3 · Losses 2 · Draws 0');
  await cell(page,3,2).click();
  await expect(cell(page,3,2)).toHaveAttribute('aria-pressed','true');
  await page.reload();
  await expect(cell(page,3,2)).toHaveAttribute('aria-pressed','true');
  await cell(page,1,4).click();
  await expect(cell(page,1,4)).toHaveAccessibleName(/your king, last move/);
  await expect(cell(page,2,3)).toHaveAccessibleName(/piece captured here/);
  await expect(cell(page,7,2)).not.toHaveAccessibleName(/last move/); // the older save had no path for its first jump
});
test('checkers: a save from the previous version loads unchanged and plays on',async({page})=>{
  await open(page,saves.midgame);
  await expect(message(page)).toHaveText(/Your move\.|You must capture\./);
  expect(await saved(page)).toEqual(saves.midgame);
  const move=movesFor(saves.midgame.board,1)[0];
  await cell(page,move.from[0]+1,move.from[1]+1).click();await cell(page,move.to[0]+1,move.to[1]+1).click();
  await expect.poll(async()=>(await saved(page)).last?.side).toBe(-1);
  expect(Object.keys((await saved(page)).seen!).length).toBeGreaterThan(0);
});
test('checkers: the computer’s last move and captures are marked and announced once',async({page})=>{
  await open(page,game(['.......c','........','...c....','..m.....','........','........','.m......'],{turn:-1}));
  await expect(message(page)).toHaveText('Computer captured a piece. Your move.');
  await expect(cell(page,4,3)).toHaveAccessibleName('Row 4 column 3, empty, piece captured here');
  await expect(cell(page,3,4)).toHaveAccessibleName('Row 3 column 4, empty, last move');
  await expect(cell(page,5,2)).toHaveAccessibleName('Row 5 column 2, computer checker, last move');
  expect(await page.locator('.checkers-game :is([aria-live=polite],[role=status])').count()).toBe(1);
});
for(const [name,extra,detail] of [
  ['the 40-move limit',{quiet:79},'40 moves each with no capture or uncrowned move.'],
  ['a third repetition',{},'The same position came up three times.'],
] as const)test('checkers: '+name+' is a draw with its reason, and replay keeps the record',async({page})=>{
  const rows=['.q......','........','........','........','........','........','........','......k.'];
  let state=game(rows,{...extra,record:{wins:3,losses:2}} as Partial<Game>);
  if(name==='a third repetition'){
    // The position after the king steps out has already come up twice.
    const next=game([...rows.slice(0,6),'.....k..','........']).board;
    state={...state,seen:{[position(next,-1)]:2}};
  }
  await open(page,state);
  await cell(page,8,7).click();await cell(page,7,6).click();
  await expect(dialog(page)).toContainText('Draw');await expect(dialog(page)).toContainText(detail);
  await expect(page.locator('.arc-score:visible')).toHaveText('Wins 3 · Losses 2 · Draws 1');
  await page.getByRole('button',{name:'View game'}).click();
  await expect(message(page)).toHaveText('Draw. '+detail);
  await expect(page.locator('.arc-game .round-next')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(message(page)).toHaveText('Your move.');
  await expect(cell(page,6,1)).toBeFocused();
  await expect(page.locator('.arc-score:visible')).toHaveText('Wins 3 · Losses 2 · Draws 1');
});
test('checkers: the board is one tab stop and focus survives every turn',async({page})=>{
  await open(page);
  await expect(page.locator('.checkers-grid [tabindex="0"]')).toHaveCount(1);
  await cell(page,6,1).focus();
  await page.keyboard.press('ArrowLeft');await expect(cell(page,6,1)).toBeFocused();
  await page.keyboard.press('ArrowRight');await expect(cell(page,6,2)).toBeFocused();
  await page.keyboard.press('ArrowRight');await expect(cell(page,6,3)).toBeFocused();
  await page.keyboard.press('Enter');await expect(cell(page,6,3)).toHaveAttribute('aria-pressed','true');
  // Selected and focused both show on the same square.
  await expect(cell(page,6,3)).toHaveCSS('outline-offset','-3px');await expect(cell(page,6,3)).toHaveCSS('background-color','rgb(255, 226, 143)');
  await page.keyboard.press('ArrowUp');await page.keyboard.press('ArrowRight');
  await expect(cell(page,5,4)).toBeFocused();await page.keyboard.press('Space');
  await expect(cell(page,5,4)).toHaveAccessibleName(/your checker/);
  await expect(cell(page,5,4)).toBeFocused();
  await expect(message(page)).toHaveText(/^Computer moved to row \d, column \d\. (Your move|You must capture)\.$/);
  await expect(cell(page,5,4)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('.checkers-grid :focus')).toHaveCount(0);
});
test('checkers: the difficulty choice is kept, and Medium is the default',async({page})=>{
  await open(page);
  await page.getByRole('button',{name:/game menu/i}).click();
  await page.getByText('Difficulty: Medium').click();
  await page.getByRole('radio',{name:'Hard'}).check();
  await page.reload();
  await page.getByRole('button',{name:/game menu/i}).click();
  await expect(page.getByText('Difficulty: Hard')).toBeVisible();
});
for(const [width,height] of [[320,640],[360,640],[390,844],[768,1024],[1024,768],[1366,768]])test(`checkers: board and controls fit ${width}×${height}`,async({page})=>{
  await page.setViewportSize({width,height});
  await open(page,captures);
  const bottom=async(selector:string)=>(await page.locator(selector).evaluate(el=>el.getBoundingClientRect().bottom+scrollY));
  const messageBottom=await bottom('.arc-message:visible');
  expect(messageBottom).toBeLessThanOrEqual(height);
  expect((await cell(page,1,1).boundingBox())!.width).toBeGreaterThanOrEqual(36);
  await cell(page,7,4).click(); // the longest in-game message
  if(width<600)expect(await bottom('.arc-message:visible')).toBeCloseTo(messageBottom,0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  expect((await new AxeBuilder({page}).include('.checkers-game').analyze()).violations).toEqual([]);
  await page.evaluate(([k,s])=>localStorage.setItem(k as string,JSON.stringify(s)),[key,{...captures,finished:'draw',drawn:'moves'}]);
  await page.reload();
  await page.getByRole('button',{name:'View game'}).click();
  expect(await bottom('.arc-game .round-next')).toBeLessThanOrEqual(height);
  expect((await new AxeBuilder({page}).include('.checkers-game').analyze()).violations).toEqual([]);
});
