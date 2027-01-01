import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, twoPlayers} from './fixtures/two-players';
import {rematchId} from '../server/src/pilot/matches.mjs';
import {inOrder, meldValid, spoken, total, type Card} from '../src/games/tonk/engine';
import {unshuffled} from '../server/src/tonk/engine.mjs';

const slow = {timeout: 15000}, run = 'tonk';
const match = (page: Page) => page.locator('.match-pilot');
const status = (page: Page) => match(page).locator('.arc-message');
const button = (page: Page, name: string | RegExp) => match(page).getByRole('button', {name, exact: typeof name === 'string'});
const cards = (page: Page) => match(page).locator('.tonk-hand button');
const card = (page: Page, name: string) => match(page).locator('.tonk-hand').getByRole('button', {name: new RegExp(`^${name}(, new)?$`)});
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}
const all = unshuffled() as Card[], named = (name: string): Card => {
  const found = all.find(c => spoken(c) === name);
  if (!found) throw new Error(`No card ${name}`);
  return found;
};
type Given = {hands: [string[], string[]]; draws?: string[]; top: string; melds?: [string[][], string[][]]; stock?: 0; turn?: 0 | 1; reshuffles?: number};
/** A table with these cards. The stock gives `draws` first, and then whatever is left. */
const table = ({hands, draws = [], top, melds = [[], []], stock, turn = 0, reshuffles}: Given) => ({position: (state: any) => {
  const used = new Set([...hands.flat(), ...draws, top, ...melds.flat(2)]), rest = all.filter(c => !used.has(spoken(c)));
  // The top of the stock is the end of the list.
  const cards = [...rest, ...draws.map(named).reverse()], deck = stock === 0 ? [] : cards;
  const next = {...state, hands: hands.map(h => h.map(named)), deck, discard: [...stock === 0 ? cards : [], named(top)], melds: melds.map(side => side.map(g => g.map(named))), turn, phase: 'draw', drawnId: null, drawnDiscardId: null, last: [], end: null};
  return reshuffles === undefined ? next : {...next, reshuffles};
}, acting: turn + 1});
const usual: Given = {hands: [['7 of hearts', '7 of clubs', 'King of spades', '4 of diamonds', '9 of clubs'], ['7 of spades', '2 of hearts', '3 of clubs', 'Queen of hearts', 'Ace of spades']], draws: ['7 of diamonds', '5 of hearts'], top: '9 of hearts'};
const wait = 'Waiting for opponent.', idle = 'Your turn: draw a card.';

test('tonk match: a turn with every kind of play is told to both, and the other hand never leaves the API', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, run, async ({host, guest, sent, stored}) => {
    await expect(status(host)).toHaveText(idle);
    await expect(status(guest)).toHaveText(wait);
    await expect(match(host).locator('.tonk-opponent b')).toHaveText('Guest · 5 cards');
    await expect(match(guest).locator('.tonk-opponent b')).toHaveText('Host · 5 cards');
    const heard = await announcements(guest);
    await button(host, /^Draw stock/).click();
    await expect(status(host)).toHaveText('You drew the 7 of diamonds.', slow);
    await expect(card(host, '7 of diamonds')).toHaveAccessibleName('7 of diamonds, new');
    await expect(status(guest)).toHaveText(`Host drew from the stock. ${wait}`, slow);
    for (const name of ['7 of hearts', '7 of clubs', '7 of diamonds']) await card(host, name).click();
    await expect(status(host)).toHaveText('These cards make a meld. Laying them down leaves 23 points.');
    await button(host, 'Lay meld (3)').click();
    await expect(status(host)).toHaveText('You laid down three 7s.', slow);
    await expect(status(guest)).toHaveText(`Host laid down three 7s. ${wait}`, slow);
    await card(host, 'King of spades').click();
    await button(host, 'Discard selected').click();
    await expect(status(host)).toHaveText(`You discarded the King of spades. ${wait}`, slow);
    await expect(status(guest)).toHaveText(`Host discarded the King of spades. ${idle}`, slow);
    expect(await heard()).toEqual([`Host drew from the stock. ${wait}`, `Host laid down three 7s. ${wait}`, `Host discarded the King of spades. ${idle}`]);
    // A refresh tells the whole turn, and gives back the same table.
    await guest.reload();
    await expect(status(guest)).toHaveText(`Host drew from the stock. Host laid down three 7s. Host discarded the King of spades. ${idle}`);
    await button(guest, /^Take discard, King of spades/).click();
    await expect(status(guest)).toHaveText('You took the King of spades.', slow);
    await expect(status(host)).toHaveText(`Guest took the King of spades. ${wait}`, slow);
    await card(guest, 'King of spades').click();
    await expect(status(guest)).toHaveText('You just took the King of spades, so it cannot be discarded this turn.');
    await expect(button(guest, 'Discard selected')).toHaveAttribute('aria-disabled', 'true');
    await card(guest, 'King of spades').click();
    await card(guest, '7 of spades').click();
    await button(guest, 'Add the 7 of spades to Host’s meld, three 7s').click();
    await expect(status(guest)).toHaveText('You added the 7 of spades to Host’s meld.', slow);
    await expect(status(host)).toHaveText(`Guest added the 7 of spades to your meld. ${wait}`, slow);
    await expect(match(host).locator('.tonk-groups').first().getByRole('img', {name: 'four 7s'})).toBeVisible();
    await expect(match(guest).locator('.tonk-groups').last().getByRole('img', {name: 'four 7s'})).toBeVisible();
    // Only cards that the other player showed were ever sent.
    const ids = (names: string[]) => names.map(name => `"${named(name).id}"`), seen = {host: sent.host.join(), guest: sent.guest.join()};
    for (const id of ids(['4 of diamonds', '9 of clubs'])) expect(seen.guest).not.toContain(id);
    for (const id of ids(['2 of hearts', '3 of clubs', 'Queen of hearts', 'Ace of spades'])) expect(seen.host).not.toContain(id);
    expect(stored().outcome).toBeNull();
  }, table(usual));
});

// About 1 in 300 deals gives a player five cards worth 50 points, which ends the match at once.
const natural: Given = {hands: [['10 of hearts', 'Jack of hearts', 'Queen of hearts', 'King of hearts', '10 of clubs'], usual.hands[1]], top: '9 of hearts'};
for (const [rematch, dealt] of [['a rematch', null], ['a rematch that a natural Tonk ends', natural]] as const)
test(`tonk match: a knock asks first, and both see the hands, the reason and ${rematch}`, async ({browser, baseURL}) => {
  const given: Given = {hands: [['Ace of hearts', '2 of clubs', '3 of spades'], ['2 of hearts', '4 of clubs', 'Queen of hearts']], top: '9 of hearts'};
  await twoPlayers(browser, baseURL, run, async ({host, guest, hostContext, id, stored, store}) => {
    await button(host, 'Knock (6 points)').click();
    await expect(host.getByRole('alertdialog').filter({hasText: 'Knock with 6 points?'})).toContainText('Guest wins if their total is equal or lower.');
    await answerConfirm(host, false);
    expect(stored().outcome).toBeNull();
    await button(host, 'Knock (6 points)').click();
    await answerConfirm(host, true);
    for (const [page, result, why, other, theirs] of [
      [host, 'You won', 'You knocked with 6. Guest has 16.', 'Guest · 16 points', 'Guest’s hand: 2 of hearts, 4 of clubs, Queen of hearts'],
      [guest, 'You lost', 'Host knocked with 6. You have 16.', 'Host · 6 points', 'Host’s hand: Ace of hearts, 2 of clubs, 3 of spades'],
    ] as const) {
      await expect(dialog(page)).toContainText(result, slow);
      await expect(dialog(page)).toContainText(why);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(`${result}. ${why}`);
      await expect(match(page).locator('.tonk-opponent b')).toHaveText(other);
      await expect(match(page).getByRole('img', {name: theirs})).toBeVisible();
    }
    // The host looks for the rematch only after it has the deal for this test.
    await hostContext.setOffline(true);
    await match(guest).locator('.round-next').press('Enter');
    const next = rematchId(id);
    await expect(guest).toHaveURL(new RegExp(next), slow);
    const state = table(dealt ?? usual).position(JSON.parse(stored(next).gameState));
    store({...stored(next), turn: 1, outcome: dealt && 1, gameState: JSON.stringify(dealt ? {...state, phase: 'round-end', end: {why: 'natural', winner: 1}} : state)});
    await hostContext.setOffline(false);
    if (dealt) {
      // Only a rematch still in play opens by itself.
      await button(host, 'Open rematch').press('Enter', slow);
      await expect(dialog(host)).toContainText('Natural Tonk for Guest! Their five cards total 50.', slow);
    }
    await expect(host).toHaveURL(new RegExp(next), slow);
  }, table(given));
});

for (const [name, given, play, host, guest] of [
  ['an undercut knock', {hands: [['5 of hearts', '4 of clubs'], ['2 of hearts', '3 of clubs']], top: '9 of hearts'}, 'knock',
    'You lost. You knocked with 9. Guest has 5, which is lower: undercut!', 'You won. Host knocked with 9. You have 5, which is lower: undercut!'],
  ['a knock with equal hands', {hands: [['5 of hearts', '4 of clubs'], ['6 of hearts', '3 of clubs']], top: '9 of hearts'}, 'knock',
    'You lost. You knocked with 9. Guest has 9, and a tie goes against the player who knocked.', 'You won. Host knocked with 9. You have 9, and a tie goes against the player who knocked.'],
  ['going out', {hands: [['9 of spades'], ['2 of hearts', '3 of clubs']], top: 'King of hearts', draws: ['4 of hearts'], melds: [[['6 of spades', '7 of spades', '8 of spades']], []]}, 'out',
    'You won. You discarded the 4 of hearts. You went out with no cards left.', 'You lost. Host discarded the 4 of hearts. Host went out with no cards left.'],
  ['a stock that ran out', {hands: [['5 of hearts', '4 of clubs'], ['2 of hearts', '3 of clubs']], top: '9 of hearts', stock: 0, reshuffles: 3}, 'stock',
    'You lost. The stock ran out, so the lower hand wins. You have 9 and Guest has 5.', 'You won. The stock ran out, so the lower hand wins. You have 5 and Host has 9.'],
  ['a stock that ran out with equal hands', {hands: [['5 of hearts', '4 of clubs'], ['6 of hearts', '3 of clubs']], top: '9 of hearts', stock: 0, reshuffles: 3}, 'stock',
    'Draw. The stock ran out. Both hands total 9.', 'Draw. The stock ran out. Both hands total 9.'],
] as [string, Given, string, string, string][]) test(`tonk match: ${name} is explained to both`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, run, async ({host: one, guest: two}) => {
    if (play === 'knock') {await button(one, /^Knock/).click(); await answerConfirm(one, true);}
    else {
      if (play === 'stock') await expect(match(one).getByRole('heading', {name: 'Last stock'})).toBeVisible();
      await button(one, /^Draw stock/).click();
      if (play === 'out') {
        await card(one, '9 of spades').click();
        await button(one, /^Add the 9 of spades to your meld/).click();
        await expect(cards(one)).toHaveCount(1, slow);
        await card(one, '4 of hearts').click();
        await button(one, 'Discard selected').click();
      }
    }
    for (const [page, text] of [[one, host], [two, guest]] as const) {
      await dialog(page).getByRole('button', {name: 'View game'}).click(slow);
      await expect(status(page)).toHaveText(text);
    }
  }, table(given));
});

test('tonk match: dragging draws, melds and discards', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, run, async ({host, guest}) => {
    const drag = async (from: ReturnType<typeof match>, to: ReturnType<typeof match>) => {
      const [a, b] = [(await from.boundingBox())!, (await to.boundingBox())!];
      await host.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await host.mouse.down();
      await host.mouse.move(b.x + b.width / 2, b.y + b.height / 2, {steps: 8});
      await host.mouse.up();
    };
    await drag(button(host, /^Draw stock/), cards(host).first());
    await expect(cards(host)).toHaveCount(6, slow);
    // A click right after a drag belongs to the drag.
    await host.waitForTimeout(400);
    await card(host, '7 of hearts').click();
    await card(host, '7 of clubs').click();
    await drag(card(host, '7 of diamonds'), match(host).locator('.tonk-meld-action'));
    await expect(cards(host)).toHaveCount(3, slow);
    await drag(card(host, 'King of spades'), match(host).locator('.tonk-discard'));
    await expect(status(guest)).toHaveText(new RegExp(`Host discarded the King of spades\\. ${idle}$`), slow);
  }, {...table(usual), size: [1024, 768]});
});

test('tonk match: a lost play can be made again, and offline says why nothing works', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, run, async ({host, guest, hostContext, stored}) => {
    const block = async (route: any) => route.request().method() === 'POST' ? route.abort() : route.fallback();
    await hostContext.route('**/v1/pilot/matches/*', block);
    await hostContext.setOffline(true);
    await expect(status(host)).toHaveText('Offline');
    for (const name of [/^Stock, /, /^Discard pile/, /^Knock/]) await expect(button(host, name)).toHaveAttribute('aria-disabled', 'true');
    await button(host, /^Stock, /).click({force: true});
    await card(host, '4 of diamonds').click({force: true});
    await expect(status(host)).toHaveText('Offline');
    await hostContext.unroute('**/v1/pilot/matches/*', block);
    await hostContext.setOffline(false);
    await expect(status(host)).toHaveText(idle);
    expect(stored().revision).toBe(1);
    await button(host, /^Draw stock/).click();
    await expect(status(guest)).toHaveText(/^Host drew/, slow);
  }, table(usual));
});

test('tonk match: a knock that is still being asked when the connection drops is not sent', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, run, async ({host, hostContext, stored}) => {
    await button(host, /^Knock/).click();
    await hostContext.setOffline(true);
    await expect(status(host)).toHaveText('Offline');
    await answerConfirm(host, true);
    await hostContext.setOffline(false);
    await expect(status(host)).toHaveText(idle);
    expect(stored().revision).toBe(1);
  }, table(usual));
});

test('tonk match: a meld that fails to send keeps the focus', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, run, async ({host, hostContext}) => {
    await button(host, /^Draw stock/).click();
    await card(host, '7 of hearts').click();
    const add = button(host, 'Add the 7 of hearts to Guest’s meld, three 7s');
    await hostContext.route('**/v1/pilot/matches/*', route => route.request().method() === 'POST' ? route.abort() : route.fallback());
    const failed = host.waitForEvent('requestfailed');
    await add.press('Enter');
    await failed;
    await expect(add).not.toHaveAttribute('aria-disabled', 'true');
    await expect(add).toBeFocused();
    await hostContext.unroute('**/v1/pilot/matches/*');
  }, table({...usual, hands: [['7 of hearts', 'King of spades', '4 of diamonds', '9 of clubs'], ['2 of hearts', '3 of clubs']], draws: ['5 of hearts'], melds: [[], [['7 of spades', '7 of clubs', '7 of diamonds']]]}));
});

test('tonk match: the keyboard plays a turn and keeps its place', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, run, async ({host}) => {
    await button(host, /^Draw stock/).focus();
    await host.keyboard.press('Enter');
    await expect(cards(host)).toHaveCount(6, slow);
    await expect(match(host).locator('.tonk-hand button[tabindex="0"]')).toHaveCount(1);
    await cards(host).first().focus();
    await host.keyboard.press('ArrowRight');
    await expect(cards(host).nth(1)).toBeFocused();
    await host.keyboard.press('Enter');
    await expect(cards(host).nth(1)).toHaveAttribute('aria-pressed', 'true');
    await button(host, 'Discard selected').press('Enter');
    await expect(cards(host)).toHaveCount(5, slow);
    expect(await host.evaluate(() => document.activeElement?.closest('.match-pilot') !== null)).toBe(true);
  }, table(usual));
});

test('tonk match: resigning keeps the hands private, two matches at once and a re-invited guest', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, run, async ({host, guest, id, another, visitor, sent}) => {
    await button(host, /^Draw stock/).click();
    await card(host, '4 of diamonds').click();
    await button(host, 'Discard selected').click();
    await expect(status(guest)).toHaveText(/Your turn: draw a card\.$/, slow);
    const second = await another();
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Tonk/})).toHaveCount(2);
    await host.goto(`/games/tonk/#match=${id}`);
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
    await expect(card(page, '7 of spades')).toBeVisible(slow);
    const opponent = match(host).locator('.tonk-opponent b');
    await expect(opponent).toHaveText(`${name} · 5 cards`, slow);
    // Only the name is cut off, not the count.
    expect(await opponent.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    for (const each of [host, page]) expect(await each.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await menu(page, 'Resign');
    await answerConfirm(page, true);
    await expect(dialog(page)).toContainText('You resigned', slow);
    await dialog(page).getByRole('button', {name: 'View game'}).click();
    await expect(status(page)).toHaveText('You resigned.');
    await expect(match(page).locator('.tonk-shown')).toHaveCount(0);
    expect(sent.guest.join()).not.toContain(`"${named('King of spades').id}"`);
    expect(second).not.toBe(id);
  }, {...table(usual), size: [320, 640]});
});

test('tonk match: two browsers play a whole round', async ({browser, baseURL}) => {
  test.setTimeout(150_000);
  await twoPlayers(browser, baseURL, run, async ({host, guest, stored}) => {
    const sent = async (act: () => Promise<void>) => {
      const {revision} = stored();
      await act();
      await expect.poll(() => stored().revision, slow).toBe(revision + 1);
    };
    for (let n = 0; stored().outcome === null; n++) {
      const side = JSON.parse(stored().gameState).turn as 0 | 1, page = side ? guest : host;
      await expect(button(page, /^Draw stock/)).toBeVisible(slow);
      await sent(() => button(page, /^Draw stock/).click());
      if (stored().outcome !== null) break;
      const hand = JSON.parse(stored().gameState).hands[side] as Card[];
      await expect(cards(page)).toHaveCount(hand.length, slow);
      const three = hand.flatMap((a, i) => hand.slice(i + 1).flatMap((b, j) => hand.slice(i + j + 2).map(c => [a, b, c]))).find(meldValid);
      if (three) {
        for (const each of three) await card(page, spoken(each)).click();
        await sent(() => button(page, 'Lay meld (3)').click());
        if (stored().outcome !== null) break;
      }
      const left = JSON.parse(stored().gameState).hands[side] as Card[];
      await expect(cards(page)).toHaveCount(left.length, slow);
      if (n > 5 || total(left) < 8) {
        await sent(async () => {await button(page, /^Knock/).click(); await answerConfirm(page, true);});
        break;
      }
      await card(page, spoken(inOrder(left).at(-1)!)).click();
      await sent(() => button(page, 'Discard selected').click());
      if (n === 1) await Promise.all([host.reload(), guest.reload()]);
    }
    for (const page of [host, guest]) await expect(dialog(page)).toContainText(/You (won|lost)|Draw/, slow);
    expect(stored().finishReason).toBe('played');
  }, table({...usual, draws: undefined}));
});

/** The most that can be on the table: a full hand against a long meld. */
const full: Given = {hands: [usual.hands[0], ['Jack of hearts', 'Queen of hearts']], draws: ['7 of diamonds'], top: '9 of hearts', melds: [[], [['3 of spades', '4 of spades', '5 of spades', '6 of spades', '7 of spades']]]};
for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) for (const stage of ['start', 'middle', 'end'] as const)
  test(`tonk match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
    await twoPlayers(browser, baseURL, run, async ({host, guest}) => {
      if (stage === 'middle') {
        await button(host, /^Draw stock/).click();
        for (const name of ['7 of hearts', '7 of clubs', '7 of diamonds']) await card(host, name).click();
        await expect(status(guest)).toHaveText(/^Host drew/, slow);
      }
      if (stage === 'end') {
        await button(host, /^Knock/).click();
        await answerConfirm(host, true);
        for (const page of [host, guest]) await dialog(page).getByRole('button', {name: 'View game'}).click(slow);
      }
      for (const page of [host, guest]) {
        const last = stage === 'end' ? match(page).locator('.round-next') : status(page);
        await expect(last).toBeVisible();
        const directory = process.env.ARCADE_MATCH_VISUAL_DIR;
        if (directory) await page.screenshot({path: `${directory}/tonk-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
        const bottom = () => last.evaluate(el => el.getBoundingClientRect().bottom + scrollY);
        expect.soft(await bottom()).toBeLessThanOrEqual(size[1]);
        // CI and some phones use wider letters than this machine.
        const wide = await page.addStyleTag({content: '.tonk-match, .tonk-match *{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
        expect.soft(await bottom()).toBeLessThanOrEqual(size[1]);
        await wide.evaluate(el => (el as Element).remove());
        for (const el of await match(page).locator('button:visible').all()) {
          const box = (await el.boundingBox())!;
          expect.soft(Math.min(box.width, box.height), await el.getAttribute('aria-label') ?? '').toBeGreaterThanOrEqual(43.9);
        }
        const sound = async () => {
          expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
          expect.soft((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
        };
        await sound();
        await page.addStyleTag({content: 'html{font-size:200%!important}'});
        await sound();
      }
    }, {...table(stage === 'start' ? usual : full), size});
  });
