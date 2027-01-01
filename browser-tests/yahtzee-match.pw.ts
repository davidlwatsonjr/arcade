import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, twoPlayers} from './fixtures/two-players';
import {categories, score, total, type Card} from '../server/src/yahtzee/engine.mjs';
import {rematchId} from '../server/src/pilot/matches.mjs';

const slow = {timeout: 15000};
const status = (page: Page) => page.locator('.match-pilot .arc-message');
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
const roll = (page: Page) => page.locator('.match-pilot .yh-roll');
const die = (page: Page, n: number) => page.locator('.match-pilot .yh-dice button').nth(n - 1);
const card = (page: Page, own = true) => page.locator(`.match-pilot .yh-card${own ? '[data-own]' : ':not([data-own])'} .yh-scores`);
const category = (page: Page, name: string, own = true) => card(page, own).getByRole('button', {name: new RegExp('^' + name)});
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}
const game = (match: {gameState: string}) => JSON.parse(match.gameState);

// Everything but Chance is used. Two sixes and threes of a kind make the totals differ by seat.
const full = (sixes: number): Card => ({scores: {...Object.fromEntries(categories.map(name => [name, 0])), Chance: undefined, Sixes: sixes} as Card['scores']});
const at = (state: object) => ({position: (old: object) => ({...old, ...state})});
const lastTurn = (mine: number, theirs: number) => at({turn: 1, dice: [1, 2, 3, 4, 6], held: Array(5).fill(false), rolls: 2,
  cards: [full(mine), {scores: {...full(theirs).scores, Chance: 10}}], last: {seat: 2, category: 'Chance', dice: [1, 1, 2, 3, 3]}});
const used = {turn: 1, dice: [6, 5, 6, 5, 6], held: [true, false, true, false, true], rolls: 2,
  cards: [{scores: {Ones: 3, Yahtzee: 0, Chance: 21}}, {scores: {Twos: 6, 'Full house': 25, 'Large straight': 0}}], last: {seat: 2, category: 'Twos', dice: [2, 2, 2, 5, 6]}};

test('yahtzee match: a turn of hold, roll and score is seen by both players', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'yahtzee', async ({host, guest, stored, sent}) => {
    await expect(status(host)).toHaveText('Your turn. 3 rolls left.');
    await expect(status(guest)).toHaveText('Waiting for opponent.');
    await expect(roll(guest)).toHaveAttribute('aria-disabled', 'true');
    await roll(guest).click({force: true});
    await expect(die(host, 1)).toBeDisabled();
    await roll(host).press('Enter');
    await expect(status(host)).toHaveText(/^Rolled( [1-6]){5}\. 2 rolls left, hold or score\.$/, slow);
    await expect(roll(host)).toBeFocused();
    const first = game(stored()).dice as number[];
    await expect(status(guest)).toHaveText(`Host rolled ${first.join(' ')}, 2 rolls left. Waiting for opponent.`, slow);
    await expect(guest.getByRole('group', {name: 'Host’s dice'}).getByRole('button')).toHaveText(['Die 1', 'Die 2', 'Die 3', 'Die 4', 'Die 5'].map(name => new RegExp(name)));
    // Held dice stay on this device until they are sent with the roll.
    await die(host, 2).click(); await die(host, 5).click();
    await expect(die(host, 2)).toHaveAttribute('aria-pressed', 'true');
    expect(stored().revision).toBe(2);
    await roll(host).click();
    await expect(status(host)).toContainText('1 roll left', slow);
    const second = game(stored());
    expect([second.dice[1], second.dice[4], second.held]).toEqual([first[1], first[4], [false, true, false, false, true]]);
    await expect(die(guest, 2)).toHaveAccessibleName(`Die 2, ${first[1]}, held`, slow);
    await roll(host).press('Enter');
    await expect(status(host)).toContainText('Last roll, choose a score.', slow);
    // Roll can no longer be used, so the focus waits at the card and not on a category.
    await expect(card(host)).toBeFocused();
    const {dice} = game(stored()), points = score('Chance', dice);
    await expect(category(host, 'Chance')).toHaveAccessibleName(`Chance ${points} points`);
    await category(host, 'Chance').press('Enter');
    await expect(status(host)).toHaveText(`You scored ${points} in Chance with ${dice.join(' ')}. Waiting for opponent.`, slow);
    await expect(card(host)).toBeFocused();
    await expect(status(guest)).toHaveText(`Host scored ${points} in Chance with ${dice.join(' ')}. Your turn. 3 rolls left.`, slow);
    await guest.getByRole('group', {name: 'Scorecard shown'}).getByRole('button', {name: 'Host ' + points}).click();
    await expect(category(guest, 'Chance', false)).toHaveAccessibleName(`Chance ${points} points, used, last scored`);
    await expect(category(guest, 'Chance', false)).toBeDisabled();
    await roll(guest).click();
    // Rolling brings the player's own card back.
    await expect(card(guest)).toBeVisible();
    await expect(status(guest)).toHaveText(/^Rolled/, slow);
    expect(stored().events.map((event: {type: string}) => event.type)).toEqual(['joined', 'moved']);
    expect(sent.guest.join()).not.toContain('gameState');
  });
});

test('yahtzee match: a refresh in the middle of a turn keeps the dice and gives no extra roll', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'yahtzee', async ({host, stored}) => {
    await expect(status(host)).toHaveText('Rolled 6 5 6 5 6. 1 roll left, hold or score.');
    await die(host, 2).click();
    const before = stored();
    await host.reload();
    await expect(status(host)).toHaveText('Rolled 6 5 6 5 6. 1 roll left, hold or score.', slow);
    // The last accepted roll returns with the dice that were held for it.
    await expect(host.locator('.match-pilot .yh-dice [aria-pressed=true]')).toHaveCount(3);
    await expect(category(host, 'Full house')).toHaveAccessibleName('Full house 25 points');
    await expect(category(host, 'Twos')).toHaveAccessibleName('Twos Take 0');
    await expect(category(host, 'Ones')).toBeDisabled();
    expect(stored()).toEqual(before);
  }, at(used));
});

test('yahtzee match: a roll or score that does not arrive can be sent again, and offline says why nothing works', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'yahtzee', async ({host, hostContext, stored}) => {
    await expect(status(host)).toContainText('1 roll left');
    const before = stored();
    let fail = true;
    await hostContext.route('**/v1/pilot/matches/*', route => fail && route.request().method() === 'POST' ? route.abort() : route.fallback());
    await die(host, 2).click();
    await roll(host).click();
    await expect(host.locator('.match-pilot > p[role=status]')).toBeVisible();
    await expect(die(host, 2)).toHaveAttribute('aria-pressed', 'true');
    await category(host, 'Full house').click();
    await expect(category(host, 'Full house')).toHaveAccessibleName('Full house 25 points');
    await expect(roll(host)).not.toHaveAttribute('aria-disabled', 'true');
    expect(stored()).toEqual(before);
    fail = false;
    await hostContext.setOffline(true);
    await expect(status(host)).toHaveText(/Offline\.$/);
    await expect(roll(host)).toHaveAttribute('aria-disabled', 'true');
    await expect(roll(host)).toHaveCSS('cursor', 'not-allowed');
    await roll(host).click({force: true}); await die(host, 4).click({force: true}); await category(host, 'Sixes').click({force: true});
    await hostContext.setOffline(false);
    await expect(status(host)).toContainText('1 roll left');
    await expect(die(host, 4)).toHaveAttribute('aria-pressed', 'false');
    expect(stored()).toEqual(before);
    await category(host, 'Full house').click();
    await expect(status(host)).toHaveText('You scored 25 in Full house with 6 5 6 5 6. Waiting for opponent.', slow);
    expect(stored().revision).toBe(before.revision + 1);
  }, at(used));
});

for (const [name, mine, theirs, results, totals] of [
  ['the first player wins', 12, 6, ['You won', 'You lost'], ['28 to 16', '16 to 28']],
  ['the second player wins', 0, 18, ['You lost', 'You won'], ['16 to 28', '28 to 16']],
  ['equal totals are a draw', 0, 6, ['Draw', 'Draw'], ['16 to 16', '16 to 16']],
] as const) test(`yahtzee match: ${name} with both totals, then a rematch swaps seats`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'yahtzee', async ({host, guest, id}) => {
    await category(host, 'Chance').click();
    for (const [i, page] of [host, guest].entries()) {
      await expect(dialog(page)).toContainText(results[i], slow);
      await expect(dialog(page)).toContainText(`${totals[i]}. ${page === guest ? 'Guest vs Host' : 'Host vs Guest'}. ${i ? 'You start' : 'Your opponent starts'} the rematch`);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(`${results[i]}. ${totals[i]}.`);
      await expect(roll(page)).toHaveCount(0);
      await expect(page.locator('.match-pilot .yh-dice small')).toHaveCount(5);
      expect((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
    }
    await guest.locator('.match-pilot .round-next').press('Enter');
    for (const page of [guest, host]) {
      await expect(page).toHaveURL(new RegExp(rematchId(id)), slow);
      await expect(page.locator('.match-players')).toHaveText('Guest vs Host');
    }
    await expect(status(guest)).toHaveText('Your turn. 3 rolls left.');
    await expect(status(host)).toHaveText('Waiting for opponent.');
    await expect(roll(guest)).toBeFocused();
  }, lastTurn(mine, theirs));
});

test('yahtzee match: resigning keeps both scorecards', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'yahtzee', async ({host, guest}) => {
    await expect(status(guest)).toContainText('Host rolled');
    await menu(guest, 'Resign');
    await answerConfirm(guest, true);
    for (const [page, text] of [[host, 'You won by resignation. 24 to 31.'], [guest, 'You resigned. 31 to 24.']] as const) {
      await expect(dialog(page)).toBeVisible(slow);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(text);
      await expect(category(page, 'Sixes')).toBeDisabled();
      // The roll that was on the table stays, with the dice that were held.
      for (const [i, name] of ['Die 1, 6, held', 'Die 2, 5', 'Die 3, 6, held', 'Die 4, 5', 'Die 5, 6, held'].entries()) await expect(die(page, i + 1)).toHaveAccessibleName(name);
    }
  }, at(used));
});

test('yahtzee match: two matches at once stay apart, and both are listed in My matches and In Progress', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'yahtzee', async ({host, guest, id, another}) => {
    const second = await another();
    await category(host, 'Full house').click();
    await expect(status(guest)).toContainText('Your turn', slow);
    await menu(host, 'My matches');
    const list = host.getByRole('dialog', {name: 'My matches'});
    await expect(list.getByRole('button', {name: /Guest/}).filter({hasText: /Your turn|Waiting/})).toHaveCount(2);
    await list.getByRole('button', {name: /Your turn/}).click();
    await expect(host).toHaveURL(new RegExp(second));
    await expect(status(host)).toHaveText('Your turn. 3 rolls left.');
    await expect(category(host, 'Full house')).toHaveAccessibleName('Full house, open');
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Yahtzee/})).toHaveCount(2);
    await host.goto(`/games/yahtzee/#match=${id}`);
    await expect(category(host, 'Full house')).toHaveAccessibleName('Full house 25 points, used, last scored');
  }, at(used));
});

test('yahtzee match: a re-invited guest continues the same game in the same seat', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'yahtzee', async ({host, visitor}) => {
    await menu(host, 'Re-invite guest');
    await answerConfirm(host, true);
    const panel = host.getByRole('dialog', {name: 'Re-invite guest'});
    await expect(panel.getByLabel('Invite link')).toHaveValue(/#match=.*&invite=/);
    const link = await panel.getByLabel('Invite link').inputValue();
    await panel.getByRole('button', {name: 'Close invitation'}).click();
    await expect(roll(host)).toHaveAttribute('aria-disabled', 'true');
    const {page} = await visitor();
    await page.goto(link);
    const name = 'W'.repeat(32);
    await page.getByLabel('Nickname').fill(name);
    await page.getByRole('button', {name: 'Join match'}).click();
    await expect(status(page)).toContainText('Host rolled 6 5 6 5 6', slow);
    await expect(category(page, 'Full house')).toHaveAccessibleName('Full house 25 points, used');
    await expect(status(host)).toContainText('1 roll left', slow);
    await category(host, 'Full house').click();
    await expect(status(page)).toContainText('Your turn', slow);
    await roll(page).click();
    await expect(status(host)).toContainText(name + ' rolled', slow);
    expect(await host.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }, at(used));
});

test('yahtzee match: a roll on a second device replaces the dice held on the first', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'yahtzee', async ({host, id, visitor, stored}) => {
    const {page: second} = await visitor('host');
    await second.goto(`/games/yahtzee/#match=${id}`);
    await die(host, 2).click();
    await expect(die(host, 2)).toHaveAttribute('aria-pressed', 'true');
    await roll(second).click();
    await expect(status(host)).toContainText('Last roll', slow);
    await expect(die(host, 2)).toHaveAttribute('aria-pressed', 'false');
    await expect(status(host)).toContainText('Rolled ' + game(stored()).dice.join(' '));
  }, at(used));
});

test('yahtzee match: each event is announced once, also after a lost connection', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'yahtzee', async ({host, guest, guestContext}) => {
    await expect(status(guest)).toContainText('Host rolled');
    const heard = await announcements(guest), scored = 'Host scored 25 in Full house with 6 5 6 5 6. Your turn. 3 rolls left.';
    await category(host, 'Full house').click();
    await expect(status(guest)).toHaveText(scored, slow);
    await guestContext.setOffline(true);
    await expect(status(guest)).toHaveText(/Offline\.$/);
    await guestContext.setOffline(false);
    await expect(status(guest)).toHaveText(scored);
    expect((await heard()).filter(text => text.includes('scored'))).toEqual([scored]);
    await roll(guest).click();
    await expect(status(guest)).toHaveText(/^Rolled/, slow);
    const text = await status(guest).textContent();
    await die(guest, 1).click();
    expect((await heard()).filter(said => said !== 'Sending….')).toEqual([text]);
  }, at(used));
});

test('yahtzee match: two browsers play a whole game', async ({browser, baseURL}) => {
  test.setTimeout(120_000);
  await twoPlayers(browser, baseURL, 'yahtzee', async ({host, guest, stored}) => {
    for (let turn = 0; turn < 26; turn++) {
      const page = turn % 2 ? guest : host;
      await expect(status(page)).toContainText('Your turn', slow);
      await roll(page).click();
      await expect(status(page)).toHaveText(/^Rolled/, slow);
      if (turn === 9) {await page.reload(); await expect(status(page)).toHaveText(/^Rolled/, slow);}
      await category(page, categories[turn >> 1]).click();
    }
    for (const page of [host, guest]) await expect(dialog(page)).toBeVisible(slow);
    const {cards} = game(stored()), [first, second] = cards.map(total), {outcome, finishReason} = stored();
    expect([outcome, finishReason]).toEqual([first === second ? 'draw' : first > second ? 1 : 2, 'played']);
    await expect(dialog(host)).toContainText(`${first} to ${second}`);
  });
});

for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) for (const [stage, position] of [
  ['start', {}], ['middle', at(used)], ['end', lastTurn(12, 6)],
] as const) test(`yahtzee match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'yahtzee', async ({host, guest}) => {
    await Promise.all([host, guest].map(page => page.emulateMedia({reducedMotion: 'reduce'})));
    if (stage === 'end') {
      await category(host, 'Chance').click();
      for (const page of [host, guest]) await dialog(page).getByRole('button', {name: 'View game'}).click(slow);
    }
    for (const page of [host, guest]) {
      const last = stage === 'end' ? page.locator('.match-pilot .round-next') : status(page);
      await expect(last).toBeVisible();
      const sound = async () => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
        expect((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
      };
      const directory = process.env.ARCADE_MATCH_VISUAL_DIR;
      if (directory) await page.screenshot({path: `${directory}/yahtzee-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
      expect.soft(await last.evaluate(el => el.getBoundingClientRect().bottom + scrollY)).toBeLessThanOrEqual(size[1]);
      expect(await page.locator('.yahtzee-match button').filter({visible: true}).evaluateAll(all => Math.min(...all.map(el => Math.min(el.offsetHeight, el.offsetWidth))))).toBeGreaterThanOrEqual(44);
      await sound();
      await page.addStyleTag({content: 'html{font-size:200%!important}'});
      await sound();
    }
  }, {...position, size});
});
