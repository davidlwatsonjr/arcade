import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, twoPlayers} from './fixtures/two-players';
import {rematchId} from '../server/src/pilot/matches.mjs';
import {endings} from '../server/test/fixtures/chess-endings.mjs';

const slow = {timeout: 15000};
const cell = (page: Page, square: string) => page.locator(`.match-pilot .chess-cell[aria-label^="${square}"]:not(.card-drag-ghost)`);
const corner = (page: Page) => page.locator('.match-pilot .chess-cell').first();
const status = (page: Page) => page.locator('.match-pilot .arc-message');
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
const promotion = (page: Page) => page.getByRole('dialog', {name: 'Promote your pawn'});
const moves = (page: Page) => page.locator('.match-pilot').getByRole('region', {name: 'Move history'});
async function play(page: Page, move: string) {
  await cell(page, move.slice(0, 2)).click();
  await cell(page, move.slice(2, 4)).click();
}
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}
/** A match in which these moves were played. White is on turn, so their number is even. */
const after = (played: string) => {
  const list = played.split(' ');
  if (list.length % 2) throw new Error('White must be on turn');
  return {position: () => ({moves: list, result: null})};
};
const castling = 'e4 e5 Nf3 Nf6 Bc4 Bc5';
const whitePromotes = 'a4 b5 axb5 a6 bxa6 Bb7 axb7 h6', blackPromotes = 'g4 h5 a3 hxg4 h3 gxh3 Bg2 hxg2';

test('chess match: each player sits at the bottom, and both see every move, also after a refresh', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chess', async ({host, guest, stored}) => {
    await expect(corner(host)).toHaveAccessibleName('a8 Black rook');
    await expect(corner(guest)).toHaveAccessibleName('h1 White rook');
    await expect(host.locator('.match-pilot .chess-you')).toContainText('You are ♔︎ White');
    await expect(guest.locator('.match-pilot .chess-you')).toContainText('You are ♚︎ Black');
    await expect(status(host)).toHaveText('You start.');
    await expect(status(guest)).toHaveText('Waiting for opponent');
    // By keyboard: the focus stays on the piece that moved.
    await cell(host, 'e2').focus();
    await host.keyboard.press('Enter');
    await expect(cell(host, 'e4')).toHaveAccessibleName('e4 empty, legal destination');
    await host.keyboard.press('ArrowUp'); await host.keyboard.press('ArrowUp'); await host.keyboard.press('Enter');
    await expect(cell(host, 'e4')).toHaveAccessibleName('e4 White pawn, last move');
    await expect(cell(host, 'e4')).toBeFocused();
    await expect(status(host)).toHaveText('Waiting for opponent', slow);
    await expect(status(guest)).toHaveText('Opponent: pawn to e4. Your turn.', slow);
    // By dragging, from Black's side of the board.
    const [from, to] = await Promise.all(['e7', 'e5'].map(async square => (await cell(guest, square).boundingBox())!));
    await guest.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await guest.mouse.down();
    await guest.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {steps: 6});
    await guest.mouse.up();
    await expect(status(host)).toHaveText('Opponent: pawn to e5. Your turn.', slow);
    expect(JSON.parse(stored().gameState)).toEqual({moves: ['e4', 'e5'], result: null});
    await Promise.all([host, guest].map(page => page.reload()));
    for (const page of [host, guest]) {
      await expect(cell(page, 'e5')).toHaveAccessibleName('e5 Black pawn, last move', slow);
      await expect(moves(page)).toHaveText('1. e4 e5');
    }
    // Out of turn, nothing can be selected.
    await cell(guest, 'd7').click({force: true});
    await expect(guest.locator('.match-pilot .chess-cell.chosen')).toHaveCount(0);
  });
});

test('chess match: a piece that cannot move says why each time, and nothing is sent', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chess', async ({host, hostContext, stored}) => {
    await expect(status(host)).toHaveText('Opponent: bishop to b4. You are in check.');
    const heard = await announcements(host), refusal = 'You are in check. That piece cannot stop it.';
    await cell(host, 'h2').click();
    await expect(status(host)).toHaveText(refusal);
    await cell(host, 'h2').click();
    await expect.poll(heard).toEqual([refusal, refusal]);
    await hostContext.setOffline(true);
    await expect(status(host)).toHaveText('Offline');
    await cell(host, 'c2').click({force: true});
    await expect(host.locator('.match-pilot .chess-cell.chosen')).toHaveCount(0);
    await hostContext.setOffline(false);
    await expect(status(host)).toHaveText('Opponent: bishop to b4. You are in check.');
    await cell(host, 'c2').click();
    await expect(cell(host, 'c3')).toHaveAccessibleName('c3 empty, legal destination');
    await cell(host, 'a3').click();
    expect(stored().revision).toBe(1);
  }, after('e4 e5 d4 Bb4+'));
});

test('chess match: both players castle', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chess', async ({host, guest}) => {
    await play(host, 'e1g1');
    await expect(status(guest)).toHaveText('Opponent: castles kingside. Your turn.', slow);
    await expect(cell(guest, 'f1')).toHaveAccessibleName('f1 White rook');
    await play(guest, 'e8g8');
    await expect(status(host)).toHaveText('Opponent: castles kingside. Your turn.', slow);
    await expect(cell(host, 'f8')).toHaveAccessibleName('f8 Black rook');
  }, after(castling));
});

test('chess match: both players capture en passant', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chess', async ({host, guest}) => {
    await play(host, 'h2h3');
    await expect(status(guest)).toHaveText(/Your turn/, slow);
    await play(guest, 'd7d5');
    await expect(status(host)).toHaveText(/Your turn/, slow);
    await play(host, 'e5d6');
    await expect(status(guest)).toHaveText('Opponent: pawn takes pawn on d6. Your turn.', slow);
    await expect(cell(guest, 'd5')).toHaveAccessibleName('d5 empty');
    await play(guest, 'h7h6');
    await expect(status(host)).toHaveText(/Your turn/, slow);
    await play(host, 'b2b4');
    await expect(status(guest)).toHaveText(/Your turn/, slow);
    await play(guest, 'a4b3');
    await expect(status(host)).toHaveText('Opponent: pawn takes pawn on b3. Your turn.', slow);
    await expect(cell(host, 'b4')).toHaveAccessibleName('b4 empty');
  }, after('e4 a5 e5 a4'));
});

for (const [name, played, lead, move, text] of [
  ['White', whitePromotes, '', 'b7a8', 'Opponent: pawn takes rook on a8, becomes a knight. Your turn.'],
  ['Black', blackPromotes, 'a3a4', 'g2h1', 'Opponent: pawn takes rook on h1, becomes a knight. Your turn.'],
]) test(`chess match: ${name} chooses the piece a pawn becomes`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chess', async ({host, guest, guestContext, hostContext, stored}) => {
    const [page, other, context] = lead ? [guest, host, guestContext] : [host, guest, hostContext];
    if (lead) await play(host, lead);
    await expect(status(page)).toHaveText(/Your turn\.$/, slow);
    const {revision} = stored(), [from, to] = [move.slice(0, 2), move.slice(2)];
    await play(page, move);
    await expect(promotion(page).getByRole('button', {name: /^(Queen|Rook|Bishop|Knight)$/})).toHaveCount(4);
    expect((await new AxeBuilder({page}).include('#chess-promotion').analyze()).violations).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(cell(page, from)).toBeFocused();
    await expect(cell(page, from)).toHaveAccessibleName(/pawn/);
    // The pawn is still selected. Losing the connection hides the choice without a move, until it is back.
    await cell(page, to).click();
    await expect(promotion(page)).toBeVisible();
    await context.setOffline(true);
    await expect(promotion(page)).toHaveCount(0);
    await expect(cell(page, from)).toBeFocused();
    await context.setOffline(false);
    await expect(promotion(page)).toBeVisible();
    expect(stored().revision).toBe(revision);
    await promotion(page).getByRole('button', {name: 'Knight'}).click();
    await expect(cell(page, to)).toBeFocused();
    await expect(status(other)).toHaveText(text, slow);
    for (const both of [host, guest]) await expect(cell(both, to)).toHaveAccessibleName(`${to} ${name} knight, last move`);
  }, after(played));
});

const shown = {checkmate: 'Checkmate.', stalemate: 'Stalemate.', 'insufficient material': 'Insufficient material.', 'threefold repetition': 'Threefold repetition.', 'fifty-move rule': 'Fifty-move rule.'};
for (const [, played, move, result, reason] of endings.filter(([, played]) => played.split(' ').length % 2 === 0))
  test(`chess match: ${reason} ends it with the same reason for both, then a rematch swaps colors`, async ({browser, baseURL}) => {
    await twoPlayers(browser, baseURL, 'chess', async ({host, guest, id}) => {
      await expect(status(host)).toHaveText(/^Opponent: /);
      await play(host, move);
      for (const [page, title, next] of [[host, result === 'draw' ? 'Draw' : 'You won', 'Your opponent starts the rematch'], [guest, result === 'draw' ? 'Draw' : 'You lost', 'You start the rematch']] as const) {
        await expect(dialog(page)).toContainText(title, slow);
        await expect(dialog(page)).toContainText(`${shown[reason as keyof typeof shown]} ${page === guest ? 'Guest vs Host' : 'Host vs Guest'}. ${next}`);
        await dialog(page).getByRole('button', {name: 'View game'}).click();
        await expect(status(page)).toHaveText(`${title}. ${shown[reason as keyof typeof shown]}`);
      }
      await guest.locator('.match-pilot .round-next').press('Enter');
      for (const page of [guest, host]) {
        await expect(page).toHaveURL(new RegExp(rematchId(id)), slow);
        await expect(page.locator('.match-players')).toHaveText('Guest vs Host');
      }
      await expect(status(guest)).toHaveText('You start.');
      await expect(corner(guest)).toHaveAccessibleName('a8 Black rook');
      await expect(corner(host)).toHaveAccessibleName('h1 White rook');
      await expect(cell(guest, 'e2')).toBeFocused();
    }, after(played));
  });

test('chess match: a move that does not arrive is taken back and can be sent again', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chess', async ({host, guest, guestContext, stored}) => {
    await expect(status(guest)).toHaveText('Waiting for opponent');
    const heard = await announcements(guest), moved = 'Opponent: pawn to e4. Your turn.';
    await play(host, 'e2e4');
    await expect(status(guest)).toHaveText(moved, slow);
    let drop = () => {};
    const dropped = new Promise<void>(resolve => {drop = resolve;});
    const block = async (route: any) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await dropped;
      await route.abort();
    };
    await guestContext.route('**/v1/pilot/matches/*', block);
    await play(guest, 'e7e5');
    await expect(status(guest)).toHaveText('Sending…');
    await expect(cell(guest, 'e5')).toHaveAccessibleName('e5 Black pawn, last move');
    await guestContext.setOffline(true);
    drop();
    await expect(status(guest)).toHaveText('Offline');
    await expect(cell(guest, 'e7')).toHaveAccessibleName('e7 Black pawn');
    await guestContext.unroute('**/v1/pilot/matches/*', block);
    await guestContext.setOffline(false);
    await expect(status(guest)).toHaveText(moved);
    expect((await heard()).filter(text => text === moved || text === 'Offline')).toEqual([moved]);
    expect(stored().revision).toBe(2);
    await play(guest, 'e7e5');
    await expect(status(host)).toHaveText('Opponent: pawn to e5. Your turn.', slow);
  });
});

test('chess match: a drag ends when the connection drops or the opponent resigns', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chess', async ({host, guest, hostContext, stored}) => {
    await expect(status(host)).toHaveText('You start.');
    const ghost = host.locator('.card-drag-ghost'), middle = async (square: string) => {
      const box = (await cell(host, square).boundingBox())!;
      return [box.x + box.width / 2, box.y + box.height / 2] as const;
    };
    const from = await middle('e2'), to = await middle('e4');
    const lift = async () => {
      await host.mouse.move(...from);
      await host.mouse.down();
      await host.mouse.move(...to, {steps: 4});
      await expect(ghost).toHaveCount(1);
    };
    await lift();
    await hostContext.setOffline(true);
    await expect(status(host)).toHaveText('Offline');
    await expect(ghost).toHaveCount(0);
    await host.mouse.up();
    await hostContext.setOffline(false);
    await expect(status(host)).toHaveText('You start.');
    expect(stored().revision).toBe(1);
    await lift();
    await menu(guest, 'Resign');
    await answerConfirm(guest, true);
    await expect(status(host)).toHaveText('You won by resignation', slow);
    await expect(ghost).toHaveCount(0);
    await expect(host.locator('body')).not.toHaveClass(/card-drag-active/);
    await host.mouse.up();
    await expect(cell(host, 'e2')).toHaveAccessibleName('e2 White pawn');
  });
});

test('chess match: resigning, two matches at once and a re-invited guest', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chess', async ({host, guest, id, another, visitor}) => {
    const second = await another();
    await play(host, 'g1f3');
    await expect(status(guest)).toHaveText('Opponent: knight to f3. Your turn.', slow);
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Chess/})).toHaveCount(2);
    await host.goto(`/games/chess/#match=${second}`);
    await expect(cell(host, 'g1')).toHaveAccessibleName('g1 White knight');
    await menu(host, 'Resign');
    await answerConfirm(host, true);
    await expect(dialog(host)).toContainText('You resigned', slow);
    await dialog(host).getByRole('button', {name: 'View game'}).click();
    await expect(status(host)).toHaveText('You resigned');
    await host.goto('/');
    await host.goto(`/games/chess/#match=${id}`);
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
    await expect(status(page)).toHaveText('Opponent: knight to f3. Your turn.', slow);
    await play(page, 'b8c6');
    await expect(status(host)).toHaveText('Opponent: knight to c6. Your turn.', slow);
  });
});

test('chess match: two browsers play a whole match, and Black wins', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chess', async ({host, guest, stored}) => {
    for (const [page, move] of [[host, 'f2f3'], [guest, 'e7e5'], [host, 'g2g4'], [guest, 'd8h4']] as const) {
      await expect(status(page)).toHaveText(/(Your turn|You start)\.$/, slow);
      await play(page, move);
    }
    await expect(dialog(guest)).toContainText('You won', slow);
    await expect(dialog(host)).toContainText('You lost', slow);
    await expect(cell(host, 'e1')).toHaveAccessibleName('e1 White king, checkmated');
    expect(stored()).toMatchObject({outcome: 2, finishReason: 'played'});
  });
});

const longest = 'h4 g5 hxg5 f6 gxf6 a6 fxe7 a5';
for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) for (const stage of ['start', 'middle', 'end'] as const)
  test(`chess match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
    await twoPlayers(browser, baseURL, 'chess', async ({host, guest}) => {
      await Promise.all([host, guest].map(page => page.emulateMedia({reducedMotion: 'reduce'})));
      const historyTop = (page: Page) => page.locator('.match-pilot .chess-history').evaluate(el => el.getBoundingClientRect().top + scrollY);
      const before = await historyTop(guest);
      if (stage === 'middle') {
        await play(host, 'e7f8');
        await promotion(host).getByRole('button', {name: 'Queen'}).click();
        await expect(status(guest)).toHaveText('Opponent: pawn takes bishop on f8, becomes a queen. You are in check.', slow);
        await expect(status(host)).toHaveText('Waiting for opponent. Opponent is in check.', slow);
      }
      // A longer message leaves the controls below it in place.
      if (stage === 'middle') expect.soft(Math.abs(await historyTop(guest) - before)).toBeLessThanOrEqual(1);
      if (stage === 'end') {
        await play(host, 'h5f7');
        for (const page of [host, guest]) await dialog(page).getByRole('button', {name: 'View game'}).click(slow);
      }
      for (const page of [host, guest]) {
        // The move list follows the message, and the result button once the match has ended.
        const last = stage === 'end' ? page.locator('.match-pilot .round-next') : page.locator('.match-pilot .chess-history');
        await expect(last).toBeVisible();
        const bottom = () => last.evaluate(el => el.getBoundingClientRect().bottom + scrollY);
        expect.soft(await bottom()).toBeLessThanOrEqual(size[1]);
        // Devices have different fonts, and a wider one needs more lines.
        const wide = await page.addStyleTag({content: '.arc-message{letter-spacing:.06em}'});
        expect.soft(await bottom()).toBeLessThanOrEqual(size[1]);
        await wide.evaluate(el => (el as Element).remove());
        expect.soft(await status(page).evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
        expect.soft((await corner(page).boundingBox())!.width).toBeGreaterThanOrEqual(size[0] < 400 ? 34 : 44);
        const [you, list] = await Promise.all(['.chess-you', '.chess-moves'].map(async part => (await page.locator('.match-pilot ' + part).boundingBox())!));
        expect.soft(you.x + you.width).toBeLessThanOrEqual(list.x);
        expect.soft(list.width).toBeGreaterThanOrEqual(120);
        const sound = async () => {
          expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
          expect.soft((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
        };
        await sound();
        const directory = process.env.ARCADE_MATCH_VISUAL_DIR;
        if (directory) await page.screenshot({path: `${directory}/chess-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
        await page.addStyleTag({content: 'html{font-size:200%!important}'});
        await sound();
      }
    }, {...(stage === 'end' ? after('e4 e5 Bc4 Nc6 Qh5 Nf6') : stage === 'middle' ? after(longest) : {}), size});
  });

for (const size of [[740, 360], [844, 390]]) test(`chess match: the squares are as large as in solo on a phone held sideways at ${size.join('×')}`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chess', async ({host, guest}) => {
    const match = (await corner(host).boundingBox())!.width;
    await guest.goto('/games/chess/');
    expect(match).toBeGreaterThanOrEqual((await guest.locator('.chess-cell').first().boundingBox())!.width);
  }, {size});
});

test('chess match: a long match scrolls its move list to the end', async ({browser, baseURL}) => {
  const [, played] = endings.find(([, , , , reason]) => reason === 'fifty-move rule')!, even = played.split(' ').slice(0, 90).join(' ');
  await twoPlayers(browser, baseURL, 'chess', async ({host}) => {
    await expect(moves(host).getByRole('listitem')).toHaveCount(45);
    expect(await moves(host).evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(1);
  }, after(even));
});
