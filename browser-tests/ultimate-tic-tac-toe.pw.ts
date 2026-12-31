import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {fresh, outcome, overall, type Mark, type State} from '../src/games/ultimate-tic-tac-toe/engine';

const key = 'arcade:ultimate-ttt:v1';
/** A game saved by the release before last-move marks. */
const saved: State = JSON.parse(readFileSync(new URL('./fixtures/ultimate-save.json', import.meta.url), 'utf8'));
const cell = (page: Page, board: number, at: number) => page.locator('.utt-cell').nth(board * 9 + at);
const open = (page: Page) => page.locator('.utt-cell:not([aria-disabled])');
const message = (page: Page) => page.locator('.arc-message');
const state = (page: Page): Promise<State> => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key);
function position(boards: string[], more: Partial<State> = {}): State {
  const cells = boards.flatMap(board => [...board].map(mark => mark === '.' ? null : mark as Mark));
  const results = boards.map((_, b) => outcome(cells.slice(b * 9, b * 9 + 9)));
  return {...fresh(), cells, boards: results, winner: overall(results), moves: cells.filter(Boolean).length, ...more};
}
const wonX = 'XXX.O.O..', wonO = 'OOO.X.X..', drawn = 'XOXXOOOXX', none = '.........';
/** X wins the game in the bottom-right board, or finishes nothing elsewhere in it. */
const nearly = position([wonX, '..O.X....', drawn, '.O..X...O', wonX, '...O..X..', wonO, none, 'XX.O..O..'], {target: 8, last: 8});

async function load(page: Page, items: Record<string, unknown> = {}) {
  await page.addInitScript(all => {
    for (const [name, value] of all) if (!localStorage.getItem(name)) localStorage.setItem(name, value);
  }, Object.entries(items).map(([name, value]) => [name, JSON.stringify(value)]));
  await page.goto('/games/ultimate-tic-tac-toe/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}

test('ultimate: one tab stop, and arrows cross board edges without skipping cells', async ({page}) => {
  await load(page, {[key]: nearly});
  await expect(page.locator('.utt-board button[tabindex="0"]')).toHaveCount(1);
  // Row 2 of the middle boards runs through finished, taken and closed cells.
  await cell(page, 0, 3).focus();
  for (const [board, at] of [[0, 4], [0, 5], [1, 3], [1, 4], [1, 5], [2, 3], [2, 4], [2, 5]]) {
    await page.keyboard.press('ArrowRight');
    await expect(cell(page, board, at)).toBeFocused();
  }
  for (const [board, at] of [[2, 8], [5, 2], [5, 5], [5, 8], [8, 2]]) {
    await page.keyboard.press('ArrowDown');
    await expect(cell(page, board, at)).toBeFocused();
  }
});

test('ultimate: shows the playable board, previews the next one, and keeps the last move after a refresh', async ({page}) => {
  await load(page);
  await expect(page.locator('[data-legal]')).toHaveCount(9);
  await expect(message(page)).toHaveText('You start. Play in any board.');
  await cell(page, 4, 2).focus();
  await expect(cell(page, 4, 2)).toHaveAccessibleName('Center board, row 1, column 3, empty, legal move, sends the computer to the top-right board');
  await expect(page.locator('.utt-mini').nth(2)).toHaveAttribute('data-next', 'true');
  await expect(page.locator('[data-next]')).toHaveCount(1);
  await cell(page, 4, 6).hover();
  await expect(page.locator('.utt-mini').nth(6)).toHaveAttribute('data-next', 'true');
  await page.mouse.move(0, 0);
  await cell(page, 4, 2).press('Enter');
  await expect(message(page)).toHaveText(/^Computer played row \d, column \d of the top-right board\. Play in the .* board\.$/);
  await expect(cell(page, 4, 2)).toBeFocused();
  const {last, target} = await state(page);
  const marks = async () => {
    await expect(page.locator('[data-last]')).toHaveCount(1);
    await expect(page.locator('.utt-cell').nth(last!)).toHaveAccessibleName(/, O, last move/);
    await expect(page.locator('[data-legal]')).toHaveCount(1);
    await expect(page.locator('.utt-mini').nth(target!)).toHaveAttribute('data-legal', 'true');
  };
  await marks();
  await page.reload();
  await marks();
});

test('ultimate: the preview leaves with the finger and does not appear after a replay', async ({browser, baseURL}) => {
  const context = await browser.newContext({baseURL, hasTouch: true, viewport: {width: 390, height: 844}});
  const page = await context.newPage();
  try {
    // The computer has one cell left, which sends the player to the center board. Tap there while it thinks.
    await load(page, {[key]: position([none, none, none, none, none, none, none, none, 'XOXX.OOXO'], {target: 8, turn: 'O'})});
    await cell(page, 4, 1).tap({force: true});
    await expect(message(page)).toHaveText(/Play in the center board\.$/);
    await expect(cell(page, 4, 1)).toBeFocused();
    await expect(page.locator('[data-next]')).toHaveCount(0);
  } finally {await context.close();}
});

test('ultimate: a move outside the allowed board says where to play and changes nothing', async ({page}) => {
  await load(page, {[key]: nearly});
  const before = await state(page);
  await page.evaluate(() => {
    const said: string[] = (window as any).said = [];
    new MutationObserver(() => said.push(document.querySelector('.arc-message')!.textContent!))
      .observe(document.querySelector('.arc-message')!, {childList: true, subtree: true, characterData: true});
  });
  await cell(page, 7, 0).click({force: true});
  await expect(message(page)).toHaveText('Play in the bottom-right board.');
  await cell(page, 7, 0).press('Enter');
  await cell(page, 0, 3).click({force: true});
  await expect(message(page)).toHaveText('That board is finished. Play in the bottom-right board.');
  await cell(page, 8, 0).click({force: true});
  await expect(message(page)).toHaveText('That cell is taken. Play in the bottom-right board.');
  // The same answer twice is announced twice.
  expect(await page.evaluate(() => (window as any).said)).toHaveLength(4);
  expect(await state(page)).toEqual(before);
});

test('ultimate: an older save opens unchanged, and Hard keeps the page responsive', async ({page}) => {
  await load(page, {[key]: saved, 'arcade:ultimate-ttt:level': 'hard'});
  await expect(message(page)).toHaveText('Your turn. Play in any open board.');
  await expect(page.locator('[data-last]')).toHaveCount(0);
  expect(await state(page)).toEqual(saved);
  await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', {rate: 4});
  await page.evaluate(() => {
    const blocked: number[] = (window as any).blocked = [];
    new PerformanceObserver(list => blocked.push(...list.getEntries().map(entry => entry.duration))).observe({type: 'longtask'});
  });
  // The top-left board is finished, so the computer may answer anywhere: its longest decision.
  await page.locator('.utt-mini[data-legal] .utt-cell:nth-child(1):not([aria-disabled])').first().click();
  await expect(message(page)).toHaveText(/^Computer played/, {timeout: 15000});
  expect(Math.max(0, ...await page.evaluate(() => (window as any).blocked))).toBeLessThan(200);
});

for (const [width, height] of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) test(`ultimate: ${width}×${height} shows the board, result and replay together`, async ({page}) => {
  await page.setViewportSize({width, height});
  await load(page, {[key]: nearly});
  // CI and some phones use wider letters than this machine.
  await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const bottom = (selector: string) => page.locator(selector).filter({visible: true}).last().evaluate(el => el.getBoundingClientRect().bottom + scrollY);
  const sound = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.arc-game').analyze()).violations).toEqual([]);
  };
  const box = await page.locator('.utt-cell').first().boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(29);
  expect(Math.abs(box!.width - box!.height)).toBeLessThan(1);
  await sound();
  expect(await bottom('.arc-message')).toBeLessThanOrEqual(height);
  const enlarge = await page.addStyleTag({content: 'html{font-size:200%!important}'});
  await sound();
  await enlarge.evaluate(el => (el as Element).remove());
  await cell(page, 8, 2).click();
  await page.getByRole('button', {name: 'View game'}).click();
  await expect(page.locator('[data-won]')).toHaveCount(3);
  await expect(page.locator('.utt-strike line')).toHaveCount(1);
  await expect(page.locator('.utt-mini').nth(8)).toHaveAccessibleName('bottom-right board, won by X, winning line');
  expect(await bottom('.round-next')).toBeLessThanOrEqual(height);
  await sound();
  await page.locator('.round-next').click();
  await expect(cell(page, 4, 4)).toBeFocused();
  await expect(page.locator('[data-next]')).toHaveCount(0);
  await page.evaluate(() => scrollTo(0, 0));
  expect(await bottom('.arc-message')).toBeLessThanOrEqual(height);
});
