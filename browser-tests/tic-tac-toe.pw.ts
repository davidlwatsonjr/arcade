import {test, expect, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {change, newMatch, rematchId, view} from '../server/src/pilot/matches.mjs';

const key = 'arcade.tictactoe.board.v1';
const board = (text: string) => [...text].map(c => c === '.' ? null : c);
const cell = (page: Page, row: number, column: number) => page.locator('.board .cell').nth((row - 1) * 3 + column - 1);
const saved = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key);
async function open(page: Page, cells: string, extra: Record<string, unknown> = {}) {
  await page.addInitScript(items => {
    for (const [name, value] of items) if (!localStorage.getItem(name)) localStorage.setItem(name, value);
  }, Object.entries({[key]: board(cells), ...extra}).map(([name, value]) => [name, JSON.stringify(value)]));
  await page.goto('/games/tic-tac-toe/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}

test('tic-tac-toe: the winning line is struck through and named', async ({page}) => {
  await open(page, 'XX.OO....');
  await expect(page.locator('.ttt-strike')).toHaveCount(0);
  await cell(page, 1, 3).click();
  await page.getByRole('button', {name: 'View game'}).click();
  await expect(page.locator('.ttt-strike line')).toHaveCount(1);
  await expect(page.locator('.cell.won')).toHaveCount(3);
  await expect(cell(page, 1, 1)).toHaveAccessibleName('Row 1, column 1: X, winning line');
  await expect(cell(page, 1, 3)).toHaveAccessibleName('Row 1, column 3: X, last move, winning line');
  await expect(cell(page, 2, 1)).toHaveAccessibleName('Row 2, column 1: O');
  await expect(page.locator('.status')).toHaveText('You win! 🎉 You start the next round.');
  // Nothing more can be played.
  await cell(page, 3, 3).click({force: true});
  expect(await saved(page)).toEqual(board('XXXOO....'));
});

test('tic-tac-toe: one tab stop, arrow keys, and focus stays through a round', async ({page}) => {
  await open(page, '.........');
  await expect(page.locator('.board .cell[tabindex="0"]')).toHaveCount(1);
  await cell(page, 1, 1).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await expect(cell(page, 2, 2)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(cell(page, 2, 2)).toHaveText('X');
  await expect(cell(page, 2, 2)).toBeFocused();
  // An occupied cell and a move out of turn change nothing.
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  expect((await saved(page)).filter((mark: string) => mark === 'X')).toHaveLength(1);
  await expect(page.locator('.board .computer')).toHaveCount(1);
  await expect(cell(page, 1, 2)).toBeFocused();
});

test('tic-tac-toe: replay puts the keyboard back on the board', async ({page}) => {
  await open(page, 'XOXXOOOXX');
  await expect(page.locator('.status')).toHaveText("It's a draw! You start the next round.");
  await page.getByRole('dialog').getByRole('button', {name: 'Play again'}).press('Enter');
  await expect(cell(page, 1, 1)).toBeFocused();
  await expect(page.locator('.board .human')).toHaveCount(0);
});

test('tic-tac-toe: a result behind an open dialog is announced when it closes', async ({page}) => {
  await open(page, 'XX.OO....');
  await cell(page, 1, 3).click();
  await page.evaluate(() => {
    const dialog = document.createElement('dialog');
    dialog.id = 'cover';
    document.body.append(dialog);
    dialog.showModal();
  });
  await expect(page.locator('.round-next')).toHaveCount(1);
  const announced = page.locator('.game-panel .sr-only[role="status"]');
  await expect(announced).toHaveText('');
  await page.evaluate(() => (document.getElementById('cover') as HTMLDialogElement).close());
  await expect(announced).toHaveText('You win! You start the next round.');
});

test('tic-tac-toe: a round, difficulty and score from the previous version survive a refresh', async ({page}) => {
  const old = 'X...O...X';
  await open(page, old + '', {'arcade.tictactoe.difficulty.v1': 'hard', 'arcade.tictactoe.scores.v1': {wins: 4, losses: 2, draws: 7}});
  for (let visit = 0; visit < 2; visit++) {
    await expect(page.locator('.eyebrow')).toHaveText('SINGLE PLAYER · HARD');
    await expect(page.locator('.scoreboard strong')).toHaveText(['4', '7', '2']);
    await expect(page.locator('.board .human')).toHaveCount(2);
    await page.reload();
  }
});

test('tic-tac-toe: both match seats see the line, the refusals and who starts the rematch', async ({browser, baseURL}) => {
  let next: ReturnType<typeof newMatch> | undefined;
  const match = newMatch('tic-tac-toe', 'host', 'Host', 'invite');
  change(match, 'guest', {type: 'join', invite: 'invite', name: 'Guest'});
  const contexts = await Promise.all([0, 1].map(() => browser.newContext({baseURL, serviceWorkers: 'block', viewport: {width: 360, height: 640}})));
  try {
    const [host, guest] = await Promise.all(contexts.map(async (context, i) => {
      const identity = i ? 'guest' : 'host';
      await context.route('**/v1/pilot/matches**', async route => {
        const id = new URL(route.request().url()).pathname.split('/matches/')[1];
        const [matchId, action] = [id?.split('/')[0], route.request().method() === 'POST' && route.request().postDataJSON()];
        if (action?.type === 'rematch') {
          next ??= {...newMatch('tic-tac-toe', 'guest', 'Guest', ''), id: rematchId(match.id), seats: ['guest', 'host'], names: ['Guest', 'Host'], invite: null};
          return route.fulfill({json: view(next, identity)});
        }
        if (next && matchId === next.id) return route.fulfill({json: view(next, identity)});
        if (id && id !== match.id) return route.fulfill({status: 404, json: {error: 'Match unavailable.'}});
        if (action) {
          try {change(match, identity, action);}
          catch (error: any) {return route.fulfill({status: error.status ?? 500, json: {error: error.message}});}
        }
        return route.fulfill({json: id ? view(match, identity) : [view(match, identity)]});
      });
      const page = await context.newPage();
      await page.goto('/games/tic-tac-toe/#match=' + match.id);
      return page;
    }));
    const square = (page: Page, n: number) => page.locator('.match-board .cell').nth(n);
    await expect(square(guest, 0)).toBeDisabled();
    await square(guest, 0).click({force: true});
    expect(match.board).toEqual(Array(9).fill(0));
    for (const [page, n] of [[host, 0], [guest, 3], [host, 1], [guest, 4], [host, 2]] as const) {
      await expect(square(page, 8)).toBeEnabled({timeout: 15000});
      await square(page, n).focus();
      await page.keyboard.press('Enter');
      await expect(square(page, n)).not.toHaveText('');
      await expect(square(page, n)).toBeFocused();
    }
    for (const [page, text] of [[host, 'You won. Your opponent starts the rematch.'], [guest, 'You lost. You start the rematch.']] as const) {
      const result = page.getByRole('dialog');
      await expect(result).toContainText(text.split('. ')[1], {timeout: 15000});
      await result.getByRole('button', {name: 'View game'}).click();
      await expect(page.locator('.match-pilot .arc-message')).toHaveText(text);
      // The result dialog has already announced it.
      await expect(page.locator('.match-pilot .arc-message')).toHaveAttribute('aria-live', 'off');
      await expect(page.locator('.match-board')).toHaveCount(1);
      await expect(page.locator('.match-board .won')).toHaveCount(3);
      await expect(square(page, 0)).toHaveAccessibleName('Row 1, column 1: X, winning line');
      expect((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    }
    // The rules refuse a cell that is taken and a move after the end.
    expect(() => change(structuredClone(match), 'guest', {type: 'move', target: 8, revision: match.revision, actionId: '0'.repeat(36)})).toThrow('This match has ended.');
    // Whoever opens the rematch, both players keep the keyboard on the board.
    await expect(host.getByRole('button', {name: 'Rematch', exact: true})).toBeFocused();
    await guest.getByRole('button', {name: 'Rematch', exact: true}).press('Enter');
    for (const page of [guest, host]) {
      await expect(page).toHaveURL(new RegExp(rematchId(match.id)), {timeout: 15000});
      await expect(page.locator('.match-board .won')).toHaveCount(0);
      await expect(square(page, 0)).toBeFocused();
    }
    await expect(square(guest, 0)).toBeEnabled();
    await expect(square(host, 0)).toBeDisabled();
  } finally {await Promise.all(contexts.map(context => context.close()));}
});

for (const [width, height] of [[320, 640], [360, 640], [768, 1024], [1024, 768], [1366, 768]]) test(`tic-tac-toe: ${width}×${height} shows the board, result and replay together`, async ({page}) => {
  await page.setViewportSize({width, height});
  await open(page, 'XX.OO....');
  // CI and some phones use wider letters than this machine.
  await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const bottom = (selector: string) => page.locator(selector).filter({visible: true}).last().evaluate(el => el.getBoundingClientRect().bottom + scrollY);
  const sound = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.game-panel').analyze()).violations).toEqual([]);
  };
  expect((await cell(page, 1, 1).boundingBox())!.width).toBeGreaterThanOrEqual(60);
  expect(await bottom('.status')).toBeLessThanOrEqual(height);
  await sound();
  await cell(page, 1, 3).click();
  await page.getByRole('button', {name: 'View game'}).click();
  expect(await bottom('.round-next')).toBeLessThanOrEqual(height);
  await sound();
});
