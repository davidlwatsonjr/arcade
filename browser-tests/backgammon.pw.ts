import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {fresh, type State} from '../src/games/backgammon/engine';

const key = 'arcade:backgammon:v1';
/** Mid-turn, saved by the release before this board. */
const saved: State = JSON.parse(readFileSync(new URL('./fixtures/backgammon-save.json', import.meta.url), 'utf8'));
const point = (page: Page, number: number) => page.getByRole('button', {name: new RegExp(`^Point ${number},`)});
const message = (page: Page) => page.locator('.arc-message');
const button = (page: Page, name: string | RegExp) => page.locator('.ex-actions').getByRole('button', {name});
const state = (page: Page): Promise<State> => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key);
/** A position by point number: positive counts are yours. */
function place(points: Record<number, number>, more: Partial<State> = {}): State {
  const board = Array(24).fill(0) as number[];
  for (const [at, count] of Object.entries(points)) board[Number(at) - 1] = count;
  return {...fresh(), board, rolled: true, turns: 6, games: [2, 1], ...more};
}
async function load(page: Page, save?: State) {
  await page.addInitScript(([k, value]) => {if (value && !localStorage.getItem(k)) localStorage.setItem(k, value);}, [key, save ? JSON.stringify(save) : ''] as const);
  await page.goto('/games/backgammon/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}

test('backgammon: an older save resumes, and undo restores its exact position', async ({page}) => {
  await load(page, saved);
  expect(await state(page)).toEqual(saved);
  await page.locator('.bg-point.legal').first().click();
  await page.locator('.bg-point.target').first().click();
  await expect(message(page)).toContainText('End your turn or undo.');
  expect((await state(page)).dice).toEqual([]);
  // The turn waits for you, also after a refresh.
  await page.reload();
  await expect(button(page, 'End turn')).not.toHaveAttribute('aria-disabled');
  await button(page, 'Undo').click();
  const {board, bar, off, dice, turn} = await state(page);
  expect({board, bar, off, dice, turn}).toEqual({board: saved.board, bar: saved.bar, off: saved.off, dice: saved.dice, turn: 0});
  await expect(button(page, 'Undo')).toHaveAttribute('aria-disabled', 'true');
});

test('backgammon: plays by keyboard from one tab stop, naming each destination and its die', async ({page}) => {
  await load(page, place({13: 2, 8: 3, 7: -1, 1: -2}, {dice: [6, 3]}));
  await expect(page.locator('.bg-points button[tabindex="0"]')).toHaveCount(1);
  await expect(point(page, 1)).toHaveAccessibleName('Point 1, 2 computer checkers');
  await expect(point(page, 2)).toHaveAccessibleName('Point 2, empty');
  await point(page, 14).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(point(page, 13)).toBeFocused();
  await expect(point(page, 13)).toHaveAccessibleName('Point 13, 2 of your checkers, can move');
  await page.keyboard.press('Enter');
  await expect(message(page)).toHaveText('Point 13 selected: to 7 with the 6, or to 10 with the 3.');
  await expect(point(page, 7)).toHaveAccessibleName('Point 7, 1 computer checker, legal destination with the 6 and a hit');
  await page.keyboard.press('ArrowDown');
  await expect(point(page, 12)).toBeFocused();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(message(page)).toHaveText('You moved 13 to 7, hitting the computer’s checker. 1 die left. Choose a checker.');
  await expect(point(page, 7)).toBeFocused();
  await expect(point(page, 7)).toHaveAccessibleName('Point 7, 1 of your checkers, last move, can move');
  await expect(page.getByRole('img', {name: 'Dice: 6 used, 3'})).toBeVisible();
  await expect(page.getByRole('group', {name: 'Bar: you 0, computer 1'})).toBeVisible();
  // A point that cannot move does nothing.
  await point(page, 2).click({force: true});
  await expect(message(page)).toContainText('You moved 13 to 7');
});

test('backgammon: a checker on the bar is ready to enter, and the computer’s turn is described once', async ({page}) => {
  await load(page, place({24: 1, 13: 2, 1: -2}, {bar: [1, 0], dice: [3]}));
  await expect(message(page)).toContainText('Enter your checker from the bar first.');
  await point(page, 22).click();
  await page.evaluate(() => {
    const said: string[] = (window as any).said = [], box = document.querySelector('.arc-message')!;
    new MutationObserver(() => {said.push(box.textContent!);}).observe(box, {childList: true, subtree: true, characterData: true});
  });
  await button(page, 'End turn').click();
  await expect(message(page)).toHaveText(/^Computer rolled .* and moved .*\. Roll your dice\.$/, {timeout: 15000});
  const said = [...new Set(await page.evaluate(() => (window as any).said as string[]))];
  expect(said.filter(text => text.includes('moved'))).toHaveLength(1);
  await expect(page.locator('.bg-point[data-to]').first()).toBeVisible();
  await expect(button(page, 'End turn')).toBeFocused();
});

test('backgammon: offers each die that can bear off', async ({page}) => {
  await load(page, place({5: 2, 1: 1, 24: -2}, {off: [12, 13], dice: [6, 5]}));
  await point(page, 5).click();
  await expect(button(page, 'Bear off with 6')).toBeVisible();
  await page.setViewportSize({width: 320, height: 640});
  const enlarge = await page.addStyleTag({content: 'html{font-size:200%!important}'});
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await enlarge.evaluate(el => (el as Element).remove());
  await button(page, 'Bear off with 5').click();
  await expect(message(page)).toHaveText('You moved 5 off. 1 die left. Choose a checker.');
  await expect(page.getByRole('img', {name: 'Dice: 6, 5 used'})).toBeVisible();
  await expect(button(page, 'Roll dice')).toBeFocused();
});

test('backgammon: a second tap on Bear off or Roll never ends the turn', async ({page}) => {
  await load(page, place({5: 2, 1: 1, 24: -2}, {off: [12, 13], dice: [5]}));
  await point(page, 5).click();
  await button(page, 'Bear off with 5').dblclick();
  await expect(message(page)).toHaveText('You moved 5 off. End your turn or undo.');
  expect((await state(page)).turn).toBe(0);
  await button(page, 'Undo').click();
  await expect(message(page)).toHaveText('Took back 5 off. 1 die left. Choose a checker.');
});

test('backgammon: the color-vision setting keeps the computer’s checkers as rings', async ({page}) => {
  await load(page);
  await page.evaluate(() => document.documentElement.classList.add('accessible-colors'));
  const look = (selector: string) => page.locator(selector).first().evaluate(el => {const {backgroundColor, borderTopColor} = getComputedStyle(el); return {backgroundColor, borderTopColor};});
  const mine = await look('.bg-disc.human'), theirs = await look('.bg-disc.bot');
  expect(mine.backgroundColor).toBe('rgb(86, 180, 233)');
  expect(theirs.borderTopColor).toBe('rgb(230, 159, 0)');
  expect(theirs.backgroundColor).not.toBe(theirs.borderTopColor);
});

for (const [width, height] of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) test(`backgammon: ${width}×${height} keeps the board, actions, message and result in view`, async ({page}) => {
  await page.setViewportSize({width, height});
  await load(page, place({6: 7, 5: 5, 3: 2, 19: -5, 24: -2, 22: -1}, {off: [1, 7], dice: [6, 5]}));
  // CI and some phones use wider letters than this machine.
  await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const bottom = (selector: string) => page.locator(selector).filter({visible: true}).last().evaluate(el => el.getBoundingClientRect().bottom + scrollY);
  const sound = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.arc-game').analyze()).violations).toEqual([]);
  };
  const boxes = await page.locator('.bg-point').evaluateAll(all => all.map(el => {const {width, height, x, y} = el.getBoundingClientRect(); return {width, height, x, y};}));
  for (const box of boxes) expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(24);
  // Points 13 and 12 share a column on the left, 24 and 1 on the right.
  expect(boxes[0].x).toBe(boxes[12].x);
  expect(boxes[11].x).toBe(boxes[23].x);
  expect(new Set(boxes.map(box => box.x)).size).toBe(12);
  await point(page, 6).click();
  await sound();
  expect(await bottom('.arc-message')).toBeLessThanOrEqual(height);
  const enlarge = await page.addStyleTag({content: 'html{font-size:200%!important}'});
  await sound();
  await enlarge.evaluate(el => (el as Element).remove());
  await page.evaluate(([k, value]) => localStorage.setItem(k, value), [key, JSON.stringify(place({1: 1, 24: -3}, {off: [14, 12], dice: [2]}))] as const);
  await page.reload();
  await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  await point(page, 1).click();
  await button(page, 'Bear off with 2').click();
  const detail = 'You moved 1 off. You took all 15 checkers off. The computer had 3 left.';
  await expect(page.getByRole('dialog')).toHaveAccessibleDescription(detail);
  await page.getByRole('button', {name: 'View game'}).click();
  await expect(message(page)).toHaveText('You win! ' + detail);
  await expect(page.locator('.arc-score')).toHaveText('Wins 3 · Losses 1');
  expect(await bottom('.round-next')).toBeLessThanOrEqual(height);
  await sound();
  await page.locator('.round-next').press('Enter');
  await expect(button(page, 'Roll dice')).toBeFocused();
  await expect(message(page)).toHaveText('You start. Roll your dice.');
});
