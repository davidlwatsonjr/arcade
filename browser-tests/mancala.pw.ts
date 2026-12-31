import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {start, type State} from '../src/games/mancala/engine';

const key = 'arcade:mancala:v1';
/** A game saved by the release before last-move marks. */
const saved: State = JSON.parse(readFileSync(new URL('./fixtures/mancala-save.json', import.meta.url), 'utf8'));
const pit = (page: Page, side: 'Your' | 'Computer', number: number) => page.getByRole('button', {name: new RegExp(`^${side} pit ${number},`)});
const message = (page: Page) => page.locator('.arc-message');
const state = (page: Page): Promise<State> => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key);
const position = (pits: number[], more: Partial<State> = {}): State => ({...start(), pits, ...more});
/** Your last seed ends the game and the computer keeps seven. */
const ending = position([0, 0, 0, 0, 0, 1, 24, 0, 0, 3, 0, 4, 0, 16]);

async function load(page: Page, items: Record<string, unknown> = {}) {
  await page.addInitScript(all => {
    for (const [name, value] of all) if (!localStorage.getItem(name)) localStorage.setItem(name, value);
  }, Object.entries(items).map(([name, value]) => [name, JSON.stringify(value)]));
  await page.goto('/games/mancala/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}
/** Records what the message says, as a screen reader hears it. */
const listen = (page: Page) => page.evaluate(() => {
  const said: string[] = (window as any).said = [], box = document.querySelector('.arc-message')!;
  new MutationObserver(() => {
    const text = [...box.childNodes].filter(node => !(node instanceof Element && node.ariaHidden === 'true')).map(node => node.textContent).join('');
    if (text) said.push(text);
  }).observe(box, {childList: true, subtree: true, characterData: true});
});

test('mancala: names every pit and store, with one tab stop and arrow keys', async ({page}) => {
  await load(page, {[key]: saved});
  await expect(message(page)).toHaveText('Your turn.');
  expect(await state(page)).toEqual(saved);
  await expect(page.locator('.ex-mancala button[tabindex="0"]')).toHaveCount(1);
  for (let number = 1; number <= 6; number++) {
    const seeds = (at: number) => `${saved.pits[at]} seed${saved.pits[at] === 1 ? '' : 's'}`;
    await expect(pit(page, 'Your', number)).toHaveAccessibleName(`Your pit ${number}, ${seeds(number - 1)}` + (saved.pits[number - 1] ? ', playable' : ''));
    await expect(pit(page, 'Computer', number)).toHaveAccessibleName(`Computer pit ${number}, ${seeds(13 - number)}`);
  }
  await expect(page.locator('.ex-stores')).toContainText(`Computer store ${saved.pits[13]}`);
  await expect(page.locator('.ex-stores')).toContainText(`Your store ${saved.pits[6]}`);
  await pit(page, 'Your', 1).focus();
  await page.keyboard.press('ArrowRight');
  await expect(pit(page, 'Your', 2)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(pit(page, 'Computer', 2)).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await state(page)).toEqual(saved);
});

test('mancala: sows one seed at a time, takes no second move, and announces the move once', async ({page}) => {
  await load(page);
  await listen(page);
  await pit(page, 'Your', 3).focus();
  await page.keyboard.press('Enter');
  // The next pit is empty-handed until its seed lands; the board must refuse everything meanwhile.
  await expect(page.locator('.ex-mancala button:not([aria-disabled])')).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await pit(page, 'Your', 1).click({force: true});
  const {pits} = await state(page);
  expect(pits).toEqual([4, 4, 0, 5, 5, 5, 1, 4, 4, 4, 4, 4, 4, 0]);
  await expect(message(page)).toHaveText('You sowed 4 seeds from pit 3 and ended in your store. Play again.');
  await expect(page.locator('[data-last]')).toContainText('Your store');
  await expect(pit(page, 'Your', 3)).toHaveAccessibleName('Your pit 3, 0 seeds, sown last');
  expect((await state(page)).pits).toEqual(pits);
  expect(await page.evaluate(() => (window as any).said)).toEqual(['You sowed 4 seeds from pit 3 and ended in your store. Play again.']);
  await page.reload();
  await expect(message(page)).toHaveText('You sowed 4 seeds from pit 3 and ended in your store. Play again.');
  await expect(page.locator('[data-last]')).toHaveCount(1);
});

test('mancala: reduced motion shows the final board at once, with the same capture text', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'});
  await load(page, {[key]: position([1, 0, 0, 0, 0, 3, 10, 1, 1, 1, 1, 6, 1, 23])});
  const drawn = await pit(page, 'Your', 1).evaluate(el => {
    (el as HTMLElement).click();
    return new Promise(done => queueMicrotask(() => done([...document.querySelectorAll('.ex-mancala button')].map(pit => Number(pit.textContent)))));
  });
  expect(drawn).toEqual([1, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 3]);
  await expect(message(page)).toHaveText('You sowed 1 seed from pit 1 and captured 6 seeds. Computer’s turn.');
  await expect(page.locator('[data-emptied]')).toHaveCount(2);
  await expect(pit(page, 'Computer', 2)).toHaveAccessibleName('Computer pit 2, 0 seeds, captured');
  await expect(message(page)).toHaveText(/^Computer sowed/);
});

test('mancala: New game asks nothing once the game is won, even while the last seed falls', async ({page}) => {
  // Seven seeds take a second to fall, and leave your side empty.
  await load(page, {[key]: position([0, 0, 0, 0, 0, 7, 24, 0, 0, 0, 0, 0, 0, 17])});
  await pit(page, 'Your', 6).click();
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: 'New game'}).click();
  await page.waitForTimeout(300);
  await expect(page.getByText('Current progress will be lost')).toHaveCount(0);
});

test('mancala: high-contrast mode keeps the marks', async ({page}) => {
  await page.emulateMedia({forcedColors: 'active', reducedMotion: 'reduce'});
  await load(page);
  await pit(page, 'Your', 3).click();
  const looks = await page.evaluate(() => {
    const color = (selector: string, name: 'borderTopColor' | 'backgroundColor', pseudo?: string) => getComputedStyle(document.querySelector(selector)!, pseudo)[name];
    return {dot: color('.ex-mancala button:not([aria-disabled])', 'backgroundColor', '::after'), pit: color('.ex-mancala button:not([aria-disabled])', 'backgroundColor'),
      last: color('.ex-stores [data-last]', 'borderTopColor'), store: color('.ex-stores .bot', 'borderTopColor')};
  });
  expect(looks.dot).not.toBe(looks.pit);
  expect(looks.last).not.toBe(looks.store);
});

for (const [width, height] of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) test(`mancala: ${width}×${height} shows the board, result and replay together`, async ({page}) => {
  await page.setViewportSize({width, height});
  await load(page, {[key]: ending});
  // CI and some phones use wider letters than this machine.
  await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const bottom = (selector: string) => page.locator(selector).filter({visible: true}).last().evaluate(el => el.getBoundingClientRect().bottom + scrollY);
  const sound = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.arc-game').analyze()).violations).toEqual([]);
  };
  const box = await pit(page, 'Your', 1).boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(40);
  expect(box!.height).toBeGreaterThanOrEqual(60);
  await sound();
  expect(await bottom('.arc-message')).toBeLessThanOrEqual(height);
  const enlarge = await page.addStyleTag({content: 'html{font-size:200%!important}'});
  await sound();
  await enlarge.evaluate(el => (el as Element).remove());
  await pit(page, 'Your', 6).click();
  const detail = 'You sowed 1 seed from pit 6 and ended in your store. You have 25 seeds and the computer has 23. Your pits were empty, so the computer kept its last 7 seeds.';
  await expect(page.getByRole('dialog')).toContainText('You win!');
  await expect(page.getByRole('dialog')).toHaveAccessibleDescription(detail);
  await page.getByRole('button', {name: 'View game'}).click();
  await expect(message(page)).toHaveText('You win! ' + detail);
  expect(await bottom('.round-next')).toBeLessThanOrEqual(height);
  await sound();
  await page.locator('.round-next').press('Enter');
  await expect(pit(page, 'Your', 1)).toBeFocused();
  await expect(page.locator('.arc-score')).toHaveText('Wins 1 · Losses 0');
});
