import {test,expect} from '@playwright/test';
test('Memory board is playable, persists, and celebrates a completed game',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 // Seed before React mounts; writing after mount races its initial save effect.
 // Never overwrite real progress on later reloads in this test.
 await page.addInitScript(()=>{
   if(!localStorage.getItem('arcade:memory:v1'))localStorage.setItem('arcade:memory:v1',JSON.stringify({size:12,cards:[0,0,1,1,2,2,3,3,4,4,5,5],open:[],matched:[],moves:0,seconds:0,best:{}}));
 });
 await page.goto('/games/memory/');
 const board=page.getByRole('group',{name:'Memory board'});
 const ready=()=>expect(page.getByRole('button',{name:'Sign In',exact:true})).toBeEnabled();
 const matched=board.locator('[data-face="matched"]');
 const tiles=board.getByRole('button');
 await ready();
 await expect(tiles).toHaveCount(12);
 await expect(tiles.first()).toHaveAccessibleName('Tile 1, face down');
 for(let i=0;i<12;i+=2){
   await tiles.nth(i).click();
   await expect(tiles.nth(i)).toHaveAttribute('data-face','open');
   await tiles.nth(i+1).click();
   await expect(matched).toHaveCount(i+2);
   if(i===0){
     await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('arcade:memory:v1')??'{}').matched)).toEqual([0,1]);
     await page.reload();
     await ready();
     await expect(matched).toHaveCount(2);
   }
 }
 await expect(page.getByRole('dialog',{name:'You matched them all!'})).toBeVisible();
 await page.getByRole('button',{name:'View game'}).click();
 await expect(page.locator('.memory-best')).toContainText('6 attempts');
 await page.reload();
 await expect(page.getByRole('dialog',{name:'You matched them all!'})).toBeVisible();
 await page.getByRole('button',{name:'New game'}).click();
 {await page.getByRole('button',{name:'Game menu'}).click();await page.locator('#game-options summary').filter({hasText:'Board size:'}).click();await page.getByRole('radio',{name:'36 tiles'}).check();await page.keyboard.press('Escape');await page.keyboard.press('Escape');}
 await expect(board.getByRole('button')).toHaveCount(36);
});
test('mobile sidebar opens, navigates and exposes statistics',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto('/');
 const trigger=page.getByRole('button',{name:'Open navigation'});
 await trigger.click();
 const nav=page.getByRole('navigation',{name:'Arcade navigation'});
 await expect(nav).toBeVisible();
 await nav.getByRole('button',{name:'Statistics'}).click();
 const stats=page.getByRole('dialog',{name:'Statistics'});
 await expect(stats).toBeVisible();
 await expect(stats.getByRole('link',{name:'Memory'})).toBeVisible();
 await stats.getByRole('button',{name:'Close statistics'}).click();
 await expect(trigger).toBeFocused();
 await trigger.click();
 await nav.getByRole('button',{name:'All Games',exact:true}).click();
 await nav.getByRole('link',{name:'Browse game library'}).click();
 await expect(nav).toBeHidden();
 await expect(page).toHaveURL(/#all-games$/);
});
test('active guest play time is counted and stops while statistics are open',async({page})=>{
 await page.goto('/games/memory/');
 await expect(page.getByRole('button',{name:'Sign In',exact:true})).toBeVisible();
 await page.locator('.memory-tile').first().click();
 await page.waitForTimeout(2300);
 await page.getByRole('button',{name:'Open navigation'}).click();
 await page.getByRole('button',{name:'Statistics',exact:true}).click();
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('arcade:play-time:v1')??'{}').memory??0);
 await expect.poll(read).toBeGreaterThanOrEqual(2);
 const counted=await read();
 await page.waitForTimeout(2500);
 expect(await read()).toBe(counted);
 await expect(page.locator('.stats-summary strong').first()).not.toHaveText('0s');
});
