import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, twoPlayers} from './fixtures/two-players';
import {advance, movesFor, type Move, type Play} from '../server/src/checkers/engine.mjs';
import {rematchId} from '../server/src/pilot/matches.mjs';

const slow = {timeout: 15000};
/** Rows and columns as that player sees them. */
const cell = (page: Page, row: number, column: number) => page.locator('.match-pilot .check-cell').nth((row - 1) * 8 + column - 1);
const status = (page: Page) => page.locator('.match-pilot .arc-message');
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
async function play(page: Page, ...squares: [number, number][]) {
  for (const [row, column] of squares) await cell(page, row, column).click();
}
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}
// m and k: the host's man and king, c and q: the guest's. The host's side is at the bottom.
const at = (rows: string[], extra = {}) => ({position: (state: object) => ({...state, ...extra,
  board: Array.from({length: 8}, (_, r) => Array.from({length: 8}, (_, c) => ({m: 1, k: 2, c: -1, q: -2} as Record<string, number>)[rows[r]?.[c]] ?? 0))})});

const chain = ['.......c', '..c.....', '........', '..c.....', '........', '..c.....', '.m......', '......m.'];

test('checkers match: both seats start at the bottom, take turns and see each move', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'checkers', async ({host, guest}) => {
    await expect(status(host)).toHaveText('Your turn.');
    await expect(status(guest)).toHaveText('Waiting for opponent');
    for (const page of [host, guest]) {
      await expect(cell(page, 8, 1)).toHaveAccessibleName('Row 8 column 1, your checker');
      await expect(cell(page, 1, 2)).toHaveAccessibleName('Row 1 column 2, opponent checker');
    }
    // By keyboard: the focus stays on the square after the move.
    await cell(host, 6, 1).focus();
    await host.keyboard.press('Enter');
    await expect(cell(host, 6, 1)).toHaveAttribute('aria-pressed', 'true');
    await host.keyboard.press('ArrowUp'); await host.keyboard.press('ArrowRight'); await host.keyboard.press('Enter');
    await expect(cell(host, 5, 2)).toHaveAccessibleName('Row 5 column 2, your checker, last move');
    await expect(cell(host, 5, 2)).toBeFocused();
    await expect(status(host)).toHaveText('Waiting for opponent', slow);
    await expect(status(guest)).toHaveText('Opponent moved to row 4, column 7. Your turn.', slow);
    await expect(cell(guest, 4, 7)).toHaveAccessibleName('Row 4 column 7, opponent checker, last move');
    await play(guest, [6, 1], [5, 2]);
    await expect(status(host)).toHaveText('Opponent moved to row 4, column 7. Your turn.', slow);
    // Out of turn, nothing can be selected.
    await cell(guest, 6, 3).click({force: true});
    await expect(cell(guest, 6, 3)).not.toHaveAttribute('aria-pressed', /./);
  });
});

test('checkers match: a chain is sent once it is complete, and a refresh before that keeps the last board', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'checkers', async ({host, guest, stored, sent}) => {
    await expect(status(host)).toHaveText('You must capture.');
    await cell(host, 8, 7).click();
    await expect(status(host)).toHaveText('You must capture. Choose a piece marked with an arrow.');
    await play(host, [7, 2], [5, 4]);
    await expect(status(host)).toHaveText('Keep jumping with the same piece.');
    await expect(cell(host, 5, 4)).toHaveAttribute('aria-pressed', 'true');
    const before = stored();
    expect(before.revision).toBe(1);
    const messages = sent.guest.length;
    await host.reload();
    await expect(cell(host, 7, 2)).toHaveAccessibleName('Row 7 column 2, your checker, must capture', slow);
    expect(stored()).toEqual(before);
    await play(host, [7, 2], [5, 4], [3, 2], [1, 4]);
    await expect(status(guest)).toHaveText('Opponent captured 3 pieces. Your turn.', slow);
    await expect(cell(guest, 8, 5)).toHaveAccessibleName('Row 8 column 5, opponent king, last move');
    await expect(cell(guest, 7, 6)).toHaveAccessibleName('Row 7 column 6, empty, piece captured here');
    expect(stored().events.map((event: {type: string}) => event.type)).toEqual(['joined', 'moved']);
    // The guest was never sent a board in between.
    const boards = new Set(sent.guest.slice(messages).map(body => JSON.parse(body).gameView).filter(Boolean).map(view => JSON.stringify(view.board)));
    expect(boards.size).toBeLessThanOrEqual(2);
  }, at(chain));
});

test('checkers match: a move that does not arrive is taken back and can be sent again', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'checkers', async ({host, guest, hostContext, stored}) => {
    await expect(status(host)).toHaveText('Your turn.');
    let fail = true;
    await hostContext.route('**/v1/pilot/matches/*', route => fail && route.request().method() === 'POST' ? route.abort() : route.fallback());
    await play(host, [6, 1], [5, 2]);
    await expect(host.locator('.match-pilot > p[role=status]')).toBeVisible();
    await expect(cell(host, 6, 1)).toHaveAccessibleName('Row 6 column 1, your checker');
    expect(stored().revision).toBe(1);
    fail = false;
    await play(host, [6, 1], [5, 2]);
    await expect(status(guest)).toHaveText(/Your turn\.$/, slow);
    await expect(host.locator('.match-pilot > p[role=status]')).toHaveCount(0);
    // Offline, the board stays and says why it cannot be used.
    await guest.context().setOffline(true);
    await expect(status(guest)).toHaveText('Offline');
    await cell(guest, 6, 1).click({force: true});
    await expect(guest.locator('.match-pilot .check-cell.chosen')).toHaveCount(0);
    await guest.context().setOffline(false);
    await play(guest, [6, 1], [5, 2]);
    await expect(status(host)).toHaveText(/Your turn\.$/, slow);
  });
});

for (const [name, rows, extra, move, reasons] of [
  ['no pieces left', ['........', '........', '........', '..c.....', '.m......'], {}, [[5, 2], [3, 4]], ['Your opponent has no pieces left.', 'You have no pieces left.']],
  ['no legal move', ['........', '........', '........', '........', '........', 'c.......', '.m......', '..m...m.'], {}, [[8, 7], [7, 8]], ['Your opponent has no legal move.', 'You have no legal move.']],
  ['the 40-move limit', ['.q......', '', '', '', '', '', '', '......k.'], {quiet: 79, seen: {}}, [[8, 7], [7, 6]], Array(2).fill('40 moves each with no capture or uncrowned move.')],
  ['repetition', ['.q......', '', '', '', '', '', '', '......k.'], {seen: {['-1' + '.q......' + '.'.repeat(40) + '.....k..' + '........']: 2}}, [[8, 7], [7, 6]], Array(2).fill('The same position came up three times.')],
] as [string, string[], object, [number, number][], string[]][]) test(`checkers match: ${name} ends it with the same reason for both, then a rematch swaps seats`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'checkers', async ({host, guest, id}) => {
    await expect(status(host)).toHaveText(/^You/);
    await play(host, ...move);
    const draw = reasons[0] === reasons[1];
    for (const [page, result, reason, next] of [[host, draw ? 'Draw' : 'You won', reasons[0], 'Your opponent starts the rematch'], [guest, draw ? 'Draw' : 'You lost', reasons[1], 'You start the rematch']] as const) {
      await expect(dialog(page)).toContainText(result, slow);
      await expect(dialog(page)).toContainText(`${reason} ${page === guest ? 'Guest vs Host' : 'Host vs Guest'}. ${next}`);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(`${result}. ${reason}`);
      expect((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
      expect(await page.locator('.round-next').filter({visible: true}).evaluate(el => el.getBoundingClientRect().bottom + scrollY)).toBeLessThanOrEqual(640);
    }
    await guest.locator('.match-pilot .round-next').press('Enter');
    for (const page of [guest, host]) {
      await expect(page).toHaveURL(new RegExp(rematchId(id)), slow);
      await expect(page.locator('.match-players')).toHaveText('Guest vs Host');
    }
    await expect(status(guest)).toHaveText('Your turn.');
    await expect(cell(guest, 6, 1)).toBeFocused();
    await expect(status(host)).toHaveText('Waiting for opponent');
  }, at(rows, extra));
});

test('checkers match: resigning in the middle of a chain keeps the last accepted board', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'checkers', async ({host, guest}) => {
    await play(host, [7, 2], [5, 4]);
    await expect(status(host)).toHaveText('Keep jumping with the same piece.');
    await menu(host, 'Resign');
    await answerConfirm(host, true);
    for (const [page, text] of [[host, 'You resigned'], [guest, 'You won by resignation']] as const) {
      await expect(dialog(page)).toContainText(text, slow);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(text);
    }
    await expect(cell(host, 7, 2)).toHaveAccessibleName('Row 7 column 2, your checker');
  }, at(['.......c', '........', '........', '..c.....', '........', '..c.....', '.m......']));
});

test('checkers match: two matches at once stay apart, and both are listed in My matches and In Progress', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'checkers', async ({host, guest, id, another}) => {
    const second = await another();
    await play(host, [6, 1], [5, 2]);
    await expect(status(guest)).toHaveText(/Your turn\.$/, slow);
    await menu(host, 'My matches');
    const list = host.getByRole('dialog', {name: 'My matches'});
    await expect(list.getByRole('button', {name: /Guest/}).filter({hasText: /Your turn|Waiting/})).toHaveCount(2);
    await list.getByRole('button', {name: /Your turn/}).click();
    await expect(host).toHaveURL(new RegExp(second));
    await expect(cell(host, 5, 2)).toHaveAccessibleName('Row 5 column 2, empty');
    await expect(status(host)).toHaveText('Your turn.');
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Checkers/})).toHaveCount(2);
    await host.goto(`/games/checkers/#match=${id}`);
    await expect(cell(host, 5, 2)).toHaveAccessibleName('Row 5 column 2, your checker, last move');
  });
});

test('checkers match: a re-invited guest continues the same game in the same seat', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'checkers', async ({host, guest, visitor}) => {
    await play(host, [6, 1], [5, 2]);
    await expect(status(guest)).toHaveText(/Your turn\.$/, slow);
    await menu(host, 'Re-invite guest');
    await answerConfirm(host, true);
    const panel = host.getByRole('dialog', {name: 'Re-invite guest'});
    await expect(panel.getByLabel('Invite link')).toHaveValue(/#match=.*&invite=/);
    const link = await panel.getByLabel('Invite link').inputValue();
    await panel.getByRole('button', {name: 'Close invitation'}).click();
    await expect(cell(host, 5, 2)).toHaveAttribute('aria-disabled', 'true');
    const {page} = await visitor();
    await page.goto(link);
    await page.getByLabel('Nickname').fill('New guest');
    await page.getByRole('button', {name: 'Join match'}).click();
    await expect(status(page)).toHaveText('Opponent moved to row 4, column 7. Your turn.', slow);
    await play(page, [6, 1], [5, 2]);
    await expect(status(host)).toHaveText('Opponent moved to row 4, column 7. Your turn.', slow);
  });
});

test('checkers match: two browsers play a whole game', async ({browser, baseURL}) => {
  test.setTimeout(120_000);
  let seed = 5;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  await twoPlayers(browser, baseURL, 'checkers', async ({host, guest, stored}) => {
    for (let turn = 0; stored().outcome === null; turn++) {
      let game = JSON.parse(stored().gameState) as Play;
      const page = game.turn === 1 ? host : guest, seen = ([r, c]: readonly number[]): [number, number] => game.turn === 1 ? [r + 1, c + 1] : [8 - r, 8 - c];
      const squares: [number, number][] = [], {revision} = stored();
      let next: Play, move: Move;
      do {
        const moves = movesFor(game.board, game.turn, game.forced ?? undefined);
        move = moves[Math.floor(random() * moves.length)];
        if (!squares.length) squares.push(seen(move.from));
        squares.push(seen(move.to));
        next = advance(game, move);
        game = next.forced ? next : game;
      } while (next.forced);
      await expect(status(page)).toHaveText(/(Your turn|You must capture)\.$/, slow);
      await play(page, ...squares);
      await expect.poll(() => stored().revision, slow).toBe(revision + 1);
      if (turn === 9) await Promise.all([host.reload(), guest.reload()]);
    }
    for (const page of [host, guest]) await expect(dialog(page)).toBeVisible(slow);
    expect(stored().finishReason).toBe('played');
  });
});

test('checkers match: cancelling a re-invitation in the middle of a chain keeps the last accepted board', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'checkers', async ({host}) => {
    await play(host, [7, 2], [5, 4]);
    await menu(host, 'Re-invite guest');
    await answerConfirm(host, true);
    await host.getByRole('dialog', {name: 'Re-invite guest'}).getByRole('button', {name: 'Close invitation'}).click();
    await expect(status(host)).toHaveText('Invitation pending');
    await menu(host, 'Cancel invitation');
    await answerConfirm(host, true);
    await expect(status(host)).toHaveText('Invitation cancelled', slow);
    await expect(cell(host, 7, 2)).toHaveAccessibleName('Row 7 column 2, your checker');
    await expect(cell(host, 5, 4)).toHaveAccessibleName('Row 5 column 4, empty');
  }, at(chain));
});

test('checkers match: a move from a second device replaces the selection and note on the first', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'checkers', async ({host, guest, id, visitor}) => {
    const {page: second} = await visitor('host');
    await second.goto(`/games/checkers/#match=${id}`);
    await cell(host, 8, 1).click();
    await expect(status(host)).toHaveText('That piece has no open square to move to.');
    await play(second, [6, 1], [5, 2]);
    await expect(status(guest)).toHaveText(/Your turn\.$/, slow);
    await play(guest, [6, 1], [5, 2]);
    await expect(status(host)).toHaveText('Opponent moved to row 4, column 7. Your turn.', slow);
    await cell(host, 6, 3).click();
    await play(second, [6, 3], [5, 4]);
    await expect(status(guest)).toHaveText(/(Your turn|You must capture)\.$/, slow);
    await expect(cell(host, 5, 4)).toHaveAccessibleName(/your checker, last move/, slow);
    await expect(host.locator('.match-pilot .check-cell.chosen')).toHaveCount(0);
  });
});

test('checkers match: a turn the match has moved past is refused and the current board shown', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'checkers', async ({host, guest, hostContext, id, visitor, stored}) => {
    const {page: second} = await visitor('host');
    await second.goto(`/games/checkers/#match=${id}`);
    await expect(status(second)).toHaveText('Your turn.');
    // The first device gets the match once and then hears nothing new.
    let allowed = 1;
    const refused: number[] = [];
    host.on('response', response => {if (response.request().method() === 'POST') refused.push(response.status());});
    await hostContext.route('**/v1/pilot/matches/*', route => route.request().method() === 'GET' && allowed-- <= 0 ? route.abort() : route.fallback());
    await host.reload();
    await expect(status(host)).toHaveText('Your turn.', slow);
    await play(second, [6, 1], [5, 2]);
    await expect(status(guest)).toHaveText(/Your turn\.$/, slow);
    const {revision} = stored();
    await play(host, [6, 3], [5, 4]);
    await expect.poll(() => refused).toEqual([409]);
    allowed = Infinity;
    await expect(status(host)).toHaveText('Waiting for opponent', slow);
    await expect(cell(host, 5, 2)).toHaveAccessibleName('Row 5 column 2, your checker, last move');
    await expect(cell(host, 6, 3)).toHaveAccessibleName('Row 6 column 3, your checker');
    expect(stored().revision).toBe(revision);
  });
});

test('checkers match: each event is announced once, also after a lost connection', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'checkers', async ({host, guest, guestContext}) => {
    await expect(status(guest)).toHaveText('Waiting for opponent');
    const heard = await announcements(guest), moved = 'Opponent moved to row 4, column 7. Your turn.';
    await play(host, [6, 1], [5, 2]);
    await expect(status(guest)).toHaveText(moved, slow);
    await guestContext.setOffline(true);
    await expect(status(guest)).toHaveText('Offline');
    await expect(cell(guest, 6, 1)).toHaveCSS('cursor', 'not-allowed');
    await guestContext.setOffline(false);
    await expect(status(guest)).toHaveText(moved);
    expect(await heard()).toEqual([moved, 'Offline. Reconnect to play your turn.']);
    // The connection drops while a move is on its way.
    let drop = () => {};
    const dropped = new Promise<void>(resolve => {drop = resolve;});
    await guestContext.route('**/v1/pilot/matches/*', async route => {
      if (route.request().method() !== 'POST') return route.fallback();
      await dropped;
      await route.abort();
    });
    await play(guest, [6, 1], [5, 2]);
    await expect(status(guest)).toHaveText('Sending…');
    await guestContext.setOffline(true);
    drop();
    await expect(status(guest)).toHaveText('Offline');
    await expect(cell(guest, 6, 1)).toHaveAccessibleName('Row 6 column 1, your checker');
    await guestContext.setOffline(false);
    await expect(status(guest)).toHaveText(moved);
    expect((await heard()).filter(text => text.includes('Opponent') || text === 'Offline')).toEqual([]);
  });
});

test('checkers match: opening a rematch the other player started keeps the focus on the board', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'checkers', async ({host, guest, id}) => {
    await play(host, [5, 2], [3, 4]);
    await expect(dialog(guest)).toBeVisible(slow);
    await guest.goto('/');
    await dialog(host).getByRole('button', {name: 'Rematch'}).click();
    await expect(host).toHaveURL(new RegExp(rematchId(id)), slow);
    await guest.goto(`/games/checkers/#match=${id}`);
    await dialog(guest).getByRole('button', {name: 'Open rematch'}).press('Enter', slow);
    await expect(guest).toHaveURL(new RegExp(rematchId(id)));
    await expect(status(guest)).toHaveText('Your turn.');
    await expect(cell(guest, 6, 1)).toBeFocused();
  }, at(['........', '........', '........', '..c.....', '.m......']));
});

for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) for (const [stage, rows] of [
  ['start', null], ['middle', ['.......c', '..c...c.', '........', '..c.....', '........', '..c...m.', '.m......', '....k...']], ['end', ['.....k..', '........', '........', '..c.....', '.m......']],
] as const) test(`checkers match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'checkers', async ({host, guest}) => {
    await Promise.all([host, guest].map(page => page.emulateMedia({reducedMotion: 'reduce'})));
    if (stage === 'end') {
      await play(host, [5, 2], [3, 4]);
      for (const page of [host, guest]) await dialog(page).getByRole('button', {name: 'View game'}).click(slow);
    }
    for (const page of [host, guest]) {
      const last = stage === 'end' ? page.locator('.match-pilot .round-next') : status(page);
      await expect(last).toBeVisible();
      expect(await last.evaluate(el => el.getBoundingClientRect().bottom + scrollY)).toBeLessThanOrEqual(size[1]);
      expect((await cell(page, 1, 1).boundingBox())!.width).toBeGreaterThanOrEqual(size[0] < 400 ? 36 : 44);
      const sound = async () => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
        expect((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
      };
      await sound();
      const directory = process.env.ARCADE_MATCH_VISUAL_DIR;
      if (directory) await page.screenshot({path: `${directory}/checkers-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
      await page.addStyleTag({content: 'html{font-size:200%!important}'});
      await sound();
    }
  }, {...(rows ? at([...rows]) : {}), size});
});

for (const size of [[740, 360], [844, 390]]) test(`checkers match: the squares are as large as in solo on a phone held sideways at ${size.join('×')}`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'checkers', async ({host, guest}) => {
    const width = async (page: Page, scope: string) => (await page.locator(scope + ' .check-cell').first().boundingBox())!.width;
    const match = await width(host, '.match-pilot');
    await guest.goto('/games/checkers/');
    expect(match).toBeGreaterThanOrEqual(await width(guest, '.checkers-game'));
  }, {size});
});
