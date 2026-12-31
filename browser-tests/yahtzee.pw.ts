import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {fresh,type State} from '../src/games/yahtzee/engine';
import previousSave from './fixtures/yahtzee-save.json' with {type:'json'};

const key='arcade:yahtzee:v1';
const mid:State={...fresh(),dice:[3,3,3,5,1],held:[true,true,true,false,false],rolls:2,last:'Large straight',
  scores:{Ones:3,Fours:12,Sixes:18,'Three of a kind':22,'Large straight':0,'Full house':25}};
const full:State['scores']={Ones:3,Twos:6,Threes:9,Fours:12,Fives:15,Sixes:18,'Three of a kind':22,'Four of a kind':0,'Full house':25,'Small straight':30,'Large straight':0,Yahtzee:50};
const saved=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!) as State,key);
const row=(page:Page,name:string)=>page.locator('.yh-scores').getByRole('button',{name:new RegExp('^'+name+'[ ,]')});
const message=(page:Page)=>page.locator('.arc-message:visible');
async function open(page:Page,state?:unknown){
  await page.addInitScript(([k,s])=>{if(s&&!localStorage.getItem(k as string))localStorage.setItem(k as string,JSON.stringify(s));},[key,state??null]);
  await page.goto('/games/yahtzee/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}

/** Replaces the save of a loaded game. While a page is still loading, the game would write its own state over it. */
async function load(page:Page,state:State){
  await page.evaluate(([k,s])=>localStorage.setItem(k as string,JSON.stringify(s)),[key,state] as const);
  await page.reload();
  await expect(page.locator('#account-trigger')).toBeEnabled();
}

test('yahtzee: open, scoring, zero and used categories differ in text and name',async({page})=>{
  await open(page,mid);
  await expect(row(page,'Threes')).toHaveAccessibleName('Threes 9 points');
  await expect(row(page,'Yahtzee')).toHaveAccessibleName('Yahtzee Take 0');
  await expect(row(page,'Yahtzee')).toContainText('Take 0');
  await expect(row(page,'Full house')).toHaveAccessibleName('Full house 25 points, used');
  const mark=(name:string)=>row(page,name).locator('b').evaluate(el=>getComputedStyle(el,'::before').content);
  expect(await mark('Full house')).toContain('✓');
  await expect(row(page,'Large straight')).toHaveAccessibleName('Large straight 0 points, used, last scored');
  expect(await mark('Large straight')).toContain('Last ✕');
  await expect(row(page,'Large straight')).toBeDisabled();
  await expect(page.locator('.yh-bonus')).toHaveText('Upper bonus33/63');
  await row(page,'Yahtzee').click();
  await expect(message(page)).toHaveText('Scored 0. 3 rolls left.');
  await expect(row(page,'Threes')).toHaveAccessibleName('Threes, open');
});
test('yahtzee: refresh keeps dice, holds and rolls left',async({page})=>{
  await open(page,mid);
  await page.getByRole('button',{name:'Die 1, 3, held'}).click();
  const state=await saved(page);
  await page.reload();
  await expect(message(page)).toContainText('1 roll left.');
  await expect(page.locator('.yh-dice [aria-pressed=true]')).toHaveCount(2);
  expect(await saved(page)).toEqual(state);
  await page.getByRole('button',{name:'Roll again'}).click();
  await expect(message(page)).toContainText('Last roll. Choose a score.');
  expect((await saved(page)).dice.slice(1,3)).toEqual([3,3]);
  await expect(page.getByRole('button',{name:'Roll again'})).toBeDisabled();
});
test('yahtzee: a save from the previous version loads unchanged and plays on',async({page})=>{
  await open(page,previousSave);
  await expect(message(page)).toContainText('1 roll left.');
  expect(await saved(page)).toEqual(previousSave);
  await expect(page.locator('.yh-scores .last')).toHaveCount(0);
  await row(page,'Chance').click();
  await expect(page.locator('.arc-score')).toHaveText('Total 19 · 4/13 categories');
});
test('yahtzee: focus moves to the next step through a whole turn and the final score',async({page})=>{
  await open(page,{...fresh(),scores:full});
  await page.getByRole('button',{name:'Roll dice',exact:true}).focus();
  await page.keyboard.press('Enter');await expect(message(page)).toContainText('2 rolls left.');
  await expect(page.locator('.yh-roll')).toBeFocused();
  await page.keyboard.press('Enter');await page.keyboard.press('Enter');
  await expect(page.locator('.yh-scores')).toBeFocused();
  await page.keyboard.press('Enter');await expect(row(page,'Chance')).toBeEnabled(); // an extra press scores nothing
  await page.keyboard.press('Tab');await expect(row(page,'Chance')).toBeFocused();
  await page.keyboard.press('Enter');
  const dialog=page.locator('dialog.round-finish[open]');
  await expect(dialog).toContainText('Final score: ');
  await dialog.getByRole('button',{name:'View game'}).click();
  await expect(page.locator('.yahtzee-game .round-next')).toBeFocused();
  await expect(page.locator('.yh-roll')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page.locator('.yh-roll')).toBeFocused();
  await expect(page.locator('.arc-score')).toHaveText('Total 0 · 0/13 categories');
});
test('yahtzee: focus elsewhere is left alone',async({page})=>{
  await open(page,mid);
  await page.locator('.yh-dice button').nth(3).click();
  await page.locator('.yh-roll').evaluate((el:HTMLElement)=>el.click()); // rolls without taking focus
  await expect(message(page)).toContainText('Last roll.');
  await expect(page.locator('.yh-dice button').nth(3)).toBeFocused();
});
for(const [width,height] of [[320,640],[360,640],[390,844],[768,1024],[1024,768],[1366,768]])test(`yahtzee: dice, Roll and the scorecard fit ${width}×${height}`,async({page})=>{
  await page.setViewportSize({width,height});
  await open(page,mid);
  const fits=async()=>{
    // Fonts differ by device, so measure with a wide one.
    await page.addStyleTag({content:'.yahtzee-game *{font-family:"DejaVu Sans",Verdana,sans-serif!important;letter-spacing:.02em!important}'});
    for(const part of await page.locator('.yahtzee-game :is(.yh-scores,.arc-message,.round-next)').all())
      expect(await part.evaluate(el=>el.getBoundingClientRect().bottom+scrollY)).toBeLessThanOrEqual(height);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const small=await page.locator('.yahtzee-game :is(.yh-dice button,.yh-scores button,.yh-roll,.round-next)').evaluateAll(all=>all.filter(el=>{const r=el.getBoundingClientRect();return r.width<43.99||r.height<43.99;}).length);
    expect(small).toBe(0);
    expect((await new AxeBuilder({page}).include('.yahtzee-game').analyze()).violations).toEqual([]);
  };
  await fits();
  await load(page,{...mid,rolls:0,last:'Three of a kind'});
  await expect(message(page)).toHaveText(/^(Rolled.*)?Scored 22\. 3 rolls left\.$/);
  await fits();
  await load(page,{...fresh(),finished:true,last:'Chance',scores:{...full,Chance:21}});
  await page.getByRole('button',{name:'View game'}).click();
  await expect(page.locator('.yh-bonus')).toHaveText('Upper bonus✓ 35');
  await fits();
});
