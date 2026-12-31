import {answerConfirm} from './fixtures/confirm';
import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for(const [width,height] of [[360,640],[768,1024],[1366,768]]){
  test(`whole setting rows toggle and select without closing at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height});
    await page.goto('/games/tic-tac-toe/');
    await expect(page.locator('#account-trigger')).toBeEnabled();
    const menu=page.getByRole('button',{name:'Game menu'});
    await menu.click();
    const groups=page.locator('#game-options > :is(.game-menu-group,.game-menu-settings-group)');
    const separators=await groups.evaluateAll(elements=>elements.map(el=>{const style=getComputedStyle(el);return [style.borderTopWidth,style.borderTopStyle,style.borderTopColor,style.paddingTop,style.marginTop]}));
    expect(separators[0][0]).toBe('0px');
    expect(separators[1][0]).toBe('1px');
    expect(separators[1]).toEqual(separators[2]);
    await expect(page.getByRole('group',{name:'Settings',exact:true})).toHaveCSS('border-top-width','0px');
    const row=page.locator('label').filter({has:page.getByRole('checkbox',{name:'Learning Mode'})});
    const learning=page.getByRole('checkbox',{name:'Learning Mode'});
    await expect(learning).not.toBeChecked();
    await expect(learning).toHaveCSS('border-radius','6px');
    await row.click({position:{x:60,y:22}});
    await expect(learning).toBeChecked();
    await expect(menu).toHaveAttribute('aria-expanded','true');
    await row.click({position:{x:(await row.boundingBox())!.width-6,y:22}});
    await expect(learning).not.toBeChecked();
    await expect(menu).toHaveAttribute('aria-expanded','true');
    const summary=page.locator('#game-options summary');
    const chevron=summary.locator('.disclosure-chevron');
    await expect(chevron).toHaveCSS('transform','none');
    await summary.click();
    await page.mouse.move(1,1);
    await expect(chevron).toHaveCSS('transform','matrix(0, 1, -1, 0, 0, 0)');
    await expect(summary).toHaveCSS('background-color','rgb(56, 45, 80)');
    await expect(summary).toHaveCSS('border-top-color','rgb(101, 81, 127)');
    const hard=page.getByRole('radio',{name:'Hard'});
    const choice=page.locator('label').filter({has:hard});
    await choice.click({position:{x:50,y:22}});
    await expect(hard).toBeChecked();
    await expect(menu).toHaveAttribute('aria-expanded','true');
    const easy=page.getByRole('radio',{name:'Easy'});
    const easyRow=page.locator('label').filter({has:easy});
    await easyRow.click({position:{x:(await easyRow.boundingBox())!.width-6,y:22}});
    await expect(easy).toBeChecked();
    await expect(menu).toHaveAttribute('aria-expanded','true');
    await page.getByRole('heading',{name:'Tic-Tac-Toe',exact:true}).click();
    await expect(menu).toHaveAttribute('aria-expanded','false');
  });
}

test('touch rows activate native controls and keyboard focus can leave the menu',async({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,hasTouch:true,viewport:{width:390,height:844}});
  try{
    await page.goto('/games/tic-tac-toe/');
    await expect(page.locator('#account-trigger')).toBeEnabled();
    const menu=page.getByRole('button',{name:'Game menu'});
    await menu.tap();
    const learning=page.getByRole('checkbox',{name:'Learning Mode'});
    await page.locator('label').filter({has:learning}).tap({position:{x:65,y:22}});
    await expect(learning).toBeChecked();
    await expect(menu).toHaveAttribute('aria-expanded','true');
    await page.locator('#game-options summary').tap();
    const hard=page.getByRole('radio',{name:'Hard'});
    await page.locator('label').filter({has:hard}).tap({position:{x:70,y:22}});
    await expect(hard).toBeChecked();
    await expect(menu).toHaveAttribute('aria-expanded','true');
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('radio',{name:'Medium'})).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded','true');
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await menu.press('Enter');
    await page.getByRole('button',{name:'Row 1, column 1: empty'}).focus();
    await expect(menu).toHaveAttribute('aria-expanded','false');
  }finally{await page.close()}
});

test('checked controls retain native system styling in forced colors',async({page})=>{
  await page.emulateMedia({forcedColors:'active'});
  await page.goto('/games/tic-tac-toe/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
  await page.getByRole('button',{name:'Game menu'}).click();
  const learning=page.getByRole('checkbox',{name:'Learning Mode'});
  await expect(learning).toHaveCSS('appearance','auto');
  await learning.check();
  await expect(learning).toBeChecked();
  await page.locator('#game-options summary').click();
  const hard=page.getByRole('radio',{name:'Hard'});
  await expect(hard).toHaveCSS('appearance','auto');
  await hard.check();
  await expect(hard).toBeChecked();
});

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
  const select=page.getByRole('radio',{name:'Mensa'});
  const choice=settings.locator('label').filter({has:select});
  await choice.click({position:{x:55,y:22}});
  await answerConfirm(page,false);
  await expect(select).not.toBeChecked();
  await expect(page.locator('.arc-score')).toContainText(current.split(' · ')[0]);
  await choice.click({position:{x:(await choice.boundingBox())!.width-6,y:22}});
  await answerConfirm(page,true);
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
  await expect(page.locator('.solo-options').getByRole('button',{name:'Daily puzzle'})).toBeVisible();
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
  await expect(account).toHaveAccessibleName('Offline');
  await expect(account.locator('svg')).toBeVisible();
  await expect(create).toHaveCSS('cursor','not-allowed');
  expect(await page.locator('.header-meta').boundingBox()).toEqual(before);
  expect(await Promise.all([create.boundingBox(),list.boundingBox()])).toEqual(actions);
  await expect(page.getByRole('checkbox',{name:'Learning Mode'})).toBeEnabled();
  await page.getByRole('checkbox',{name:'Learning Mode'}).check();
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Open navigation'}).click();
  const nav=page.getByRole('navigation',{name:'Arcade navigation'});
  await expect(nav.getByRole('button',{name:'My matches'})).toBeDisabled();
  await expect(nav.getByRole('button',{name:'Offline'})).toBeDisabled();
  await context.setOffline(false);
  await expect(nav.getByRole('button',{name:'My matches'})).toBeEnabled();
  await expect(nav.getByRole('button',{name:'Sign In'})).toBeEnabled();
  await page.keyboard.press('Escape');
  await page.goto('/');
  const cta=page.getByRole('button',{name:'Play a friend',exact:true});
  await expect(cta).toBeEnabled();
  await expect(page.getByRole('region',{name:'Multiplayer matches'})).toHaveCount(0);
  const box=await cta.boundingBox();
  await context.setOffline(true);
  await expect(cta).toBeDisabled();
  expect(await cta.boundingBox()).toEqual(box);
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
    await expect(page.locator('#account-trigger')).toBeDisabled();
    await expect(page.locator('#account-trigger')).toBeEmpty();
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
