import { expect, test } from '@playwright/test';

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
