import {test, expect} from '@playwright/test';

for (const touch of [false, true]) {
  test(`Solitaire moves only legal exposed cards by double ${touch ? 'tap' : 'click'}`, async ({browser,baseURL}) => {
    const page = await browser.newPage({baseURL, hasTouch:touch, viewport:touch ? {width:375,height:812} : undefined});
    await page.addInitScript(() => {
      const heart = (rank:number,up=true) => ({id:'H'+rank,suit:'H',rank,up});
      localStorage.setItem('arcade:solitaire:v1', JSON.stringify({
        stock:[], waste:[heart(2)], tableau:[[heart(3,false),heart(1)],[],[],[],[],[],[]],
        foundations:{S:[],H:[],D:[],C:[]}, moves:0,wins:0
      }));
    });
    await page.goto('/games/solitaire/');
    const twice = async (selector:string) => {
      const card = page.locator(selector);
      if (touch) { await card.tap(); await card.tap(); }
      else await card.dblclick();
    };
    const waste = '[data-card-drop="waste"]';
    await twice(waste);
    await expect(page.locator('.arc-score')).toContainText('Moves 0');
    await twice('.sol-table-card:not(.down)');
    await expect(page.locator('.sol-table-card')).toHaveAccessibleName('3 of hearts');
    await twice(waste);
    await expect(page.locator('[data-card-drop="foundation:1"]')).toHaveAccessibleName(/2 of hearts/);
    await expect(page.locator('.arc-score')).toContainText('Moves 2');
    await page.close();
  });
}
