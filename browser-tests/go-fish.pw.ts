import { expect,test } from '@playwright/test';
import type { State,Card } from '../src/games/go-fish/engine';

const key='arcade:go-fish:v1';
function fixture():State{
  const hands:Card[][]=[
    [{rank:1,suit:0},{rank:1,suit:1},{rank:7,suit:0}],
    [{rank:1,suit:2},{rank:7,suit:1},{rank:5,suit:0}]
  ];
  const deck=Array.from({length:52},(_,i)=>({rank:i%13+1,suit:Math.floor(i/13)}))
    .filter(c=>!hands.flat().some(h=>h.rank===c.rank&&h.suit===c.suit));
  return {hands,deck,books:[[],[]],turn:0,phase:'playing',message:'Ask the computer for a rank you hold.',round:1};
}

test('Go Fish has one ask target per held rank and supports click, keyboard and drag',async({page})=>{
  await page.addInitScript(({key,state})=>localStorage.setItem(key,JSON.stringify(state)),{key,state:fixture()});
  await page.setViewportSize({width:390,height:844});
  await page.goto('/games/go-fish/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
  const hand=page.getByRole('group',{name:'Your ranks'});
  const ace=hand.getByRole('button',{name:'Ask for A, 2 in hand'});
  await expect(hand.getByRole('button')).toHaveCount(2);
  await expect(page.getByRole('heading',{name:'Ask the computer for…'})).toHaveCount(0);
  await expect(page.locator('.fish-table').getByRole('button')).toHaveCount(2);
  await ace.focus();
  await page.keyboard.press('Enter');
  await expect(hand.getByRole('button',{name:'Ask for A, 3 in hand'})).toBeVisible();
  await expect(page.locator('.arc-message')).toContainText('received 1 A');
  const seven=hand.getByRole('button',{name:'Ask for 7, 1 in hand'});
  const from=(await seven.boundingBox())!,to=(await page.locator('[data-card-drop="ask"]').boundingBox())!;
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);
  await page.mouse.down();
  await page.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:10});
  await page.mouse.up();
  await expect(hand.getByRole('button',{name:'Ask for 7, 2 in hand'})).toBeVisible();
  const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
  await expect.poll(async()=> (await stored()).round).toBe(3);
  await hand.getByRole('button',{name:'Ask for A, 3 in hand'}).click();
  await expect(page.locator('.arc-message')).toContainText('went fishing');
});
