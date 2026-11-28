import {test,expect} from '@playwright/test';import AxeBuilder from '@axe-core/playwright';import {mkdir,writeFile,readFile} from 'node:fs/promises';
const catalog: {name:string;slug:string}[] = JSON.parse(await readFile(new URL('../src/game-catalog.json',import.meta.url),'utf8'));
test('lobby keyboard navigation and persistent preferences',async({page})=>{await page.goto('/');await page.keyboard.press('Tab');await expect(page.getByRole('link',{name:'Skip to main content'})).toBeFocused();await page.keyboard.press('Enter');await expect(page.locator('#main-content')).toBeFocused();await page.getByRole('button',{name:'Settings'}).click();await expect(page.getByRole('heading',{name:'Accessibility settings'})).toBeFocused();await page.getByLabel('Color palette').selectOption('friendly');await page.getByLabel('Larger controls').check();await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Settings'})).toBeFocused();await page.reload();await expect(page.locator('html')).toHaveClass(/accessible-colors/);await expect(page.locator('html')).toHaveClass(/large-targets/)});

test('game tile opens directly while pin remains an independent control',async({page})=>{
 await page.goto('/');
 const card=page.locator('.game-card').filter({has:page.getByRole('heading',{name:'Chess',exact:true})});
 await card.getByRole('button',{name:'Pin Chess'}).click();
 await expect(card).toHaveClass(/is-pinned/);
 await expect(page).toHaveURL(/\/$/);
 await card.getByRole('link',{name:'Play Chess'}).click();
 await expect(page).toHaveURL(/\/games\/chess\/$/);
 await expect(page.getByRole('button',{name:/Back to games/i})).toHaveCount(0);
 await page.getByRole('link',{name:'Arcade — return to game library'}).click();
 await expect(page).toHaveURL(/\/$/);
 await expect(page.locator('.game-card').filter({has:page.getByRole('heading',{name:'Chess',exact:true})})).toHaveClass(/is-pinned/);
});
test('mobile game board appears before optional help and primary controls fit',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/games/chess/');
 const board=page.getByRole('group',{name:'Chess board'}),help=page.locator('.game-about');
 await expect(board).toBeVisible();
 const boardBox=await board.boundingBox(),helpBox=await help.boundingBox(),buttonBox=await page.getByRole('button',{name:'New game'}).boundingBox();
 expect(boardBox&&helpBox&&buttonBox).toBeTruthy();
 expect(boardBox!.y+boardBox!.height).toBeLessThan(844);
 expect(buttonBox!.y+buttonBox!.height).toBeLessThan(844);
 expect(helpBox!.y).toBeGreaterThan(boardBox!.y+boardBox!.height);
 await expect(page.getByText('How to play Chess')).toBeVisible();
});
test('Sudoku arrow navigation and keyboard entry',async({page})=>{await page.goto('/games/sudoku/');const board=page.getByRole('group',{name:'Sudoku board'});await expect(board).toBeVisible();await board.locator('[data-sudoku-index="0"]').focus();await page.keyboard.press('ArrowRight');await expect(board.locator('[data-sudoku-index="1"]')).toBeFocused();await expect(board.locator('[data-sudoku-index="1"]')).toHaveAttribute('aria-pressed','true')});
test('all game routes render accessible headings and produce WCAG audit reports',async({page})=>{const reports=[];await mkdir('a11y-report',{recursive:true});for(const game of [{name:'Lobby',slug:''},...catalog]){await page.goto(game.slug?'/games/'+game.slug+'/':'/');await expect(page.locator('h1')).toHaveCount(1);const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();reports.push({game:game.name,violations:result.violations.map(v=>({id:v.id,impact:v.impact,description:v.description,helpUrl:v.helpUrl,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}))});}await writeFile('a11y-report/wcag.json',JSON.stringify(reports,null,2));const summary=reports.flatMap(r=>r.violations.map(v=>r.game+': '+v.id+' ('+v.nodes.length+')'));console.log('Accessibility findings (review baseline, not yet a conformance gate): '+(summary.join('; ')||'none'));});
