import {readFileSync} from 'node:fs';
import {test, expect, type Browser, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {change, newMatch, rematchId, view} from '../server/src/pilot/matches.mjs';

const key = 'arcade:reversi:v1';
const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
/** A game saved by the release before levels and last-move marks. */
const saved = read('./fixtures/reversi-save.json');
const passes: string[] = read('../server/test/reversi-cases.json').find((item: any) => item.name.startsWith('the opponent passes once')).board;
/** A match hides the solo board but keeps it in the page. */
const shown = (page: Page) => page.locator('.ex-reversi').filter({visible: true});
const cell = (page: Page, row: number, column: number) => shown(page).locator('button').nth((row - 1) * 8 + column - 1);
const open = (page: Page) => shown(page).locator('button:not([aria-disabled])');
const message = (page: Page) => page.locator('.arc-message');
const state = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key);
async function load(page: Page, items: Record<string, unknown> = {}) {
  await page.addInitScript(all => {
    for (const [name, value] of all) if (!localStorage.getItem(name)) localStorage.setItem(name, value);
  }, Object.entries(items).map(([name, value]) => [name, JSON.stringify(value)]));
  await page.goto('/games/reversi/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}

test('reversi: one tab stop, arrow keys, and named moves and flips that survive a refresh', async ({page}) => {
  await load(page);
  await expect(page.locator('.ex-reversi button[tabindex="0"]')).toHaveCount(1);
  await expect(open(page)).toHaveCount(4);
  await expect(cell(page, 3, 4)).toHaveAccessibleName('Row 3, column 4, legal move, flips 1');
  // Enter on a cell that is not legal does nothing.
  await cell(page, 3, 4).focus();
  await page.keyboard.press('ArrowUp');
  await expect(cell(page, 2, 4)).toBeFocused();
  await page.keyboard.press('Enter');
  expect((await state(page)).move).toBeUndefined();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(cell(page, 3, 4)).toHaveAccessibleName(/^Row 3, column 4, (your|computer) disc/);
  await expect(message(page)).toHaveText(/^Computer played row \d, column \d\. Your move\.$/);
  await expect(cell(page, 3, 4)).toBeFocused();
  const {at: last, flipped} = (await state(page)).move;
  const marks = async () => {
    await expect(page.locator('.ex-reversi [data-last]')).toHaveCount(1);
    await expect(page.locator('.ex-reversi [data-flipped]')).toHaveCount(flipped.length);
    await expect(page.locator('.ex-reversi button').nth(last)).toHaveAccessibleName(/computer disc, last move$/);
    await expect(page.locator('.ex-reversi button').nth(flipped[0])).toHaveAccessibleName(/computer disc, just flipped$/);
  };
  await marks();
  await page.reload();
  await marks();
});

test('reversi: an older save opens unchanged on Medium, and Hard keeps the page responsive', async ({page}) => {
  await load(page, {[key]: saved});
  await expect(message(page)).toHaveText('Your move.');
  await expect(page.locator('.arc-score')).toHaveText(`Wins ${saved.record[0]} · Losses ${saved.record[1]}`);
  expect(await state(page)).toEqual(saved);
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options summary', {hasText: 'Difficulty: Medium'}).click();
  await page.locator('#game-options').getByRole('radio', {name: 'Hard'}).check();
  await page.keyboard.press('Escape');
  await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', {rate: 4});
  await page.evaluate(() => {
    const blocked: number[] = (window as any).blocked = [];
    new PerformanceObserver(list => blocked.push(...list.getEntries().map(entry => entry.duration))).observe({type: 'longtask'});
  });
  await open(page).first().click();
  await expect(message(page)).toHaveText(/Computer played/, {timeout: 15000});
  expect(Math.max(0, ...await page.evaluate(() => (window as any).blocked))).toBeLessThan(200);
});

test('reversi: the counts match the board after every move of a full game', async ({page}) => {
  test.setTimeout(120_000);
  await load(page, {'arcade:reversi:level': 'easy'});
  // Both players' moves, as the page draws them.
  await page.evaluate(() => {
    const drawn: string[] = (window as any).drawn = [];
    new MutationObserver(() => drawn.push(JSON.stringify([
      [...document.querySelectorAll('.reversi-counts strong')].map(el => Number(el.textContent)),
      ['human', 'bot'].map(side => document.querySelectorAll('.ex-reversi .' + side).length),
    ]))).observe(document.querySelector('.arc-game')!, {childList: true, subtree: true, characterData: true});
  });
  for (let turn = 0; ; turn++) {
    await expect(message(page)).not.toHaveText(/thinking/);
    const now = await page.evaluate(() => ({
      counts: [...document.querySelectorAll('.reversi-counts strong')].map(el => Number(el.textContent)),
      discs: ['human', 'bot'].map(side => document.querySelectorAll('.ex-reversi .' + side).length),
    }));
    expect(now.counts).toEqual(now.discs);
    // The page draws a move just before it saves it.
    await expect.poll(async () => {const {board} = await state(page); return [1, -1].map(side => board.filter((disc: number) => disc === side).length);}).toEqual(now.discs);
    const {winner, board} = await state(page);
    if (winner !== null) {
      const high = Math.max(...now.counts), low = Math.min(...now.counts);
      await expect(message(page)).toHaveText(new RegExp(`${high} to ${low}\\.$`));
      break;
    }
    expect(turn).toBeLessThan(60);
    await open(page).first().click();
    await expect.poll(async () => (await state(page)).board).not.toEqual(board);
  }
  const drawn: number[][][] = (await page.evaluate(() => (window as any).drawn)).map((item: string) => JSON.parse(item));
  for (const [counts, discs] of drawn) expect(counts).toEqual(discs);
  // Every disc after the first four was drawn on its own turn.
  expect(new Set(drawn.map(([counts]) => counts[0] + counts[1])).size).toBe((await state(page)).board.filter(Boolean).length - 4);
  await page.getByRole('button', {name: 'View game'}).click();
  await page.locator('.round-next').press('Enter');
  await expect(cell(page, 3, 4)).toBeFocused();
  await expect(open(page)).toHaveCount(4);
});

test('reversi: a pass is explained once and stays until the next move', async ({page}) => {
  const board = [...passes.join('')].map(mark => mark === 'X' ? 1 : mark === 'O' ? -1 : 0);
  await load(page, {[key]: {board, turn: 1, winner: null, record: [0, 0], message: 'Your move.'}});
  await page.evaluate(() => {
    const said: string[] = (window as any).said = [];
    new MutationObserver(() => said.push(document.querySelector('.arc-message')!.textContent!))
      .observe(document.querySelector('.arc-message')!, {childList: true, subtree: true, characterData: true});
  });
  const text = 'You played row 1, column 3. Computer has no legal move and passes. Your move.';
  await cell(page, 1, 3).click();
  await expect(message(page)).toHaveText(text);
  await cell(page, 5, 5).click({force: true});
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => (window as any).said)).toEqual([text]);
  await cell(page, 1, 6).click();
  await expect(page.getByRole('dialog')).toContainText('You win!');
});

/** Opens one match for both seats, with the server's own rules behind the API. */
async function seats(browser: Browser, baseURL: string | undefined, prepare: (match: any) => void) {
  let next: ReturnType<typeof newMatch> | undefined;
  const match = newMatch('reversi', 'host', 'Host', 'invite');
  change(match, 'guest', {type: 'join', invite: 'invite', name: 'Guest'});
  prepare(match);
  const contexts = await Promise.all([0, 1].map(() => browser.newContext({baseURL, serviceWorkers: 'block', viewport: {width: 360, height: 640}})));
  const pages = await Promise.all(contexts.map(async (context, i) => {
    const identity = i ? 'guest' : 'host';
    await context.route('**/v1/pilot/matches**', async route => {
      const id = new URL(route.request().url()).pathname.split('/matches/')[1];
      const action = route.request().method() === 'POST' && route.request().postDataJSON();
      if (action?.type === 'rematch') {
        next ??= {...newMatch('reversi', 'guest', 'Guest', ''), id: rematchId(match.id), seats: ['guest', 'host'], names: ['Guest', 'Host'], invite: null};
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
    await page.goto('/games/reversi/#match=' + match.id);
    return page;
  }));
  return {match, pages, close: () => Promise.all(contexts.map(context => context.close()))};
}
const slow = {timeout: 15000};

test('reversi: both match seats see legal moves, the last move, flips and counts', async ({browser, baseURL}) => {
  const {pages: [host, guest], close} = await seats(browser, baseURL, () => {});
  try {
    for (const [mover, other, at, flipped, counts] of [
      [host, guest, [3, 4], [4, 4], [4, 1]],
      [guest, host, [3, 3], [4, 4], [3, 3]],
    ] as const) {
      await expect(open(mover)).not.toHaveCount(0, slow);
      await expect(open(other)).toHaveCount(0);
      await cell(mover, at[0], at[1]).focus();
      await mover.keyboard.press('Enter');
      for (const [page, owner] of [[mover, 'your'], [other, 'opponent']] as const) {
        await expect(cell(page, at[0], at[1])).toHaveAccessibleName(`Row ${at[0]}, column ${at[1]}, ${owner} disc, last move`, slow);
        await expect(cell(page, flipped[0], flipped[1])).toHaveAccessibleName(new RegExp(`${owner} disc, just flipped$`));
        await expect(page.locator('.match-pilot .reversi-counts strong')).toHaveText(counts.map(String));
      }
      await expect(cell(mover, at[0], at[1])).toBeFocused();
    }
    await expect(host.locator('.match-pilot .reversi-player')).toHaveText(['You', 'Guest']);
    await expect(guest.locator('.match-pilot .reversi-player')).toHaveText(['Host', 'You']);
  } finally {await close();}
});

test('reversi: a pass, the result and the rematch are clear from both match seats', async ({browser, baseURL}) => {
  const {match, pages: [host, guest], close} = await seats(browser, baseURL, match => {
    match.board = [...passes.join('')].map(mark => mark === 'X' ? 1 : mark === 'O' ? 2 : 0);
  });
  const status = (page: Page) => page.locator('.match-pilot .arc-message');
  try {
    await cell(host, 1, 3).click();
    await expect(status(host)).toHaveText('Row 1, column 3: your opponent has no legal move and passes. Your turn', slow);
    await expect(status(guest)).toHaveText('Row 1, column 3: you have no legal move and pass. Waiting for opponent', slow);
    await cell(host, 1, 6).click();
    for (const [page, text] of [[host, 'You won. Your opponent starts the rematch.'], [guest, 'You lost. You start the rematch.']] as const) {
      await page.getByRole('dialog').getByRole('button', {name: 'View game'}).click(slow);
      await expect(status(page)).toHaveText(text);
      expect((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      expect(await page.locator('.round-next').evaluate(el => el.getBoundingClientRect().bottom + scrollY)).toBeLessThanOrEqual(640);
    }
    await guest.getByRole('button', {name: 'Rematch', exact: true}).press('Enter');
    for (const page of [guest, host]) {
      await expect(page).toHaveURL(new RegExp(rematchId(match.id)), slow);
      await expect(cell(page, 3, 4)).toBeFocused();
    }
  } finally {await close();}
});

for (const [width, height] of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) test(`reversi: ${width}×${height} shows the board, result and replay together`, async ({page}) => {
  await page.setViewportSize({width, height});
  const board = [...passes.join('')].map(mark => mark === 'X' ? 1 : mark === 'O' ? -1 : 0);
  board[2] = 1;
  await load(page, {[key]: {board, turn: 1, winner: null, record: [0, 0], message: 'Your move.'}});
  // CI and some phones use wider letters than this machine.
  await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const bottom = (selector: string) => page.locator(selector).filter({visible: true}).last().evaluate(el => el.getBoundingClientRect().bottom + scrollY);
  const sound = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.arc-game').analyze()).violations).toEqual([]);
  };
  const box = await page.locator('.ex-reversi button').first().boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(34);
  expect(Math.abs(box!.width - box!.height)).toBeLessThan(1);
  await sound();
  const enlarge = await page.addStyleTag({content: 'html{font-size:200%!important}'});
  await sound();
  await enlarge.evaluate(el => (el as Element).remove());
  await cell(page, 1, 6).click();
  await page.getByRole('button', {name: 'View game'}).click();
  expect(await bottom('.round-next')).toBeLessThanOrEqual(height);
  await sound();
});
