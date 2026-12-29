import { expect, test } from '@playwright/test';
import {expectDisclosureGeometry} from './fixtures/visual';

test('All Games search filters locally and clears on mobile', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto('/');
  const catalog = page.getByRole('region', { name: 'All Games' });
  const search = catalog.getByRole('searchbox', { name: 'Search games' });
  // Wait until the production worker has finished caching lazy game and account assets.
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await search.fill('conect fuor');
  await expect(catalog.getByRole('heading', { name: 'Connect Four' })).toBeVisible();
  await expect(catalog.getByRole('heading', { name: 'Reversi' })).toHaveCount(0);
  await search.fill('zzzzzz');
  await expect(catalog.getByText('No games match your search.')).toBeVisible();
  await search.press('Tab');
  await page.keyboard.press('Enter');
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
  await expect(catalog.getByRole('heading', { name: 'Reversi' })).toBeVisible();
  await context.close();
});

test('catalog filters combine with fuzzy tags and restore the full category set',async({page})=>{
  await page.goto('/');
  const all=page.getByRole('region',{name:'All Games'});
  await all.getByRole('button',{name:'Multiplayer',exact:true}).click();
  await all.getByRole('searchbox').fill('words');
  await expect(all.locator('.game-card')).toHaveCount(2);
  await expect(all.getByRole('heading',{name:'Hangman'})).toBeVisible();
  await expect(all.getByRole('heading',{name:'Word Tiles'})).toBeVisible();
  await all.getByRole('button',{name:'All',exact:true}).click();
  await all.getByRole('searchbox').fill('words with friends');
  await expect(all.getByRole('heading',{name:'Word Tiles'})).toBeVisible();
  await all.getByRole('searchbox').fill('');
  await expect(all.getByRole('heading',{name:'Wordle'})).toBeVisible();
});

test('All Games controls align and reflow without clipping or layout shifts',async({page})=>{
  await page.goto('/');
  const catalog=page.getByRole('region',{name:'All Games'});
  const search=catalog.getByRole('searchbox');
  const criterion=catalog.getByRole('button',{name:/Sort All Games by/});
  const order=catalog.getByRole('button',{name:/Order:/});
  await expect(criterion).toBeEnabled();
  await criterion.click();
  await catalog.getByRole('option',{name:'Time Played'}).click();
  for(const colorScheme of ['dark','light'] as const){
    await page.emulateMedia({colorScheme});
    for(const width of [320,360,390,650,651,768,1024,1366]){
      await page.setViewportSize({width,height:768});
      const [a,b,c]=await Promise.all([search.boundingBox(),criterion.boundingBox(),order.boundingBox()]);
      expect(a!.height).toBeGreaterThanOrEqual(44);
      expect(b!.height).toBeCloseTo(c!.height,0);
      expect(b!.y).toBeCloseTo(c!.y,0);
      if(width>650){
        expect(a!.y).toBeCloseTo(b!.y,0);
        expect(a!.height).toBeCloseTo(b!.height,0);
      }else expect(a!.y+a!.height).toBeLessThan(b!.y);
      expect(c!.x+c!.width).toBeLessThanOrEqual(width);
      await expectDisclosureGeometry(criterion);
      await expectDisclosureGeometry(order);
      expect(await catalog.locator('.custom-select__label,.custom-select__value').evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1))).toBe(true);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const widths=await catalog.locator('.catalog-filters button').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().width));
      await catalog.getByRole('button',{name:'Multiplayer',exact:true}).click();
      expect(await catalog.locator('.catalog-filters button').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().width))).toEqual(widths);
      await catalog.getByRole('button',{name:'All',exact:true}).click();
    }
  }
  await order.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(order).toHaveText(/Low to high/);
  await expect(order).toBeFocused();
  await page.reload();
  await expect(order).toHaveText(/Low to high/);
});
