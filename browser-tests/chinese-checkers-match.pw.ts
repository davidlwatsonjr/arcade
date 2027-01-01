import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, twoPlayers} from './fixtures/two-players';
import {arm, routes} from '../src/games/chinese-checkers/engine';
import {rematchId} from '../server/src/pilot/matches.mjs';

const slow = {timeout: 15000};
/** Holes are named as the player at that page sees them: their own checkers start at the bottom. */
const hole = (page: Page, at: string) => page.locator(`.match-pilot [data-hole="${at}"]`);
const status = (page: Page) => page.locator('.match-pilot .arc-message');
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
const turned = (at: string) => at.split(',').map(n => 0 - Number(n)).join(',');
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}
async function play(page: Page, from: string, to: string) {
  await hole(page, from).click();
  await hole(page, to).click();
}
/** Both sides' checkers by hole, seen from seat 1. Missing ones stand out of the way in a side triangle. */
const at = (mine: string[], theirs: string[], more = {}) => ({position: (state: any) => {
  const fill = (own: string[], side: number) => [...own, ...arm(side).filter(key => !mine.includes(key) && !theirs.includes(key))].slice(0, 10);
  return {...state, pieces: [fill(mine, 1), fill(theirs, 4)], moves: 30, ...more};
}});
const jumps = at(['0,0,0'], ['1,-1,0', '2,-1,-1']);
/** The host is one step from winning, with four of the guest's checkers in the goal. */
const edge = '-5,1,4', outside = '-4,0,4', rest = arm(3).filter(key => key !== edge);
const nearly = at([...rest.slice(4), outside], rest.slice(0, 4));
const opening = 'Select one of your checkers.';

test('chinese checkers match: each player starts at the bottom and sees the same move, also after a refresh', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chinese-checkers', async ({host, guest, stored}) => {
    await expect(status(host)).toHaveText(opening);
    await expect(status(guest)).toHaveText('Waiting for opponent.');
    for (const [page, other] of [[host, 'Guest'], [guest, 'Host']] as const) {
      await expect(hole(page, '8,-4,-4')).toHaveAccessibleName(`Your checker, row 17, hole 1, ${other}’s goal`);
      await expect(hole(page, '-8,4,4')).toHaveAccessibleName(`${other}’s checker, row 1, hole 1, your goal`);
      const [own, theirs] = await Promise.all(['8,-4,-4', '-8,4,4'].map(key => hole(page, key).boundingBox()));
      expect(own!.y).toBeGreaterThan(theirs!.y);
      await expect(page.locator('.match-pilot .cc-bar')).toContainText(`Home: You 0 · ${other} 0 of 10`);
    }
    // By keyboard, from the front row.
    await hole(host, '5,-4,-1').focus();
    await host.keyboard.press('Enter');
    await expect(status(host)).toHaveText('Choose a marked hole: a dot is a step, a diamond is a jump.');
    await host.keyboard.press('ArrowUp');
    await host.keyboard.press('Enter');
    await expect(status(host)).toHaveText(/^You stepped from row 14, hole 1 to row 13, hole \d+\. Waiting for opponent\.$/, slow);
    const focused = await host.evaluate(() => document.activeElement?.getAttribute('data-hole'));
    await expect(status(guest)).toHaveText(/^Host stepped from row 4, hole 4 to row 5, hole \d+\. Select one of your checkers\.$/, slow);
    expect(stored().turn).toBe(2);
    const same = async () => {
      await expect(hole(host, focused!)).toHaveAccessibleName(/^Your checker, .*last move$/);
      await expect(hole(guest, turned(focused!))).toHaveAccessibleName(/^Host’s checker, .*last move$/);
      await expect(hole(guest, '-5,4,1')).toHaveAccessibleName(/^Empty, row 4, hole 4, .*last move started here$/);
    };
    await same();
    await Promise.all([host.reload(), guest.reload()]);
    await same();
    await play(guest, '5,-1,-4', '4,0,-4');
    await expect(status(guest)).toHaveText(/^You stepped from row 14, hole 4 to row 13, hole \d+\. Waiting/, slow);
    await expect(hole(host, '-4,0,4')).toHaveAccessibleName(/^Guest’s checker/, slow);
  });
});

test('chinese checkers match: a chain of jumps is marked, sent once and shown to both with its path', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chinese-checkers', async ({host, guest, stored}) => {
    await expect(status(guest)).toHaveText('Waiting for opponent.');
    const heard = await announcements(guest), before = stored();
    // Neither the other side nor an unreachable hole sends anything.
    await hole(guest, '-1,1,0').click();
    await hole(host, '1,-1,0').click();
    await expect(status(host)).toHaveText('Select one of your checkers first.');
    await hole(host, '0,0,0').click();
    await expect(hole(host, '2,0,-2')).toHaveAccessibleName('Empty, row 11, hole 7, legal destination by 2 jumps');
    await hole(host, '-3,0,3').click();
    await expect(status(host)).toHaveText('Your checker cannot reach row 6, hole 5. Choose a marked hole.');
    expect(stored()).toEqual(before);
    await hole(host, '2,0,-2').click();
    await expect(status(host)).toHaveText('You jumped 2 times, from row 9, hole 5 to row 11, hole 7. Waiting for opponent.', slow);
    await expect(status(guest)).toHaveText('Host jumped 2 times, from row 9, hole 5 to row 7, hole 5. Select one of your checkers.', slow);
    await expect(host.locator('.match-pilot .cc-path')).toHaveAttribute('points', '0,0 -24.25,42 24.25,42');
    await expect(guest.locator('.match-pilot .cc-path')).toHaveAttribute('points', '0,0 24.25,-42 -24.25,-42');
    expect(await heard()).toEqual(['Host jumped 2 times, from row 9, hole 5 to row 7, hole 5. Select one of your checkers.']);
  }, jumps);
});

test('chinese checkers match: a checker left in the goal does not stop a win, and a rematch swaps seats', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chinese-checkers', async ({host, guest, id}) => {
    await play(host, outside, edge);
    for (const [page, result, why, next] of [
      [host, 'You won', 'Your goal is full with 6 of your checkers and 4 of Guest’s', 'Host vs Guest. Your opponent starts'],
      [guest, 'You lost', 'Host’s goal is full with 6 of their checkers and 4 of yours', 'Guest vs Host. You start'],
    ] as const) {
      await expect(dialog(page)).toContainText(result, slow);
      await expect(dialog(page)).toContainText(`${why}. ${next} the rematch`);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(new RegExp(`^${result}\\. (You|Host) stepped from .* ${why}\\.$`));
    }
    await guest.locator('.match-pilot .round-next').press('Enter');
    for (const page of [guest, host]) await expect(page).toHaveURL(new RegExp(rematchId(id)), slow);
    await expect(status(guest)).toHaveText(opening);
    await expect(hole(guest, '5,-4,-1')).toBeFocused();
    await expect(status(host)).toHaveText('Waiting for opponent.');
  }, nearly);
});

test('chinese checkers match: both are told why a player is skipped', async ({browser, baseURL}) => {
  // One checker more than a player has: no board with 20 checkers was found that shuts a player in.
  const wall = ['-4,0,4', '-4,1,3', '-4,2,2', '-4,3,1', '-4,4,0', '-3,0,3', '-3,1,2', '-3,2,1', '-3,3,0', '-3,4,-1', '-2,-1,3'];
  await twoPlayers(browser, baseURL, 'chinese-checkers', async ({host, guest}) => {
    await play(host, '-2,-1,3', '-3,-1,4');
    await expect(status(host)).toHaveText(/^You stepped .* Guest has no legal move, so you move again\. Select one of your checkers\.$/, slow);
    await expect(status(guest)).toHaveText(/^Host stepped .* You have no legal move, so Host moves again\. Waiting for opponent\.$/, slow);
    await hole(host, '-3,-1,4').click();
    await expect(status(host)).toHaveText(/^Choose a marked hole/);
    await hole(host, '-2,-1,3').click();
    await expect(status(guest)).toHaveText(/^Host stepped .* Select one of your checkers\.$/, slow);
  }, {position: state => ({...state, pieces: [wall, arm(3)]})});
});

test('chinese checkers match: a lost move can be played again, and offline says why nothing works', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chinese-checkers', async ({host, guest, hostContext, stored}) => {
    let drop = () => {};
    const dropped = new Promise<void>(resolve => {drop = resolve;});
    const block = async (route: any) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await dropped;
      await route.abort();
    };
    await hostContext.route('**/v1/pilot/matches/*', block);
    await play(host, '0,0,0', '2,0,-2');
    await expect(status(host)).toHaveText('Sending…');
    await expect(host.locator('.match-pilot [data-way]')).toHaveCount(0);
    await hostContext.setOffline(true);
    drop();
    await expect(status(host)).toHaveText('Offline');
    await hole(host, '0,0,0').click();
    await expect(host.locator('.match-pilot [data-way]')).toHaveCount(0);
    await hostContext.unroute('**/v1/pilot/matches/*', block);
    await hostContext.setOffline(false);
    // The choice was kept.
    await expect(status(host)).toHaveText(/^Choose a marked hole/);
    expect(stored().revision).toBe(1);
    await hole(host, '2,0,-2').click();
    await expect(status(guest)).toHaveText(/^Host jumped 2 times/, slow);
  }, jumps);
});

test('chinese checkers match: a selection stays when the API repeats an unchanged match', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chinese-checkers', async ({host}) => {
    await hole(host, '5,-4,-1').click();
    const again = host.waitForResponse(response => response.url().includes('/v1/pilot/matches/'));
    await host.evaluate(() => {window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('online'));});
    await again;
    await expect(hole(host, '5,-4,-1')).toHaveAccessibleName(/selected$/);
  });
});

test('chinese checkers match: resigning, two matches at once and a re-invited guest', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'chinese-checkers', async ({host, guest, id, another, visitor}) => {
    const second = await another();
    await play(host, '5,-1,-4', '4,0,-4');
    await expect(status(guest)).toHaveText(/Select one of your checkers\.$/, slow);
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Chinese Checkers/})).toHaveCount(2);
    await host.goto(`/games/chinese-checkers/#match=${second}`);
    await expect(status(host)).toHaveText(opening);
    await menu(host, 'Resign');
    await answerConfirm(host, true);
    await expect(dialog(host)).toContainText('You resigned', slow);
    await dialog(host).getByRole('button', {name: 'View game'}).click();
    await expect(status(host)).toHaveText('You resigned.');
    await host.goto('/');
    await host.goto(`/games/chinese-checkers/#match=${id}`);
    await menu(host, 'Re-invite guest');
    await answerConfirm(host, true);
    const panel = host.getByRole('dialog', {name: 'Re-invite guest'});
    await expect(panel.getByLabel('Invite link')).toHaveValue(/#match=.*&invite=/);
    const link = await panel.getByLabel('Invite link').inputValue();
    await panel.getByRole('button', {name: 'Close invitation'}).click();
    const {page} = await visitor(), name = 'W'.repeat(32);
    await page.goto(link);
    await page.getByLabel('Nickname').fill(name);
    await page.getByRole('button', {name: 'Join match'}).click();
    await expect(status(page)).toHaveText(/^Host stepped .* Select one of your checkers\.$/, slow);
    await play(page, '5,-1,-4', '4,0,-4');
    await expect(status(host)).toHaveText(new RegExp(`^${name} stepped`), slow);
    // The longest nickname stays on the page.
    await expect(host.locator('.match-pilot .cc-bar')).toContainText(name);
    expect(await host.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }, {size: [320, 640]});
});

test('chinese checkers match: two browsers play a whole game', async ({browser, baseURL}) => {
  test.setTimeout(150_000);
  await twoPlayers(browser, baseURL, 'chinese-checkers', async ({host, guest, stored}) => {
    for (let n = 0; stored().outcome === null; n++) {
      const state = JSON.parse(stored().gameState), side = state.turn as 0 | 1, page = side ? guest : host, {revision} = stored(), see = (key: string) => side ? turned(key) : key;
      const height = (key: string) => Number(key.split(',')[0]) * (side ? -1 : 1), wide = (key: string) => Math.abs(Number(key.split(',')[1]) - Number(key.split(',')[2]));
      // The longest way up, then toward the middle, and the last checkers first.
      const [best] = state.pieces[side].flatMap((from: string) => [...routes(state, from).keys()].map(to => ({from, to, gain: (height(from) - height(to)) * 10 + wide(from) - wide(to) + height(from) + n * 7 % 5 / 10})))
        .sort((a: {gain: number}, b: {gain: number}) => b.gain - a.gain);
      await expect(status(page)).toContainText(opening, slow);
      await play(page, see(best.from), see(best.to));
      await expect.poll(() => stored().revision, slow).toBe(revision + 1);
      if (n === 4) await Promise.all([host.reload(), guest.reload()]);
      expect(n).toBeLessThan(60);
    }
    for (const page of [host, guest]) await expect(dialog(page)).toContainText(/You (won|lost)/, slow);
    expect(stored().finishReason).toBe('played');
  // Both are a few moves from home, so that the game ends soon.
  }, {position: state => {
    const low = ['-4,0,4', '-4,1,3', '-4,2,2'];
    return {...state, pieces: [[...arm(3).slice(0, 7), ...low], [...arm(0).slice(0, 7), ...low.map(turned)]]};
  }});
});

for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) for (const [stage, position] of [['start', {}], ['middle', jumps], ['end', nearly]] as const)
  test(`chinese checkers match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
    await twoPlayers(browser, baseURL, 'chinese-checkers', async ({host, guest}) => {
      if (stage === 'middle') {await play(host, '0,0,0', '2,0,-2'); await expect(status(guest)).toHaveText(/^Host jumped/, slow);}
      if (stage === 'end') {
        await play(host, outside, edge);
        for (const page of [host, guest]) await dialog(page).getByRole('button', {name: 'View game'}).click(slow);
      }
      for (const page of [host, guest]) {
        const last = stage === 'end' ? page.locator('.match-pilot .round-next') : status(page);
        await expect(last).toBeVisible();
        const directory = process.env.ARCADE_MATCH_VISUAL_DIR;
        if (directory) await page.screenshot({path: `${directory}/cc-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
        const bottom = () => last.evaluate(el => el.getBoundingClientRect().bottom + scrollY);
        expect.soft(await bottom()).toBeLessThanOrEqual(size[1]);
        // CI and some phones use wider letters than this machine.
        const wide = await page.addStyleTag({content: '.arc-message{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
        expect.soft(await bottom()).toBeLessThanOrEqual(size[1]);
        await wide.evaluate(el => (el as Element).remove());
        const box = (await hole(page, '0,0,0').boundingBox())!;
        // Smaller holes than this can be zoomed.
        expect.soft(box.width).toBeGreaterThanOrEqual(size[0] >= 700 ? 24 : stage === 'end' ? 17 : 18);
        const sound = async () => {
          expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
          expect.soft((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
        };
        await sound();
        if (size[0] < 700) {
          await page.locator('.match-pilot').getByRole('button', {name: 'Zoom in'}).click();
          expect.soft((await hole(page, '0,0,0').boundingBox())!.width).toBeGreaterThanOrEqual(32);
          await page.locator('.match-pilot').getByRole('button', {name: 'Zoom in'}).click();
        }
        await page.addStyleTag({content: 'html{font-size:200%!important}'});
        await sound();
      }
    }, {...position, size});
  });
