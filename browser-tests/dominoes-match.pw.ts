import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, slowRendering, twoPlayers} from './fixtures/two-players';
import {makeSet, options, starter} from '../server/src/dominoes/engine.mjs';
import {rematchId} from '../server/src/pilot/matches.mjs';

const slow = {timeout: 15000};
const status = (page: Page) => page.locator('.match-pilot .arc-message');
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
const hand = (page: Page) => page.locator('.match-pilot .dom-hand button');
const tile = (page: Page, name: string) => page.locator('.match-pilot .dom-hand').getByRole('button', {name: new RegExp('^' + name)});
const end = (page: Page, name: RegExp | string) => page.locator('.match-pilot .dom-ends').getByRole('button', {name});
const chain = (page: Page) => page.locator('.match-pilot .dom-table [role=img]');
const players = (page: Page) => page.locator('.match-pilot .dom-players > div');
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}
const set = makeSet(), pick = (ids: string[]) => ids.map(id => set.find(one => one.id === id)!);
/** Both hands and the chain. A chain tile such as "4-2" lies with the 4 on the left. */
function table(mine: string[], theirs: string[], line: string[] = [], extra = {}) {
  const placed = line.map(id => {const [a, b] = id.split('-').map(Number); return {a, b, id: Math.min(a, b) + '-' + Math.max(a, b)};});
  return {acting: 1, position: () => ({hands: [pick(mine), pick(theirs)], chain: placed, left: placed[0]?.a ?? null, right: placed.at(-1)?.b ?? null, turn: 0, passes: 0, last: null, ...extra})};
}
const start = table(['6-6', '0-1', '1-2', '3-5', '2-4', '0-6', '4-5'], ['5-5', '0-0', '1-3', '2-6', '3-4', '1-6', '0-2']);
const long = ['6-5', '5-5', '5-4', '4-4', '4-3', '3-3', '3-2', '2-2', '2-1', '1-1', '1-0'];
const middle = table(['0-6', '0-2', '2-4'], ['0-3', '1-6', '4-6'], long, {last: {seat: 2, kind: 'play', tile: '0-1', end: 'right'}});

test('dominoes match: either end, a choice of ends and a pass, and never the other hand', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'dominoes', async ({host, guest, sent, stored}) => {
    await expect(status(host)).toHaveText('Your turn.');
    await expect(host.locator('.match-pilot .dom-chain')).toHaveText('You open the round. Choose any tile.');
    await expect(guest.locator('.match-pilot .dom-chain')).toHaveText('Host opens the round.');
    await tile(host, '2–5').focus();
    await host.keyboard.press('Enter');
    await expect(status(host)).toHaveText('You played 2–5. Waiting for opponent.', slow);
    // The next tile takes the focus of the one that was placed.
    await expect(tile(host, '2–2')).toBeFocused();
    await expect(status(guest)).toHaveText('Host played 2–5. Your turn.', slow);
    await tile(guest, '0–0').click({force: true});
    await expect(status(guest)).toHaveText('0–0 does not match 2 or 5.');
    await tile(guest, '2–3').click();
    await expect(status(host)).toHaveText('Guest played 3–2 on the left. Your turn.', slow);
    await expect(chain(host)).toHaveAccessibleName('Chain of 2 tiles: 3–2, 2–5');
    // This tile fits both ends.
    await tile(host, '3–5').click();
    await expect(status(host)).toHaveText('3–5 fits both ends. Choose one.');
    await expect(end(host, /left: 3/)).toBeFocused();
    await host.keyboard.press('Escape');
    await expect(tile(host, '3–5')).toBeFocused();
    await host.keyboard.press('Enter');
    await end(host, /right: 5/).press('Enter');
    await expect(status(host)).toHaveText('You played 5–3 on the right. Waiting for opponent.', slow);
    await expect(tile(host, '2–2')).toBeFocused();
    await expect(status(guest)).toHaveText('Host played 5–3 on the right. No tile of yours fits, so pass.', slow);
    await Promise.all([host.reload(), guest.reload()]);
    await expect(chain(guest)).toHaveAccessibleName('Chain of 3 tiles: 3–2, 2–5, 5–3', slow);
    await end(guest, 'Pass').press('Enter');
    await expect(hand(guest).first()).toBeFocused();
    await expect(status(guest)).toHaveText('You passed. Waiting for opponent.', slow);
    await expect(status(host)).toHaveText('Guest passed. No tile of yours fits, so pass.', slow);
    await expect(players(host)).toHaveText(['▸ To play: You1 tile', 'Guest2 tiles']);
    expect(stored().revision).toBe(5);
    expect([...sent.host, ...sent.guest].join()).not.toMatch(/hands|gameState/);
    expect(sent.host.join()).not.toMatch(/"0-0"|"1-1"/);
    expect(sent.guest.join()).not.toContain('"2-2"');
  }, table(['2-5', '2-2', '3-5'], ['0-0', '1-1', '2-3']));
});

test('dominoes match: the next tile takes the focus on a busy device', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'dominoes', async ({host}) => {
    await slowRendering(host);
    await tile(host, '2–5').press('Enter');
    await expect(status(host)).toHaveText('You played 2–5. Waiting for opponent.', slow);
    await expect(tile(host, '2–2')).toBeFocused();
  }, table(['2-5', '2-2', '3-5'], ['0-0', '1-1', '2-3']));
});

for (const [name, mine, theirs, results, totals] of [
  ['the fewest pips win', ['1-1', '0-1'], ['0-4', '1-4'], ['You won', 'You lost'], [3, 9]],
  ['equal pips draw', ['1-1', '0-3'], ['0-1', '0-4'], ['Draw', 'Draw'], [5, 5]],
] as const) test(`dominoes match: two passes end the round and ${name}; a rematch deals again`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'dominoes', async ({host, guest, id, sent}) => {
    await end(host, 'Pass').click();
    await expect(end(guest, 'Pass')).toBeVisible(slow);
    await end(guest, 'Pass').click();
    for (const [i, page] of [host, guest].entries()) {
      const pips = i ? totals.toReversed() : totals, reason = `Blocked with ${pips[0]} to ${pips[1]} pips`;
      await expect(dialog(page)).toContainText(results[i], slow);
      await expect(dialog(page)).toContainText(`${reason}. ${page === guest ? 'Guest vs Host' : 'Host vs Guest'}`);
      await expect(dialog(page)).not.toContainText(/start/);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(`${i ? 'You' : 'Guest'} passed. ${reason}. ${results[i]}.`);
      await expect(players(page)).toHaveText([`You${pips[0]} pips`, `${i ? 'Host' : 'Guest'}${pips[1]} pips`]);
    }
    for (const one of theirs) expect(sent.host.join()).not.toContain(`"${one}"`);
    await guest.locator('.match-pilot .round-next').press('Enter');
    for (const page of [guest, host]) {
      await expect(page).toHaveURL(new RegExp(rematchId(id)), slow);
      await expect(page.locator('.match-players')).toHaveText('Guest vs Host');
      await expect(hand(page)).toHaveCount(7);
    }
    await expect(hand(guest).first()).toBeFocused();
    // The tiles decide who starts, not the seat.
    await expect.poll(async () => (await Promise.all([host, guest].map(page => status(page).textContent()))).sort()).toEqual(['Waiting for opponent.', 'Your turn.']);
  }, table([...mine], [...theirs], ['5-5']));
});

test('dominoes match: an empty hand wins', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'dominoes', async ({host, guest}) => {
    await tile(host, '5–6').click();
    await expect(dialog(host)).toContainText('You won', slow);
    await expect(dialog(host)).toContainText('You played 5–6 on the right.');
    await expect(dialog(guest)).toContainText('You lost', slow);
    await dialog(guest).getByRole('button', {name: 'View game'}).click();
    await expect(status(guest)).toHaveText('Host played 5–6 on the right. You lost.');
    await expect(players(guest)).toHaveText(['You1 pip', 'Host0 pips']);
  }, table(['5-6'], ['0-1'], ['4-5']));
});

test('dominoes match: a failed move can be repeated, and offline says why nothing works', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'dominoes', async ({host, hostContext, stored}) => {
    let fail = true;
    await hostContext.route('**/v1/pilot/matches/*', route => fail && route.request().method() === 'POST' ? route.abort() : route.fallback());
    await tile(host, '0–2').click();
    await expect(host.locator('.match-pilot > p[role=status]')).toBeVisible();
    await expect(tile(host, '0–2')).toBeFocused();
    await expect(hand(host)).toHaveCount(3);
    fail = false;
    await hostContext.setOffline(true);
    await expect(status(host)).toHaveText('Offline.');
    await expect(tile(host, '0–2')).toHaveCSS('cursor', 'not-allowed');
    await tile(host, '0–2').click({force: true});
    await hostContext.setOffline(false);
    await expect(status(host)).toContainText('Your turn');
    expect(stored().revision).toBe(1);
    await tile(host, '0–2').click();
    await expect(status(host)).toHaveText('You played 0–2 on the right. Waiting for opponent.', slow);
  }, middle);
});

test('dominoes match: a tile can be dragged to an end', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'dominoes', async ({host}) => {
    const from = (await tile(host, '0–6').boundingBox())!, to = (await host.locator('.match-pilot .dom-end').first().boundingBox())!;
    await host.mouse.move(from.x + 20, from.y + 20);
    await host.mouse.down();
    await host.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {steps: 6});
    await host.mouse.up();
    await expect(status(host)).toHaveText('You played 0–6 on the left. Waiting for opponent.', slow);
  }, middle);
});

test('dominoes match: two matches at once stay apart, and both are listed', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'dominoes', async ({host, id, another}) => {
    const second = await another();
    await tile(host, '0–2').click();
    await expect(hand(host)).toHaveCount(2, slow);
    await menu(host, 'My matches');
    await expect(host.getByRole('dialog', {name: 'My matches'}).getByRole('button', {name: /Guest/}).filter({hasText: /Your turn|Waiting for opponent/})).toHaveCount(2);
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Dominoes/})).toHaveCount(2);
    await host.goto(`/games/dominoes/#match=${second}`);
    await expect(hand(host)).toHaveCount(7);
    await host.goto('/');
    await host.goto(`/games/dominoes/#match=${id}`);
    await expect(hand(host)).toHaveCount(2);
  }, middle);
});

test('dominoes match: a re-invited guest gets the same hand, and a resignation shows no more', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'dominoes', async ({host, visitor, sent}) => {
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
    await expect(tile(page, '0–3')).toBeVisible(slow);
    await menu(page, 'Resign');
    await answerConfirm(page, true);
    await expect(dialog(host)).toContainText('You won by resignation', slow);
    await dialog(host).getByRole('button', {name: 'View game'}).click();
    await expect(players(host)).toHaveText(['You3 tiles', 'New guest3 tiles']);
    for (const one of ['0-3', '1-6', '4-6', 'pips']) expect(sent.host.join()).not.toContain(`"${one}"`);
  }, middle);
});

test('dominoes match: each event is announced once, also after a lost connection', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'dominoes', async ({host, guest, guestContext}) => {
    const heard = await announcements(guest), first = 'Host played 0–2 on the right. No tile of yours fits, so pass.';
    await tile(host, '0–2').click();
    await expect(status(guest)).toHaveText(first, slow);
    await guestContext.setOffline(true);
    await expect(status(guest)).toHaveText('Offline.');
    await guestContext.setOffline(false);
    await expect(status(guest)).toHaveText(first);
    await end(guest, 'Pass').click();
    await expect(status(guest)).toHaveText('You passed. Waiting for opponent.', slow);
    expect((await heard()).filter(said => /played|passed/.test(said))).toEqual([first, 'You passed. Waiting for opponent.']);
  }, table(['0-2', '2-4', '0-6'], ['0-3', '1-1', '4-4'], long));
});

test('dominoes match: two browsers play a whole round', async ({browser, baseURL}) => {
  test.setTimeout(120_000);
  await twoPlayers(browser, baseURL, 'dominoes', async ({host, guest, stored}) => {
    const opening = JSON.parse(stored().gameState);
    expect(stored().turn).toBe(starter(opening.hands) + 1);
    for (let step = 0; stored().outcome === null; step++) {
      const {turn, revision, gameState} = stored(), page = turn === 1 ? host : guest, state = JSON.parse(gameState);
      const fits = options(state, state.hands[turn - 1]), one = fits[step % fits.length];
      await expect(status(page)).toContainText(one ? 'Your turn' : 'so pass', slow);
      if (!one) await end(page, 'Pass').click();
      else {
        await tile(page, one.tile.id.replace('-', '–')).click();
        if (fits.filter(fit => fit.tile.id === one.tile.id).length > 1) await end(page, new RegExp(one.side + ':')).click();
      }
      await expect.poll(() => stored().revision, slow).toBe(revision + 1);
      if (step === 4) await Promise.all([host.reload(), guest.reload()]);
    }
    for (const page of [host, guest]) await expect(dialog(page)).toContainText(/You (won|lost)|Draw/, slow);
    expect(stored().finishReason).toBe('played');
  });
});

const last = table(['0-6'], ['0-3', '1-6', '4-6'], long);
for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) for (const [stage, position] of [
  ['start', start], ['middle', middle], ['end', last],
] as const) test(`dominoes match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'dominoes', async ({host, guest}) => {
    await Promise.all([host, guest].map(page => page.emulateMedia({reducedMotion: 'reduce'})));
    if (stage === 'end') {
      await tile(host, '0–6').click();
      await end(host, /right/).click();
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
      if (directory) await page.screenshot({path: `${directory}/dominoes-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
      expect.soft(await bottom.evaluate(el => el.getBoundingClientRect().bottom + scrollY)).toBeLessThanOrEqual(size[1]);
      if (stage !== 'end') expect.soft((await hand(page).first().boundingBox())!.width).toBeGreaterThanOrEqual(44);
      await sound();
      await page.addStyleTag({content: 'html{font-size:200%!important}'});
      await sound();
    }
  }, {...position, size});
});

test('dominoes match: an unchanged answer from the API leaves the focus on the chosen end', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'dominoes', async ({host, hostContext}) => {
    await tile(host, '0–6').click();
    await expect(end(host, /left: 6/)).toBeFocused();
    await end(host, /right: 0/).focus();
    // Without the revision the API answers at once, as it does when a wait ends without a change.
    let answers = 0;
    await hostContext.route('**/v1/pilot/matches/*', route => {
      answers++;
      const {'if-none-match': _, ...headers} = route.request().headers();
      return route.fallback({headers});
    });
    await host.evaluate(() => dispatchEvent(new Event('online')));
    await expect.poll(() => answers).toBeGreaterThan(3);
    await expect(end(host, /right: 0/)).toBeFocused();
  }, middle);
});
