import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, twoPlayers} from './fixtures/two-players';
import {fleetOf, put, sizes, water, type Fleet} from '../server/src/battleship/engine.mjs';
import {rematchId} from '../server/src/pilot/matches.mjs';

const slow = {timeout: 15000};
const status = (page: Page) => page.locator('.match-pilot .arc-message').last();
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
const enemy = (page: Page, cell: number) => page.locator('.match-pilot .enemy-fleet button').nth(cell);
const own = (page: Page, cell: number) => page.locator('.match-pilot .own-fleet button').nth(cell);
const placing = (page: Page, cell: number) => page.locator('.match-pilot .fleet-placement .ex-fleet-grid button').nth(cell);
const ready = (page: Page) => page.locator('.match-pilot .fleet-ready');
const tool = (page: Page, name: string) => page.locator('.match-pilot .fleet-tools').getByRole('button', {name});
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}

// One ship per row from the left edge. The host's rows start at the top, the guest's at the sixth.
const rows = (from: number, shots: number[] = []): Fleet => {
  const fleet = fleetOf(sizes.reduce((ships, _, id) => put(ships, id, (from + id) * 10, 'across')!, water()));
  return {...fleet, shots: fleet.shots.map((_, cell) => shots.includes(cell)), ...(shots.length ? {last: shots.at(-1)} : {})};
};
const at = (state: {fleets: Fleet[]; turn?: number}) => ({position: () => ({turn: 1, winner: null, ...state}), acting: state.turn ?? 1});
// The guest's destroyer lies at 90 and 91, and the host's at 40 and 41.
const play = at({fleets: [rows(0), rows(5)]});
const middle = at({fleets: [rows(0, [99, 0, 40, 41]), rows(5, [5, 50, 90])]});
const last = (turn: number) => at({turn, fleets: [0, 5].map(from => rows(from, sizes.flatMap((size, id) => Array.from({length: size}, (_, i) => (from + id) * 10 + i)).slice(0, -1)))});

test('battleship match: both place at once, in secret, and then the host fires first', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'battleship', async ({host, guest, stored, sent}) => {
    await expect(status(host)).toHaveText('Guest is placing ships too.');
    await expect(ready(host)).toBeDisabled();
    // By keyboard: the carrier across from the first square, then the next ship is picked.
    await placing(host, 0).focus();
    await host.keyboard.press('Enter');
    await expect(placing(host, 4)).toHaveAccessibleName('Row 1 column 5, your carrier');
    await tool(guest, 'Randomize').click();
    // Nothing is sent before Ready, and a refresh keeps the unfinished layout.
    expect(stored().revision).toBe(1);
    await host.reload();
    await expect(placing(host, 4)).toHaveAccessibleName(/^Row 1 column 5, your carrier/, slow);
    for (const cell of [10, 20, 30, 40]) await placing(host, cell).click();
    await expect(host.locator('.match-pilot .fleet-placement')).toContainText('All ships placed. Press Ready.');
    await ready(host).press('Enter');
    await expect(status(host)).toHaveText('Your fleet is ready. Guest is placing ships. Waiting for opponent.', slow);
    await expect(enemy(host, 0)).toBeFocused();
    await expect(enemy(host, 0)).toHaveAttribute('aria-disabled', 'true');
    await expect(status(guest)).toHaveText('Host is ready.', slow);
    const ships = JSON.parse(stored().gameState).fleets[0].ships as number[];
    expect(ships.map((ship, cell) => ship < 0 ? [] : cell).flat()).toEqual([0, 1, 2, 3, 4, 10, 11, 12, 13, 20, 21, 22, 30, 31, 32, 40, 41]);
    await ready(guest).click();
    await expect(status(host)).toHaveText('Fire at a square in enemy waters. Your turn.', slow);
    await expect(status(guest)).toHaveText('Waiting for opponent.', slow);
    // Neither player was sent the other's fleet.
    for (const body of [...sent.host, ...sent.guest]) {
      expect(body).not.toContain('gameState');
      const view = JSON.parse(body).gameView;
      if (view?.enemy) expect(Object.keys(view.enemy)).toEqual(['squares', 'last']);
      if (view?.enemy) expect(new Set(view.enemy.squares)).toEqual(new Set([null]));
    }
    expect(await host.evaluate(() => Object.keys(sessionStorage).filter(key => key.includes('battleship')))).toEqual([]);
  });
});

test('battleship match: a miss, a hit and a sunk ship show on both screens', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'battleship', async ({host, guest}) => {
    await enemy(host, 0).focus();
    await host.keyboard.press('Enter');
    await expect(status(host)).toHaveText('You missed. Waiting for opponent.', slow);
    await expect(enemy(host, 0)).toHaveAccessibleName('Row 1 column 1, miss, last shot');
    await expect(enemy(host, 0)).toBeFocused();
    await expect(status(guest)).toHaveText('Host missed. Your turn.', slow);
    await enemy(guest, 40).click();
    await expect(status(guest)).toHaveText('You hit a ship. Waiting for opponent.', slow);
    // The shooter is not told which ship it was.
    await expect(enemy(guest, 40)).toHaveAccessibleName('Row 5 column 1, hit, last shot');
    await expect(status(host)).toHaveText('Guest hit your destroyer. Your turn.', slow);
    await expect(own(host, 40)).toHaveAttribute('aria-label', 'Row 5 column 1, destroyer hit, last shot');
    // A square can be used once.
    await enemy(host, 0).click({force: true});
    await expect(status(host)).toHaveText('Guest hit your destroyer. Your turn.');
    await enemy(host, 99).click();
    await expect(status(guest)).toHaveText('Host missed. Your turn.', slow);
    await enemy(guest, 41).click();
    await expect(status(guest)).toHaveText('You sank the destroyer. Waiting for opponent.', slow);
    await expect(enemy(guest, 40)).toHaveAccessibleName('Row 5 column 1, destroyer sunk');
    await expect(status(host)).toHaveText('Guest sank your destroyer. Your turn.', slow);
    await expect(host.getByRole('button', {name: 'Your fleet 4 ships'})).toBeVisible();
    await guest.reload();
    await expect(enemy(guest, 41)).toHaveAccessibleName('Row 5 column 2, destroyer sunk, last shot', slow);
  }, play);
});

for (const turn of [1, 2]) test(`battleship match: seat ${turn} sinks the last ship, both fleets show, then a rematch starts with placing`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'battleship', async ({host, guest, id}) => {
    const [winner, loser, name] = turn === 1 ? [host, guest, 'Host'] : [guest, host, 'Guest'];
    await enemy(winner, turn === 1 ? 91 : 41).click();
    for (const [page, result, shot] of [[winner, 'You won', 'You sank the destroyer'], [loser, 'You lost', `${name} sank your destroyer`]] as const) {
      await expect(dialog(page)).toContainText(result, slow);
      await expect(dialog(page)).toContainText(`${shot}. ${page === guest ? 'Guest vs Host' : 'Host vs Guest'}. ${page === guest ? 'You start' : 'Your opponent starts'} the rematch`);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(`${shot}. ${result}.`);
      expect((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
    }
    await expect(enemy(loser, turn === 1 ? 41 : 91)).toHaveAccessibleName(/destroyer$/);
    await guest.locator('.match-pilot .round-next').press('Enter');
    for (const page of [guest, host]) {
      await expect(page).toHaveURL(new RegExp(rematchId(id)), slow);
      await expect(page.locator('.match-players')).toHaveText('Guest vs Host');
      await expect(page.locator('.match-pilot .fleet-placement')).toBeVisible();
      await expect(page.locator('.match-pilot .fleet-placement .ship')).toHaveCount(0);
    }
    await expect(placing(guest, 0)).toBeFocused();
  }, last(turn));
});

test('battleship match: a layout stays with its seat when both players use one tab', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'battleship', async ({host}) => {
    await placing(host, 0).click();
    await expect(host.locator('.match-pilot .fleet-placement .ship')).toHaveCount(5);
    const keys = await host.evaluate(() => Object.keys(sessionStorage).filter(key => key.includes('battleship-layout')));
    expect(keys).toEqual([expect.stringMatching(/:1$/)]);
    // The same tab as the other seat: only the seat in the key differs.
    await host.evaluate(key => {sessionStorage.setItem(key.replace(/:1$/, ':2'), sessionStorage.getItem(key)!); sessionStorage.removeItem(key);}, keys[0]);
    await host.evaluate(() => addEventListener('pagehide', () => {for (const key of Object.keys(sessionStorage)) if (key.endsWith(':1')) sessionStorage.removeItem(key);}));
    await host.reload();
    await expect(placing(host, 0)).toHaveAccessibleName('Row 1 column 1, water', slow);
  });
});

test('battleship match: resigning shows a fleet only if it was placed', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'battleship', async ({host, guest}) => {
    await tool(guest, 'Randomize').click();
    await ready(guest).click();
    await expect(status(host)).toHaveText('Guest is ready.', slow);
    await tool(host, 'Randomize').click();
    await menu(host, 'Resign');
    await answerConfirm(host, true);
    for (const [page, text] of [[host, 'You resigned.'], [guest, 'You won by resignation.']] as const) {
      await expect(dialog(page)).toBeVisible(slow);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(text);
    }
    await expect(host.locator('.enemy-fleet .ship')).toHaveCount(17);
    await expect(guest.locator('.enemy-fleet .ship')).toHaveCount(0);
  });
});

test('battleship match: Ready or a shot that does not arrive can be sent again', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'battleship', async ({host, guest, hostContext, guestContext, stored}) => {
    let fail = true;
    await hostContext.route('**/v1/pilot/matches/*', route => fail && route.request().method() === 'POST' ? route.abort() : route.fallback());
    await tool(host, 'Randomize').click();
    const layout = () => host.locator('.match-pilot .fleet-placement .ex-fleet-grid button').evaluateAll(all => all.map(square => square.classList.contains('ship')));
    const before = await layout();
    await ready(host).click();
    await expect(host.locator('.match-pilot > p[role=status]')).toBeVisible();
    expect(await layout()).toEqual(before);
    await expect(ready(host)).toBeFocused();
    fail = false;
    await ready(host).click();
    await expect(status(guest)).toHaveText('Host is ready.', slow);
    // Offline, ships can still be arranged, but not sent.
    await guestContext.setOffline(true);
    await expect(status(guest)).toHaveText('Offline.');
    await tool(guest, 'Randomize').click();
    await ready(guest).click({force: true});
    await expect(guest.locator('.match-pilot .fleet-placement .ship')).toHaveCount(17);
    await guestContext.setOffline(false);
    await expect(status(guest)).toHaveText('Host is ready.');
    expect(stored().revision).toBe(2);
    await ready(guest).click();
    await expect(status(host)).toContainText('Your turn', slow);
    fail = true;
    await enemy(host, 5).click();
    await expect(host.locator('.match-pilot > p[role=status]')).toBeVisible();
    await expect(enemy(host, 5)).toHaveAccessibleName('Row 1 column 6, unfired');
    fail = false;
    await enemy(host, 5).click();
    await expect(status(guest)).toContainText('Your turn', slow);
    expect(stored().revision).toBe(4);
  });
});

test('battleship match: two matches at once keep their own layouts and are both listed', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'battleship', async ({host, id, another}) => {
    const second = await another();
    await placing(host, 0).click();
    await menu(host, 'My matches');
    const list = host.getByRole('dialog', {name: 'My matches'});
    await expect(list.getByRole('button', {name: /Guest/}).filter({hasText: /Your turn|Waiting/})).toHaveCount(2);
    await host.goto('/');
    await host.goto(`/games/battleship/#match=${second}`);
    await expect(status(host)).toHaveText('Guest is placing ships too.');
    await expect(host.locator('.match-pilot .fleet-placement .ship')).toHaveCount(0);
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Battleship/})).toHaveCount(2);
    await host.goto(`/games/battleship/#match=${id}`);
    await expect(host.locator('.match-pilot .fleet-placement .ship')).toHaveCount(5);
  });
});

test('battleship match: a re-invited guest continues the same game in the same seat', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'battleship', async ({host, visitor}) => {
    await menu(host, 'Re-invite guest');
    await answerConfirm(host, true);
    const panel = host.getByRole('dialog', {name: 'Re-invite guest'});
    await expect(panel.getByLabel('Invite link')).toHaveValue(/#match=.*&invite=/);
    const link = await panel.getByLabel('Invite link').inputValue();
    await panel.getByRole('button', {name: 'Close invitation'}).click();
    await expect(enemy(host, 0)).toHaveAttribute('aria-disabled', 'true');
    const {page} = await visitor();
    await page.goto(link);
    await page.getByLabel('Nickname').fill('New guest');
    await page.getByRole('button', {name: 'Join match'}).click();
    await expect(status(page)).toHaveText('You sank the destroyer. Waiting for opponent.', slow);
    await expect(own(page, 90)).toHaveAttribute('aria-label', 'Row 10 column 1, destroyer hit, last shot');
    await expect(status(host)).toContainText('Your turn', slow);
    await enemy(host, 91).click();
    await expect(status(page)).toHaveText('Host sank your destroyer. Your turn.', slow);
  }, middle);
});

test('battleship match: each event is announced once, also after a lost connection', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'battleship', async ({host, guest, guestContext}) => {
    await expect(status(guest)).toHaveText('Waiting for opponent.');
    const heard = await announcements(guest), missed = 'Host missed. Your turn.';
    await enemy(host, 0).click();
    await expect(status(guest)).toHaveText(missed, slow);
    await guestContext.setOffline(true);
    await expect(status(guest)).toHaveText(/Offline\.$/);
    await guestContext.setOffline(false);
    await expect(status(guest)).toHaveText(missed);
    await guest.getByRole('button', {name: /^Your fleet/}).click();
    await expect(own(guest, 0)).toBeVisible();
    await guest.getByRole('button', {name: /^Enemy waters/}).click();
    await enemy(guest, 99).click();
    await expect(status(guest)).toHaveText('You missed. Waiting for opponent.', slow);
    expect((await heard()).filter(text => text.includes('missed'))).toEqual([missed, 'You missed. Waiting for opponent.']);
  }, play);
});

test('battleship match: two browsers play a whole game', async ({browser, baseURL}) => {
  test.setTimeout(120_000);
  await twoPlayers(browser, baseURL, 'battleship', async ({host, guest, stored}) => {
    for (const page of [host, guest]) {await tool(page, 'Randomize').click(); await ready(page).click();}
    await expect.poll(() => stored().revision, slow).toBe(3);
    const {fleets} = JSON.parse(stored().gameState) as {fleets: Fleet[]};
    const [targets, misses] = [fleets[0].ships.flatMap((ship, cell) => ship < 0 ? [] : [cell]), fleets[1].ships.flatMap((ship, cell) => ship < 0 ? [cell] : [])];
    for (const [turn, target] of targets.entries()) {
      await expect(status(host)).toContainText('Your turn', slow);
      await enemy(host, misses[turn]).click();
      await expect(status(guest)).toContainText('Your turn', slow);
      if (turn === 7) {await guest.reload(); await expect(status(guest)).toContainText('Your turn', slow);}
      await enemy(guest, target).click();
    }
    await expect(dialog(guest)).toContainText('You won', slow);
    await expect(dialog(host)).toContainText('You lost', slow);
    expect(stored().finishReason).toBe('played');
  });
});

for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) for (const [stage, position] of [
  ['start', {}], ['middle', middle], ['end', last(1)],
] as const) test(`battleship match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'battleship', async ({host, guest}) => {
    await Promise.all([host, guest].map(page => page.emulateMedia({reducedMotion: 'reduce'})));
    if (stage === 'start') await tool(host, 'Randomize').click();
    if (stage === 'end') {
      await enemy(host, 91).click();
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
      if (directory) await page.screenshot({path: `${directory}/battleship-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
      expect.soft(await bottom.evaluate(el => el.getBoundingClientRect().bottom + scrollY)).toBeLessThanOrEqual(size[1]);
      await sound();
      await page.addStyleTag({content: 'html{font-size:200%!important}'});
      await sound();
    }
  }, {...position, size});
});

for (const size of [[740, 360], [844, 390]]) test(`battleship match: squares stay large enough to tap at ${size.join('×')}`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'battleship', async ({host}) => {
    const square = host.locator('.match-pilot .ex-fleet-grid button').first();
    await expect(square).toBeVisible();
    expect((await square.boundingBox())!.width).toBeGreaterThanOrEqual(34);
    expect(await host.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }, {size});
});
