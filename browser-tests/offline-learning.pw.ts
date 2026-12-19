import {test,expect} from '@playwright/test';

test('cached game assets, learning and practice survive an offline reload',async({page,context})=>{
  await page.goto('/games/backgammon/');
  await page.evaluate(async()=>{await navigator.serviceWorker.ready});
  await page.reload();
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.getByRole('button',{name:'Game menu'}).click();
  await page.getByRole('checkbox',{name:'Learning Mode',exact:true}).check();
  await page.keyboard.press('Escape');
  await expect(page.locator('.learning-tip')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('group',{name:'Backgammon board'})).toBeVisible();
  await expect(page.locator('.learning-tip')).toBeVisible();
  await page.getByRole('button',{name:'How to Play'}).click();
  await page.getByRole('button',{name:'Practice scenario'}).click();
  await page.getByRole('button',{name:'Bear off the checker'}).click();
  await expect(page.getByText(/Correct!/)).toBeVisible();
});
