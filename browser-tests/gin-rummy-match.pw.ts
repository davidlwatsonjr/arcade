import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, twoPlayers} from './fixtures/two-players';
import type {Card, Suit} from '../src/games/gin-rummy/engine';
import {arrange, deadwood} from '../server/src/gin-rummy/engine.mjs';
import {rematchId} from '../server/src/pilot/matches.mjs';

const slow = {timeout: 15000};
const status = (page: Page) => page.locator('.match-pilot .arc-message');
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
const hand = (page: Page) => page.locator('.match-pilot .gin-hand button');
const button = (page: Page, name: string | RegExp) => page.locator('.match-pilot').getByRole('button', {name, exact: true});
const group = (page: Page, name: string | RegExp) => page.locator('.match-pilot .ex-card-table').getByRole('group', {name, exact: true});
const score = (page: Page) => page.locator('.match-pilot .arc-score');
const lastRound = (page: Page) => page.locator('.match-pilot .match-last-round');
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}
async function discard(page: Page, card: string | RegExp, action = 'Discard selected') {
  await button(page, card).click();
  await button(page, action).click();
}

const suits: Record<string, Suit> = {s: '♠', h: '♥', d: '♦', c: '♣'};
/** '4s 10h' is the 4 of spades and the 10 of hearts. */
const cards = (text: string): Card[] => text.split(' ').filter(Boolean).map(item => {
  const suit = suits[item.at(-1)!], rank = Number(item.slice(0, -1));
  return {id: suit + rank, rank, suit};
});
const all = Object.keys(suits).flatMap(suit => Array.from({length: 13}, (_, at) => `${at + 1}${suit}`));
/** Three melds and a 4, so 4 deadwood. */
const four = '5s 6s 7s 9h 9d 9c 1h 2h 3h 4d';
/** Extends the spades with the 8, which leaves 4. */
const layer = '8s 10h 11h 12h 13h 6d 6h 6c 2c 2d';
/** No melds, and nothing extends `four`. Counts 73. */
const loose = '13s 13c 12d 11c 10c 7h 6d 6c 2c 2d';
/** Both hands, the top discard and the next cards of the stock. The other cards are in the stock. */
function table(mine: string, theirs: string, {top = '12c', next = '', stock: size = Infinity, ...extra}: Record<string, any> = {}) {
  const used = new Set([mine, theirs, top, next].join(' ').split(' '));
  const stock = [...cards(all.filter(card => !used.has(card)).join(' ')), ...cards(next).reverse()].slice(-size);
  return {acting: 1, position: () => ({hands: [cards(mine), cards(theirs)], stock, discard: cards(top), turn: 0, phase: 'draw', takenId: null, scores: [34, 18], round: 3, winner: null,
    starter: 0, finished: null, ...extra})};
}
const knocking = {phase: 'discard', drawnId: '♣12', top: '8c'};

test('gin rummy match: both seats see the turns, and only what they may', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'gin-rummy', async ({host, guest, sent, stored}) => {
    await expect(status(host)).toHaveText('Draw from the stock or take the discard.');
    await expect(status(guest)).toHaveText('Waiting for opponent.');
    await expect(score(guest)).toHaveText('Round 3 · You 18 · Host 34 · First to 100');
    await button(host, /^Draw stock/).press('Enter');
    await expect(status(host)).toHaveText('You drew the King of diamonds. Choose a card to discard.', slow);
    await expect(button(host, /^Draw stock/)).toBeFocused();
    await expect(status(guest)).toHaveText('Host drew from the stock. Waiting for opponent.', slow);
    await expect(guest.locator('.match-pilot .ex-card-table h2')).toHaveText('Host · 11 cards · playing');
    await host.reload();
    await expect(button(host, 'King of diamonds, just drawn')).toBeVisible(slow);
    await button(host, '6 of spades').click();
    await expect(status(host)).toHaveText('Discarding the 6 of spades leaves 26 deadwood. You need 10 or fewer to knock.');
    await expect(button(host, 'Knock')).toBeDisabled();
    await button(host, 'King of diamonds, just drawn').click();
    await expect(status(host)).toHaveText('Discarding the King of diamonds leaves 4 deadwood. You can knock.');
    await button(host, 'Discard selected').press('Enter');
    await expect(status(host)).toHaveText('You drew from the stock and discarded the King of diamonds. Waiting for opponent.', slow);
    await expect(button(host, 'Discard selected')).toBeFocused();
    await expect(status(guest)).toHaveText('Host drew from the stock and discarded the King of diamonds. Draw from the stock or take the discard.', slow);
    await button(guest, 'Take discard: King of diamonds').click();
    await expect(status(guest)).toHaveText('You took the King of diamonds. Choose another card to discard.', slow);
    await expect(status(host)).toHaveText('Guest took the King of diamonds. Waiting for opponent.', slow);
    await button(guest, 'King of diamonds, just taken').click();
    await expect(status(guest)).toHaveText('You just took the King of diamonds, so you cannot discard it this turn.');
    await expect(button(guest, 'Discard selected')).toBeDisabled();
    await discard(guest, '7 of hearts');
    await expect(status(host)).toHaveText('Guest took the King of diamonds and discarded the 7 of hearts. Draw from the stock or take the discard.', slow);
    // The next player can act only after a discard, so a draw is no event.
    expect(stored().events.map((event: {type: string}) => event.type)).toEqual(['joined', 'moved', 'moved']);
    // What the guest holds is never sent to the host, and the other way round.
    for (const body of sent.host) for (const secret of ['♠13', '♦12', '♣11', '♦6']) expect(body).not.toContain(secret);
    for (const body of sent.guest) for (const secret of ['♠5', '♥9', '♥3', '♦4']) expect(body).not.toContain(secret);
    expect([...sent.host, ...sent.guest].join()).not.toMatch(/hands|gameState|deadwood|melds/);
  }, table(four, loose, {next: '13d'}));
});

test('gin rummy match: an undercut is explained to both, and stays readable after the other starts the next round', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'gin-rummy', async ({host, guest}) => {
    await discard(host, 'Queen of clubs, just drawn', 'Knock');
    const texts = ['Undercut! You knocked with 4. Guest laid off the 8 of spades and has 4. 25 + 0 = 25 points for Guest.',
      'Undercut! Host knocked with 4. You laid off the 8 of spades and have 4. 25 + 0 = 25 points for you.'];
    for (const [at, page] of [host, guest].entries()) {
      await expect(page.getByRole('dialog', {name: at ? 'You won the round' : 'You lost the round'})).toHaveAccessibleDescription(texts[at], slow);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(texts[at]);
      await expect(group(page, 'Laid off: 8 of spades')).toBeVisible();
      await expect(group(page, 'Discard: Queen of clubs')).toBeVisible();
      await expect(group(page, /^Meld: /)).toHaveCount(5);
      await expect(page.locator('.gin-shown h2')).toHaveText([at ? 'Host · 4 deadwood' : 'Guest · 4 deadwood', 'You · 4 deadwood']);
      await expect(score(page)).toHaveText(at ? 'Round 3 · You 43 · Host 34 · First to 100' : 'Round 3 · You 34 · Guest 43 · First to 100');
    }
    await guest.locator('.match-pilot .round-next').press('Enter');
    // The host started the last round, so the guest starts this one.
    await expect(status(guest)).toHaveText('Round 4. The round 3 result is below. Draw from the stock or take the discard.', slow);
    await expect(button(guest, /^Draw stock/)).toBeFocused();
    await expect(status(host)).toHaveText('Round 4. The round 3 result is below. Waiting for opponent.', slow);
    await expect(button(host, /^Draw stock/)).toBeFocused();
    for (const [at, page] of [host, guest].entries()) {
      await expect(hand(page)).toHaveCount(10);
      await expect(lastRound(page)).toContainText(texts[at]);
      await expect(lastRound(page).getByRole('group', {name: 'Laid off: 8 of spades'})).toBeVisible();
    }
    await button(guest, /^Draw stock/).click();
    await expect(hand(guest)).toHaveCount(11, slow);
    await hand(guest).last().click();
    await button(guest, 'Discard selected').click();
    await expect(status(host)).toContainText('Guest drew from the stock and discarded', slow);
    // Later in the round it starts closed, and can be opened.
    await host.reload();
    await expect(lastRound(host).getByText(texts[0])).toBeHidden(slow);
    await lastRound(host).locator('summary').click();
    await expect(lastRound(host).getByText(texts[0])).toBeVisible();
  }, table(`${four} 12c`, layer, knocking));
});

test('gin rummy match: both can ask for the next round at once, and only one is dealt', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'gin-rummy', async ({host, guest, hostContext, guestContext, stored}) => {
    await discard(host, 'Queen of clubs, just drawn', 'Knock');
    for (const page of [host, guest]) await expect(dialog(page)).toBeVisible(slow);
    const {revision} = stored();
    // Neither request goes out before both players have pressed the button.
    let pressed = 0, both = () => {};
    const ready = new Promise<void>(resolve => {both = resolve;});
    for (const context of [hostContext, guestContext]) await context.route('**/v1/pilot/matches/*', async route => {
      if (route.request().method() === 'POST') {
        if (++pressed === 2) both();
        await ready;
      }
      await route.fallback();
    });
    await Promise.all([host, guest].map(page => dialog(page).getByRole('button', {name: 'Next round'}).click()));
    for (const page of [host, guest]) {
      await expect(score(page)).toContainText('Round 4', slow);
      await expect(page.locator('.match-pilot > p[role=status]')).toHaveCount(0);
    }
    expect(stored().revision).toBe(revision + 1);
  }, table(`${four} 12c`, loose, {...knocking, scores: [0, 18]}));
});

test('gin rummy match: a void round gives no points', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'gin-rummy', async ({host, guest}) => {
    await discard(host, 'Queen of clubs, just drawn');
    for (const page of [host, guest]) {
      await expect(page.getByRole('dialog', {name: 'No points'})).toHaveAccessibleDescription('Only two cards are left in the stock, so the round is void. No points.', slow);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(page.locator('.gin-shown')).toHaveCount(2);
      await expect(score(page)).toContainText(page === host ? 'You 34 · Guest 18' : 'You 18 · Host 34');
    }
  }, table(`${four} 12c`, loose, {...knocking, stock: 2}));
});

test('gin rummy match: gin wins the match at 100, and a rematch swaps seats', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'gin-rummy', async ({host, guest, id, stored}) => {
    await discard(host, '4 of diamonds, just drawn', 'Knock');
    for (const [page, result, told] of [[host, 'You won', 'You went gin. Guest has 73. 25 + 73 = 98 points for you'], [guest, 'You lost', 'Host went gin. You have 73. 25 + 73 = 98 points for Host']] as const) {
      await expect(dialog(page)).toContainText(result, slow);
      await expect(dialog(page)).toContainText(`${told}. ${page === guest ? 'Guest vs Host' : 'Host vs Guest'}`);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(`${told}. ${result}.`);
      await expect(page.getByRole('button', {name: 'Next round'})).toHaveCount(0);
      await expect(score(page)).toContainText(page === host ? 'You 132' : 'Host 132');
    }
    expect(stored().finishReason).toBe('played');
    await guest.locator('.match-pilot .round-next').press('Enter');
    for (const page of [guest, host]) {
      await expect(page).toHaveURL(new RegExp(rematchId(id)), slow);
      await expect(page.locator('.match-players')).toHaveText('Guest vs Host');
      await expect(hand(page)).toHaveCount(10);
      await expect(score(page)).toContainText('Round 1 · You 0');
    }
    await expect(hand(guest).first()).toBeFocused();
  }, table(four.replace('4d', '4h 4d'), loose, {...knocking, drawnId: '♦4'}));
});

test('gin rummy match: a failed knock or next round can be repeated, and offline says why nothing works', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'gin-rummy', async ({host, guest, hostContext, stored}) => {
    let fail = true;
    await hostContext.route('**/v1/pilot/matches/*', route => fail && route.request().method() === 'POST' ? route.abort() : route.fallback());
    await discard(host, 'Queen of clubs, just drawn', 'Knock');
    await expect(host.locator('.match-pilot > p[role=status]')).toBeVisible();
    await expect(button(host, 'Queen of clubs, just drawn')).toHaveAttribute('aria-pressed', 'true');
    await expect(button(host, 'Knock')).toBeFocused();
    fail = false;
    await hostContext.setOffline(true);
    await expect(status(host)).toHaveText('Offline.');
    await expect(button(host, 'Knock')).toHaveCSS('cursor', 'not-allowed');
    await button(host, 'Knock').click({force: true});
    await hostContext.setOffline(false);
    await expect(status(host)).toContainText('You can knock');
    expect(stored().revision).toBe(1);
    await button(host, 'Knock').click();
    await dialog(host).getByRole('button', {name: 'View game'}).click(slow);
    // Between rounds too.
    await hostContext.setOffline(true);
    await expect(status(host)).toContainText('Offline.');
    await expect(host.locator('.match-pilot .round-next')).toBeDisabled();
    await hostContext.setOffline(false);
    await expect(host.locator('.match-pilot .round-next')).toBeEnabled();
    // A failed request keeps the focus on the button.
    fail = true;
    await host.locator('.match-pilot .round-next').press('Enter');
    await expect(host.locator('.match-pilot > p[role=status]')).toBeVisible();
    await expect(host.locator('.match-pilot .round-next')).toBeFocused();
    await host.reload();
    // Offline with the dialog open, its button gives the focus to the one on the board.
    await expect(dialog(host)).toBeVisible(slow);
    await hostContext.setOffline(true);
    await expect(status(host)).toContainText('Offline.');
    await dialog(host).getByRole('button', {name: 'Next round'}).press('Enter');
    await expect(host.locator('.match-pilot .round-next')).toBeFocused();
    await hostContext.setOffline(false);
    await host.reload();
    await dialog(host).getByRole('button', {name: 'Next round'}).press('Enter', slow);
    await expect(host.locator('.match-pilot > p[role=status]')).toBeVisible();
    await expect(host.locator('.match-pilot .round-next')).toBeFocused();
    fail = false;
    await expect(dialog(guest)).toBeVisible(slow);
    await host.locator('.match-pilot .round-next').press('Enter');
    await expect(score(host)).toContainText('Round 4', slow);
    await expect(button(host, /^Draw stock/)).toBeFocused();
  }, table(`${four} 12c`, loose, {...knocking, scores: [0, 18]}));
});

test('gin rummy match: cards can be dragged from the stock, onto the discard pile and onto Knock', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'gin-rummy', async ({host}) => {
    async function drag(from: string | RegExp, to: ReturnType<typeof button>) {
      await button(host, from).scrollIntoViewIfNeeded();
      const a = (await button(host, from).boundingBox())!, b = (await to.boundingBox())!;
      await host.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await host.mouse.down();
      await host.mouse.move(b.x + b.width / 2, b.y + b.height / 2, {steps: 8});
      await host.mouse.up();
    }
    await drag(/^Draw stock/, hand(host).nth(4));
    await expect(hand(host)).toHaveCount(11, slow);
    await expect(status(host)).toContainText('You drew the King of diamonds');
    await drag('6 of spades', button(host, 'Knock'));
    await expect(status(host)).toContainText('You need 10 or fewer to knock.');
    await drag('King of diamonds, just drawn', button(host, /^Take discard/));
    await expect(status(host)).toHaveText('You drew from the stock and discarded the King of diamonds. Waiting for opponent.', slow);
  }, table(four, loose, {next: '13d'}));
});

test('gin rummy match: two matches at once stay apart, and both are listed', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'gin-rummy', async ({host, id, another}) => {
    const second = await another();
    await button(host, /^Draw stock/).click();
    await expect(hand(host)).toHaveCount(11, slow);
    await menu(host, 'My matches');
    await expect(host.getByRole('dialog', {name: 'My matches'}).getByRole('button', {name: /Guest/}).filter({hasText: /Your turn|Waiting for opponent/})).toHaveCount(2);
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Gin Rummy/})).toHaveCount(2);
    await host.goto(`/games/gin-rummy/#match=${second}`);
    await expect(hand(host)).toHaveCount(10);
    await host.goto('/');
    await host.goto(`/games/gin-rummy/#match=${id}`);
    await expect(hand(host)).toHaveCount(11);
  }, table(four, loose));
});

test('gin rummy match: a re-invited guest gets the same hand, and a resignation shows no more cards', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'gin-rummy', async ({host, visitor, sent}) => {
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
    await expect(button(page, 'King of spades')).toBeVisible(slow);
    await expect(hand(page)).toHaveCount(10);
    await menu(page, 'Resign');
    await answerConfirm(page, true);
    await expect(dialog(host)).toContainText('You won by resignation', slow);
    for (const body of sent.host) expect(body).not.toContain('♠13');
    await dialog(host).getByRole('button', {name: 'View game'}).click();
    await expect(hand(host)).toHaveCount(10);
    await expect(button(host, 'Knock')).toHaveCount(0);
    await expect(host.locator('.gin-shown')).toHaveCount(0);
  }, table(four, loose));
});

test('gin rummy match: each event is announced once, also after a lost connection', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'gin-rummy', async ({host, guest, guestContext}) => {
    const heard = await announcements(guest);
    await button(host, /^Draw stock/).click();
    await expect(status(guest)).toContainText('Host drew', slow);
    await expect(status(host)).toContainText('You drew', slow);
    await discard(host, 'King of diamonds, just drawn');
    const last = 'Host drew from the stock and discarded the King of diamonds. Draw from the stock or take the discard.';
    await expect(status(guest)).toHaveText(last, slow);
    await guestContext.setOffline(true);
    await expect(status(guest)).toHaveText('Offline.');
    await guestContext.setOffline(false);
    await expect(status(guest)).toHaveText(last);
    expect((await heard()).filter(said => said.includes('Host'))).toEqual(['Host drew from the stock. Waiting for opponent.', last]);
    // The dialog tells how a round ended, so the line below the board does not.
    await button(guest, /^Draw stock/).click();
    await discard(guest, 'Ace of spades, just drawn', 'Knock');
    await dialog(host).getByRole('button', {name: 'Next round'}).click(slow);
    await expect(status(guest)).toContainText('Round 4.', slow);
    expect((await heard()).filter(said => /knocked|gin|Round/.test(said))).toEqual([await status(guest).textContent()]);
  }, table(loose, four, {next: '13d 1s', scores: [0, 0]}));
});

test('gin rummy match: a player who was away is told that a round ended', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'gin-rummy', async ({host, guest, stored}) => {
    await guest.goto('about:blank');
    await discard(host, 'Queen of clubs, just drawn', 'Knock');
    await dialog(host).getByRole('button', {name: 'Next round'}).click(slow);
    await expect(score(host)).toContainText('Round 4', slow);
    await guest.goto(`/games/gin-rummy/#match=${stored().id}`);
    await expect(status(guest)).toHaveText('Round 4. The round 3 result is below. Draw from the stock or take the discard.', slow);
    await expect(lastRound(guest).getByText('Host knocked with 4.')).toBeVisible();
  }, table(`${four} 12c`, loose, {...knocking, scores: [0, 18]}));
  // The other player has already played a turn of the new round.
  const finished = {round: 2, hands: [{...arrange(cards(four)), layoffs: []}, {...arrange(cards(loose)), layoffs: []}], knocker: 1, gin: false, undercut: false, points: 69, winner: 1, last: {took: null, gave: cards('12c')[0]}};
  await twoPlayers(browser, baseURL, 'gin-rummy', async ({host}) => {
    await expect(status(host)).toHaveText('Round 2 has ended. Its result is below. Guest drew from the stock and discarded the Queen of clubs. Draw from the stock or take the discard.');
    await expect(lastRound(host).getByText('You knocked with 4.')).toBeVisible();
    await button(host, /^Draw stock/).click();
    await expect(hand(host)).toHaveCount(11, slow);
    await host.reload();
    await expect(hand(host)).toHaveCount(11, slow);
    await expect(lastRound(host).getByText('You knocked with 4.')).toBeHidden();
  }, table(four, loose, {finished, last: {took: null, gave: cards('12c')[0]}}));
});

test('gin rummy match: long names stay on the page', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'gin-rummy', async ({host, guest}) => {
    await discard(host, 'Queen of clubs, just drawn', 'Knock');
    for (const step of ['result', 'next round']) {
      if (step === 'next round') await dialog(guest).getByRole('button', {name: 'Next round'}).click(slow);
      for (const page of [host, guest]) {
        await expect(score(page)).toContainText(step === 'result' ? 'Round 3' : 'Round 4', slow);
        for (const size of ['100%', '200%']) {
          await page.evaluate(size => document.documentElement.style.setProperty('font-size', size, 'important'), size);
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${step} ${size}`).toBe(0);
        }
        await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
      }
    }
  }, {...table(`${four} 12c`, layer, knocking), size: [320, 640], names: ['W'.repeat(32), 'M'.repeat(32)]});
});

test('gin rummy match: two browsers play a whole match', async ({browser, baseURL}) => {
  test.setTimeout(150_000);
  await twoPlayers(browser, baseURL, 'gin-rummy', async ({host, guest, stored}) => {
    for (let step = 0; stored().outcome === null; step++) {
      const {turn, revision, gameState} = stored(), state = JSON.parse(gameState), ended = state.phase === 'round-end';
      const page = ended ? step % 2 ? host : guest : turn === 1 ? host : guest;
      if (ended) await dialog(page).getByRole('button', {name: 'Next round'}).click(slow);
      else if (state.phase === 'draw') {
        await expect(page.locator('.match-pilot [data-ready]')).toBeVisible(slow);
        const own = state.hands[state.turn], top = state.discard.at(-1);
        await button(page, top && deadwood([...own, top]) <= deadwood(own) ? /^Take discard/ : /^Draw stock/).click();
      } else {
        // The place of a card is only right once the drawn card is shown.
        await expect(hand(page)).toHaveCount(11, slow);
        const own: Card[] = state.hands[state.turn], left = (card: Card) => arrange(own.filter(item => item !== card)).points;
        const best = own.filter(card => card.id !== state.takenId).sort((a, b) => left(a) - left(b))[0];
        const at = await page.locator('.match-pilot .gin-hand button').evaluateAll((all, [label, suit]) => all.findIndex(el => el.querySelector('.ex-face')!.getAttribute('data-label') === label
          && el.querySelector('small')!.textContent === suit), [({1: 'A', 11: 'J', 12: 'Q', 13: 'K'} as Record<number, string>)[best.rank] ?? String(best.rank), best.suit]);
        await hand(page).nth(at).click();
        await button(page, left(best) <= 10 ? 'Knock' : 'Discard selected').click();
      }
      await expect.poll(() => stored().revision, slow).toBe(revision + 1);
      if (step === 4) await Promise.all([host.reload(), guest.reload()]);
    }
    for (const page of [host, guest]) await expect(dialog(page)).toContainText(/You (won|lost)/, slow);
    const {finishReason, gameState} = stored();
    expect([finishReason, Math.max(...JSON.parse(gameState).scores) >= 100]).toEqual(['played', true]);
  // High scores, so that the match ends within a few rounds.
  }, {position: state => ({...state, scores: [70, 75]})});
});

/** Two melds of four and one of three need the most rows. */
const widest = '1s 2s 3s 4s 9h 9d 9c 9s 11h 11d 11c';
for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) for (const [stage, position] of [
  ['start', table(four, loose, {last: {took: cards('3s')[0], gave: cards('12c')[0]}})], ['middle', table(widest, loose, {phase: 'discard', drawnId: '♠4', top: '7d'})], ['round', table(`${four} 12c`, layer, knocking)], ['end', table(`${four} 12c`, loose, {...knocking, scores: [80, 18]})],
] as const) test(`gin rummy match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'gin-rummy', async ({host, guest}) => {
    await Promise.all([host, guest].map(page => page.emulateMedia({reducedMotion: 'reduce'})));
    const over = stage === 'round' || stage === 'end';
    if (over) {
      await discard(host, 'Queen of clubs, just drawn', 'Knock');
      for (const page of [host, guest]) await dialog(page).getByRole('button', {name: 'View game'}).click(slow);
    }
    for (const page of [host, guest]) {
      const bottom = page.locator(over ? '.match-pilot .round-next' : '.match-pilot .arc-message');
      await expect(bottom).toBeVisible();
      const sound = async () => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
        expect((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
      };
      const directory = process.env.ARCADE_MATCH_VISUAL_DIR;
      if (directory) await page.screenshot({path: `${directory}/gin-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
      // The message follows the piles, hand and actions. On the smallest phones it can need a short scroll.
      const needed = over || size[0] >= 390 || size[0] >= 360 && stage === 'start' ? bottom : page.locator('.match-pilot .gin-actions');
      expect.soft(await needed.evaluate(el => el.getBoundingClientRect().bottom + scrollY)).toBeLessThanOrEqual(size[1]);
      if (!over) for (const control of [hand(page).first(), button(page, /^Draw stock/), button(page, 'Knock')]) {
        const box = (await control.boundingBox())!;
        expect.soft(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }
      await sound();
      if (stage === 'round' && page === guest) {
        // The result of the last round below the next one.
        await bottom.click();
        await expect(lastRound(page).getByText('Undercut!')).toBeVisible(slow);
        if (directory) await page.screenshot({path: `${directory}/gin-next-${size.join('x')}.png`, fullPage: true});
        await sound();
      }
      await page.addStyleTag({content: 'html{font-size:200%!important}'});
      await sound();
    }
  }, {...position, size});
});
