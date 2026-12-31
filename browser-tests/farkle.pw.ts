import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {start, type State} from '../src/games/farkle/engine';

const key = 'arcade:farkle:v1';
/** A turn saved halfway through a selection by the release before this polish. */
const saved: State = JSON.parse(readFileSync(new URL('./fixtures/farkle-save.json', import.meta.url), 'utf8'));
const turn = (more: Partial<State>): State => ({...start(), round: 7, score: [3250, 4100], ...more});
const message = (page: Page) => page.locator('.arc-message');
const points = (page: Page) => page.locator('.fk-points > div');
const button = (page: Page, name: string | RegExp) => page.locator('.ex-actions').getByRole('button', {name});
const die = (page: Page, number: number) => page.locator('.dice-tray').getByRole('button', {name: new RegExp(`^Die ${number},`)});
const state = (page: Page): Promise<State> => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key);

async function load(page: Page, save?: State) {
  await page.addInitScript(([k, value]) => {if (value && !localStorage.getItem(k)) localStorage.setItem(k, value);}, [key, save ? JSON.stringify(save) : ''] as const);
  await page.goto('/games/farkle/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}
/** Makes every die show 2, so a roll of one or two dice loses the turn. */
const showTwos = () => {Math.random = () => .2;};
const twos = (page: Page) => page.evaluate(showTwos);

test('farkle: an older save resumes, and the selection is previewed before keeping', async ({page}) => {
  await load(page, saved);
  await expect(points(page)).toHaveText(['You banked 0', 'This turn 100', 'Selected 50']);
  await expect(page.locator('.dice-tray button')).toHaveCount(5);
  await expect(page.locator('.dice-tray .kept')).toHaveCount(1);
  expect(await state(page)).toEqual(saved);
  await die(page, 4).focus();
  await page.keyboard.press('Space');
  await expect(message(page)).toContainText('Die 4 does not score. Unselect it.');
  await expect(die(page, 4)).toHaveAccessibleName('Die 4, value 3, does not score');
  await expect(die(page, 1)).toHaveAccessibleName('Die 1, value 5');
  await expect(points(page).last()).toHaveText('Selected 0');
  await expect(button(page, 'Keep dice')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Keep dice').click({force: true});
  expect((await state(page)).dice).toEqual(saved.dice);
  await page.keyboard.press('Shift+Tab');
  await die(page, 4).focus();
  await page.keyboard.press('Space');
  await expect(message(page)).toContainText('Selected dice score 50 points.');
  // A second press must not roll or bank.
  await button(page, 'Keep 50 points').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(message(page)).toHaveText('Kept 50 points. Roll 4 dice or bank 150.');
  await expect(button(page, 'Keep dice')).toBeFocused();
  await expect(points(page)).toHaveText(['You banked 0', 'This turn 150', 'Selected 0']);
  await button(page, 'Bank 150').click();
  await expect(page.locator('.game-record')).toHaveText('You 150 · Computer 0');
});

for (const motion of ['no-preference', 'reduce'] as const) test(`farkle: a losing roll stays in view, also after refresh (motion ${motion})`, async ({page}) => {
  await page.emulateMedia({reducedMotion: motion});
  // The computer may roll as soon as the page opens.
  await page.addInitScript(showTwos);
  await load(page, turn({turn: 1, kept: 4, unbanked: 400}));
  const losing = async () => {
    await expect(message(page)).toContainText('Computer farkled and lost 400 points. Your turn.');
    await expect(points(page)).toHaveText(['Computer banked 4100', 'Lost 400', 'Selected 0']);
    await expect(page.getByRole('group', {name: 'Losing roll'}).getByRole('img')).toHaveCount(2);
    await expect(page.getByRole('img', {name: 'Die 2, value 2'})).toBeVisible();
    await expect(page.locator('.game-record')).toHaveText('You 3250 · Computer 4100');
  };
  await losing();
  await page.reload();
  await losing();
  await button(page, 'Roll 6 dice').click();
  await expect(page.getByRole('group', {name: 'Losing roll'})).toHaveCount(0);
});

test('farkle: your own losing roll is readable before the computer rolls', async ({page}) => {
  await load(page, turn({kept: 4, unbanked: 350}));
  await twos(page);
  await button(page, 'Roll 2 dice').click();
  await expect(message(page)).toContainText('Farkle! No dice score, so you lose 350 points.');
  const seen = Date.now();
  await expect(points(page)).toHaveText(['You banked 3250', 'Lost 350', 'Selected 0']);
  await expect(page.getByRole('group', {name: 'Losing roll'})).toHaveCount(0, {timeout: 9000});
  expect(Date.now() - seen).toBeGreaterThan(1300);
});

test('farkle: a die that waits for more dice is marked apart from one that cannot score', async ({page}) => {
  await load(page, turn({dice: [3, 3, 3, 2, 6, 1], phase: 'choose'}));
  await die(page, 1).click();
  await expect(message(page)).toContainText('Die 1 needs more dice to score.');
  await expect(die(page, 1)).toHaveAccessibleName('Die 1, value 3, needs more dice');
  await die(page, 4).click();
  await expect(message(page)).toContainText('Die 4 does not score. Unselect it.');
  await expect(die(page, 4)).toHaveAccessibleName('Die 4, value 2, does not score');
  await expect(page.locator('.dice-tray .bad')).toHaveCount(1);
});

test('farkle: hot dice offers all six dice again', async ({page}) => {
  await load(page, turn({dice: [1, 5], kept: 4, unbanked: 300, phase: 'choose'}));
  await die(page, 1).click();
  await die(page, 2).click();
  await button(page, 'Keep 150 points').click();
  await expect(message(page)).toHaveText('Kept 150 points. Hot dice! All six dice are available again. Roll them or bank 450.');
  await expect(page.locator('.dice-tray .kept')).toHaveCount(0);
  await button(page, 'Roll 6 dice').click();
  await expect(page.locator('.dice-tray > *')).toHaveCount(6);
});

for (const [width, height] of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) test(`farkle: ${width}×${height} keeps dice, actions, message and result in view`, async ({page}) => {
  await page.setViewportSize({width, height});
  await load(page, turn({score: [9400, 6500], dice: [1, 2, 5, 5, 6], kept: 1, unbanked: 500, phase: 'choose', selected: [0, 1]}));
  // CI and some phones use wider letters than this machine.
  await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const bottom = (selector: string) => page.locator(selector).filter({visible: true}).last().evaluate(el => el.getBoundingClientRect().bottom + scrollY);
  const sound = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.arc-game').analyze()).violations).toEqual([]);
  };
  await sound();
  expect(await bottom('.arc-message')).toBeLessThanOrEqual(height);
  const label = () => points(page).first().evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  const normal = await label();
  expect(normal).toBeGreaterThanOrEqual(14);
  const enlarge = await page.addStyleTag({content: 'html{font-size:200%!important}'});
  await sound();
  expect(await label()).toBe(normal * 2);
  await enlarge.evaluate(el => (el as Element).remove());
  const place = await button(page, /^Roll/).boundingBox();
  await die(page, 2).click();
  await button(page, 'Keep 100 points').click();
  expect(await button(page, /^Roll/).boundingBox()).toEqual(place);
  await button(page, 'Bank 600').click();
  const detail = 'You banked 600 points to finish. You have 10000 points and the computer has 6500.';
  await expect(page.getByRole('dialog')).toHaveAccessibleDescription(detail);
  await page.getByRole('button', {name: 'View game'}).click();
  await expect(message(page)).toHaveText('You win! ' + detail);
  expect(await bottom('.round-next')).toBeLessThanOrEqual(height);
  await sound();
  await page.locator('.round-next').press('Enter');
  await expect(button(page, 'Roll 6 dice')).toBeFocused();
  await expect(message(page)).toHaveText('First to 10000 wins. Roll six dice to start.');
});
