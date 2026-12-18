import {test,expect} from '@playwright/test';import AxeBuilder from '@axe-core/playwright';import {mkdir,writeFile,readFile} from 'node:fs/promises';
const catalog: {name:string;slug:string}[] = JSON.parse(await readFile(new URL('../src/game-catalog.json',import.meta.url),'utf8'));
test('lobby keyboard navigation and persistent preferences',async({page})=>{await page.goto('/');await page.getByRole('link',{name:'Skip to main content'}).waitFor({state:'attached'});await page.keyboard.press('Tab');await expect(page.getByRole('link',{name:'Skip to main content'})).toBeFocused();await page.keyboard.press('Enter');await expect(page.locator('#main-content')).toBeFocused();await page.getByRole('button',{name:'Settings'}).click();await expect(page.getByRole('heading',{name:'Settings',exact:true})).toBeFocused();await page.getByRole('button',{name:/Color palette:/}).click();await page.getByRole('option',{name:'Color-vision friendly'}).click();await page.getByLabel('Larger controls').check();await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Settings'})).toBeFocused();await page.reload();await expect(page.locator('html')).toHaveClass(/accessible-colors/);await expect(page.locator('html')).toHaveClass(/large-targets/)});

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
 await page.getByRole('button',{name:'Settings'}).click();
 await page.getByRole('tab',{name:'Game Settings'}).click();
 await expect(page.getByText('Game-specific settings')).toBeVisible();
 await page.getByRole('button',{name:/Tic-Tac-Toe difficulty:/}).click();await page.getByRole('option',{name:'Hard',exact:true}).click();
 await expect(page.getByRole('button',{name:/Tic-Tac-Toe difficulty: Hard/})).toBeVisible();
 await page.getByRole('button',{name:'Close settings'}).click();
 await expect(page.locator('html')).toHaveAttribute('data-active-game','tic-tac-toe');
});

test('game settings lists games alphabetically and selects the current game or the first lobby option',async({page})=>{
 const openGameSettings=async()=>{
  await page.getByRole('button',{name:'Settings'}).click();
  await page.getByRole('tab',{name:'Game Settings'}).click();
 };
 const picker=page.getByRole('button',{name:/^Game:/});
 const gameOptions=page.getByRole('listbox',{name:'Game',exact:true});
 await page.goto('/');
 await openGameSettings();
 await expect(picker).toHaveAccessibleName('Game: Backgammon');
 await picker.click();
 const names=catalog.map(game=>game.name).sort((a,b)=>a.localeCompare(b));
 await expect(gameOptions.getByRole('option').locator('span:last-child')).toHaveText(names);
 await expect(gameOptions.getByRole('option',{selected:true})).toHaveAccessibleName('Backgammon');
 await expect(page.getByRole('button',{name:/Backgammon computer pacing:/})).toBeVisible();
 await gameOptions.getByRole('option',{name:'Spades',exact:true}).click();
 await expect(picker).toHaveAccessibleName('Game: Spades');
 await page.getByRole('button',{name:'Close settings'}).click();
 await openGameSettings();
 await expect(picker).toHaveAccessibleName('Game: Backgammon');

 await page.goto('/games/spades/');
 await openGameSettings();
 await expect(picker).toHaveAccessibleName('Game: Spades');
 await picker.click();
 await gameOptions.getByRole('option',{name:'Backgammon',exact:true}).click();
 await page.getByRole('button',{name:'Close settings'}).click();
 await openGameSettings();
 await expect(picker).toHaveAccessibleName('Game: Spades');
 await expect(page.getByRole('checkbox',{name:'Allow leading spades before they are broken'})).toBeVisible();
});

test('Most Played sorts by launch counts and keeps pinned games in All Games',async({page})=>{
 await page.goto('/');
 await page.evaluate(()=>localStorage.setItem('arcade:lobby:play-counts:v1',JSON.stringify({uno:8,chess:2})));
 await page.reload();
 await page.getByRole('button',{name:'Most Played'}).click();
 const names=await page.getByRole('region',{name:'All Games'}).locator('.game-card h3').allTextContents();
 expect(names.slice(0,2)).toEqual(['Uno','Chess']);
 await page.getByRole('region',{name:'All Games'}).getByRole('button',{name:'Pin Uno'}).click();
 await expect(page.getByRole('region',{name:'Pinned'}).getByRole('link',{name:'Play Uno'})).toBeVisible();
 await expect(page.getByRole('region',{name:'All Games'}).getByRole('link',{name:'Play Uno'})).toBeVisible();
 await page.getByRole('region',{name:'All Games'}).getByRole('link',{name:'Play Uno'}).click();
 await expect(page).toHaveURL(/\/games\/uno\/$/);
 await page.getByRole('link',{name:'Arcade — return to game library'}).click();
 await expect(page.getByRole('button',{name:'Most Played'})).toHaveAttribute('aria-pressed','true');
});
test('Settings overlay stays within viewport, scrolls internally, and switches tabs',async({page})=>{
 await page.setViewportSize({width:375,height:550});await page.goto('/games/tic-tac-toe/');
 const initial=await page.locator('header').boundingBox();
 await page.getByRole('button',{name:'Settings'}).click();
 const dialog=page.getByRole('dialog',{name:'Settings'});await expect(dialog).toBeVisible();
 const box=await dialog.boundingBox();expect(box).toBeTruthy();expect(box!.y).toBeGreaterThanOrEqual(0);expect(box!.y+box!.height).toBeLessThanOrEqual(550);
 expect(box!.height).toBe(440);
 expect(await page.locator('header').boundingBox()).toEqual(initial);
 await expect(page.getByRole('tab',{name:'Appearance'})).toHaveAttribute('aria-selected','true');
 await page.getByRole('tab',{name:'Gameplay'}).click();await expect(page.getByRole('button',{name:/Computer speed:/})).toBeVisible();
 expect((await dialog.boundingBox())?.height).toBe(box!.height);
 await page.getByRole('tab',{name:'Game Settings'}).click();
 await expect(page.getByText('Game-specific settings')).toBeVisible();
 expect((await dialog.boundingBox())?.height).toBe(box!.height);
 const body=dialog.locator('.settings-dialog-body');await expect(body).toHaveCSS('overflow-y','auto');
 await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Settings'})).toBeFocused();
});

test('mobile lobby settings fit the viewport with the game list open',async({browser})=>{
 const page=await browser.newPage({viewport:{width:320,height:620},isMobile:true,hasTouch:true});
 try{
  await page.goto('/');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole('button',{name:'Settings'}).click();
  await page.getByRole('tab',{name:'Game Settings'}).click();
  const dialog=page.getByRole('dialog',{name:'Settings'});
  const picker=dialog.getByRole('button',{name:/^Game:/});
  await picker.click();
  const list=dialog.getByRole('listbox',{name:'Game',exact:true});
  const bounds=await dialog.boundingBox();
  expect(bounds).toBeTruthy();
  expect(bounds!.x).toBeGreaterThanOrEqual(8);
  expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(312);
  for(const control of [dialog.getByRole('button',{name:'Close settings'}),dialog.getByRole('tab',{name:'Game Settings'}),picker,list]){
   const box=await control.boundingBox();
   expect(box).toBeTruthy();
   expect(box!.x).toBeGreaterThan(bounds!.x);
   expect(box!.x+box!.width).toBeLessThan(bounds!.x+bounds!.width);
  }
  await list.getByRole('option',{name:'Spades',exact:true}).click();
  await expect(dialog.getByRole('checkbox',{name:'Allow leading spades before they are broken'})).toBeVisible();
  await dialog.getByRole('button',{name:'Close settings'}).click();
  await expect(dialog).toHaveCount(0);
 }finally{
  await page.close();
 }
});

test('related game headings match the category of their tiles',async({page})=>{
 await page.goto('/games/spades/');await expect(page.getByRole('navigation',{name:'More Card games'}).getByRole('heading',{name:'More Card Games'})).toBeVisible();
 await expect(page.getByRole('navigation',{name:'More Card games'}).getByRole('link',{name:'Play Hearts'})).toBeVisible();
 await page.goto('/games/chess/');await expect(page.getByRole('navigation',{name:'More Board games'}).getByRole('heading',{name:'More Board Games'})).toBeVisible();
 await page.goto('/games/snake/');await expect(page.getByRole('navigation',{name:'More Arcade games'}).getByRole('link',{name:'Play Rock, Paper, Scissors'})).toBeVisible();
});
test('Sudoku arrow navigation and keyboard entry',async({page})=>{await page.goto('/games/sudoku/');const board=page.getByRole('group',{name:'Sudoku board'});await expect(board).toBeVisible();await board.locator('[data-sudoku-index="0"]').focus();await page.keyboard.press('ArrowRight');await expect(board.locator('[data-sudoku-index="1"]')).toBeFocused();await expect(board.locator('[data-sudoku-index="1"]')).toHaveAttribute('aria-pressed','true')});
test('all game routes render accessible headings and produce WCAG audit reports',async({page})=>{test.setTimeout(120_000);const reports=[];await mkdir('a11y-report',{recursive:true});for(const game of [{name:'Lobby',slug:''},...catalog]){await page.goto(game.slug?'/games/'+game.slug+'/':'/');await expect(page.locator('h1')).toHaveCount(1);const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();reports.push({game:game.name,violations:result.violations.map(v=>({id:v.id,impact:v.impact,description:v.description,helpUrl:v.helpUrl,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}))});}await writeFile('a11y-report/wcag.json',JSON.stringify(reports,null,2));const summary=reports.flatMap(r=>r.violations.map(v=>r.game+': '+v.id+' ('+v.nodes.length+')'));console.log('Accessibility findings (review baseline, not yet a conformance gate): '+(summary.join('; ')||'none'));});

test('all four Arcade dropdowns stay interactive and are keyboard navigable',async({page})=>{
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
    {url:'/games/tic-tac-toe/',label:'Computer difficulty',select:'Hard'},
    {url:'/games/ultimate-tic-tac-toe/',label:'Computer difficulty',select:'Hard'}
  ]){
    await page.goto(entry.url);
    const trigger=page.getByRole('button',{name:new RegExp(entry.label+':')});
    await trigger.click();
    const list=page.getByRole('listbox',{name:entry.label});
    await expect(list).toBeVisible();
    await list.getByRole('option',{name:entry.select}).click();
    await expect(trigger).toContainText(entry.select);
    await trigger.focus();await page.keyboard.press('ArrowDown');
    await expect(list).toBeVisible();await page.keyboard.press('Escape');
    await expect(list).toHaveCount(0);await expect(trigger).toBeFocused();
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
