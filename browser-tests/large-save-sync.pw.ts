import { test, expect } from '@playwright/test';
import { spiderHistory } from '../src/cloud/fixtures/spider-history';
import { saveStorageKey } from '../src/cloud/saves';

test('Spider syncs and restores a long existing game with its complete undo history', async ({ browser, baseURL }) => {
  test.skip(process.env.VITE_ARCADE_EMAIL_LINK_ENABLED !== 'true', 'Requires configured Firebase web build');
  const slug = 'spider-solitaire', key = saveStorageKey(slug)!;
  const account = {localId:'spider-player',email:'spider@example.com',emailVerified:true};
  const location = 'arcade:account:' + account.localId + ':' + key;
  const original = JSON.stringify(spiderHistory(5));
  const latest = JSON.stringify(spiderHistory());
  const saves = new Map<string,{revision:number;value:{schemaVersion:number;storageKey:string;json:string}}>([
    ['game-'+slug,{revision:1,value:{schemaVersion:1,storageKey:key,json:original}}]
  ]);
  const contexts = await Promise.all([1,2].map(() => browser.newContext({baseURL,serviceWorkers:'block'})));
  try {
    const pages = [];
    for (const [index,context] of contexts.entries()) {
      const page = await context.newPage();
      pages.push(page);
      await page.route('https://identitytoolkit.googleapis.com/**', route => route.fulfill({json:
        route.request().url().includes('accounts:lookup') ? {users:[account]} :
        {...account,idToken:'local-test',refreshToken:'fixture',expiresIn:'3600'}}));
      await page.route('**/v1/saves/**', async route => {
        const request = route.request(), id = new URL(request.url()).pathname.split('/').pop()!;
        const old = saves.get(id);
        if (request.method() === 'PUT') {
          const {baseRevision,value} = request.postDataJSON();
          if (baseRevision !== (old?.revision ?? 0)) return route.fulfill({status:409,json:{}});
          saves.set(id,{revision:baseRevision+1,value});
        }
        return saves.has(id) ? route.fulfill({json:saves.get(id)}) : route.fulfill({status:404,json:{error:'save_not_found'}});
      });
      await page.goto('/auth/email-link/?mode=signIn&oobCode=fixture&apiKey=test');
      await page.getByLabel('Email address').fill(account.email);
      await page.getByRole('button',{name:'Continue'}).click();
      await expect(page.getByText('You’re signed in.')).toBeVisible();
      if (index === 0) await page.evaluate(({location,original,latest}) => {
        localStorage.setItem(location,latest);
        localStorage.setItem(location+':cloud',JSON.stringify({revision:1,json:original}));
      },{location,original,latest});
      await page.goto('/games/'+slug+'/');
      await expect(page.locator('.live-save')).toHaveAttribute('data-sync','current',{timeout:10000});
      expect(saves.get('game-'+slug)?.value.json).toBe(latest);
      expect(await page.evaluate(key=>localStorage.getItem(key),location)).toBe(latest);
      await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeEnabled();
    }
    await pages[1].getByRole('button',{name:'Undo',exact:true}).click();
    await expect.poll(()=>JSON.parse(saves.get('game-'+slug)!.value.json).undo.length,{timeout:10000}).toBe(149);
    await expect.poll(()=>pages[0].evaluate(key=>JSON.parse(localStorage.getItem(key)!).undo.length,location),{timeout:10000}).toBe(149);
  } finally { await Promise.all(contexts.map(context=>context.close())); }
});
