import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, twoPlayers} from './fixtures/two-players';
import {legalMoves, outcome, overall, type Mark, type State} from '../server/src/ultimate-tic-tac-toe/engine.mjs';
import {rematchId} from '../server/src/pilot/matches.mjs';

const game = 'ultimate-tic-tac-toe', slow = {timeout: 15000};
const cell = (page: Page, board: number, at: number) => page.locator('.match-pilot .utt-cell').nth(board * 9 + at);
const board = (page: Page, at: number) => page.locator('.match-pilot .utt-mini').nth(at);
const status = (page: Page) => page.locator('.match-pilot .arc-message');
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}
const none = '.........', wonX = 'XXX.O.O..', wonO = 'OOO.X.X..', drawn = 'XOXXOOOXX';
/** The nine boards from top left. X, the host, is on turn. */
const at = (boards: string[], target: number | null) => ({position: (state: State): State => {
  const cells = boards.flatMap(text => [...text].map(mark => mark === '.' ? null : mark as Mark));
  const results = boards.map((_, b) => outcome(cells.slice(b * 9, b * 9 + 9)));
  return {...state, cells, boards: results, winner: overall(results), target, moves: cells.filter(Boolean).length};
}});
/** X wins in the bottom-right board. */
const nearly = at([wonX, '..O.X....', drawn, '.O..X...O', wonX, '...O..X..', wonO, none, 'XX.O..O..'], 8);

test('ultimate match: both players see whose turn it is, the allowed board and the last move, also after a refresh', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, game, async ({host, guest}) => {
    await expect(status(host)).toHaveText('You start. Play in any board.');
    await expect(status(guest)).toHaveText('Waiting for opponent. Opponent starts.');
    await expect(host.locator('.match-pilot .utt-mini[data-legal]')).toHaveCount(9);
    await expect(guest.locator('.match-pilot .utt-mini[data-legal]')).toHaveCount(0);
    // By keyboard: the focus stays on the cell after the move.
    await cell(host, 4, 2).focus();
    await expect(cell(host, 4, 2)).toHaveAccessibleName('Center board, row 1, column 3, empty, legal move, sends the opponent to the top-right board');
    await host.keyboard.press('Enter');
    await expect(status(guest)).toHaveText('Opponent played row 1, column 3 of the center board. Play in the top-right board.', slow);
    await expect(status(host)).toHaveText('Waiting for opponent. Opponent plays in the top-right board.');
    await expect(cell(host, 4, 2)).toBeFocused();
    const same = async () => {
      await expect(host.locator('.match-pilot .utt-you')).toHaveText('You are X');
      await expect(guest.locator('.match-pilot .utt-you')).toHaveText('You are O');
      for (const page of [host, guest]) await expect(cell(page, 4, 2)).toHaveAccessibleName('Center board, row 1, column 3, X, last move');
      await expect(guest.locator('.match-pilot .utt-mini[data-legal]')).toHaveCount(1);
      await expect(board(guest, 2)).toHaveAttribute('data-legal', 'true');
      await expect(status(host)).toHaveText(/Opponent plays in the top-right board\.$/);
      await expect(status(guest)).toHaveText(/Play in the top-right board\.$/);
    };
    await same();
    await Promise.all([host.reload(), guest.reload()]);
    await same();
    await cell(guest, 2, 4).click();
    await expect(status(host)).toHaveText('Opponent played row 2, column 2 of the top-right board. Play in the center board.', slow);
  });
});

test('ultimate match: a move outside the allowed board says where to play and sends nothing', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, game, async ({host, guest, hostContext, stored}) => {
    await expect(status(host)).toHaveText(/Play in the bottom-right board\.$/);
    const heard = await announcements(host), before = stored();
    const refused = [[1, 0, 'Play in the bottom-right board.'], [1, 0, 'Play in the bottom-right board.'],
      [0, 3, 'That board is finished. Play in the bottom-right board.'], [8, 0, 'That cell is taken. Play in the bottom-right board.']] as const;
    for (const [b, i, text] of refused) {
      await cell(host, b, i).click({force: true});
      await expect(status(host)).toHaveText(text);
    }
    // Also the second time the same cell is refused.
    expect(await heard()).toEqual(refused.map(([, , text]) => text));
    // A refusal does not come back after a lost connection.
    await hostContext.setOffline(true);
    await expect(status(host)).toHaveText('Offline');
    await hostContext.setOffline(false);
    await expect(status(host)).toHaveText(/^(?!That).*Play in the bottom-right board\.$/);
    await cell(host, 8, 0).click({force: true});
    await expect(status(host)).toHaveText('That cell is taken. Play in the bottom-right board.');
    expect((await heard()).at(-1)).toBe('That cell is taken. Play in the bottom-right board.');
    await cell(guest, 8, 8).click({force: true});
    await expect(status(guest)).toHaveText(/^Waiting for opponent\./);
    expect(stored()).toEqual(before);
  }, at([wonX, '..O.X....', drawn, '.O..X...O', none, '...O..X..', wonO, none, 'XX.O..O..'], 8));
});

test('ultimate match: a finished target board gives the other player any open board', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, game, async ({host, guest}) => {
    await cell(host, 8, 2).click();
    await expect(status(host)).toHaveText('Waiting for opponent. You won the bottom-right board. The top-right board is finished, so the opponent plays in any open board.', slow);
    await expect(status(guest)).toHaveText('Opponent played row 1, column 3 of the bottom-right board and won it. The top-right board is finished, so play in any open board.', slow);
    for (const page of [host, guest]) await expect(board(page, 8)).toHaveAccessibleName('bottom-right board, won by X');
    await expect(guest.locator('.match-pilot .utt-mini[data-legal]')).toHaveCount(5);
  }, at([wonX, '..O.X....', drawn, '.O..X...O', none, '...O..X..', wonO, none, 'XX.O..O..'], 8));
});

for (const [name, boards, target, move, results] of [
  ['a line', null, 8, [8, 2], ['You won. Three boards in a line.', 'You lost. Three boards in a line.']],
  ['no line left', [wonX, wonO, wonX, wonX, wonO, wonO, wonO, wonX, 'XOXXOOOX.'], 8, [8, 8], Array(2).fill('Draw. Every board is finished.')],
] as [string, string[] | null, number, [number, number], string[]][]) test(`ultimate match: ${name} ends it with the same reason for both, then a rematch swaps seats`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, game, async ({host, guest, id}) => {
    await cell(host, ...move).click();
    for (const [page, result, note] of [[host, results[0], 'Your opponent starts'], [guest, results[1], 'You start']] as const) {
      await expect(dialog(page)).toContainText(`${result.split('. ')[1].replace(/\.$/, '')}. ${page === guest ? 'Guest vs Host' : 'Host vs Guest'}. ${note} the rematch`, slow);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(result);
      await expect(page.locator('.match-pilot .utt-strike')).toHaveCount(boards ? 0 : 1);
    }
    await guest.locator('.match-pilot .round-next').press('Enter');
    for (const page of [guest, host]) await expect(page).toHaveURL(new RegExp(rematchId(id)), slow);
    await expect(status(guest)).toHaveText('You start. Play in any board.');
    await expect(cell(guest, 4, 4)).toBeFocused();
    await expect(status(host)).toHaveText('Waiting for opponent. Opponent starts.');
  }, boards ? at(boards, target) : nearly);
});

test('ultimate match: a lost move can be played again, and each event is announced once', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, game, async ({host, guest, guestContext, stored}) => {
    await expect(status(guest)).toHaveText(/^Waiting/);
    const heard = await announcements(guest), moved = 'Opponent played row 1, column 1 of the top-left board. Play in the top-left board.';
    await cell(host, 0, 0).click();
    await expect(status(guest)).toHaveText(moved, slow);
    let drop = () => {};
    const dropped = new Promise<void>(resolve => {drop = resolve;});
    const block = async (route: any) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await dropped;
      await route.abort();
    };
    await guestContext.route('**/v1/pilot/matches/*', block);
    await cell(guest, 0, 4).click();
    await expect(status(guest)).toHaveText('Sending…');
    await guestContext.setOffline(true);
    drop();
    await expect(status(guest)).toHaveText('Offline');
    await expect(cell(guest, 0, 4)).toHaveCSS('cursor', 'not-allowed');
    await guestContext.unroute('**/v1/pilot/matches/*', block);
    await guestContext.setOffline(false);
    await expect(status(guest)).toHaveText(moved);
    expect((await heard()).filter(text => text === moved || text === 'Offline')).toEqual([moved]);
    expect(stored().revision).toBe(2);
    await cell(guest, 0, 4).click();
    await expect(status(host)).toHaveText('Opponent played row 2, column 2 of the top-left board. Play in the center board.', slow);
  });
});

test('ultimate match: a move is announced once to the player who made it, also when the update arrives before the answer', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, game, async ({host, hostContext}) => {
    await expect(status(host)).toHaveText(/^You start/);
    const heard = await announcements(host), next = 'Waiting for opponent. Opponent plays in the top-left board.';
    let answer = () => {};
    const held = new Promise<void>(resolve => {answer = resolve;});
    await hostContext.route('**/v1/pilot/matches/*', async route => {
      if (route.request().method() !== 'POST') return route.fallback();
      // The API has the move at once; only its answer is late.
      const request = route.request();
      const body = await host.evaluate(async ([url, data, authorization]) => (await fetch(url + '?sent', {method: 'POST', body: data, headers: {authorization}})).text(),
        [request.url(), request.postData()!, request.headers().authorization] as const);
      await held;
      await route.fulfill({contentType: 'application/json', body});
    }, {times: 1});
    await cell(host, 0, 0).click();
    await expect(cell(host, 0, 0)).toHaveAccessibleName(/X, last move/, slow);
    // The new position is never shown as still being sent.
    await expect(status(host)).toHaveText(next);
    const answered = host.waitForResponse(response => response.request().method() === 'POST');
    answer();
    await (await answered).finished();
    await expect(status(host)).toHaveText(next);
    expect((await heard()).filter(text => text.includes('top-left'))).toEqual([next]);
  });
});

test('ultimate match: cancelling a re-invitation ends the match and keeps the board', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, game, async ({host}) => {
    await cell(host, 0, 8).click();
    await expect(status(host)).toHaveText('Waiting for opponent. Opponent plays in the bottom-right board.', slow);
    const heard = await announcements(host);
    await menu(host, 'Re-invite guest');
    await answerConfirm(host, true);
    await host.getByRole('dialog', {name: 'Re-invite guest'}).getByRole('button', {name: 'Close invitation'}).click();
    await expect(status(host)).toHaveText('Invitation pending');
    await menu(host, 'Cancel invitation');
    await answerConfirm(host, true);
    await expect(status(host)).toHaveText('Invitation cancelled', slow);
    await expect(cell(host, 0, 8)).toHaveAccessibleName(/X, last move/);
    expect((await heard()).filter(text => text.includes('plays in'))).toEqual([]);
  });
});

test('ultimate match: resigning, two matches at once and a re-invited guest', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, game, async ({host, guest, id, another, visitor}) => {
    const second = await another();
    await cell(host, 0, 8).click();
    await expect(status(guest)).toHaveText(/Play in the bottom-right board\.$/, slow);
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Ultimate Tic-Tac-Toe/})).toHaveCount(2);
    await host.goto(`/games/${game}/#match=${second}`);
    await expect(cell(host, 0, 8)).toHaveAccessibleName(/, empty, legal move/);
    await menu(host, 'Resign');
    await answerConfirm(host, true);
    await expect(dialog(host)).toContainText('You resigned', slow);
    await dialog(host).getByRole('button', {name: 'View game'}).click();
    await expect(status(host)).toHaveText('You resigned');
    await host.goto('/');
    await host.goto(`/games/${game}/#match=${id}`);
    await menu(host, 'Re-invite guest');
    await answerConfirm(host, true);
    const panel = host.getByRole('dialog', {name: 'Re-invite guest'});
    await expect(panel.getByLabel('Invite link')).toHaveValue(/#match=.*&invite=/);
    const link = await panel.getByLabel('Invite link').inputValue();
    await panel.getByRole('button', {name: 'Close invitation'}).click();
    const {page} = await visitor();
    await page.goto(link);
    await page.getByLabel('Nickname').fill('New guest');
    await page.getByRole('button', {name: 'Join match'}).click();
    await expect(status(page)).toHaveText(/Opponent played row 3, column 3 of the top-left board\. Play in the bottom-right board\.$/, slow);
    await cell(page, 8, 0).click();
    await expect(status(host)).toHaveText(/Play in the top-left board\.$/, slow);
  });
});

test('ultimate match: two browsers play a whole game', async ({browser, baseURL}) => {
  test.setTimeout(120_000);
  let seed = 7;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  await twoPlayers(browser, baseURL, game, async ({host, guest, stored}) => {
    while (stored().outcome === null) {
      const state: State = JSON.parse(stored().gameState), page = state.turn === 'X' ? host : guest, {revision} = stored();
      const moves = legalMoves(state), move = moves[Math.floor(random() * moves.length)];
      await expect(page.locator('.match-pilot .utt-cell:not([aria-disabled])')).toHaveCount(moves.length, slow);
      await cell(page, Math.floor(move / 9), move % 9).click();
      await expect.poll(() => stored().revision, slow).toBe(revision + 1);
    }
    for (const page of [host, guest]) await expect(dialog(page)).toBeVisible(slow);
    expect(stored().finishReason).toBe('played');
  });
});

for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) for (const stage of ['start', 'middle', 'end'] as const)
  test(`ultimate match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
    await twoPlayers(browser, baseURL, game, async ({host, guest}) => {
      await Promise.all([host, guest].map(page => page.emulateMedia({reducedMotion: 'reduce'})));
      // The longest texts come after a board is won and the next one is finished.
      if (stage !== 'start') await cell(host, 8, 2).click();
      if (stage === 'middle') await expect(status(guest)).toHaveText(/and won it\. .* is finished/, slow);
      if (stage === 'end') for (const page of [host, guest]) await dialog(page).getByRole('button', {name: 'View game'}).click(slow);
      for (const page of [host, guest]) {
        const last = stage === 'end' ? page.locator('.match-pilot .round-next') : status(page);
        await expect(last).toBeVisible();
        const bottom = () => last.evaluate(el => el.getBoundingClientRect().bottom + scrollY);
        expect.soft(await bottom()).toBeLessThanOrEqual(size[1]);
        // Devices have different fonts, and a wider one needs another line.
        const wide = await page.addStyleTag({content: '.arc-message{letter-spacing:.06em}'});
        expect.soft(await bottom()).toBeLessThanOrEqual(size[1]);
        await wide.evaluate(el => (el as Element).remove());
        expect.soft(await status(page).evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
        expect.soft((await cell(page, 0, 0).boundingBox())!.width).toBeGreaterThanOrEqual(size[0] < 400 ? 27 : 44);
        const sound = async () => {
          expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
          expect.soft((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
        };
        await sound();
        const directory = process.env.ARCADE_MATCH_VISUAL_DIR;
        if (directory) await page.screenshot({path: `${directory}/ultimate-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
        await page.addStyleTag({content: 'html{font-size:200%!important}'});
        await sound();
      }
    }, {...(stage === 'end' ? nearly : stage === 'middle' ? at([wonX, '..O.X....', drawn, '.O..X...O', none, '...O..X..', wonO, none, 'XX.O..O..'], 8) : {}), size});
  });

for (const size of [[740, 360], [844, 390]]) test(`ultimate match: the cells are as large as in solo on a phone held sideways at ${size.join('×')}`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, game, async ({host, guest}) => {
    const match = (await cell(host, 0, 0).boundingBox())!.width;
    await guest.goto(`/games/${game}/`);
    expect(match).toBeGreaterThanOrEqual((await guest.locator('.utt-cell').first().boundingBox())!.width);
  }, {size});
});
