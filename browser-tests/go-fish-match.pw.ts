import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, twoPlayers} from './fixtures/two-players';
import {rematchId} from '../server/src/pilot/matches.mjs';

const slow = {timeout: 15000};
const status = (page: Page) => page.locator('.match-pilot .arc-message');
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
const ranks = (page: Page) => page.getByRole('group', {name: 'Your ranks'}).getByRole('button');
const rank = (page: Page, name: string) => page.getByRole('group', {name: 'Your ranks'}).getByRole('button', {name: new RegExp(`^Ask for ${name},`)});
const top = (page: Page) => page.locator('.match-pilot .fish-top');
const books = (page: Page, name: string) => page.getByRole('list', {name, exact: true}).getByRole('listitem');
const earlier = (page: Page) => page.getByRole('region', {name: 'Earlier this turn'}).getByRole('listitem');
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}
/** Both hands, the cards to draw in order, and the books already laid down. */
function table(host: number[], guest: number[], next: number[] = [], books: number[][] = [[], []], extra = {}) {
  const used: Record<number, number> = {}, cards = (list: number[]) => list.map(rank => ({rank, suit: used[rank] = (used[rank] ?? -1) + 1}));
  return {position: () => ({hands: [cards(host), cards(guest)], deck: cards(next).reverse(), books, turn: 0, last: [], ...extra})};
}

test('go fish match: both seats follow every ask, and a drawn card stays hidden', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'go-fish', async ({host, guest, sent, stored}) => {
    await expect(status(host)).toHaveText('Ask Guest for a rank you hold.');
    await expect(status(guest)).toHaveText('Waiting for opponent.');
    await expect(top(guest)).toHaveText('Host 3 cardsStock 4');
    await expect(rank(guest, '7').first()).toBeDisabled();
    await rank(host, '7').focus();
    await host.keyboard.press('Enter');
    await expect(status(host)).toHaveText('You asked for 7s. Guest gave you 2. Ask again.', slow);
    await expect(rank(host, '7')).toHaveAccessibleName('Ask for 7, 3 in hand, just received');
    await expect(rank(host, '7')).toBeFocused();
    await expect(status(guest)).toHaveText('Host asked for 7s. You gave Host 2. Host asks again.', slow);
    await expect(rank(guest, '7')).toHaveCount(0);
    await rank(host, 'A').click();
    await expect(status(host)).toHaveText('You asked for aces. Go fish! You drew an ace, so ask again.', slow);
    await expect(status(guest)).toHaveText('Host asked for aces. Go fish! Host drew an ace, so Host asks again.', slow);
    await expect(earlier(guest)).toHaveText(['Host asked for 7s. You gave Host 2.']);
    await rank(host, 'A').click();
    await expect(status(host)).toHaveText('You asked for aces again. Go fish! You drew a queen. Waiting for opponent.', slow);
    await expect(status(guest)).toHaveText('Host asked for aces again. Go fish! Host drew a card. Your turn.', slow);
    await expect(earlier(guest)).toHaveText(['Host asked for 7s. You gave Host 2.', 'Host asked for aces. Go fish! Host drew an ace.']);
    await expect(top(guest)).toHaveText('Host 7 cardsStock 2');
    await Promise.all([host.reload(), guest.reload()]);
    await expect(status(guest)).toHaveText('Host asked for aces again. Go fish! Host drew a card. Your turn.', slow);
    await expect(earlier(guest)).toHaveCount(2);
    await expect(rank(host, 'Q')).toHaveAccessibleName('Ask for Q, 1 in hand, just received', slow);
    await rank(guest, '5').click();
    await expect(status(guest)).toHaveText('You asked for 5s. Go fish! You drew a king. Waiting for opponent.', slow);
    await expect(status(host)).toHaveText('Guest asked for 5s. Go fish! Guest drew a card. Your turn.', slow);
    await expect(earlier(host)).toHaveCount(0);
    expect(stored().events.map((event: {type: string}) => event.type)).toEqual(['joined', 'moved', 'moved']);
    expect([...sent.host, ...sent.guest].join()).not.toMatch(/hands|gameState|deck|suit/);
    // The queen was never the guest's to know, nor the king the host's.
    const shown = (bodies: string[]) => JSON.stringify(bodies.map(body => JSON.parse(body).gameView?.last ?? null)) + JSON.stringify(bodies.map(body => JSON.parse(body).gameView?.hand ?? null));
    expect(shown(sent.guest)).not.toMatch(/\b12\b/);
    expect(shown(sent.host)).not.toMatch(/\b13\b/);
  }, table([7, 1, 9], [7, 7, 5], [1, 12, 13, 4]));
});

test('go fish match: books, a refill and the focus after the last card of a rank', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'go-fish', async ({host, guest}) => {
    await rank(host, '7').focus();
    await host.keyboard.press('Enter');
    await expect(status(host)).toHaveText('You asked for 7s. Guest gave you 2. That is a book of 7s for you. Guest had no cards left, so Guest drew one. Ask again.', slow);
    await expect(rank(host, '9')).toBeFocused();
    await expect(books(host, 'Your books')).toHaveText(['7']);
    await expect(status(guest)).toHaveText('Host asked for 7s. You gave Host 2. That is a book of 7s for Host. You had no cards left, so you drew a queen. Host asks again.', slow);
    await expect(books(guest, 'Host’s books')).toHaveText(['7']);
    await expect(rank(guest, 'Q')).toHaveAccessibleName('Ask for Q, 1 in hand, just received');
    await host.keyboard.press('Enter');
    await expect(status(host)).toContainText('You drew a 3. Waiting for opponent.', slow);
  }, table([7, 7, 9], [7, 7], [12, 3, 4]));
});

test('go fish match: an empty stock, the last book and the score; a rematch swaps seats', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'go-fish', async ({host, guest, id}) => {
    await expect(top(host)).toHaveText('Guest 5 cardsStock empty');
    await rank(host, 'A').click();
    await expect(status(host)).toContainText('That is a book of aces for you. Ask again.', slow);
    await rank(host, '6').click();
    for (const [page, text, score] of [[host, 'You won', '9 books to 4'], [guest, 'You lost', '4 books to 9']] as const) {
      await expect(dialog(page)).toContainText(text, slow);
      await expect(dialog(page)).toContainText(`${score}. ${page === guest ? 'Guest vs Host' : 'Host vs Guest'}. ${page === guest ? 'You start' : 'Your opponent starts'} the rematch`);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(new RegExp(`${text}\\. ${score}\\.$`));
      await expect(ranks(page)).toHaveCount(0);
    }
    await guest.locator('.match-pilot .round-next').press('Enter');
    for (const page of [guest, host]) {
      await expect(page).toHaveURL(new RegExp(rematchId(id)), slow);
      await expect(page.locator('.match-players')).toHaveText('Guest vs Host');
      await expect(ranks(page).first()).toBeVisible();
    }
    await expect(status(guest)).toContainText('Ask Host for a rank you hold.');
    await expect(ranks(guest).first()).toBeFocused();
    await expect(status(host)).toContainText('Waiting for opponent.');
  }, table([1, 1, 6], [1, 1, 6, 6, 6], [], [[2, 3, 4, 5, 7, 8, 9], [10, 11, 12, 13]]));
});

test('go fish match: a dealt book is told to both', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'go-fish', async ({host, guest}) => {
    await expect(status(host)).toHaveText('Guest was dealt a book of kings. Ask Guest for a rank you hold.');
    await expect(status(guest)).toHaveText('You were dealt a book of kings. Waiting for opponent.');
  }, table([1, 6, 7], [2, 3, 4], [5, 5], [[], [13]]));
});

const middle = table([1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 11], [1, 2, 3, 7, 10], [8, 10, 10, 4], [[12], [13]], {last: [
  {seat: 1, rank: 3, given: 1, drew: null, made: [], refills: [], again: true}, {seat: 1, rank: 3, given: 0, drew: 10, made: [], refills: [], again: false}]});

test('go fish match: a failed ask can be repeated, and offline says why nothing works', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'go-fish', async ({host, hostContext, stored}) => {
    let fail = true;
    await hostContext.route('**/v1/pilot/matches/*', route => fail && route.request().method() === 'POST' ? route.abort() : route.fallback());
    await rank(host, 'A').click();
    await expect(host.locator('.match-pilot > p[role=status]')).toBeVisible();
    await expect(rank(host, 'A')).toBeFocused();
    await expect(rank(host, 'A')).toBeEnabled();
    fail = false;
    await hostContext.setOffline(true);
    await expect(status(host)).toHaveText('Offline.');
    await rank(host, 'A').click({force: true});
    await hostContext.setOffline(false);
    await expect(status(host)).toContainText('Your turn');
    expect(stored().revision).toBe(1);
    await rank(host, 'A').click();
    await expect(status(host)).toHaveText('You asked for aces. Guest gave you 1. Ask again.', slow);
  }, middle);
});

test('go fish match: a rank can be dragged to the opponent, and the arrow keys move in the hand', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'go-fish', async ({host}) => {
    await ranks(host).first().focus();
    await host.keyboard.press('ArrowRight');
    await expect(rank(host, '2')).toBeFocused();
    await expect(host.locator('.match-pilot .fish-cards [tabindex="0"]')).toHaveCount(1);
    const from = (await rank(host, '7').boundingBox())!, to = (await host.locator('.match-pilot [data-card-drop="ask"]').boundingBox())!;
    await host.mouse.move(from.x + 20, from.y + 20);
    await host.mouse.down();
    await host.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {steps: 6});
    await host.mouse.up();
    await expect(status(host)).toHaveText('You asked for 7s. Guest gave you 1. Ask again.', slow);
  }, middle);
});

test('go fish match: two matches at once stay apart, and both are listed', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'go-fish', async ({host, id, another}) => {
    const second = await another();
    await rank(host, 'A').click();
    await expect(rank(host, 'A')).toHaveAccessibleName(/3 in hand/, slow);
    await menu(host, 'My matches');
    await expect(host.getByRole('dialog', {name: 'My matches'}).getByRole('button', {name: /Guest/}).filter({hasText: 'Your turn'})).toHaveCount(2);
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Go Fish/})).toHaveCount(2);
    await host.goto(`/games/go-fish/#match=${second}`);
    await expect(status(host)).toContainText('Ask Guest for a rank you hold.');
    await host.goto('/');
    await host.goto(`/games/go-fish/#match=${id}`);
    await expect(rank(host, 'A')).toHaveAccessibleName(/3 in hand/);
  }, middle);
});

test('go fish match: a re-invited guest gets the same hand, and a resignation shows no more cards', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'go-fish', async ({host, visitor, sent}) => {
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
    await expect(ranks(page)).toHaveCount(5, slow);
    await menu(page, 'Resign');
    await answerConfirm(page, true);
    await expect(dialog(host)).toContainText('You won by resignation', slow);
    await dialog(host).getByRole('button', {name: 'View game'}).click();
    await expect(status(host)).toHaveText('You won by resignation.');
    await expect(rank(host, 'A')).toBeDisabled();
    for (const body of sent.host) expect(JSON.parse(body).gameView?.hand ?? []).not.toContain(10);
  }, middle);
});

test('go fish match: each event is announced once, also after a lost connection', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'go-fish', async ({host, guest, guestContext}) => {
    const heard = await announcements(guest);
    await rank(host, '7').click();
    await expect(status(guest)).toContainText('asks again', slow);
    await expect(status(host)).toContainText('Ask again', slow);
    await rank(host, '9').click();
    const last = 'Host asked for 9s. Go fish! Host drew a card. Your turn.';
    await expect(status(guest)).toHaveText(last, slow);
    await guestContext.setOffline(true);
    await expect(status(guest)).toHaveText('Offline.');
    await guestContext.setOffline(false);
    await expect(status(guest)).toHaveText(last);
    await rank(guest, '5').click();
    await expect(status(guest)).toContainText('You asked for 5s', slow);
    expect((await heard()).filter(said => said.includes('asked'))).toEqual(['Host asked for 7s. You gave Host 2. Host asks again.', last, 'You asked for 5s. Go fish! You drew a king. Waiting for opponent.']);
  }, table([7, 1, 9], [7, 7, 5], [12, 13, 4]));
});

test('go fish match: a device that missed asks is told all of them', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'go-fish', async ({host, guest, guestContext}) => {
    let away = true;
    await guestContext.route('**/v1/pilot/matches/*', route => away ? route.abort() : route.fallback());
    await guest.evaluate(() => dispatchEvent(new Event('online')));
    await expect(guest.locator('.match-pilot > p[role=status]')).toContainText('Could not refresh');
    await rank(host, '7').click();
    await expect(status(host)).toContainText('Ask again', slow);
    await rank(host, '9').click();
    await expect(status(host)).toContainText('Waiting for opponent', slow);
    away = false;
    await expect(status(guest)).toHaveText('Host asked for 7s. You gave Host 2. Host asked for 9s. Go fish! Host drew a card. Your turn.', slow);
    await expect(earlier(guest)).toHaveCount(0);
  }, table([7, 1, 9], [7, 7, 5], [12, 13, 4]));
});

test('go fish match: a drag ends when the match does', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'go-fish', async ({host, guest}) => {
    const from = (await rank(host, '7').boundingBox())!;
    await host.mouse.move(from.x + 20, from.y + 20);
    await host.mouse.down();
    await host.mouse.move(from.x + 60, from.y - 40, {steps: 4});
    await expect(host.locator('.card-drag-ghost')).toHaveCount(1);
    await menu(guest, 'Resign');
    await answerConfirm(guest, true);
    await expect(dialog(host)).toContainText('You won by resignation', slow);
    await expect(host.locator('.card-drag-ghost, .card-drag-active')).toHaveCount(0);
    await host.mouse.up();
  }, middle);
});

test('go fish match: a 32-letter name without spaces stays inside a small screen', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'go-fish', async ({host, visitor}) => {
    await menu(host, 'Re-invite guest');
    await answerConfirm(host, true);
    const panel = host.getByRole('dialog', {name: 'Re-invite guest'}), {page} = await visitor(), name = 'W'.repeat(32);
    await expect(panel.getByLabel('Invite link')).toHaveValue(/#match=.*&invite=/);
    await page.goto(await panel.getByLabel('Invite link').inputValue());
    await panel.getByRole('button', {name: 'Close invitation'}).click();
    await page.getByLabel('Nickname').fill(name);
    await page.getByRole('button', {name: 'Join match'}).click();
    await expect(top(host)).toContainText(name, slow);
    for (const text of ['', 'html{font-size:200%!important}']) {
      if (text) await host.addStyleTag({content: text});
      expect(await host.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      // Nothing runs past the edge of its panel either.
      expect(await host.locator('.match-pilot .arc-info').evaluateAll(all => all.map(el => el.scrollWidth - el.clientWidth))).toEqual([0, 0]);
    }
  }, {...middle, size: [320, 640]});
});

test('go fish match: two browsers play a whole game', async ({browser, baseURL}) => {
  test.setTimeout(120_000);
  await twoPlayers(browser, baseURL, 'go-fish', async ({host, guest, stored}) => {
    for (let step = 0; stored().outcome === null; step++) {
      const {turn, revision, gameState} = stored(), page = turn === 1 ? host : guest, held = new Set(JSON.parse(gameState).hands[turn - 1].map((card: {rank: number}) => card.rank)).size;
      await expect(ranks(page)).toHaveCount(held, slow);
      await expect(ranks(page).nth(step % held)).toBeEnabled(slow);
      await ranks(page).nth(step % held).click();
      await expect.poll(() => stored().revision, slow).toBe(revision + 1);
      if (step === 4) await Promise.all([host.reload(), guest.reload()]);
    }
    for (const page of [host, guest]) await expect(dialog(page)).toContainText(/You (won|lost)/, slow);
    expect(stored().finishReason).toBe('played');
  }, table([1, 2, 3, 4], [1, 2, 3, 4], [1, 2, 3, 4, 4, 3, 2, 1], [[5, 6, 7, 8], [9, 10, 11, 12, 13]]));
});

const start = table([1, 3, 5, 7, 9, 11, 13], [2, 4, 6, 8, 10, 12, 1], [1, 3, 5, 7, 9]);
const end = table([1, 1, 6, 6], [1, 1, 6, 6], [], [[3, 4, 5, 7, 8], [2, 9, 10, 11, 12, 13]]);
for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) for (const [stage, position] of [
  ['start', start], ['middle', middle], ['end', end],
] as const) test(`go fish match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'go-fish', async ({host, guest}) => {
    await Promise.all([host, guest].map(page => page.emulateMedia({reducedMotion: 'reduce'})));
    if (stage === 'middle') {
      await rank(host, 'A').click();
      await expect(status(guest)).toContainText('asks again', slow);
    }
    if (stage === 'end') {
      await rank(host, 'A').click();
      await expect(status(host)).toContainText('Ask again', slow);
      await rank(host, '6').click();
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
      if (directory) await page.screenshot({path: `${directory}/go-fish-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
      expect.soft(await bottom.evaluate(el => el.getBoundingClientRect().bottom + scrollY), `${stage} ${page === host ? 1 : 2}`).toBeLessThanOrEqual(size[1]);
      if (stage !== 'end') for (const box of await ranks(page).evaluateAll(all => all.map(el => el.getBoundingClientRect().toJSON()))) expect.soft(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      await sound();
      await page.addStyleTag({content: 'html{font-size:200%!important}'});
      await sound();
    }
  }, {...position, size});
});
