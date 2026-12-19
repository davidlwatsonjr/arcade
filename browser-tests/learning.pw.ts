import {test, expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
const catalog: {slug:string}[] = JSON.parse(await readFile(new URL('../src/game-catalog.json',import.meta.url),'utf8'));

test('every game has opt-in guidance, with no panel by default',async({page})=>{
  test.setTimeout(180_000);
  await page.setViewportSize({width:360,height:800});
  for(const {slug} of catalog){
    await page.goto('/games/'+slug+'/');
    await expect(page.locator('.game-content')).toBeVisible();
    await expect(page.locator('.learning-tip'),slug).toHaveCount(0);
    await page.getByRole('button',{name:'Game menu'}).click();
    await page.getByRole('checkbox',{name:'Learning Mode',exact:true}).check();
    await page.keyboard.press('Escape');
    const tip=page.getByRole('complementary',{name:'Learning guidance'});
    await expect(tip,slug).toBeVisible();
    await expect(tip.locator('p'),slug).not.toBeEmpty();
    for(const width of [360,1280]){
      await page.setViewportSize({width,height:800});
      expect.soft(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),slug+' at '+width).toBe(true);
    }
    await page.setViewportSize({width:360,height:800});
    await page.getByRole('button',{name:'Game menu'}).click();
    await page.getByRole('checkbox',{name:'Learning Mode',exact:true}).uncheck();
    await page.keyboard.press('Escape');
    await expect(tip).toHaveCount(0);
  }
});

test('toggle mid-game, persist separately and practice without writing gameplay',async({page})=>{
  await page.goto('/games/tic-tac-toe/');
  await page.getByRole('button',{name:'Cell 1 empty'}).click();
  await expect(page.locator('.board button.computer')).toHaveCount(1);
  const getSave=()=>page.evaluate(()=>localStorage.getItem('arcade.tictactoe.board.v1'));
  const before=await getSave();
  await page.getByRole('button',{name:'Game menu'}).click();
  await page.getByRole('checkbox',{name:'Learning Mode',exact:true}).check();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('complementary',{name:'Learning guidance'})).toBeVisible();
  expect(await getSave()).toBe(before);
  await page.reload();
  await expect(page.getByRole('complementary',{name:'Learning guidance'})).toBeVisible();
  await page.getByRole('button',{name:'How to Play'}).click();
  const help=page.getByRole('dialog',{name:'How to Play'});
  await expect(help.getByLabel('Learning mode during solo play')).toBeChecked();
  await help.getByRole('button',{name:'Guided tutorial'}).click();
  await help.getByRole('button',{name:'Next',exact:true}).click();
  await help.getByRole('button',{name:'Next',exact:true}).click();
  await help.getByRole('button',{name:'Top-right',exact:true}).click();
  await expect(help.getByText(/Tutorial complete/)).toBeVisible();
  await help.getByRole('button',{name:'Practice scenario'}).click();
  await help.getByRole('button',{name:'Top-left',exact:true}).click();
  await expect(help.getByText(/Not quite/)).toBeVisible();
  await help.getByRole('button',{name:'Bottom-right',exact:true}).click();
  await expect(help.getByText(/Correct!/)).toBeVisible();
  await help.getByRole('button',{name:'Strategy',exact:true}).click();
  await expect(help.getByRole('region',{name:'Strategy lesson'})).toBeVisible();
  expect(await getSave()).toBe(before);
  const issues=await new AxeBuilder({page}).include('#help-panel').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(issues.violations.map(v=>v.id)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.goto('/games/connect-four/');
  await expect(page.locator('.learning-tip')).toHaveCount(0);
  await page.goto('/games/tic-tac-toe/');
  await expect(page.locator('.learning-tip')).toBeVisible();
  expect(await getSave()).toBe(before);
});

test('solo learning mode is not exposed in a human match',async({page})=>{
  const id='12345678-1234-4000-8000-123456789012';
  const match={id,game:'tic-tac-toe',board:Array(9).fill(0),names:['You','Friend'],width:3,turn:1,seat:1,outcome:null,revision:1,updated:Date.now()};
  await page.addInitScript(()=>localStorage.setItem('arcade:game-overrides:v1',JSON.stringify({'tic-tac-toe':{learning:true}})));
  await page.route('**/v1/pilot/matches**',route=>route.fulfill({json:route.request().url().includes('/matches/')?match:[match]}));
  await page.goto('/games/tic-tac-toe/#match='+id);
  await expect(page.locator('.match-board')).toBeVisible();
  await expect(page.locator('.learning-tip')).toHaveCount(0);
  await page.getByRole('button',{name:'Game menu'}).click();
  await expect(page.getByRole('checkbox',{name:'Learning Mode',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'How to Play'}).click();
  await expect(page.getByRole('dialog').getByLabel('Learning mode during solo play')).toHaveCount(0);
});
