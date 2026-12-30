import {answerConfirm} from './fixtures/confirm';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { fresh, deal, legalMoves, type State, type Card } from '../src/games/spider/engine';

const key = 'arcade:spider:v1';
const path = '/games/spider-solitaire/';
const card = (rank: number, id: number, suit: Card['suit'] = 'S'): Card => ({ rank, id, suit, up: true });
const seed = async (page: import('@playwright/test').Page, s: State) => {
  await page.addInitScript(({ key, s }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(s)); }, { key, s });
  await page.goto(path);
};

test('Spider hints highlight legal moves; keyboard selects, moves, and undoes without lasting selection', async ({ page }) => {
  const s = fresh(2, 0, () => .5);
  const suggestion = legalMoves(s)[0];
  expect(suggestion).toBeTruthy();
  await seed(page, s);
  await page.getByRole('button', {name:'Hint'}).click();
  await expect(page.locator('.spider-message')).toContainText('Hint: Move');
  await expect(page.locator('.spider-card.hinted')).not.toHaveCount(0);
  await expect(page.locator('.spider-column.hint-target')).toHaveCount(1);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).moves, key)).toBe(0);
  const columns = page.locator('.spider-column');
  const source = columns.nth(suggestion.col).locator('button.stack-card').nth(suggestion.offset);
  await source.focus();
  await page.keyboard.press('Enter');
  await expect(source).toHaveAttribute('aria-pressed','true');
  const target = columns.nth(suggestion.to).locator('button').last();
  await target.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.spider-moves strong')).toHaveText('1');
  await page.getByRole('button',{name:'Undo'}).click();
  await expect(page.locator('.spider-moves strong')).toHaveText('0');
  await expect(page.locator('.spider-card.chosen')).toHaveCount(0);
});

// Each position starts in a fresh browser context: changing a live game's save
// before reload can race the pending-auth persistence effect in the old page.
const noMovesPosition = (): State => ({ ...fresh(), tableau: Array.from({length:10},(_, i)=>[card(7,i)]), stock: [], moves: 12 });
const oneStockRow = (): Card[] => Array.from({length:10},(_,i)=>({id:i+20,rank:8,suit:'S',up:false}));

test('Spider recognizes no legal moves', async ({ page }) => {
  await seed(page,noMovesPosition());
  await expect(page.locator('.spider-message')).toContainText('No legal moves remain');
  await expect(page.getByRole('button',{name:'Hint'})).toBeDisabled();
  await expect(page.getByRole('button',{name:'Deal 0 rows remaining',exact:true})).toBeDisabled();
});

test('Spider recognizes and hints a legal deal', async ({ page }) => {
  await seed(page,{...noMovesPosition(),stock:oneStockRow()});
  await expect(page.getByRole('button',{name:'Deal 1 row remaining',exact:true})).toBeEnabled();
  await page.getByRole('button',{name:'Hint'}).click();
  await expect(page.locator('.spider-message')).toContainText('Deal a new row');
  await expect(page.locator('.spider-deal')).toHaveClass(/hinted/);
});

test('Spider prevents dealing with an empty column', async ({ page }) => {
  const s = noMovesPosition();
  await seed(page,{...s,tableau:[[],...s.tableau.slice(1)],stock:oneStockRow()});
  await expect(page.getByRole('button',{name:'Deal 1 row remaining',exact:true})).toBeDisabled();
  await expect(page.locator('.spider-message')).toContainText('Fill every empty column');
  await expect(page.getByRole('button',{name:'Hint'})).toBeEnabled();
});

test('Spider resignation and replay preserve wins, survive reload, and confirm active progress', async ({ page }) => {
  const start = fresh(4, 3, () => .4), s = deal(start);
  await seed(page,s);
  const menu = page.getByRole('button',{name:'Game menu'});
  await menu.click();
  await page.getByRole('button',{name:'Resign',exact:true}).click();
  await answerConfirm(page,false);
  await expect(page.locator('.spider-moves strong')).toHaveText('1');
  await menu.click();
  await page.getByRole('button',{name:'Resign',exact:true}).click();
  await answerConfirm(page,true);
  await expect(page.locator('dialog[open]')).toContainText('Game resigned');
  await page.getByRole('button',{name:'View game'}).click();
  await expect(page.getByRole('button',{name:'Undo'})).toBeDisabled();
  await page.reload();
  await expect(page.locator('dialog[open]')).toContainText('Game resigned');
  await page.getByRole('button',{name:'View game'}).click();
  await menu.click();
  await page.getByRole('button',{name:'Replay this deal'}).click();
  await expect(page.locator('.spider-moves strong')).toHaveText('0');
  await expect(page.locator('.arc-score')).toHaveText('Wins 3');
  const state = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!),key);
  expect(state.tableau).toEqual(start.tableau);
  expect(state.stock).toEqual(start.stock);
  expect(state.resigned).toBeUndefined();
});

test('Spider table fits compact and wide views and keeps decision controls available', async ({ page }) => {
  const s=fresh(4,0,()=>.5);
  await seed(page,s);
  for(const [width,height] of [[320,640],[360,640],[390,844],[768,1024],[1024,768],[1366,768],[1440,900]]) {
    await page.setViewportSize({width,height});
    await expect(page.locator('.spider-column')).toHaveCount(10);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const controls=await page.locator('.spider-actions').boundingBox();
    expect(controls!.y+controls!.height).toBeLessThanOrEqual(height);
    for(const button of await page.locator('.spider-actions button').all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
});

test('Spider pointer drag moves a legal stack and automatic run collection updates progress', async ({ page }) => {
  await page.setViewportSize({width:1440,height:900});
  const start = fresh();
  const s = { ...start, stock: [], moves: 4, tableau: [[card(1,50)],Array.from({length:12},(_,i)=>card(13-i,i)),...Array.from({length:8},()=>[])] };
  await seed(page,s);
  const source = page.locator('.spider-column').nth(0).locator('.spider-card');
  const targetColumn = page.locator('.spider-column').nth(1);
  const target = targetColumn.locator('.spider-card').last();
  await expect(source).toHaveAttribute('data-card-drag','true');
  await source.hover();
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(from.x + from.width/2 + 12, from.y + from.height/2);
  await expect(page.locator('.card-drag-ghost')).toHaveCount(1);
  await page.mouse.move(to.x + to.width/2, to.y + to.height/2, { steps: 10 });
  await expect(targetColumn).toHaveClass(/card-drop-hover/);
  await page.mouse.up();
  await expect(page.locator('.spider-progress-line strong')).toHaveText('Runs 1/8');
  await expect(page.locator('.spider-runs .complete')).toHaveCount(1);
  await page.getByRole('button',{name:'Undo'}).click();
  await expect(page.locator('.spider-progress-line strong')).toHaveText('Runs 0/8');
});

test('Spider table preserves accessible names and contrast in opening and hinted states', async ({ page }) => {
  const start = fresh(4);
  const s = { ...start, tableau: [[card(11,50)],[card(12,51,'H')],[card(13,52,'D')],[card(1,53,'C')],...Array.from({length:6},()=>[]) ] };
  await seed(page,s);
  for (const hinted of [false,true]) {
    if(hinted) await page.getByRole('button',{name:'Hint'}).click();
    const report = await new AxeBuilder({page}).include('.spider-table').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    expect(report.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))).toEqual([]);
  }
});
