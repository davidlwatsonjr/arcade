import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('Sum Logic settings stay in the menu and protect an active puzzle',async({page})=>{
  await page.setViewportSize({width:360,height:640});
  await page.goto('/games/sum-logic/');
  const menu=page.getByRole('button',{name:'Game menu'});
  await page.locator('[data-sum-cell]').first().click();
  const current=await page.locator('.arc-score').innerText();
  await menu.click();
  const settings=page.getByRole('group',{name:'Settings',exact:true});
  await expect(settings.getByRole('checkbox',{name:'Learning Mode'})).toBeVisible();
  await settings.getByRole('checkbox',{name:'Auto-erase completed lines'}).check();
  await settings.getByRole('checkbox',{name:'Three-life challenge'}).check();
  await expect(page.locator('.arc-score')).toContainText('Lives');
  await settings.locator('summary').click();
  const select=settings.getByRole('radio',{name:'Mensa'});
  page.once('dialog',dialog=>dialog.dismiss());
  await select.click();
  await expect(select).not.toBeChecked();
  await expect(page.locator('.arc-score')).toContainText(current.split(' · ')[0]);
  page.once('dialog',dialog=>dialog.accept());
  await select.check();
  await expect(page.locator('.arc-score')).toContainText('Mensa');
  await expect(menu).toHaveAttribute('aria-expanded','true');
  const audit=await new AxeBuilder({page}).include('#game-options').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(v=>v.id)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await page.reload();
  await menu.click();
  await expect(settings.getByRole('checkbox',{name:'Three-life challenge'})).toBeChecked();
  await expect(settings.locator('summary')).toContainText('Mensa');
  await expect(page.locator('.solo-options').getByRole('button',{name:'Daily puzzle (UTC)'})).toBeVisible();
});

test('offline controls retain their slots, disable network actions, and keep local settings usable',async({page,context})=>{
  await page.setViewportSize({width:360,height:760});
  await page.route('**/v1/pilot/matches**',route=>route.fulfill({json:[]}));
  await page.goto('/games/tic-tac-toe/');
  const account=page.locator('#account-trigger');
  await expect(account).toBeEnabled();
  const menu=page.getByRole('button',{name:'Game menu'});
  await menu.click();
  const multiplayer=page.locator('#game-options').getByRole('region',{name:'Multiplayer actions'});
  const create=multiplayer.getByRole('button',{name:'Play a friend'}),list=multiplayer.getByRole('button',{name:'My matches'});
  await expect(create).toBeEnabled();
  const before=await page.locator('.header-meta').boundingBox();
  const actions=await Promise.all([create.boundingBox(),list.boundingBox()]);
  await context.setOffline(true);
  await expect(create).toBeDisabled();
  await expect(list).toBeDisabled();
  await expect(account).toBeDisabled();
  await expect(create).toHaveCSS('cursor','not-allowed');
  expect(await page.locator('.header-meta').boundingBox()).toEqual(before);
  expect(await Promise.all([create.boundingBox(),list.boundingBox()])).toEqual(actions);
  await expect(page.getByRole('checkbox',{name:'Learning Mode'})).toBeEnabled();
  await page.getByRole('checkbox',{name:'Learning Mode'}).check();
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Open navigation'}).click();
  const nav=page.getByRole('navigation',{name:'Arcade navigation'});
  await expect(nav.getByRole('button',{name:'Multiplayer Matches'})).toBeDisabled();
  await expect(nav.getByRole('button',{name:'Sign In'})).toBeDisabled();
  await context.setOffline(false);
  await expect(nav.getByRole('button',{name:'Multiplayer Matches'})).toBeEnabled();
  await expect(nav.getByRole('button',{name:'Sign In'})).toBeEnabled();
  await page.keyboard.press('Escape');
  await page.goto('/');
  const matches=page.getByRole('button',{name:'Multiplayer matches',exact:true});
  await expect(matches).toBeEnabled();
  const box=await matches.boundingBox();
  await context.setOffline(true);
  await expect(matches).toBeDisabled();
  expect(await matches.boundingBox()).toEqual(box);
  await context.setOffline(false);
});

test('delayed session leaves account and multiplayer slots stable while controls are pending',async({browser,baseURL})=>{
  const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:360,height:760}});
  try{
    const page=await context.newPage();
    let release!:()=>void;
    const gate=new Promise<void>(resolve=>release=resolve);
    await page.route('**/assets/AutoSave-*.js',async route=>{await gate;await route.continue()});
    await page.goto('/games/tic-tac-toe/',{waitUntil:'domcontentloaded'});
    await expect(page.locator('.account-pending')).toBeVisible();
    await page.getByRole('button',{name:'Game menu'}).click();
    const create=page.getByRole('button',{name:'Play a friend'}),list=page.getByRole('button',{name:'My matches'});
    await expect(create).toBeDisabled();
    await expect(list).toBeDisabled();
    await expect(page.getByRole('checkbox',{name:'Learning Mode'})).toBeDisabled();
    const header=await page.locator('.header-meta').boundingBox();
    const buttons=await Promise.all([create.boundingBox(),list.boundingBox()]);
    release();
    await expect(create).toBeEnabled();
    await expect(list).toBeEnabled();
    await expect(page.locator('#account-trigger')).toBeEnabled();
    await expect(page.getByRole('checkbox',{name:'Learning Mode'})).toBeEnabled();
    expect(await page.locator('.header-meta').boundingBox()).toEqual(header);
    expect(await Promise.all([create.boundingBox(),list.boundingBox()])).toEqual(buttons);
  }finally{await context.close()}
});

test('signed-in profile settings indicate initial data loading and hydrate without guest preferences',async({browser,baseURL})=>{
  test.skip(process.env.VITE_ARCADE_EMAIL_LINK_ENABLED!=='true','Requires configured auth');
  const context=await browser.newContext({baseURL,serviceWorkers:'block'});
  try{
    const page=await context.newPage();
    const account={localId:'menu-profile-fixture',email:'fixture@example.com',emailVerified:true};
    await page.addInitScript(()=>localStorage.setItem('arcade.tictactoe.difficulty.v1',JSON.stringify('easy')));
    await page.route('https://identitytoolkit.googleapis.com/**',route=>route.fulfill({json:route.request().url().includes('accounts:lookup')?{users:[account]}:{...account,idToken:'local-test',refreshToken:'fixture',expiresIn:'3600'}}));
    let release!:()=>void;
    const gate=new Promise<void>(resolve=>release=resolve);
    await page.route('**/v1/saves/**',async route=>{
      if(route.request().method()==='GET'&&route.request().url().endsWith('/profile-preferences')){
        await gate;
        return route.fulfill({json:{revision:1,value:{schemaVersion:1,storageKey:'profile-preferences',json:JSON.stringify({settings:{'arcade.tictactoe.difficulty.v1':'hard'},devices:{},best:0})}}});
      }
      if(route.request().method()==='PUT')return route.fulfill({json:{revision:2}});
      return route.fulfill({status:404,json:{error:'save_not_found'}});
    });
    await page.goto('/auth/email-link/?mode=signIn&oobCode=fixture&apiKey=test');
    await page.getByLabel('Email address').fill(account.email);
    await page.getByRole('button',{name:'Continue'}).click();
    await expect(page.getByText('You’re signed in.')).toBeVisible();
    await page.goto('/games/tic-tac-toe/');
    await expect(page.getByRole('button',{name:'Profile'})).toBeEnabled();
    await page.getByRole('button',{name:'Game menu'}).click();
    await expect(page.getByRole('checkbox',{name:'Learning Mode'})).toBeDisabled();
    await expect(page.locator('.game-menu-settings')).toHaveAttribute('aria-busy','true');
    await expect(page.locator('.profile-data-spinner')).toBeVisible();
    release();
    await expect(page.getByRole('checkbox',{name:'Learning Mode'})).toBeEnabled();
    await expect(page.locator('#game-options summary')).toContainText('Hard');
    expect(await page.evaluate(()=>localStorage.getItem('arcade.tictactoe.board.v1'))).toBeNull();
  }finally{await context.close()}
});
