import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, twoPlayers} from './fixtures/two-players';
import {best} from '../server/src/farkle/engine.mjs';
import {rematchId} from '../server/src/pilot/matches.mjs';

const slow = {timeout: 15000};
const action = (page: Page, name: string | RegExp) => page.locator('.match-pilot .ex-actions').getByRole('button', {name});
const die = (page: Page, number: number) => page.locator('.match-pilot .dice-tray').getByRole('button', {name: new RegExp(`^Die ${number},`)});
const points = (page: Page) => page.locator('.match-pilot .fk-points > div');
const status = (page: Page) => page.locator('.match-pilot .arc-message');
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}
/** Seat 1, the host, is on turn. */
const at = (more: object) => ({position: (state: any) => ({...state, ...more})});
const rolled = {dice: [1, 2, 5, 3], kept: 2, unbanked: 300, phase: 'choose', score: [3250, 4100], round: 7};
/** The guest has just lost a turn. */
const farkled = {score: [3250, 4100], round: 8, last: {kind: 'farkle', seat: 2, points: 400, dice: [2, 3, 4]}};
const nearly = {score: [9400, 9900], kept: 2, unbanked: 600, round: 30, last: {kind: 'keep', seat: 1, points: 600}};

test('farkle match: both see the dice, what was kept and what was banked, also after a refresh', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'farkle', async ({host, guest, stored}) => {
    await expect(status(host)).toHaveText('Rolled 1, 2, 5, 3. Choose scoring dice to keep.');
    await expect(status(guest)).toHaveText('Host rolled 1, 2, 5, 3. Waiting for opponent.');
    await expect(points(host)).toHaveText(['You, on turn 3250', 'Guest 4100', 'This turn 300']);
    await expect(points(guest)).toHaveText(['You 4100', 'Host, on turn 3250', 'This turn 300']);
    await expect(guest.getByRole('group', {name: 'Host’s dice'}).getByRole('button', {disabled: true})).toHaveCount(4);
    // The selection is checked here and stays on this device.
    const before = stored();
    await die(host, 2).focus();
    await host.keyboard.press('Space');
    await expect(status(host)).toHaveText('Die 2 does not score. Unselect it.');
    await expect(action(host, 'Keep dice')).toHaveAttribute('aria-disabled', 'true');
    await action(host, 'Keep dice').click({force: true});
    await host.keyboard.press('Tab');
    await die(host, 2).click();
    await die(host, 1).click();
    await die(host, 3).click();
    await expect(status(host)).toHaveText('Selected dice score 150 points.');
    expect(stored()).toEqual(before);
    await action(host, 'Keep 150 points').press('Enter');
    await expect(status(host)).toHaveText('Kept 150 points. Roll 2 dice or bank 450.', slow);
    await expect(status(guest)).toHaveText('Host kept 150 points. Waiting for opponent.', slow);
    await expect(action(host, 'Keep dice')).toBeFocused();
    await Promise.all([host.reload(), guest.reload()]);
    await expect(status(host)).toHaveText('Kept 150 points. Roll 2 dice or bank 450.');
    for (const page of [host, guest]) {
      await expect(points(page).last()).toHaveText('This turn 450');
      await expect(page.locator('.match-pilot .dice-tray .kept')).toHaveCount(4);
    }
    await action(host, 'Bank 450').click();
    await expect(status(guest)).toHaveText('Host banked 450 points. Your turn.', slow);
    await expect(status(host)).toHaveText('You banked 450 points. Waiting for opponent.');
    await expect(points(guest)).toHaveText(['You, on turn 4100', 'Host 3700', 'This turn 0']);
    await expect(action(guest, 'Roll 6 dice')).toHaveClass(/play/);
  }, at(rolled));
});

test('farkle match: both see the losing roll and the points it cost, also after a refresh', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'farkle', async ({host, guest}) => {
    const same = async () => {
      await expect(status(host)).toHaveText('Guest rolled 2, 3, 4. Guest farkled and lost 400 points. Your turn.');
      await expect(status(guest)).toHaveText('Rolled 2, 3, 4. Farkle! No dice score, so you lose 400 points. Waiting for opponent.');
      for (const [page, label] of [[host, 'Guest’s losing roll'], [guest, 'Your losing roll']] as const) {
        await expect(page.getByRole('group', {name: label}).getByRole('img')).toHaveCount(3);
        await expect(page.getByRole('img', {name: 'Die 2, value 3'})).toBeVisible();
        await expect(points(page).last()).toHaveText('Lost 400');
      }
    };
    await same();
    await Promise.all([host.reload(), guest.reload()]);
    await same();
    await action(host, 'Roll 6 dice').click();
    await expect(status(guest)).toHaveText(/^Host rolled \d(, \d){5}\./, slow);
  }, at(farkled));
});

test('farkle match: six kept dice give six new ones', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'farkle', async ({host, guest}) => {
    await die(host, 1).click();
    await die(host, 2).click();
    await action(host, 'Keep 150 points').click();
    await expect(status(host)).toHaveText('Kept 150 points. Hot dice! All six dice are available again. Roll them or bank 450.', slow);
    await expect(status(guest)).toHaveText('Host kept 150 points. Hot dice! All six dice are available again. Waiting for opponent.', slow);
    await expect(action(host, 'Roll 6 dice')).not.toHaveAttribute('aria-disabled');
  }, at({...rolled, dice: [1, 5], kept: 4}));
});

test('farkle match: reaching 10,000 ends it with the same score for both, then a rematch swaps seats', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'farkle', async ({host, guest, id}) => {
    await action(host, 'Bank 600').click();
    for (const [page, total, text, note] of [[host, '10000 to 9900', 'You won. You banked 600 points to finish. You have 10000 points and Guest has 9900.', 'Your opponent starts'],
      [guest, '9900 to 10000', 'You lost. Host banked 600 points to finish. You have 9900 points and Host has 10000.', 'You start']] as const) {
      await expect(dialog(page)).toContainText(`${total} points. ${page === guest ? 'Guest vs Host' : 'Host vs Guest'}. ${note} the rematch`, slow);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(text);
    }
    await guest.locator('.match-pilot .round-next').press('Enter');
    for (const page of [guest, host]) await expect(page).toHaveURL(new RegExp(rematchId(id)), slow);
    await expect(status(guest)).toHaveText('You start. Roll six dice. First to 10000 wins.');
    await expect(action(guest, 'Roll 6 dice')).toBeFocused();
    await expect(status(host)).toHaveText('Waiting for opponent.');
  }, at(nearly));
});

test('farkle match: a lost request keeps the selection, rolls nothing and is announced once', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'farkle', async ({host, guest, hostContext, stored}) => {
    await die(host, 1).click();
    const text = 'Selected dice score 100 points.', heard = await announcements(host), before = stored();
    await expect(status(host)).toHaveText(text);
    let drop = () => {};
    const dropped = new Promise<void>(resolve => {drop = resolve;});
    const block = async (route: any) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await dropped;
      await route.abort();
    };
    await hostContext.route('**/v1/pilot/matches/*', block);
    await action(host, 'Keep 100 points').click();
    await expect(status(host)).toHaveText('Sending…');
    await die(host, 1).focus();
    await hostContext.setOffline(true);
    drop();
    await expect(status(host)).toHaveText('Offline');
    await expect(die(host, 1)).toHaveCSS('cursor', 'not-allowed');
    await expect(action(host, /^Keep/)).toHaveCSS('cursor', 'not-allowed');
    await die(host, 1).press('Space');
    await hostContext.unroute('**/v1/pilot/matches/*', block);
    await hostContext.setOffline(false);
    await expect(status(host)).toHaveText(text);
    await expect(die(host, 1)).toBeFocused();
    await expect(die(host, 1)).toHaveAttribute('aria-pressed', 'true');
    expect((await heard()).filter(said => said === text || said === 'Offline')).toEqual([]);
    expect(stored()).toEqual(before);
    await action(host, 'Keep 100 points').click();
    await expect(status(guest)).toHaveText('Host kept 100 points. Waiting for opponent.', slow);
  }, at(rolled));
});

test('farkle match: resigning, two matches at once and a re-invited guest', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'farkle', async ({host, guest, id, another, visitor}) => {
    const second = await another();
    await action(host, 'Bank 600').click();
    await expect(dialog(guest)).toHaveCount(0);
    await expect(status(guest)).toHaveText('Host banked 600 points. Your turn.', slow);
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Farkle/})).toHaveCount(2);
    await host.goto(`/games/farkle/#match=${second}`);
    await expect(status(host)).toHaveText(/^You start\./);
    await menu(host, 'Resign');
    await answerConfirm(host, true);
    await expect(dialog(host)).toContainText('You resigned', slow);
    await dialog(host).getByRole('button', {name: 'View game'}).click();
    await expect(status(host)).toHaveText('You resigned.');
    await host.goto('/');
    await host.goto(`/games/farkle/#match=${id}`);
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
    await expect(status(page)).toHaveText('Host banked 600 points. Your turn.', slow);
    // The longest nickname stays inside its box.
    await expect(points(host).nth(1)).toContainText('WWW', slow);
    const boxes = await points(host).evaluateAll(all => all.map(el => el.getBoundingClientRect().width));
    expect(Math.max(...boxes)).toBeLessThan(200);
    expect(await host.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await action(page, 'Roll 6 dice').click();
    await expect(status(host)).toHaveText(/rolled \d(, \d){5}\./, slow);
  }, {...at({...nearly, score: [2000, 1000]}), size: [320, 640]});
});

test('farkle match: two browsers play a whole game', async ({browser, baseURL}) => {
  test.setTimeout(120_000);
  await twoPlayers(browser, baseURL, 'farkle', async ({host, guest, stored}) => {
    while (stored().outcome === null) {
      const {dice, turn, unbanked} = JSON.parse(stored().gameState), page = turn ? guest : host, {revision} = stored();
      await expect(action(page, /^Roll/)).toHaveAttribute('tabindex', '0');
      if (dice.length) {
        for (const i of best(dice)) await die(page, i + 1).click();
        await action(page, /^Keep \d/).click();
      } else await action(page, unbanked >= 300 ? /^Bank \d/ : /^Roll/).and(page.locator(':not([aria-disabled])')).click();
      await expect.poll(() => stored().revision, slow).toBe(revision + 1);
    }
    for (const page of [host, guest]) await expect(dialog(page)).toBeVisible(slow);
    expect(stored().finishReason).toBe('played');
  }, at({score: [8000, 8000]}));
});

for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768], [740, 360], [844, 390]]) for (const stage of ['start', 'choose', 'farkle', 'end'] as const)
  test(`farkle match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
    await twoPlayers(browser, baseURL, 'farkle', async ({host, guest}) => {
      if (stage === 'choose') await die(host, 2).click();
      if (stage === 'end') {
        await action(host, 'Bank 600').click();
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
        const small = await page.locator('.match-pilot :is(.dice-tray,.ex-actions) button').evaluateAll(all => Math.min(...all.map(el => el.getBoundingClientRect()).flatMap(box => [box.width, box.height])));
        expect.soft(small).toBeGreaterThanOrEqual(44);
        const sound = async () => {
          expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
          expect.soft((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
        };
        await sound();
        const directory = process.env.ARCADE_MATCH_VISUAL_DIR;
        if (directory) await page.screenshot({path: `${directory}/farkle-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
        await page.addStyleTag({content: 'html{font-size:200%!important}'});
        await sound();
        // Large text wraps the boxes instead of cutting off points and labels.
        expect.soft(await points(page).evaluateAll(all => all.filter(el => el.scrollWidth > el.clientWidth || [...el.querySelectorAll('span')].some(label => label.scrollWidth > label.clientWidth)).map(el => el.textContent))).toEqual([]);
      }
    }, {...at(stage === 'start' ? {} : stage === 'choose' ? rolled : stage === 'farkle' ? farkled : nearly), size});
  });
