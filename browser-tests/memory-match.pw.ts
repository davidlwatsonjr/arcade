import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, twoPlayers} from './fixtures/two-players';
import {names} from '../src/games/memory/engine';
import {rematchId} from '../server/src/pilot/matches.mjs';

const slow = {timeout: 15000};
const status = (page: Page) => page.locator('.match-pilot .arc-message');
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
const tile = (page: Page, at: number) => page.locator('.match-pilot .memory-tile').nth(at);
const score = (page: Page) => page.locator('.match-pilot .memory-score strong');
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}
// Tiles 0 and 12 are Suns, 1 and 13 Moons, 2 and 14 Stars, and so on.
const cards = Array.from({length: 24}, (_, i) => i % 12);
const won = (...pairs: number[]) => pairs.flatMap(pair => [pair, pair + 12]);
const at = (state: object = {}) => ({position: (old: object) => ({...old, cards, ...state})});
const middle = at({open: [3, 4], pairs: [won(0, 1, 2), won(5, 6)], last: {seat: 2, tiles: [3, 4], pair: false}});
const lastPair = (mine: number) => at({pairs: [won(...Array.from({length: mine}, (_, i) => i)), won(...Array.from({length: 11 - mine}, (_, i) => mine + i))],
  last: {seat: 1, tiles: [0, 12], pair: true}});

test('memory match: a pair keeps the turn, and a mismatch stays up until the next flip', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'memory', async ({host, guest, stored, sent}) => {
    await expect(status(host)).toHaveText('Your turn.');
    await expect(status(guest)).toHaveText('Waiting for opponent.');
    await expect(tile(host, 0)).toHaveAccessibleName('Tile 1, face down');
    await tile(host, 0).focus();
    await host.keyboard.press('Enter');
    await expect(status(host)).toHaveText('Tile 1 is Sun. Find its match.', slow);
    await expect(tile(host, 0)).toBeFocused();
    await expect(status(guest)).toHaveText('Host turned over Sun. Waiting for opponent.', slow);
    await expect(tile(guest, 0)).toHaveAccessibleName('Tile 1, Sun');
    // Both see the same tiles after a refresh between the two flips.
    await Promise.all([host.reload(), guest.reload()]);
    for (const page of [host, guest]) await expect(tile(page, 0)).toHaveAccessibleName('Tile 1, Sun', slow);
    await tile(host, 12).click();
    await expect(status(host)).toHaveText('You found the Sun pair. Your turn again.', slow);
    await expect(tile(host, 12)).toHaveAccessibleName('Tile 13, Sun, matched by you');
    await expect(tile(guest, 12)).toHaveAccessibleName('Tile 13, Sun, matched by Host', slow);
    await expect(score(guest)).toHaveText(['0', '1']);
    await tile(host, 1).click();
    await expect(status(host)).toHaveText('Tile 2 is Moon. Find its match.', slow);
    await tile(host, 2).click();
    await expect(status(host)).toHaveText('You turned over Moon and Star, no match. Waiting for opponent.', slow);
    await expect(status(guest)).toHaveText('Host turned over Moon and Star, no match. Your turn.', slow);
    for (const page of [host, guest]) await expect(tile(page, 2)).toHaveAccessibleName('Tile 3, Star, not a match');
    // The guest may use one of them, and then the other turns back.
    await tile(guest, 2).click();
    await expect(status(guest)).toHaveText('Tile 3 is Star. Find its match.', slow);
    await expect(tile(guest, 1)).toHaveAccessibleName('Tile 2, face down');
    await tile(guest, 14).click();
    await expect(status(host)).toHaveText('Guest found the Star pair. Waiting for opponent.', slow);
    await expect(score(host)).toHaveText(['1', '1']);
    expect(stored().events.map((event: {type: string}) => event.type)).toEqual(['joined', 'moved']);
    // No answer named a tile that was face down.
    for (const body of [...sent.host, ...sent.guest]) {
      expect(body).not.toMatch(/cards|gameState/);
      const view = JSON.parse(body).gameView;
      if (view) expect(view.tiles.flatMap((symbol: number | null, i: number) => symbol === null ? [] : [i]).sort()).toEqual([...view.open, ...view.pairs.flat()].sort());
    }
  }, at());
});

test('memory match: a flip that does not arrive can be repeated, and offline says why nothing works', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'memory', async ({host, hostContext, stored}) => {
    let fail = true;
    await hostContext.route('**/v1/pilot/matches/*', route => fail && route.request().method() === 'POST' ? route.abort() : route.fallback());
    await tile(host, 7).click();
    await expect(host.locator('.match-pilot > p[role=status]')).toBeVisible();
    await expect(tile(host, 7)).toHaveAccessibleName('Tile 8, face down');
    await expect(tile(host, 7)).toBeFocused();
    fail = false;
    await hostContext.setOffline(true);
    await expect(status(host)).toHaveText('Offline.');
    await expect(tile(host, 7)).toHaveCSS('cursor', 'not-allowed');
    await tile(host, 7).click({force: true});
    await hostContext.setOffline(false);
    await expect(status(host)).toContainText('Your turn');
    expect(stored().revision).toBe(1);
    await tile(host, 7).click();
    await expect(status(host)).toHaveText(`Tile 8 is ${names[7]}. Find its match.`, slow);
    expect(stored().revision).toBe(2);
  }, middle);
});

for (const [name, mine, results, totals] of [
  ['the first player wins', 6, ['You won', 'You lost'], ['7 to 5 pairs', '5 to 7 pairs']],
  ['the second player wins', 3, ['You lost', 'You won'], ['4 to 8 pairs', '8 to 4 pairs']],
  ['six pairs each is a draw', 5, ['Draw', 'Draw'], ['6 to 6 pairs', '6 to 6 pairs']],
] as const) test(`memory match: ${name} with the whole board up, then a rematch swaps seats`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'memory', async ({host, guest, id}) => {
    await tile(host, 11).click();
    await expect(status(host)).toContainText('Find its match', slow);
    await tile(host, 23).click();
    for (const [i, page] of [host, guest].entries()) {
      await expect(dialog(page)).toContainText(results[i], slow);
      await expect(dialog(page)).toContainText(`${totals[i]}. ${page === guest ? 'Guest vs Host' : 'Host vs Guest'}. ${i ? 'You start' : 'Your opponent starts'} the rematch`);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(`${results[i]}. ${totals[i]}.`);
      await expect(page.locator('.match-pilot .memory-tile[data-face=matched]')).toHaveCount(24);
    }
    await guest.locator('.match-pilot .round-next').press('Enter');
    for (const page of [guest, host]) {
      await expect(page).toHaveURL(new RegExp(rematchId(id)), slow);
      await expect(page.locator('.match-players')).toHaveText('Guest vs Host');
      await expect(page.locator('.match-pilot .memory-tile[data-face=back]')).toHaveCount(24);
    }
    await expect(status(guest)).toHaveText('Your turn.');
    await expect(tile(guest, 0)).toBeFocused();
  }, lastPair(mine));
});

test('memory match: resigning leaves the other tiles face down', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'memory', async ({host, guest, sent}) => {
    await menu(guest, 'Resign');
    await answerConfirm(guest, true);
    for (const [page, text] of [[host, 'You won by resignation. 3 to 2 pairs.'], [guest, 'You resigned. 2 to 3 pairs.']] as const) {
      await expect(dialog(page)).toBeVisible(slow);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(text);
      await expect(page.locator('.match-pilot .memory-tile[data-face=back]')).toHaveCount(12);
    }
    expect(sent.guest.join()).not.toContain('cards');
  }, middle);
});

test('memory match: two matches at once stay apart, and both are listed in My matches and In Progress', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'memory', async ({host, id, another}) => {
    const second = await another();
    await tile(host, 7).click();
    await expect(status(host)).toContainText('Find its match', slow);
    await menu(host, 'My matches');
    await expect(host.getByRole('dialog', {name: 'My matches'}).getByRole('button', {name: /Guest/}).filter({hasText: /Your turn/})).toHaveCount(2);
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Memory/})).toHaveCount(2);
    await host.goto(`/games/memory/#match=${second}`);
    await expect(status(host)).toHaveText('Your turn.');
    await expect(host.locator('.match-pilot .memory-tile[data-face=back]')).toHaveCount(24);
    await host.goto('/');
    await host.goto(`/games/memory/#match=${id}`);
    await expect(tile(host, 7)).toHaveAccessibleName(`Tile 8, ${names[7]}`);
  }, middle);
});

test('memory match: a re-invited guest continues the same game in the same seat', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'memory', async ({host, visitor}) => {
    await menu(host, 'Re-invite guest');
    await answerConfirm(host, true);
    const panel = host.getByRole('dialog', {name: 'Re-invite guest'});
    await expect(panel.getByLabel('Invite link')).toHaveValue(/#match=.*&invite=/);
    const link = await panel.getByLabel('Invite link').inputValue();
    await panel.getByRole('button', {name: 'Close invitation'}).click();
    await expect(tile(host, 7)).toHaveAttribute('aria-disabled', 'true');
    const {page} = await visitor();
    await page.goto(link);
    await page.getByLabel('Nickname').fill('New guest');
    await page.getByRole('button', {name: 'Join match'}).click();
    await expect(status(page)).toHaveText('You turned over Diamond and Heart, no match. Waiting for opponent.', slow);
    await expect(score(page)).toHaveText(['2', '3']);
    await expect(status(host)).toContainText('Your turn', slow);
    await tile(host, 7).click();
    await expect(status(page)).toHaveText(`Host turned over ${names[7]}. Waiting for opponent.`, slow);
  }, middle);
});

test('memory match: each event is announced once, also after a lost connection', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'memory', async ({host, guest, guestContext}) => {
    await tile(host, 1).click();
    await expect(status(guest)).toHaveText('Host turned over Moon. Waiting for opponent.', slow);
    const heard = await announcements(guest), missed = 'Host turned over Moon and Star, no match. Your turn.';
    await expect(status(host)).toContainText('Find its match', slow);
    await tile(host, 2).click();
    await expect(status(guest)).toHaveText(missed, slow);
    await guestContext.setOffline(true);
    await expect(status(guest)).toHaveText('Offline.');
    await guestContext.setOffline(false);
    await expect(status(guest)).toHaveText(missed);
    await tile(guest, 3).click();
    const flipped = 'Tile 4 is Diamond. Find its match.';
    await expect(status(guest)).toHaveText(flipped, slow);
    expect((await heard()).filter(said => /turned|Tile/.test(said))).toEqual([missed, flipped]);
  }, at());
});

test('memory match: two browsers play a whole game', async ({browser, baseURL}) => {
  test.setTimeout(120_000);
  await twoPlayers(browser, baseURL, 'memory', async ({host, guest, stored}) => {
    const board = JSON.parse(stored().gameState).cards as number[];
    const pairs = Array.from({length: 12}, (_, symbol) => board.flatMap((card, i) => card === symbol ? [i] : []));
    // Each player misses once, and then finds three pairs.
    for (let turn = 0, next = 0; next < 12; turn++) {
      const page = turn % 2 ? guest : host, flip = async (i: number, then: RegExp) => {await tile(page, i).click(); await expect(status(page)).toHaveText(then, slow);};
      await expect(status(page)).toHaveText(/Your turn\.$/, slow);
      for (let found = 0; found < 3 && next < 12; found++) {
        await flip(pairs[next][0], /Find its match/);
        await flip(pairs[next][1], next === 11 ? /^(You won|You lost|Draw)/ : /You found/);
        next++;
      }
      if (turn === 1) await page.reload();
      if (next < 11) {await flip(pairs[next][0], /Find its match/); await flip(pairs[next + 1][0], /no match/);}
    }
    for (const page of [host, guest]) await expect(dialog(page)).toContainText('Draw', slow);
    expect(stored().finishReason).toBe('played');
  });
});

for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) for (const [stage, position] of [
  ['start', at()], ['middle', middle], ['end', lastPair(6)],
] as const) test(`memory match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'memory', async ({host, guest}) => {
    await Promise.all([host, guest].map(page => page.emulateMedia({reducedMotion: 'reduce'})));
    if (stage === 'end') {
      await tile(host, 11).click();
      await expect(status(host)).toContainText('Find its match', slow);
      await tile(host, 23).click();
      for (const page of [host, guest]) await dialog(page).getByRole('button', {name: 'View game'}).click(slow);
    }
    for (const page of [host, guest]) {
      const bottom = stage === 'end' ? page.locator('.match-pilot .round-next') : status(page);
      await expect(bottom).toBeVisible();
      const sound = async () => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
        expect((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
      };
      const directory = process.env.ARCADE_MATCH_VISUAL_DIR;
      if (directory) await page.screenshot({path: `${directory}/memory-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
      expect.soft(await bottom.evaluate(el => el.getBoundingClientRect().bottom + scrollY)).toBeLessThanOrEqual(size[1]);
      if (stage !== 'end') expect.soft((await tile(page, 0).boundingBox())!.width).toBeGreaterThanOrEqual(44);
      await sound();
      await page.addStyleTag({content: 'html{font-size:200%!important}'});
      await sound();
    }
  }, {...position, size});
});

for (const size of [[740, 360], [844, 390]]) test(`memory match: the finished board stays readable at ${size.join('×')}`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'memory', async ({host}) => {
    await tile(host, 11).click();
    await expect(status(host)).toContainText('Find its match', slow);
    await tile(host, 23).click();
    await dialog(host).getByRole('button', {name: 'View game'}).click(slow);
    expect((await tile(host, 0).boundingBox())!.width).toBeGreaterThanOrEqual(44);
  }, {...lastPair(6), size});
});
