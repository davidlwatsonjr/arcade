import {readFileSync} from 'node:fs';
import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {arm, start, type State} from '../src/games/chinese-checkers/engine';

const key = 'arcade:chinese-checkers:v1';
/** Left in midgame by the release before this polish. */
const saved: State = JSON.parse(readFileSync(new URL('./fixtures/chinese-checkers-save.json', import.meta.url), 'utf8'));
const hole = (page: Page, at: string) => page.locator(`[data-hole="${at}"]`);
const message = (page: Page) => page.locator('.arc-message');
const state = (page: Page): Promise<State> => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key);
/** Your checker at 0,0,0 can step, jump once, or turn during two jumps. */
const jumps = (): State => ({...start(), moves: 12, pieces: [['0,0,0', ...arm(0).slice(1)], ['1,-1,0', '2,-1,-1', ...arm(3).slice(2)]]});
/** One step from winning with four of the computer's checkers still in your goal. */
const edge = '-5,1,4', outside = '-4,0,4';
const almost = (): State => {
  const rest = arm(3).filter(at => at !== edge);
  return {...start(), moves: 60, record: [2, 1], pieces: [[...rest.slice(4), outside, ...arm(1).slice(0, 4)], [...rest.slice(0, 4), ...arm(4).slice(0, 6)]]};
};

async function load(page: Page, save?: State) {
  await page.addInitScript(([k, value]) => {if (value && !localStorage.getItem(k)) localStorage.setItem(k, value);}, [key, save ? JSON.stringify(save) : ''] as const);
  await page.goto('/games/chinese-checkers/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}

test('chinese checkers: an older save opens unchanged and plays on', async ({page}) => {
  await load(page, saved);
  await expect(message(page)).toHaveText('Select one of your checkers.');
  await expect(page.locator('.cc-board .own')).toHaveCount(10);
  expect(await state(page)).toEqual(saved);
  await hole(page, '5,-4,-1').click();
  await page.locator('[data-way]').first().click();
  await expect(message(page)).toHaveText(/^The computer (stepped|jumped)/, {timeout: 15000});
  expect((await state(page)).moves).toBe(saved.moves + 2);
});

test('chinese checkers: steps, jumps and the path of a chain are told apart', async ({page}) => {
  await load(page, jumps());
  await hole(page, '0,0,0').click();
  await expect(message(page)).toHaveText('Choose a marked hole: a dot is a step, a diamond is a jump.');
  await expect(hole(page, '0,0,0')).toHaveAccessibleName('Your checker, row 9, hole 5, selected');
  await expect(hole(page, '1,0,-1')).toHaveAccessibleName('Empty, row 10, hole 6, legal destination by step');
  await expect(hole(page, '2,-2,0')).toHaveAccessibleName('Empty, row 11, hole 5, legal destination by jump');
  await expect(hole(page, '2,0,-2')).toHaveAccessibleName('Empty, row 11, hole 7, legal destination by 2 jumps');
  await expect(page.locator('.cc-path')).toHaveCount(0);
  await hole(page, '2,0,-2').hover();
  // From the start, over the turn, to the end.
  await expect(page.locator('.cc-path.aim')).toHaveAttribute('points', '0,0 -24.25,42 24.25,42');
  await hole(page, '-3,0,3').click();
  await expect(message(page)).toHaveText('Your checker cannot reach row 6, hole 5. Choose a marked hole.');
  await hole(page, '2,0,-2').click();
  await expect(message(page)).toHaveText(/^You jumped 2 times, from row 9, hole 5 to row 11, hole 7\. The computer’s turn\./);
  await expect(message(page)).toHaveText(/^The computer (stepped|jumped)/, {timeout: 15000});
  await expect(page.locator('.cc-board .last')).toHaveCount(1);
  await expect(page.locator('.cc-path')).toHaveCount(1);
});

test('chinese checkers: one tab stop, arrow keys and Enter play a move', async ({page}) => {
  await load(page);
  await expect(page.locator('.cc-board [tabindex="0"]')).toHaveCount(1);
  await page.locator('.cc-board [tabindex="0"]').focus();
  await expect(page.locator('.cc-board :focus')).toHaveAccessibleName('Your checker, row 14, hole 1, computer’s goal');
  await page.keyboard.press('ArrowRight');
  await expect(hole(page, '5,-3,-2')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('.cc-board :focus')).toHaveAccessibleName(/^Empty, row 13, hole \d+, legal destination by step$/);
  const target = await page.locator('.cc-board :focus').getAttribute('data-hole');
  await page.keyboard.press('Space');
  await expect(hole(page, target!)).toBeFocused();
  await expect(hole(page, target!)).toHaveAccessibleName(/^Your checker, row 13/);
  await expect(message(page)).toHaveText(/^The computer (stepped|jumped)/, {timeout: 15000});
});

test('chinese checkers: a full goal wins once, even with the computer’s checkers in it', async ({page}) => {
  await load(page, almost());
  await expect(page.locator('.cc-bar span')).toHaveText('Home: You 5 · Computer 0 of 10');
  await hole(page, outside).click();
  await hole(page, edge).click();
  await expect(page.getByRole('dialog', {name: 'You win!'})).toHaveAccessibleDescription('Your goal is full with 6 of your checkers and 4 of the computer’s.');
  await page.reload();
  await page.getByRole('button', {name: 'View game'}).click();
  await expect(page.locator('.arc-score')).toHaveText('Your wins 3 · Computer wins 1 · Moves 61');
  await page.locator('.round-next').press('Enter');
  await expect(page.locator('.cc-board :focus')).toHaveAccessibleName(/^Your checker, row 14/);
  await expect(page.locator('.arc-score')).toHaveText('Your wins 3 · Computer wins 1 · Moves 0');
});

test('chinese checkers: at 320 px, zooming in gives every hole at least 24 px', async ({page}) => {
  await page.setViewportSize({width: 320, height: 640});
  await load(page, jumps());
  await hole(page, '0,0,0').click();
  const smallest = () => page.locator('[data-hole]').evaluateAll(all => Math.min(...all.map(el => Math.min(el.getBoundingClientRect().width, el.getBoundingClientRect().height))));
  // Wider than the 17.8 px of the release before.
  expect(await smallest()).toBeGreaterThan(22);
  const zoom = page.getByRole('button', {name: 'Zoom in'}), board = page.locator('.cc-board');
  const before = await board.boundingBox();
  await zoom.click();
  await expect(zoom).toHaveAttribute('aria-pressed', 'true');
  expect(await smallest()).toBeGreaterThanOrEqual(24);
  expect(await board.boundingBox()).toEqual(before);
  await expect(hole(page, '0,0,0')).toBeInViewport({ratio: 1});
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  // Every corner can be reached, by scrolling or by keyboard.
  for (const at of ['-8,4,4', '4,-8,4', '4,4,-8', '8,-4,-4']) {
    await hole(page, at).focus();
    await hole(page, at).scrollIntoViewIfNeeded();
    await expect(hole(page, at)).toBeInViewport({ratio: .95});
  }
  await zoom.click();
  expect(await smallest()).toBeLessThan(24);
});

test('chinese checkers: a phone on its side keeps the zoom, and a new game while zoomed shows your checkers', async ({page}) => {
  await page.setViewportSize({width: 844, height: 390});
  await load(page, almost());
  const smallest = () => page.locator('[data-hole]').evaluateAll(all => Math.min(...all.map(el => el.getBoundingClientRect().width)));
  // The release before had 16.8 px here.
  expect(await smallest()).toBeGreaterThan(17);
  await page.getByRole('button', {name: 'Zoom in'}).click();
  expect(await smallest()).toBeGreaterThanOrEqual(24);
  await hole(page, outside).click();
  await hole(page, edge).click();
  await page.getByRole('button', {name: 'View game'}).click();
  await page.locator('.round-next').press('Enter');
  await expect(page.locator('.cc-board :focus')).toHaveAccessibleName(/^Your checker, row 14/);
  const [box, focused] = await Promise.all([page.locator('.cc-board').boundingBox(), page.locator('.cc-board :focus').boundingBox()]);
  expect(focused!.y).toBeGreaterThanOrEqual(box!.y);
  expect(focused!.y + focused!.height).toBeLessThanOrEqual(box!.y + box!.height);
});

for (const [width, height] of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) test(`chinese checkers: ${width}×${height} keeps the board, message and result in view`, async ({page}) => {
  await page.setViewportSize({width, height});
  await load(page, almost());
  // CI and some phones use wider letters than this machine.
  await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const bottom = (selector: string) => page.locator(selector).filter({visible: true}).last().evaluate(el => el.getBoundingClientRect().bottom + scrollY);
  const sound = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.cc-game').analyze()).violations).toEqual([]);
  };
  const all = async () => {
    await sound();
    const enlarge = await page.addStyleTag({content: 'html{font-size:200%!important}'});
    await sound();
    await enlarge.evaluate(el => (el as Element).remove());
  };
  await all();
  const before = await page.locator('.cc-board').boundingBox();
  await hole(page, outside).click();
  expect(await page.locator('.cc-board').boundingBox()).toEqual(before);
  expect(await bottom('.arc-message')).toBeLessThanOrEqual(height);
  await all();
  await hole(page, edge).click();
  await page.getByRole('button', {name: 'View game'}).click();
  expect(await bottom('.round-next')).toBeLessThanOrEqual(height);
  await all();
});
