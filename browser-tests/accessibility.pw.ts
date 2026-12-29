import {test,expect} from '@playwright/test';import AxeBuilder from '@axe-core/playwright';import {mkdir,writeFile,readFile} from 'node:fs/promises';
const catalog: {name:string;slug:string}[] = JSON.parse(await readFile(new URL('../src/game-catalog.json',import.meta.url),'utf8'));
test('lobby keyboard navigation and persistent preferences',async({page})=>{await page.goto('/');await page.getByRole('link',{name:'Skip to main content'}).waitFor({state:'attached'});await page.keyboard.press('Tab');await expect(page.getByRole('link',{name:'Skip to main content'})).toBeFocused();await page.keyboard.press('Enter');await expect(page.locator('#main-content')).toBeFocused();await page.getByRole('button',{name:'Settings'}).click();await expect(page.getByRole('heading',{name:'Settings',exact:true})).toBeFocused();await page.getByRole('tab',{name:'Appearance'}).click();await page.getByRole('button',{name:/Palette:/}).click();await page.getByRole('option',{name:'Color-vision friendly'}).click();await expect(page.getByLabel('Larger controls')).toHaveCount(0);await expect(page.getByLabel('Larger text')).toHaveCount(0);await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Settings'})).toBeFocused();await page.reload();await expect(page.locator('html')).toHaveClass(/accessible-colors/);await expect(page.locator('.pin-game').first()).toHaveCSS('min-width','44px')});

test('game tile opens directly while pin remains an independent control',async({page})=>{
 await page.goto('/');
 const card=page.getByRole('region',{name:'All Games'}).locator('.game-card').filter({has:page.getByRole('heading',{name:'Chess',exact:true})});
 await card.getByRole('button',{name:'Pin Chess'}).click();
 await expect(card).toHaveClass(/is-pinned/);
 await expect(page).toHaveURL(/\/$/);
 await card.getByRole('link',{name:'Play Chess'}).click();
 await expect(page).toHaveURL(/\/games\/chess\/$/);
 await expect(page.getByRole('button',{name:/Back to games/i})).toHaveCount(0);
 await page.getByRole('link',{name:'Arcade — return to game library'}).click();
 await expect(page).toHaveURL(/\/$/);
 await expect(page.getByRole('region',{name:'Pinned'}).locator('.game-card').filter({has:page.getByRole('heading',{name:'Chess',exact:true})})).toHaveClass(/is-pinned/);
});
test('mobile game board appears before optional help and primary controls fit',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/games/chess/');
 const board=page.getByRole('group',{name:'Chess board'}),help=page.locator('.game-about');
 await expect(board).toBeVisible();
 await page.getByRole('button',{name:'Game menu'}).click();
 const boardBox=await board.boundingBox(),helpBox=await help.boundingBox(),buttonBox=await page.getByRole('button',{name:'New game'}).boundingBox();
 expect(boardBox&&helpBox&&buttonBox).toBeTruthy();
 expect(boardBox!.y+boardBox!.height).toBeLessThan(844);
 expect(buttonBox!.y+buttonBox!.height).toBeLessThan(844);
 expect(helpBox!.y).toBeGreaterThan(boardBox!.y+boardBox!.height);
 await page.getByRole('button',{name:'How to Play'}).click();
 await expect(page.getByRole('dialog',{name:'How to Play'}).getByRole('heading',{name:'Chess'})).toBeVisible();
});

test('lobby sections preserve pinned games in All Games and recognize saved progress',async({page})=>{
 await page.goto('/');
 await page.evaluate(()=>localStorage.setItem('arcade:ultimate-ttt:v1',JSON.stringify({moves:3,winner:null})));
 await page.reload();
 await expect(page.getByRole('region',{name:'In Progress'}).getByRole('link',{name:'Play Ultimate Tic-Tac-Toe'})).toBeVisible();
 await page.getByRole('region',{name:'All Games'}).getByRole('button',{name:'Pin Chess'}).click();
 await expect(page.getByRole('region',{name:'Pinned'}).getByRole('link',{name:'Play Chess'})).toBeVisible();
 await expect(page.getByRole('region',{name:'All Games'}).getByRole('link',{name:'Play Chess'})).toBeVisible();
});
test('game identity, related game tiles and game-specific settings',async({page})=>{
 await page.goto('/games/tic-tac-toe/');
 await expect(page.locator('.game-tools').getByRole('heading',{name:'Tic-Tac-Toe'})).toBeVisible();
 await expect(page.getByRole('navigation',{name:'More Board games'}).locator('.game-card-link').first()).toBeVisible();
 await expect(page.locator('.offline-indicator')).toHaveCount(0);
 await expect(page.getByRole('link',{name:'David Watson'})).toHaveAttribute('href','https://davidlwatsonjr.com/');
 await page.getByRole('button',{name:'Game menu'}).click();
 await page.locator('#game-options summary').filter({hasText:'Difficulty:'}).click();
 await page.getByRole('radio',{name:'Hard',exact:true}).check();
 await expect(page.locator('#game-options summary').filter({hasText:'Difficulty:'})).toContainText('Hard');
 await page.keyboard.press('Escape');await page.keyboard.press('Escape');
 await expect(page.locator('html')).toHaveAttribute('data-active-game','tic-tac-toe');
});

test('game-specific preferences live only in the current game menu',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Settings'}).click();
 await expect(page.getByRole('tab',{name:'Game Settings'})).toHaveCount(0);
 await page.getByRole('tab',{name:'Gameplay'}).click();
 await expect(page.getByRole('checkbox',{name:/dragging/i})).toHaveCount(0);
 await page.keyboard.press('Escape');
 await page.goto('/games/spades/');
 await page.getByRole('button',{name:'Game menu'}).click();
 await expect(page.getByRole('checkbox',{name:'Allow leading unbroken spades'})).toBeVisible();
 await expect(page.getByRole('checkbox',{name:/dragging/i})).toHaveCount(0);
 await expect(page.locator('#game-options summary').filter({hasText:'Computer pacing:'})).toHaveCount(0);
});

test('All Games sorts by Launches and Time Played in both directions and remembers the preference',async({page})=>{
 await page.addInitScript(()=>{
   if(!localStorage.getItem('arcade:lobby:order')){
     localStorage.setItem('arcade:lobby:order',JSON.stringify('most-played'));
     localStorage.setItem('arcade:lobby:play-counts:v1',JSON.stringify({uno:8,chess:2}));
     localStorage.setItem('arcade:play-time:v1',JSON.stringify({chess:180,uno:20}));
   }
 });
 await page.goto('/');
 const all=page.getByRole('region',{name:'All Games'});
 const names=()=>all.locator('.game-card h3').allTextContents();
 const sort=page.getByRole('group',{name:'Sort All Games'});
 const select=async(label:RegExp,option:string)=>{
   await sort.getByRole('button',{name:label}).click();
   await sort.getByRole('option',{name:option,exact:true}).click();
 };
 await expect(sort.getByRole('button',{name:/Sort All Games by: Launches/})).toBeEnabled();
 expect((await names()).slice(0,2)).toEqual(['Uno','Chess']);
 await select(/Order:/,'Low to high');
 expect((await names()).slice(-2)).toEqual(['Chess','Uno']);
 await select(/Sort All Games by:/,'Time Played');
 expect((await names()).slice(0,2)).toEqual(['Chess','Uno']);
 await select(/Order:/,'Low to high');
 expect((await names()).slice(-2)).toEqual(['Uno','Chess']);
 await all.getByRole('button',{name:'Pin Uno'}).click();
 await expect(page.getByRole('region',{name:'Pinned'}).getByRole('link',{name:'Play Uno'})).toBeVisible();
 await expect(all.getByRole('link',{name:'Play Uno'})).toBeVisible();
 await page.reload();
 await expect(sort.getByRole('button',{name:/Sort All Games by: Time Played/})).toBeVisible();
 await expect(sort.getByRole('button',{name:/Order: Low to high/})).toBeVisible();
 expect((await names()).slice(-2)).toEqual(['Uno','Chess']);
 await page.getByRole('button',{name:'Open navigation'}).click();
 const nav=page.getByRole('navigation',{name:'Arcade navigation'});
 await nav.getByRole('button',{name:'All Games',exact:true}).click();
 const links=await nav.locator('#nav-all-games .nav-game-list a').evaluateAll(els=>els.map(el=>el.getAttribute('href')));
 expect(links.slice(-2)).toEqual(['/games/uno/','/games/chess/']);
 await page.keyboard.press('Escape');
 await all.getByRole('link',{name:'Play Uno'}).click();
 await expect(page).toHaveURL(/\/games\/uno\/$/);
 await page.getByRole('link',{name:'Arcade — return to game library'}).click();
 await expect(sort.getByRole('button',{name:/Order: Low to high/})).toBeVisible();
});
test('Statistics uses the same metric labels and sorting in both directions',async({page})=>{
 await page.addInitScript(()=>{
   localStorage.setItem('arcade:lobby:play-counts:v1',JSON.stringify({uno:8,chess:2}));
   localStorage.setItem('arcade:play-time:v1',JSON.stringify({chess:180,uno:20}));
 });
 await page.setViewportSize({width:360,height:640});
 await page.goto('/');
 await page.getByRole('button',{name:'Open navigation'}).click();
 await page.getByRole('button',{name:'Statistics'}).click();
 const dialog=page.getByRole('dialog',{name:'Statistics'});
 const sort=dialog.getByRole('group',{name:'Sort statistics'});
 const names=()=>dialog.getByRole('table').getByRole('link').evaluateAll(els=>els.map(el=>el.getAttribute('href')));
 await expect(dialog.getByRole('columnheader',{name:'Time Played'})).toHaveAttribute('aria-sort','descending');
 await expect(dialog.getByRole('columnheader',{name:'Launches'})).toBeVisible();
 expect((await names()).slice(0,2)).toEqual(['/games/chess/','/games/uno/']);
 await sort.getByRole('button',{name:/Sort by:/}).click();
 await sort.getByRole('option',{name:'Launches'}).click();
 await expect(dialog.getByRole('columnheader',{name:'Launches'})).toHaveAttribute('aria-sort','descending');
 expect((await names()).slice(0,2)).toEqual(['/games/uno/','/games/chess/']);
 await sort.getByRole('button',{name:/Order:/}).click();
 await sort.getByRole('option',{name:'Low to high'}).click();
 expect((await names()).slice(-2)).toEqual(['/games/chess/','/games/uno/']);
 await sort.getByRole('button',{name:/Sort by:/}).click();
 await sort.getByRole('option',{name:'Time Played'}).click();
 await sort.getByRole('button',{name:/Order:/}).click();
 await sort.getByRole('option',{name:'Low to high'}).click();
 expect((await names()).slice(-2)).toEqual(['/games/uno/','/games/chess/']);
});
test('sort controls fit phones, tablets and desktops and support keyboard selection',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Sign In',exact:true}).waitFor();
 const group=page.getByRole('group',{name:'Sort All Games'});
 const criterion=group.getByRole('button',{name:/Sort All Games by:/});
 const direction=group.getByRole('button',{name:/Order:/});
 for(const [width,height] of [[320,640],[360,640],[390,844],[768,1024],[1024,768],[1366,768]]){
   await page.setViewportSize({width,height});
   for(const trigger of [criterion,direction]){
     await expect(trigger).toBeEnabled();
     const rect=await trigger.boundingBox();
     expect(rect!.height).toBeGreaterThanOrEqual(44);
     expect(rect!.x).toBeGreaterThanOrEqual(0);
     expect(rect!.x+rect!.width).toBeLessThanOrEqual(width);
     await trigger.click();
     const menu=await group.getByRole('listbox').boundingBox();
     expect(menu!.x).toBeGreaterThanOrEqual(0);
     expect(menu!.x+menu!.width).toBeLessThanOrEqual(width);
     await page.keyboard.press('Escape');
     await expect(trigger).toBeFocused();
   }
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
 await criterion.focus();
 await page.keyboard.press('Enter');
 await expect(group.getByRole('option',{name:'Name'})).toBeFocused();
 await page.keyboard.press('End');
 await expect(group.getByRole('option',{name:'Time Played'})).toBeFocused();
 await page.keyboard.press('Enter');
 await expect(criterion).toContainText('Time Played');
 await expect(criterion).toBeFocused();
 await direction.focus();
 await page.keyboard.press('Enter');
 await expect(group.getByRole('option',{name:'High to low'})).toBeFocused();
 await page.keyboard.press('Home');
 await expect(group.getByRole('option',{name:'Low to high'})).toBeFocused();
 await page.keyboard.press('Enter');
 await expect(direction).toContainText('Low to high');
 const audit=await new AxeBuilder({page}).include('.game-sort-controls').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
 expect(audit.violations.map(v=>v.id)).toEqual([]);
});
test('Settings overlay stays within viewport, scrolls internally, and switches tabs',async({page})=>{
 await page.setViewportSize({width:375,height:550});await page.goto('/games/tic-tac-toe/');
 const initial=await page.locator('header').boundingBox();
 await page.getByRole('button',{name:'Settings'}).click();
 const dialog=page.getByRole('dialog',{name:'Settings'});await expect(dialog).toBeVisible();
 const box=await dialog.boundingBox();expect(box).toBeTruthy();expect(box!.y).toBeGreaterThanOrEqual(0);expect(box!.y+box!.height).toBeLessThanOrEqual(550);
 expect(box!.height).toBe(440);
 expect(await page.locator('header').boundingBox()).toEqual(initial);
 const tabs=dialog.getByRole('tablist',{name:'Settings categories'});
 await expect(tabs.getByRole('tab')).toHaveText(['Gameplay','Lobby','Appearance']);
 const gameplay=tabs.getByRole('tab',{name:'Gameplay'}),lobby=tabs.getByRole('tab',{name:'Lobby'}),appearance=tabs.getByRole('tab',{name:'Appearance'});
 await expect(gameplay).toHaveAttribute('aria-selected','true');
 await expect(dialog.getByRole('tabpanel',{name:'Gameplay'}).getByRole('button',{name:/Computer speed:/})).toBeVisible();
 await gameplay.focus();
 await page.keyboard.press('ArrowRight');
 await expect(lobby).toBeFocused();
 await expect(lobby).toHaveAttribute('aria-selected','true');
 await expect(dialog.getByRole('tabpanel',{name:'Lobby'}).getByRole('list',{name:'Lobby section order'})).toBeVisible();
 expect((await dialog.boundingBox())?.height).toBe(box!.height);
 await page.keyboard.press('ArrowRight');
 await expect(appearance).toBeFocused();
 await expect(appearance).toHaveAttribute('aria-selected','true');
 await expect(dialog.getByRole('tabpanel',{name:'Appearance'}).getByRole('button',{name:/Palette:/})).toBeVisible();
 await page.keyboard.press('ArrowRight');
 await expect(gameplay).toBeFocused();
 await page.keyboard.press('End');
 await expect(appearance).toBeFocused();
 await page.keyboard.press('Home');
 await expect(gameplay).toBeFocused();
 await page.keyboard.press('ArrowLeft');
 await expect(appearance).toBeFocused();
 await expect(appearance).toHaveAttribute('aria-selected','true');
 expect((await dialog.boundingBox())?.height).toBe(box!.height);
 const body=dialog.locator('.settings-dialog-body');await expect(body).toHaveCSS('overflow-y','auto');
 await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Settings'})).toBeFocused();
});

test('mobile game menu settings and nested choices fit the viewport',async({browser})=>{
 const page=await browser.newPage({viewport:{width:320,height:620},isMobile:true,hasTouch:true});
 try{
  await page.goto('/games/tic-tac-toe/');
  await page.getByRole('button',{name:'Game menu'}).click();
  await page.locator('#game-options summary').filter({hasText:'Difficulty:'}).click();
  const bounds=await page.locator('#game-options').boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(320);
  await page.getByRole('radio',{name:'Hard'}).check();
  await expect(page.getByRole('radio',{name:'Hard'})).toBeChecked();
 }finally{await page.close()}
});

test('related game headings match the category of their tiles',async({page})=>{
 await page.goto('/games/spades/');await expect(page.getByRole('navigation',{name:'More Card games'}).getByRole('heading',{name:'More Card Games'})).toBeVisible();
 await expect(page.getByRole('navigation',{name:'More Card games'}).getByRole('link',{name:'Play Hearts'})).toBeVisible();
 await page.goto('/games/chess/');await expect(page.getByRole('navigation',{name:'More Board games'}).getByRole('heading',{name:'More Board Games'})).toBeVisible();
 await page.goto('/games/snake/');await expect(page.getByRole('navigation',{name:'More Arcade games'}).getByRole('link',{name:'Play Rock, Paper, Scissors'})).toBeVisible();
});
test('Sudoku arrow navigation and keyboard entry',async({page})=>{await page.goto('/games/sudoku/');await expect(page.locator('#account-trigger')).toBeEnabled();const board=page.getByRole('group',{name:'Sudoku board'});await expect(board).toBeVisible();await board.locator('[data-sudoku-index="0"]').focus();await page.keyboard.press('ArrowRight');await expect(board.locator('[data-sudoku-index="1"]')).toBeFocused();await expect(board.locator('[data-sudoku-index="1"]')).toHaveAttribute('aria-pressed','true')});
test('all game routes render accessible headings and produce WCAG audit reports',async({page})=>{
 test.setTimeout(120_000);
 const fixtures:Record<string,{key:string;state:unknown}>=JSON.parse(await readFile(new URL('./fixtures/a11y-card-states.json',import.meta.url),'utf8'));
 // Compare like-for-like card identities, not a different randomly dealt hand.
 // The fixtures are opening states generated by the game engines; only this
 // isolated audit context gets these saves. Other UI tests use normal randomness.
 await page.addInitScript(states=>{
   let seed=0x51a7cafe;
   Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
   const slug=location.pathname.split('/')[2];
   const fixture=states[slug];
   if(fixture)localStorage.setItem(fixture.key,JSON.stringify(fixture.state));
 },fixtures);
 const reports=[];
 await mkdir('a11y-report',{recursive:true});
 for(const game of [{name:'Lobby',slug:''},...catalog]){
   await page.goto(game.slug?'/games/'+game.slug+'/':'/');
   await expect(page.locator('h1')).toHaveCount(1);
   await expect(page.locator('#account-trigger')).toBeEnabled();
   const fixture=fixtures[game.slug];
   if(fixture)expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'null'),fixture.key),game.name+' audit fixture').toEqual(fixture.state);
   const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
   reports.push({game:game.name,violations:result.violations.map(v=>({id:v.id,impact:v.impact,description:v.description,helpUrl:v.helpUrl,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}))});
 }
 await writeFile('a11y-report/wcag.json',JSON.stringify(reports,null,2));
 const summary=reports.flatMap(r=>r.violations.map(v=>r.game+': '+v.id+' ('+v.nodes.length+')'));
 console.log('Accessibility findings (review baseline, not yet a conformance gate): '+(summary.join('; ')||'none'));
});

test('global dropdown and per-game disclosures stay keyboard navigable',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:/Settings/}).click();
  await page.getByRole('tab',{name:'Gameplay'}).click();
  await page.getByRole('button',{name:/Computer speed:/}).click();
  await expect(page.getByRole('listbox',{name:'Computer speed'})).toBeVisible();
  await page.getByRole('option',{name:'Fast'}).click();
  await expect(page.getByRole('button',{name:/Computer speed: Fast/})).toBeVisible();
  await page.getByRole('button',{name:'Close settings'}).click();
  for(const entry of [
    {url:'/games/snake/',label:'Speed',select:'Fast'},
    {url:'/games/tic-tac-toe/',label:'Difficulty',select:'Hard'},
    {url:'/games/ultimate-tic-tac-toe/',label:'Difficulty',select:'Hard'}
  ]){
    await page.goto(entry.url);
    await page.getByRole('button',{name:'Game menu'}).click();
    const trigger=page.locator('#game-options summary').filter({hasText:entry.label+':'});
    await trigger.focus();await page.keyboard.press('Enter');
    await page.getByRole('radio',{name:entry.select}).check();
    await expect(trigger).toContainText(entry.select);
    await page.keyboard.press('Escape');await expect(trigger).toBeFocused();
    await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Game menu'})).toBeFocused();
  }
});


test('shared header opens instructions and sign-in on the lobby and game pages', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  for (const path of ['/', '/games/spades/']) {
    await page.goto(path);
    const header = page.getByRole('banner');
    const buttons = header.locator('.header-meta').getByRole('button');
    await expect(buttons).toHaveText(['How to Play', 'Settings', 'Sign In']);
    const brand = await header.getByRole('link', { name: /return to game library/i }).boundingBox();
    for (const button of await buttons.all()) {
      await expect(button).toBeInViewport();
      const bounds = (await button.boundingBox())!;
      expect(bounds.x).toBeGreaterThan(brand!.x + brand!.width);
      expect(bounds.y).toBeLessThan(brand!.y + brand!.height);
      expect(bounds.y + bounds.height).toBeGreaterThan(brand!.y);
    }

    const help = header.getByRole('button', { name: 'How to Play' });
    await help.click();
    const instructions = page.getByRole('dialog', { name: 'How to Play' });
    await expect(instructions).toBeVisible();
    if (path !== '/') {
      await expect(instructions.getByRole('heading', { name: 'Rules & scoring' })).toBeVisible();
    }
    await page.keyboard.press('Escape');
    await expect(instructions).toHaveCount(0);
    await expect(help).toBeFocused();

    const signIn = header.getByRole('button', { name: 'Sign In' });
    await signIn.click();
    const account = page.getByRole('dialog', { name: 'Sign In' });
    await expect(account).toBeVisible();
    await account.getByRole('button', { name: 'Close sign-in' }).click();
    await expect(signIn).toBeFocused();
  }
});

test('Appearance has compact labels and default sizing despite legacy preferences',async({page})=>{
  await page.setViewportSize({width:320,height:640});
  await page.addInitScript(()=>localStorage.setItem('arcade:accessibility:v2',JSON.stringify({palette:'friendly',largeText:false,largeTargets:false})));
  await page.goto('/');
  await expect(page.locator('.card-content p').first()).toHaveCSS('font-size','18.4px');
  await expect(page.locator('.pin-game').first()).toHaveCSS('min-width','44px');
  await page.getByRole('button',{name:'Settings'}).click();
  await page.getByRole('tab',{name:'Appearance'}).click();
  const appearance=page.locator('.appearance-settings');
  await expect(appearance.getByRole('checkbox')).toHaveCount(3);
  for(const label of ['High contrast','Reduce motion','Screensaver & reminders']){
    const control=appearance.getByLabel(label,{exact:true});
    await expect(control).toBeVisible();
    const row=await control.locator('..').boundingBox();
    expect(row!.height).toBeGreaterThanOrEqual(44);
    expect(row!.height).toBeLessThanOrEqual(48);
  }
  await expect(appearance.locator('.custom-select__value')).toHaveText('Color-vision friendly');
  expect(await appearance.locator('.custom-select__text').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await expect(appearance.locator('.custom-select__value')).toBeVisible();
  await appearance.getByLabel('Reduce motion').check();
  await expect(page.locator('html')).toHaveClass(/reduce-motion/);
  await page.getByRole('button',{name:'Restore defaults'}).click();
  await expect(appearance.getByLabel('Reduce motion')).not.toBeChecked();
  await expect(page.locator('.card-content p').first()).toHaveCSS('font-size','18.4px');
});


test('Back dismisses Settings without route navigation and ordinary close consumes history', async ({page}) => {
  await page.goto('/games/tic-tac-toe/');
  await page.goto('/');
  const current=page.url();
  const settings=page.getByRole('button',{name:'Settings',exact:true});
  const dialog=page.getByRole('dialog',{name:'Settings',exact:true});
  await settings.click(); await expect(dialog).toBeVisible();
  await page.goBack(); await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(current); await expect(settings).toBeFocused();
  await page.waitForFunction(()=>!history.state?.__dwatsonModalHistory);
  await settings.click(); await expect(dialog).toBeVisible();
  await dialog.getByRole('button',{name:'Done',exact:true}).click();
  await page.waitForFunction(()=>!history.state?.__dwatsonModalHistory);
  await page.goBack(); await expect(page).toHaveURL(/\/games\/tic-tac-toe\//);
});

test('Android-style Back closes lobby Settings after returning from a game', async ({ browser, browserName, baseURL }) => {
  test.skip(browserName !== 'chromium', 'Chromium mobile close requests');
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    // Capture a real browser CloseWatcher, not a synthetic popstate or key event.
    await page.addInitScript(() => {
      const host = window as any;
      if (typeof host.CloseWatcher === 'function') {
        host.CloseWatcher = new Proxy(host.CloseWatcher, {
          construct(target, args) {
            const watcher = Reflect.construct(target, args);
            host.__arcadeTestCloseWatcher = watcher;
            return watcher;
          },
        });
      }
    });
    await page.goto('/');
    await page.getByRole('region', { name: 'All Games' }).getByRole('link', { name: 'Play Tic-Tac-Toe', exact: true }).tap();
    await expect(page).toHaveURL(/\/games\/tic-tac-toe\/$/);
    await page.getByRole('link', { name: 'Arcade — return to game library' }).tap();
    await expect(page).toHaveURL(/\/$/);
    const lobby = page.url();
    const settings = page.getByRole('button', { name: 'Settings', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
    await settings.tap();
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(lobby);
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(lobby);
    await settings.tap();
    await expect(dialog).toBeVisible();
    // Close requests are the Android platform's modal-dismissal mechanism.
    // This exercises the native API on Chromium, not a physical Android Back press.
    expect(await page.evaluate(() => {
      const watcher = (window as any).__arcadeTestCloseWatcher;
      if (!watcher || typeof watcher.requestClose !== 'function') return false;
      watcher.requestClose();
      return true;
    })).toBe(true);
    await expect(dialog).toBeHidden();
    await expect.poll(() => page.evaluate(() => !history.state?.__dwatsonModalHistory)).toBe(true);
    await expect(page).toHaveURL(lobby);
    await page.goBack();
    await expect(page).toHaveURL(/\/games\/tic-tac-toe\/$/);
  } finally {
    await context.close();
  }
});
