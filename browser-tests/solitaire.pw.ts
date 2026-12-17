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

test('New deal protects a started deal and leaves fresh deals immediate', async ({page}) => {
  await page.goto('/games/solitaire/');
  const menu = page.getByRole('button',{name:'Game menu'});
  const deal = page.getByRole('button',{name:'New deal'});
  const score = page.locator('.arc-score');
  await expect(deal).toBeHidden();
  const prompts:string[] = [];
  page.on('dialog',async dialog=>{
    prompts.push(dialog.message());
    if (prompts.length===1) await dialog.dismiss();
    else await dialog.accept();
  });
  await menu.click();
  await deal.click();
  expect(prompts).toHaveLength(0);
  await page.getByRole('button',{name:'Draw from stock'}).click();
  await expect(score).toContainText('Moves 1');
  const saved = () => page.evaluate(()=>localStorage.getItem('arcade:solitaire:v1'));
  const before = await saved();
  await menu.click();
  await deal.click();
  await expect(score).toContainText('Moves 1');
  expect(await saved()).toBe(before);
  await menu.click();
  await deal.click();
  await expect(score).toContainText('Moves 0');
  expect(prompts).toHaveLength(2);
});
