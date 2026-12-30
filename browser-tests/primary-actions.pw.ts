import {expect,test} from '@playwright/test';
import {start as farkleStart} from '../src/games/farkle/engine';
import {fresh as blackjackStart} from '../src/games/blackjack/engine';
import type {DominoState} from '../src/games/dominoes/engine';

test('single required gameplay actions are primary while strategic alternatives are not',async({page})=>{
  const color='rgb(168, 134, 244)';
  await page.goto('/games/farkle/');
  await expect(page.getByRole('button',{name:'Roll 6 dice'})).toHaveCSS('background-color',color);
  // Seed away from the running game: its first save waits for account state and
  // could land after the fixture and replace it.
  await page.goto('/robots.txt');
  await page.evaluate(s=>localStorage.setItem('arcade:farkle:v1',JSON.stringify(s)),{...farkleStart(),phase:'choose',dice:[1,2,3,4,5,6],selected:[0]});
  await page.goto('/games/farkle/');
  const keep=page.getByRole('button',{name:'Keep 100 points'});
  await expect(keep).toHaveCSS('background-color',color);
  await keep.click();
  await expect(page.getByRole('button',{name:'Roll 5 dice'})).not.toHaveCSS('background-color',color);
  await expect(page.getByRole('button',{name:'Bank 100'})).not.toHaveCSS('background-color',color);
  await page.evaluate(s=>localStorage.setItem('arcade:blackjack:v1',JSON.stringify(s)),{...blackjackStart(),bankroll:0});
  await page.goto('/games/blackjack/');
  await expect(page.getByRole('button',{name:'Refill chips'})).toHaveCSS('background-color',color);
  const tile={a:6,b:6,id:'6-6'};
  const game:DominoState={hands:[[{a:0,b:0,id:'0-0'}],[{a:1,b:1,id:'1-1'}],[{a:2,b:2,id:'2-2'}],[{a:3,b:3,id:'3-3'}]],chain:[tile],left:6,right:6,turn:0,passes:0,round:1,scores:[0,0,0,0],finished:null,history:'Your turn'};
  await page.evaluate(s=>localStorage.setItem('arcade:dominoes:v1',JSON.stringify(s)),game);
  await page.goto('/games/dominoes/');
  await expect(page.getByRole('button',{name:'Pass (no playable tiles)'})).toHaveCSS('background-color',color);
});
