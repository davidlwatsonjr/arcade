import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, twoPlayers} from './fixtures/two-players';
import {flip, options, type Move} from '../server/src/backgammon/engine.mjs';
import {rematchId} from '../server/src/pilot/matches.mjs';

const slow = {timeout: 15000};
/** Points count from the viewer's own side, so your point 6 is the other player's view of point 19. */
const point = (page: Page, number: number) => page.locator('.match-pilot').getByRole('button', {name: new RegExp(`^Point ${number},`)});
const button = (page: Page, name: string | RegExp) => page.locator('.match-pilot .ex-actions').getByRole('button', {name});
const status = (page: Page) => page.locator('.match-pilot .arc-message');
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}
async function step(page: Page, from: number, to: number) {
  await point(page, from).click();
  await point(page, to).click();
}
const starting = {24: 2, 13: 5, 8: 3, 6: 5, 1: -2, 12: -5, 17: -3, 19: -5};
/** A position by point number as the host sees it. The host is on turn. */
function at(points: Record<number, number>, more: object = {}) {
  const board = Array(24).fill(0) as number[];
  for (const [number, count] of Object.entries(points)) board[Number(number) - 1] = count;
  return {acting: 1, position: (state: any) => ({...state, board, bar: [0, 0], off: [0, 0], turn: 0, dice: [], rolled: false, last: null, opening: [[6, 1]], ...more})};
}
const dice = (...all: number[]) => ({dice: all, rolled: true});
/** The guest moved last, from their point 24 to 18, as the host's 1 to 7. */
const guestMoved = {last: {side: 1, dice: [5, 1], before: {...position(starting)}, moves: [{from: 0, to: 5, die: 5}, {from: 5, to: 6, die: 1}]}};
function position(points: Record<number, number>) {
  const board = Array(24).fill(0) as number[];
  for (const [number, count] of Object.entries(points)) board[Number(number) - 1] = count;
  return {board, bar: [0, 0], off: [0, 0]};
}
const afterGuest = {24: 2, 13: 5, 8: 3, 6: 5, 1: -1, 7: -1, 12: -5, 17: -3, 19: -5};
const bearing = {5: 1, 3: 2, 1: 2, 21: -7, 24: -3};
const nearly = at({1: 1, 24: -3}, {...dice(2, 1), off: [14, 12], ...{last: null}});

test('backgammon match: the roll for the start, undo on this device only, and one complete turn', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'backgammon', async ({host, guest, stored}) => {
    await expect(status(host)).toHaveText('You both rolled 4, then 2. Then you rolled 3 and Guest rolled 1, so you start with these dice. Choose a checker.');
    await expect(status(guest)).toHaveText('You both rolled 4, then 2. Then you rolled 1 and Host rolled 3, so Host starts with these dice. Waiting for opponent.');
    for (const page of [host, guest]) await expect(page.getByRole('img', {name: 'Dice: 3, 1'})).toBeVisible();
    // Both players have their own home at the bottom.
    for (const page of [host, guest]) await expect(point(page, 6)).toHaveAccessibleName(/^Point 6, 5 of your checkers/);
    await expect(point(host, 12)).toHaveAccessibleName('Point 12, 5 of Guest’s checkers');
    await expect(guest.locator('.match-pilot .bg-point:not([aria-disabled])')).toHaveCount(0);
    const before = stored();
    await step(host, 8, 5);
    await expect(status(host)).toHaveText('You moved 8 to 5. 1 die left. Choose a checker.');
    await expect(button(host, 'End turn')).toHaveAttribute('aria-disabled', 'true');
    await step(host, 6, 5);
    await expect(status(host)).toHaveText('You moved 6 to 5. End your turn or undo.');
    await button(host, 'Undo').click();
    await expect(status(host)).toContainText('Took back 6 to 5.');
    // A refresh brings back the same dice, without the moves that were not sent.
    await host.reload();
    await expect(host.getByRole('img', {name: 'Dice: 3, 1'})).toBeVisible();
    await expect(point(host, 5)).toHaveAccessibleName('Point 5, empty');
    expect(stored()).toEqual(before);
    await step(host, 8, 5);
    await step(host, 6, 5);
    await button(host, 'End turn').click();
    await expect(status(guest)).toHaveText('Host rolled 3 and 1 and moved 17 to 20 and 19 to 20. Roll your dice.', slow);
    await expect(status(host)).toHaveText('You moved 8 to 5 and 6 to 5. Waiting for opponent.');
    await expect(point(guest, 20)).toHaveAccessibleName('Point 20, 2 of Host’s checkers, last move');
    await expect(point(host, 5)).toHaveAccessibleName('Point 5, 2 of your checkers, last move');
    await button(guest, 'Roll dice').click();
    await expect(status(host)).toHaveText(/^Guest rolled (\d and \d|double \ds)\. Waiting for opponent\.$/, slow);
    const shown = (page: Page) => page.locator('.match-pilot .bg-dice').getAttribute('aria-label');
    const roll = await shown(guest);
    expect(await shown(host)).toBe(roll);
    await guest.reload();
    await expect(button(guest, 'Roll dice')).toBeVisible();
    expect(await shown(guest)).toBe(roll);
  }, at(starting, {...dice(3, 1), opening: [[4, 4], [2, 2], [3, 1]]}));
});

test('backgammon match: a hit, and a checker on the bar that cannot enter', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'backgammon', async ({host, guest}) => {
    await step(host, 8, 7);
    await step(host, 7, 5);
    await button(host, 'End turn').click();
    await expect(status(guest)).toHaveText('Host rolled 1 and 2 and moved 17 to 18 and 18 to 20, hitting your checker. Roll your dice.', slow);
    await expect(guest.getByRole('group', {name: 'Bar: you 1, Host 0'})).toBeVisible();
    // Every point where the guest can enter is taken.
    await button(guest, 'Roll dice').click();
    await expect(status(guest)).toHaveText(/^You rolled .* and could not move\. Waiting for opponent\.$/, slow);
    await expect(status(host)).toHaveText(/^Guest rolled .* and could not move\. Roll your dice\.$/, slow);
  }, at({1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2, 8: 3, 7: -1, 19: -14}, {...dice(1, 2), ...{last: guestMoved.last}}));
});

test('backgammon match: the last checker off wins at once; a rematch rolls for the start again', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'backgammon', async ({host, guest, id}) => {
    await point(host, 1).click();
    // Either die could take it off, so the higher one is used.
    await expect(button(host, /^Bear off/)).toHaveCount(1);
    await button(host, 'Bear off with 2').click();
    for (const [page, total, text] of [[host, '15 to 12 checkers off. Host vs Guest', 'You won. You moved 1 off. You took all 15 checkers off. Guest had 3 left.'],
      [guest, '12 to 15 checkers off. Guest vs Host', 'You lost. Host rolled 2 and 1 and moved 24 off. Host took all 15 checkers off. You had 3 left.']] as const) {
      await expect(dialog(page)).toContainText(total, slow);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(text);
    }
    await guest.locator('.match-pilot .round-next').press('Enter');
    for (const page of [guest, host]) {
      await expect(page).toHaveURL(new RegExp(rematchId(id)), slow);
      await expect(status(page)).toHaveText(/rolled \d and (Host|Guest) rolled \d, so (you start|(Host|Guest) starts) with these dice\. (Choose a checker|Waiting for opponent)\.$/);
    }
  }, nearly);
});

test('backgammon match: a lost request keeps the moves, and each event is announced once', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'backgammon', async ({host, guest, hostContext, stored}) => {
    await step(host, 8, 5);
    await step(host, 6, 5);
    const text = 'You moved 6 to 5. End your turn or undo.', before = stored();
    await expect(status(host)).toHaveText(text);
    const heard = await announcements(host), told = await announcements(guest);
    let drop = () => {};
    const dropped = new Promise<void>(resolve => {drop = resolve;});
    const block = async (route: any) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await dropped;
      await route.abort();
    };
    await hostContext.route('**/v1/pilot/matches/*', block);
    await button(host, 'End turn').click();
    await expect(status(host)).toHaveText('Sending…');
    await hostContext.setOffline(true);
    drop();
    await expect(status(host)).toHaveText('Offline');
    await expect(button(host, 'Undo')).toHaveAttribute('aria-disabled', 'true');
    await expect(point(host, 13)).toHaveCSS('cursor', 'not-allowed');
    await expect(point(host, 5)).toHaveAccessibleName(/^Point 5, 2 of your checkers/);
    await hostContext.unroute('**/v1/pilot/matches/*', block);
    await hostContext.setOffline(false);
    await expect(status(host)).toHaveText(text);
    await expect(button(host, 'End turn')).toBeFocused();
    expect((await heard()).filter(said => said === text || said === 'Offline')).toEqual([]);
    expect(stored()).toEqual(before);
    await button(host, 'End turn').click();
    const moved = 'Host rolled 3 and 1 and moved 17 to 20 and 19 to 20. Roll your dice.';
    await expect(status(guest)).toHaveText(moved, slow);
    expect((await told()).filter(said => said.includes('Host'))).toEqual([moved]);
  }, at(starting, dice(3, 1)));
});

test('backgammon match: resigning, two matches at once and a re-invited guest with a long name', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'backgammon', async ({host, guest, id, another, visitor}) => {
    const second = await another();
    await expect(status(host)).toHaveText('Guest rolled 5 and 1 and moved 1 to 6 and 6 to 7. Roll your dice.');
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Backgammon/})).toHaveCount(2);
    await host.goto(`/games/backgammon/#match=${second}`);
    await expect(status(host)).toContainText('with these dice');
    await menu(host, 'Resign');
    await answerConfirm(host, true);
    await expect(dialog(host)).toContainText('You resigned', slow);
    await dialog(host).getByRole('button', {name: 'View game'}).click();
    await expect(status(host)).toHaveText('You resigned.');
    await host.goto('/');
    await host.goto(`/games/backgammon/#match=${id}`);
    await menu(host, 'Re-invite guest');
    await answerConfirm(host, true);
    const panel = host.getByRole('dialog', {name: 'Re-invite guest'});
    await expect(panel.getByLabel('Invite link')).toHaveValue(/#match=.*&invite=/);
    const link = await panel.getByLabel('Invite link').inputValue();
    await panel.getByRole('button', {name: 'Close invitation'}).click();
    const {page} = await visitor();
    await page.goto(link);
    await page.getByLabel('Nickname').fill('W'.repeat(32));
    await page.getByRole('button', {name: 'Join match'}).click();
    await expect(status(page)).toHaveText('You moved 24 to 19 and 19 to 18. Waiting for opponent.', slow);
    await expect(status(host)).toContainText('WWW', slow);
    expect(await host.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await expect(host.locator('.match-pilot .bg-side').first()).toContainText('pips');
    const [board, side] = await Promise.all(['.bg-board', '.bg-side'].map(part => host.locator('.match-pilot ' + part).first().boundingBox()));
    expect(side!.x + side!.width).toBeLessThanOrEqual(board!.x + board!.width);
  }, {...at(afterGuest, guestMoved), size: [320, 640]});
});

test('backgammon match: two browsers play a whole game', async ({browser, baseURL}) => {
  test.setTimeout(120_000);
  await twoPlayers(browser, baseURL, 'backgammon', async ({host, guest, stored}) => {
    while (stored().outcome === null) {
      const state = JSON.parse(stored().gameState), page = state.turn ? guest : host, {revision} = stored();
      if (!state.rolled) await button(page, 'Roll dice').and(page.locator(':not([aria-disabled])')).click();
      else {
        let s = {...(state.turn ? flip(state) : state), turn: 0, dice: state.dice, rolled: true, winner: null} as Parameters<typeof options>[0], legal: Move[];
        const {apply} = await import('../server/src/backgammon/engine.mjs');
        await expect(page.locator('.match-pilot .bg-dice')).toHaveAttribute('aria-label', 'Dice: ' + s.dice.join(', '));
        while ((legal = options(s)).length) {
          const move = legal.at(-1)!;
          if (move.from !== 'bar') await point(page, move.from + 1).click();
          if (move.to === 'off') await button(page, `Bear off with ${move.die}`).click();
          else await point(page, move.to + 1).click();
          s = apply(s, move);
        }
        if (s.winner === null) await button(page, 'End turn').click();
      }
      await expect.poll(() => stored().revision, slow).toBe(revision + 1);
    }
    for (const page of [host, guest]) await expect(dialog(page)).toBeVisible(slow);
    expect(stored().finishReason).toBe('played');
  }, at({1: 2, 2: 2, 3: 1, 23: -2, 24: -3}, {off: [10, 10]}));
});

for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768], [740, 360], [844, 390]]) for (const stage of ['start', 'middle', 'end'] as const)
  test(`backgammon match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
    await twoPlayers(browser, baseURL, 'backgammon', async ({host, guest}) => {
      if (stage === 'middle') await point(host, 5).click();
      if (stage === 'end') {
        await point(host, 1).click();
        await button(host, 'Bear off with 2').click();
        for (const page of [host, guest]) await dialog(page).getByRole('button', {name: 'View game'}).click(slow);
      }
      for (const page of [host, guest]) {
        const last = stage === 'end' ? page.locator('.match-pilot .round-next') : status(page);
        await expect(last).toBeVisible();
        const bottom = () => last.evaluate(el => el.getBoundingClientRect().bottom + scrollY);
        // A phone held sideways needs a short scroll.
        if (size[1] >= 600) expect.soft(await bottom()).toBeLessThanOrEqual(size[1]);
        // CI and some phones use wider letters than this machine.
        const wide = await page.addStyleTag({content: '.match-pilot *{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
        if (size[1] >= 600) expect.soft(await bottom()).toBeLessThanOrEqual(size[1]);
        await wide.evaluate(el => (el as Element).remove());
        const actions = await page.locator('.match-pilot .ex-actions button').evaluateAll(all => all.map(el => el.getBoundingClientRect()).flatMap(box => [box.width, box.height]));
        if (stage !== 'end') expect.soft(Math.min(...actions)).toBeGreaterThanOrEqual(44);
        const sound = async () => {
          expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
          expect.soft((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
        };
        await sound();
        const directory = process.env.ARCADE_MATCH_VISUAL_DIR;
        if (directory) await page.screenshot({path: `${directory}/backgammon-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
        await page.addStyleTag({content: 'html{font-size:200%!important}'});
        await sound();
      }
    }, {...(stage === 'start' ? at(starting, dice(3, 1)) : stage === 'middle' ? at(bearing, {...dice(6, 3), off: [10, 5], last: {side: 1, dice: [2, 1], before: position({...bearing}), moves: [{from: 20, to: 'off', die: 2}]}}) : nearly), size});
  });
