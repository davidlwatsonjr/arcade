import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {fresh, names, symbols, type Size, type State} from '../src/games/memory/engine';

const key = 'arcade:memory:v1';
/** Left on a mismatch by the release before this polish, with a finished board on record. */
const saved: State = JSON.parse(readFileSync(new URL('./fixtures/memory-save.json', import.meta.url), 'utf8'));
/** Tiles 1 and 2 match, then 3 and 4, and so on. */
const board = (size: Size, more: Partial<State> = {}): State => ({...fresh(size), cards: Array.from({length: size}, (_, i) => Math.floor(i / 2)), ...more});
const tile = (page: Page, number: number) => page.locator('.memory-tile').nth(number - 1);
const status = (page: Page) => page.locator('.memory-status');
const state = (page: Page): Promise<State> => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key);

async function load(page: Page, save: State) {
  await page.addInitScript(([k, value]) => {if (!localStorage.getItem(k)) localStorage.setItem(k, value);}, [key, JSON.stringify(save)] as const);
  await page.goto('/games/memory/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}

test('memory: an older save left on a mismatch hides it and keeps the best result', async ({page}) => {
  await load(page, saved);
  await expect(page.locator('[data-face=matched]')).toHaveCount(2);
  await expect(page.locator('[data-face=back]')).toHaveCount(10);
  expect(await state(page)).toEqual({...saved, open: [], seconds: expect.any(Number)});
  await expect(page.locator('.memory-best')).toContainText('6 attempts · 0:01 · 1 win');
  await tile(page, saved.open[0] + 1).click();
  await expect(tile(page, saved.open[0] + 1)).toHaveAttribute('data-face', 'open');
});

test('memory: a lone tile stays revealed after a refresh', async ({page}) => {
  await load(page, board(12));
  await tile(page, 5).click();
  await page.reload();
  await expect(status(page)).toHaveText('Tile 5 is Star. Find its match.');
  await tile(page, 6).click();
  await expect(status(page)).toHaveText('Star pair found. Choose another tile.');
});

test('memory: plays by keyboard, and nothing turns while a mismatch is shown', async ({page}) => {
  await load(page, board(12));
  await expect(page.locator('.memory-board button[tabindex="0"]')).toHaveCount(1);
  await tile(page, 1).focus();
  await page.keyboard.press('Enter');
  await expect(tile(page, 1)).toHaveAccessibleName('Tile 1, Sun');
  await expect(tile(page, 1)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(tile(page, 5)).toBeFocused();
  // Everything here happens before the tiles turn back.
  const during = await page.evaluate(() => {
    const tiles = [...document.querySelectorAll<HTMLElement>('.memory-tile')];
    tiles[4].click();
    return new Promise<{names: string[]; marks: number; ready: number; open: number}>(done => requestAnimationFrame(() => {
      tiles[8].click();
      requestAnimationFrame(() => done({names: [tiles[0].ariaLabel!, tiles[4].ariaLabel!, tiles[8].ariaLabel!], marks: document.querySelectorAll('[data-face=missed] .memory-tick').length,
        ready: document.querySelectorAll('.memory-tile:not([aria-disabled])').length, open: document.querySelectorAll('[data-face=missed]').length}));
    }));
  });
  expect(during).toEqual({names: ['Tile 1, Sun, not a match', 'Tile 5, Star, not a match', 'Tile 9, face down'], marks: 2, ready: 0, open: 2});
  await expect(tile(page, 5)).toHaveAccessibleName('Tile 5, face down');
  await expect(status(page)).toHaveText('Sun and Star do not match.');
  await expect(tile(page, 5)).toBeFocused();
  expect((await state(page)).moves).toBe(1);
});

for (const size of [12, 24, 36] as const) test(`memory: hidden tiles never reveal their symbol (${size} tiles)`, async ({page}) => {
  await load(page, board(size));
  await tile(page, 1).click();
  await tile(page, 2).click();
  await tile(page, 4).click();
  await expect(tile(page, 4)).toHaveAccessibleName('Tile 4, Moon');
  const hidden = await page.locator('.memory-tile[data-face=back]').evaluateAll(all => all.map(el => el.outerHTML.replace(/Tile \d+/, '')));
  expect(hidden).toHaveLength(size - 3);
  // Every hidden tile looks the same, apart from its number.
  expect(new Set(hidden.map(html => html.replace(/tabindex="-?\d"/, '')))).toHaveProperty('size', 1);
  for (const word of [...names, ...symbols]) expect(hidden[0]).not.toContain(word);
});

for (const [width, height] of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) for (const size of [12, 24, 36] as const) test(`memory: ${width}×${height} keeps ${size} tiles, status and result in view`, async ({page}) => {
  await page.setViewportSize({width, height});
  await load(page, board(size, {matched: Array.from({length: size - 2}, (_, i) => i), moves: size, seconds: 80}));
  // CI and some phones use wider letters than this machine.
  await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const bottom = (selector: string) => page.locator(selector).filter({visible: true}).last().evaluate(el => el.getBoundingClientRect().bottom + scrollY);
  const sound = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.arc-game').analyze()).violations).toEqual([]);
  };
  const box = await tile(page, 1).boundingBox();
  expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(40);
  await sound();
  // In portrait, 24 tiles keep their size, so the last row can need a short scroll.
  if (size !== 24 || width > height) expect(await bottom('.memory-status')).toBeLessThanOrEqual(height);
  const enlarge = await page.addStyleTag({content: 'html{font-size:200%!important}'});
  await sound();
  await enlarge.evaluate(el => (el as Element).remove());
  await tile(page, size - 1).click();
  await tile(page, size).click();
  const attempts = `${size + 1} attempts`;
  await expect(page.getByRole('dialog', {name: 'You matched them all!'})).toHaveAccessibleDescription(new RegExp(`^${attempts} · 1:2\\d$`));
  await page.getByRole('button', {name: 'View game'}).click();
  await expect(page.locator('.memory-best')).toContainText('1 win');
  expect(await bottom('.round-next')).toBeLessThanOrEqual(height);
  await sound();
  await page.locator('.round-next').press('Enter');
  await expect(tile(page, 1)).toBeFocused();
  await expect(page.locator('[data-face=back]')).toHaveCount(size);
});
