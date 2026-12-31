import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {change, newMatch, rematchId, view} from '../server/src/pilot/matches.mjs';

const key = 'arcade:connectfour:board';
/** Rows from the top. X is the player, O the computer. */
const grid = (...rows: string[]) => [...Array(6 - rows.length).fill('.......'), ...rows]
  .map(row => [...row].map(cell => cell === 'X' ? 1 : cell === 'O' ? 2 : 0));
const column = (page: Page, n: number) => page.locator('.connect-column').nth(n - 1);
const message = (page: Page) => page.locator('.arc-message');
const discs = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!).flat().filter(Boolean).length, key);
async function open(page: Page, board: number[][], extra: Record<string, unknown> = {}) {
  await page.addInitScript(items => {
    for (const [name, value] of items) if (!localStorage.getItem(name)) localStorage.setItem(name, value);
  }, Object.entries({[key]: board, ...extra}).map(([name, value]) => [name, JSON.stringify(value)]));
  await page.goto('/games/connect-four/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}

test('connect four: one tab stop, left and right choose a column, and focus stays through a round', async ({page}) => {
  await open(page, grid('.......'));
  await expect(page.locator('.connect-grid button')).toHaveCount(7);
  await expect(page.locator('.connect-grid button[tabindex="0"]')).toHaveCount(1);
  await expect(column(page, 4)).toHaveAccessibleName('Column 4. Next disc lands in row 6');
  await column(page, 4).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(column(page, 3)).toBeFocused();
  // Pointing anywhere in a column marks its landing place only.
  await column(page, 5).locator('.connect-cell').nth(1).hover();
  await expect(column(page, 5).locator('.connect-cell').nth(5)).toHaveCSS('background-color', 'rgb(102, 86, 174)');
  await expect(column(page, 5).locator('.connect-cell').nth(1)).toHaveCSS('background-color', 'rgb(21, 22, 45)');
  // The landing place shows before the drop, without an extra step.
  await expect(column(page, 3).locator('.landing > span')).toHaveCSS('border-top-style', 'dashed');
  await page.keyboard.press('Enter');
  await expect(column(page, 3)).toBeFocused();
  await expect(column(page, 3)).toHaveAccessibleName(/Row 6: your disc/);
  await expect(message(page)).toHaveText(/^Computer played column [1-7]\. Your turn\.$/);
  await expect(page.locator('.connect-grid .connect-cell[data-last]')).toHaveCount(1);
  const names = await page.locator('.connect-column').evaluateAll(all => all.map(el => el.getAttribute('aria-label')));
  expect(names.filter(name => name!.includes('computer disc, last disc'))).toHaveLength(1);
  // The last disc is still marked after a refresh.
  await page.reload();
  await expect(page.locator('#account-trigger')).toBeEnabled();
  expect(await page.locator('.connect-column').evaluateAll(all => all.map(el => el.getAttribute('aria-label')))).toEqual(names);
});

test.describe(() => {
test.use({hasTouch: true});
test('connect four: a full column says so and costs no turn', async ({page}) => {
  await open(page, grid('X......', 'O......', 'X......', 'O......', 'X......', 'O......'));
  await expect(column(page, 1)).toHaveAccessibleName(/^Column 1\. Full\. /);
  await page.evaluate(() => {
    const said: string[] = (window as any).said = [];
    new MutationObserver(all => {if (all.some(change => change.addedNodes.length)) said.push(document.querySelector('.arc-message')!.textContent!);})
      .observe(document.querySelector('.arc-message')!, {childList: true, subtree: true});
  });
  // Every press is announced, not only the first.
  for (let press = 1; press <= 3; press++) {
    await column(page, 1).tap({force: true});
    await expect.poll(() => page.evaluate(() => (window as any).said)).toEqual(Array(press).fill('Column 1 is full. Choose another.'));
  }
  expect(await discs(page)).toBe(6);
  // One tap drops.
  await column(page, 2).tap();
  await expect(message(page)).toHaveText(/Your turn\.$/);
  await column(page, 1).focus();
  await page.keyboard.press('Space');
  await expect(message(page)).toHaveText('Column 1 is full. Choose another.');
  expect(await discs(page)).toBe(8);
});
});

test('connect four: every winning disc is marked, and replay returns to the board', async ({page}) => {
  await open(page, grid('OOO.OOO', 'XXX.XXX'));
  await column(page, 4).click();
  const result = page.getByRole('dialog');
  await expect(result).toContainText('You win!');
  await result.getByRole('button', {name: 'View game'}).click();
  await expect(page.locator('.connect-cell.won')).toHaveCount(7);
  await expect(column(page, 4)).toHaveAccessibleName('Column 4. Next disc lands in row 5. Row 6: your disc, last disc, winning four');
  await column(page, 5).click({force: true});
  expect(await discs(page)).toBe(13);
  // Pointing at the finished board changes nothing on it.
  const cell = (n: number, row: number) => column(page, n).locator('.connect-cell').nth(row - 1);
  for (const [n, row] of [[4, 6], [4, 1]]) {
    const before = await cell(n, row).evaluate(el => getComputedStyle(el).backgroundColor);
    await cell(n, row).hover({force: true});
    await expect(cell(n, row)).toHaveCSS('background-color', before);
  }
  await page.locator('.round-next').press('Enter');
  await expect(column(page, 4)).toBeFocused();
  expect(await discs(page)).toBe(0);
});

test('connect four: a save without a difficulty plays on Medium, and Hard keeps the page responsive', async ({page}) => {
  // Saved by the released game before levels existed.
  const saved = JSON.parse(readFileSync(new URL('./fixtures/connect-four-save.json', import.meta.url), 'utf8'));
  await open(page, saved[key], saved);
  const {wins, draws, losses} = saved['arcade:connectfour:record'];
  await expect(page.locator('.arc-score')).toHaveText(`Wins ${wins} · Draws ${draws} · Losses ${losses}`);
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe(JSON.stringify(saved[key]));
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options summary', {hasText: 'Difficulty: Medium'}).click();
  await page.locator('#game-options').getByRole('radio', {name: 'Hard'}).check();
  await page.keyboard.press('Escape');
  await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', {rate: 4});
  await page.evaluate(() => {
    const blocked: number[] = (window as any).blocked = [];
    new PerformanceObserver(list => blocked.push(...list.getEntries().map(entry => entry.duration))).observe({type: 'longtask'});
  });
  await page.locator('.connect-column:not([aria-disabled])').first().click();
  await expect(message(page)).toHaveText(/^Computer played/, {timeout: 15000});
  expect(Math.max(0, ...await page.evaluate(() => (window as any).blocked))).toBeLessThan(200);
});

test('connect four: both match seats get the landing place, full columns, the winning four and the rematch', async ({browser, baseURL}) => {
  let next: ReturnType<typeof newMatch> | undefined;
  const match = newMatch('connect-four', 'host', 'Host', 'invite');
  change(match, 'guest', {type: 'join', invite: 'invite', name: 'Guest'});
  // Column 1 is full and the host can win in column 4.
  match.board = grid('X......', 'O......', 'X......', 'O......', 'X.O.O..', 'OXX.X..').flat();
  match.turn = 2;
  const contexts = await Promise.all([0, 1].map(() => browser.newContext({baseURL, serviceWorkers: 'block', viewport: {width: 360, height: 640}})));
  try {
    const [host, guest] = await Promise.all(contexts.map(async (context, i) => {
      const identity = i ? 'guest' : 'host';
      await context.route('**/v1/pilot/matches**', async route => {
        const id = new URL(route.request().url()).pathname.split('/matches/')[1];
        const action = route.request().method() === 'POST' && route.request().postDataJSON();
        if (action?.type === 'rematch') {
          next ??= {...newMatch('connect-four', 'guest', 'Guest', ''), id: rematchId(match.id), seats: ['guest', 'host'], names: ['Guest', 'Host'], invite: null};
          return route.fulfill({json: view(next, identity)});
        }
        if (next && id === next.id) return route.fulfill({json: view(next, identity)});
        if (id && id !== match.id) return route.fulfill({status: 404, json: {error: 'Match unavailable.'}});
        if (action) {
          try {change(match, identity, action);}
          catch (error: any) {return route.fulfill({status: error.status ?? 500, json: {error: error.message}});}
        }
        return route.fulfill({json: id ? view(match, identity) : [view(match, identity)]});
      });
      const page = await context.newPage();
      await page.goto('/games/connect-four/#match=' + match.id);
      return page;
    }));
    const slot = (page: Page, n: number) => page.locator('.match-board .connect-column').nth(n - 1);
    const status = (page: Page) => page.locator('.match-pilot .arc-message');
    for (const [page, other, move] of [[guest, host, 7], [host, guest, 4]] as const) {
      await expect(slot(page, move)).toBeEnabled({timeout: 15000});
      await expect(slot(other, move)).toBeDisabled();
      const before = match.revision;
      await slot(page, 1).click({force: true});
      await expect(status(page)).toHaveText('Column 1 is full. Choose another.');
      expect(match.revision).toBe(before);
      await slot(page, move).focus();
      await page.keyboard.press('Enter');
      await expect.poll(() => match.revision).toBe(before + 1);
      await expect(slot(page, move)).toBeFocused();
    }
    for (const [page, text] of [[host, 'You won. Your opponent starts the rematch.'], [guest, 'You lost. You start the rematch.']] as const) {
      await page.getByRole('dialog').getByRole('button', {name: 'View game'}).click({timeout: 15000});
      await expect(status(page)).toHaveText(text);
      await expect(page.locator('.match-board .won')).toHaveCount(4);
      await expect(slot(page, 4)).toHaveAccessibleName('Column 4. Next disc lands in row 5. Row 6: first player disc, last disc, winning four');
      expect((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      expect(await page.locator('.round-next').evaluate(el => el.getBoundingClientRect().bottom + scrollY)).toBeLessThanOrEqual(640);
    }
    await guest.getByRole('button', {name: 'Rematch', exact: true}).press('Enter');
    for (const page of [guest, host]) {
      await expect(page).toHaveURL(new RegExp(rematchId(match.id)), {timeout: 15000});
      await expect(slot(page, 4)).toBeFocused();
    }
  } finally {await Promise.all(contexts.map(context => context.close()));}
});

for (const [width, height] of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) test(`connect four: ${width}×${height} shows the board, result and replay together`, async ({page}) => {
  await page.setViewportSize({width, height});
  await open(page, grid('OOO.OOO', 'XXX.XXX'));
  // CI and some phones use wider letters than this machine.
  await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const bottom = (selector: string) => page.locator(selector).filter({visible: true}).last().evaluate(el => el.getBoundingClientRect().bottom + scrollY);
  const sound = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.arc-game').analyze()).violations).toEqual([]);
  };
  const cell = await page.locator('.connect-cell').first().boundingBox();
  expect(cell!.width).toBeGreaterThanOrEqual(37);
  expect(Math.abs(cell!.width - cell!.height)).toBeLessThan(1);
  expect(await bottom('.arc-message')).toBeLessThanOrEqual(height);
  await sound();
  const enlarge = await page.addStyleTag({content: 'html{font-size:200%!important}'});
  await sound();
  await enlarge.evaluate(el => (el as Element).remove());
  await column(page, 4).click();
  await page.getByRole('button', {name: 'View game'}).click();
  expect(await bottom('.round-next')).toBeLessThanOrEqual(height);
  await sound();
});
