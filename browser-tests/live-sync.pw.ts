import {test, expect} from '@playwright/test';

test('two signed-in browsers exchange settled turns without refreshing or overwriting conflicts', async ({ browser,baseURL }) => {
  test.skip(process.env.VITE_ARCADE_EMAIL_LINK_ENABLED !== 'true', 'Requires configured Firebase web build');
  const saves = new Map<string,{revision:number; value:{json:string}}>();
  const contexts = await Promise.all([1,2].map(() => browser.newContext({baseURL,serviceWorkers:'block'})));
  const key = 'game-tic-tac-toe';
  try {
    const pages = [];
    for(const context of contexts) {
      const page = await context.newPage();
      pages.push(page);
      const account = {localId:'test-player',email:'test@example.com',emailVerified:true};
      await page.route('https://identitytoolkit.googleapis.com/**', route=>route.fulfill({json:
        route.request().url().includes('accounts:lookup') ? {users:[account]} :
        {...account,idToken:'local-test',refreshToken:'fixture',expiresIn:'3600'}}));
      let releaseInitial!:()=>void;
      const initialCheck=new Promise<void>(resolve=>{releaseInitial=resolve});
      await page.route('**/v1/saves/**', async route=>{
        const request=route.request(), id=new URL(request.url()).pathname.split('/').pop()!;
        if(id===key && request.method()==='GET') await initialCheck;
        const old=saves.get(id);
        if(request.method()==='PUT'){
          const {baseRevision,value}=request.postDataJSON();
          if(baseRevision!==(old?.revision??0))return route.fulfill({status:409,json:{}});
          saves.set(id,{revision:baseRevision+1,value});
        }
        return saves.has(id)?route.fulfill({json:saves.get(id)}):route.fulfill({status:404,json:{error:'save_not_found'}});
      });
      await page.goto('/auth/email-link/?mode=signIn&oobCode=fixture&apiKey=test');
      await page.getByLabel('Email address').fill(account.email);
      await page.getByRole('button',{name:'Continue'}).click();
      await expect(page.getByText('You’re signed in.')).toBeVisible();
      await page.goto('/games/tic-tac-toe/');
      const indicator=page.locator('.live-save');
      await expect(indicator).toHaveAttribute('data-sync',/^(checking|saving)$/);
      await expect(indicator.locator('svg path')).toHaveCount(2);
      await expect(indicator.locator('svg')).toHaveCSS('animation-name','account-spin');
      await page.emulateMedia({reducedMotion:'reduce'});
      await expect(indicator.locator('svg')).toHaveCSS('animation-name','none');
      await page.emulateMedia({reducedMotion:'no-preference'});
      releaseInitial();
      await expect(indicator).toHaveText('Synced',{timeout:10000});
      await expect(indicator.locator('svg')).toHaveCSS('animation-name','none');
      await expect(page.locator('.live-save')).toHaveRole('status');
      expect(await page.locator('.live-save').evaluate(el=>({tag:el.tagName,tabIndex:(el as HTMLElement).tabIndex}))).toEqual({tag:'SPAN',tabIndex:-1});
      await page.setViewportSize({width:320,height:800});
      const title=(await page.locator('.game-tools h1').boundingBox())!;
      const sync=(await page.locator('.live-save').boundingBox())!;
      const menu=(await page.getByRole('button',{name:'Game menu'}).boundingBox())!;
      expect(title.x+title.width).toBeLessThanOrEqual(sync.x);
      expect(sync.x+sync.width).toBeLessThanOrEqual(menu.x);
      expect(menu.x+menu.width).toBeLessThanOrEqual(320);
      await page.setViewportSize({width:1280,height:800});
    }
    // The same account syncs per-game preferences on resume without replacing gameplay.
    await pages[0].getByRole('button',{name:'Game menu'}).click();
    await pages[0].getByRole('checkbox',{name:'Learning Mode',exact:true}).check();
    await pages[0].keyboard.press('Escape');
    await expect(pages[0].locator('.learning-tip')).toBeVisible();
    await expect.poll(()=> {
      const entry=saves.get('profile-preferences');
      return entry?JSON.parse(entry.value.json).settings['arcade:game-overrides:v1']?.['tic-tac-toe']?.learning:false;
    },{timeout:10000}).toBe(true);
    await pages[1].evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect(pages[1].locator('.learning-tip')).toBeVisible({timeout:10000});
    await pages[0].getByRole('button',{name:'Game menu'}).click();
    await pages[0].getByRole('checkbox',{name:'Learning Mode',exact:true}).uncheck();
    await pages[0].keyboard.press('Escape');
    await expect.poll(()=>JSON.parse(saves.get('profile-preferences')!.value.json).settings['arcade:game-overrides:v1']['tic-tac-toe'].learning,{timeout:10000}).toBe(false);
    await pages[1].evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect(pages[1].locator('.learning-tip')).toHaveCount(0,{timeout:10000});
    for(const [a,b] of [[pages[0],pages[1]],[pages[1],pages[0]]]){
      await a.locator('.cell:not([aria-disabled])').first().click();
      await expect(a.locator('.cell.computer')).toHaveCount(a===pages[0]?1:2);
      await expect(b.locator('.cell.computer')).toHaveCount(a===pages[0]?1:2,{timeout:10000});
      expect(await b.locator('.cell').allTextContents()).toEqual(await a.locator('.cell').allTextContents());
    }
    const syncedSize=await pages[0].locator('.live-save').boundingBox();
    const old=saves.get(key)!;
    expect(old.revision).toBe(2);
    await pages[0].locator('.cell:not([aria-disabled])').first().click();
    saves.set(key,{revision:3,value:{...old.value,json:JSON.stringify(Array(9).fill(null))}});
    await expect(pages[0].locator('.live-save')).toContainText('open Profile',{timeout:10000});
    expect(saves.get(key)?.revision).toBe(3);
    const conflictSize=await pages[0].locator('.live-save').boundingBox();
    expect(conflictSize?.width).toBe(syncedSize?.width);
    expect(conflictSize?.height).toBe(syncedSize?.height);
    await pages[0].locator('.live-save').click();
    await expect(pages[0].getByRole('dialog',{name:'Profile'})).toHaveCount(0);
    await pages[0].getByRole('banner').getByRole('button',{name:'Profile',exact:true}).click();
    await pages[0].getByRole('button',{name:'Use cloud save'}).click();
    await expect(pages[0].locator('.cell.human')).toHaveCount(0);
  }finally{await Promise.all(contexts.map(context=>context.close()))}
});
