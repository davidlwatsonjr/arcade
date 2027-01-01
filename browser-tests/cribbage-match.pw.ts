import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, slowRendering, twoPlayers} from './fixtures/two-players';
import type {Card} from '../src/games/cribbage/engine';
import {rematchId} from '../server/src/pilot/matches.mjs';

const slow = {timeout: 15000};
const status = (page: Page) => page.locator('.match-pilot .arc-message');
const failure = (page: Page) => page.locator('.match-pilot > p[role=status]');
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
const hand = (page: Page) => page.locator('.match-pilot .crib-hand button');
const button = (page: Page, name: string | RegExp) => page.locator('.match-pilot').getByRole('button', {name, exact: true});
const slot = (page: Page) => page.locator('.match-pilot .crib-slot');
const score = (page: Page) => page.locator('.match-pilot .arc-score');
const lastHand = (page: Page) => page.locator('.match-pilot .match-last-round');
const nextHand = (page: Page) => page.locator('.match-pilot .round-next');
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}
async function send(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click();
  await button(page, 'Send two to crib').click();
}

/** '4S 11H' is the 4 of spades and the Jack of hearts. */
const cards = (text: string): Card[] => text.split(' ').filter(Boolean).map(item => {
  const suit = item.at(-1) as Card['suit'], rank = Number(item.slice(0, -1));
  return {id: suit + rank, rank, suit};
});
const fresh = {scores: [34, 18], round: 3, dealer: 1, winner: null, last: null, played: [], events: [], passed: [false, false], count: 0, sequence: [], news: {seat: null, steps: []}, finished: null};
/** Six cards each, before the discards. The Jack of diamonds is the starter, unless `deck` says otherwise. */
const choosing = ({deck = '1C 11D', ...extra}: Record<string, any> = {}) => ({position: (state: object) => ({...state, ...fresh, phase: 'discard', turn: 0, starter: null, crib: [], given: [[], []],
  hands: [cards('5S 5H 5D 11C 2S 4H'), cards('6S 7H 7D 8C 6D 12C')], original: [[], []], deck: cards(deck), ...extra})});
/** What is left in both hands, and the cards of the count. The host is on turn. With the 5 of clubs the host's hand scores 29, the guest's 14 and the crib 7. */
const pegging = (mine: string, theirs: string, table = '', extra: object = {}) => ({acting: 1, position: (state: object) => ({...state, ...fresh, phase: 'peg', turn: 0, starter: cards('5C')[0],
  hands: [cards(mine), cards(theirs)], original: [cards('5S 5H 5D 11C'), cards('6S 7H 7D 8C')], crib: cards('2S 4H 6D 12C'), given: [cards('2S 4H'), cards('6D 12C')], deck: cards('1C 2C'),
  sequence: cards(table), played: cards(table), last: table ? 1 : null, count: cards(table).reduce((sum, card) => sum + Math.min(card.rank, 10), 0), ...extra})});
/** The host's last card ends the hand. */
const ending = (extra = {}) => pegging('5D', '', '8C', extra);

test('cribbage match: both choose at once, and neither sees what the other sent', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, guest, sent, stored}) => {
    await expect(status(host)).toHaveText('Choose two for Guest’s crib.');
    await expect(status(guest)).toHaveText('Choose two for your crib.');
    await expect(slot(guest)).toContainText('Your cribYou deal');
    await expect(slot(host)).toContainText('Guest’s cribGuest deals');
    await button(guest, '6 of diamonds').click();
    await button(host, '2 of spades').click();
    await button(host, '4 of hearts').click();
    await button(host, 'Jack of clubs').click();
    await expect(status(host)).toHaveText('You already chose two cards. Unselect one first.');
    await expect(slot(host)).toContainText('2 of 2 chosen');
    await button(host, 'Send two to crib').press('Enter');
    await expect(status(host)).toHaveText('You sent two cards. Waiting for opponent.', slow);
    await expect(slot(host)).toContainText('2 of spades, 4 of hearts');
    await expect(hand(host)).toHaveCount(4);
    // What the guest had chosen stays chosen.
    await expect(status(guest)).toHaveText('Host has sent two cards. Choose two for your crib.', slow);
    await expect(button(guest, '6 of diamonds')).toHaveAttribute('aria-pressed', 'true');
    await send(guest, 'Queen of clubs');
    await expect(status(guest)).toHaveText('The starter is the Jack of diamonds. His heels for 2: you deal. Waiting for opponent.', slow);
    await expect(status(host)).toHaveText('The starter is the Jack of diamonds. His heels for 2: Guest deals. Your turn.', slow);
    await expect(score(host)).toContainText('You 34 · Guest 20 · Hand 3 · First to 121');
    await button(host, '5 of spades').click();
    await expect(status(guest)).toHaveText('Host played the 5 of spades. Count 5. Your turn.', slow);
    await expect(guest.locator('.match-pilot .crib-pile h2')).toHaveText('Pegging count: 5/31');
    await expect(host.locator('.match-pilot .crib-pile h2')).toHaveText('Pegging count: 5/31 · Guest plays');
    await host.reload();
    await expect(slot(host)).toContainText('2 of spades, 4 of hearts', slow);
    await expect(hand(host)).toHaveCount(3);
    expect(stored().events.map((event: {type: string}) => event.type)).toEqual(['joined', 'moved', 'moved', 'moved']);
    // Neither player gets the other's hand or discards.
    for (const body of sent.host) for (const secret of ['S6', 'H7', 'D7', 'C8', 'D6', 'C12']) expect(body).not.toContain(`"${secret}"`);
    for (const body of sent.guest) for (const secret of ['H5', 'D5', 'C11', 'S2', 'H4']) expect(body).not.toContain(`"${secret}"`);
    expect([...sent.host, ...sent.guest].join()).not.toMatch(/"(hands|crib|deck|original|gameState)"/);
  }, choosing());
});

test('cribbage match: Go is offered only when nothing fits, and the other plays on alone', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, guest}) => {
    await expect(status(host)).toHaveText('None of your cards fit under 31. Say Go.');
    await button(host, '9 of hearts, would make 34').click({force: true});
    await expect(status(host)).toHaveText('The 9 of hearts would make 34, over 31.');
    await button(host, 'Say Go').press('Enter');
    await expect(status(guest)).toHaveText('Host said Go. Your turn.', slow);
    await expect(button(guest, 'Say Go')).toBeDisabled();
    const heard = await announcements(host);
    await button(guest, '2 of hearts').press('Enter');
    await expect(status(guest)).toHaveText('You played the 2 of hearts. Count 27. Your turn.', slow);
    await expect(button(guest, '4 of diamonds')).toBeFocused();
    await expect(status(host)).toHaveText('Guest played the 2 of hearts. Count 27. Waiting for opponent.', slow);
    await button(guest, '4 of diamonds').press('Enter');
    // Each card is told once, also when the same player goes on.
    const end = 'Guest played the 4 of diamonds. Count 31. Thirty-one for 2. A new count starts. Your turn.';
    await expect(status(host)).toHaveText(end, slow);
    expect(await heard()).toEqual(['Guest played the 2 of hearts. Count 27. Waiting for opponent.', end]);
    await expect(host.getByRole('list', {name: 'Cards of the last count'}).getByRole('listitem')).toHaveCount(5);
    // After a reload the whole turn is told.
    await host.reload();
    await expect(status(host)).toHaveText('Guest played the 2 of hearts. Count 27. Guest played the 4 of diamonds. Count 31. Thirty-one for 2. A new count starts. Your turn.', slow);
    await expect(score(host)).toContainText('You 34 · Guest 20');
  }, pegging('9H 8S', '2H 4D 13D', '10C 5H 10S', {original: [cards('9H 8S 10C 3H'), cards('2H 4D 13D 10S')]}));
});

const heading = (page: Page) => page.getByRole('region', {name: 'How this hand scored'}).getByRole('heading');
test('cribbage match: both read how a hand scored, also during the next one', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, guest}) => {
    await button(host, '5 of diamonds').press('Enter');
    const texts = ['You played the 5 of diamonds. Count 13. Last card for 1. Your hand scores 29, Guest’s hand 14 and their crib 7.',
      'Host played the 5 of diamonds. Count 13. Last card for 1. Host’s hand scores 29, your hand 14 and your crib 7.'];
    const headings = [['Your hand · 29', 'Guest’s hand · 14', 'Guest’s crib · 7', 'You pegged · 1'], ['Host’s hand · 29', 'Your hand · 14', 'Your crib · 7', 'Host pegged · 1']];
    for (const [at, page] of [host, guest].entries()) {
      await expect(page.getByRole('dialog', {name: 'Hand complete'})).toHaveAccessibleDescription(texts[at], slow);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(texts[at]);
      await expect(heading(page)).toHaveText(headings[at]);
      await expect(page.locator('.match-pilot .crib-row')).toHaveCount(3);
      await expect(score(page)).toContainText(at ? 'You 39 · Host 64' : 'You 64 · Guest 39');
    }
    await nextHand(guest).press('Enter');
    for (const [at, page] of [host, guest].entries()) {
      // The guest dealt the last hand.
      await expect(status(page)).toHaveText(`Hand 4. The result of hand 3 is below. Choose two for ${at ? 'Host’s' : 'your'} crib.`, slow);
      await expect(hand(page).first()).toBeFocused();
      await expect(lastHand(page).getByText(texts[at])).toBeVisible();
      await expect(heading(page)).toHaveText(headings[at]);
    }
    for (const page of [host, guest]) {
      await hand(page).nth(0).click();
      await hand(page).nth(1).click();
      await button(page, 'Send two to crib').click();
      await expect(hand(page)).toHaveCount(4, slow);
    }
    await expect(status(host)).toContainText('The starter is', slow);
    await host.reload();
    await expect(lastHand(host).getByText(texts[0])).toBeHidden(slow);
    await lastHand(host).locator('summary').click();
    await expect(lastHand(host).getByText(texts[0])).toBeVisible();
  }, ending());
});

test('cribbage match: both can ask for the next hand at once, and only one is dealt', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, guest, hostContext, guestContext, stored}) => {
    await button(host, '5 of diamonds').click();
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
    await Promise.all([host, guest].map(page => dialog(page).getByRole('button', {name: 'Next hand'}).click()));
    for (const page of [host, guest]) {
      await expect(score(page)).toContainText('Hand 4', slow);
      await expect(failure(page)).toHaveCount(0);
    }
    expect(stored().revision).toBe(revision + 1);
  }, ending());
});

test('cribbage match: 121 while pegging wins at once, and a rematch swaps seats', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, guest, id, stored, sent}) => {
    await button(host, '7 of hearts').click();
    for (const [page, result, told] of [[host, 'You won', 'You'], [guest, 'You lost', 'Host']] as const) {
      await expect(dialog(page)).toContainText(result, slow);
      await expect(dialog(page)).toContainText(`${told} played the 7 of hearts. Count 15. Fifteen for 2. ${page === guest ? 'Guest vs Host' : 'Host vs Guest'}`);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(`${told} played the 7 of hearts. Count 15. Fifteen for 2. ${result}.`);
      await expect(page.getByRole('button', {name: 'Next hand'})).toHaveCount(0);
      await expect(heading(page)).toHaveText([`${told} pegged · 2`]);
      // The winning cards stay on the table.
      await expect(page.locator('.match-pilot .crib-pile').getByRole('listitem')).toHaveCount(2);
      await expect(score(page)).toContainText(page === host ? 'You 121 · Guest 120' : 'You 120 · Host 121');
    }
    expect(stored().finishReason).toBe('played');
    // Cards that were not played or counted stay hidden.
    for (const body of sent.guest) expect(body).not.toContain('"S1"');
    for (const body of sent.host) expect(body).not.toContain('"C1"');
    await nextHand(guest).press('Enter');
    for (const page of [guest, host]) {
      await expect(page).toHaveURL(new RegExp(rematchId(id)), slow);
      await expect(page.locator('.match-players')).toHaveText('Guest vs Host');
      await expect(hand(page)).toHaveCount(6);
      await expect(score(page)).toContainText('You 0 · ');
    }
    await expect(hand(guest).first()).toBeFocused();
  }, pegging('7H 1S', '1C', '8C', {scores: [119, 120], original: [cards('7H 1S 5D 11C'), cards('6S 7D 1C 8C')]}));
});

test('cribbage match: the next card, or the game after the last one, takes the focus on a busy device', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, guest}) => {
    await slowRendering(host);
    await button(host, '5 of diamonds').press('Enter');
    await expect(hand(host)).toHaveCount(1, slow);
    await expect(button(host, 'Jack of clubs')).toBeFocused();
    await button(guest, '8 of clubs').click();
    await expect(status(host)).toContainText('Your turn.', slow);
    await button(host, 'Jack of clubs').press('Enter');
    await expect(hand(host)).toHaveCount(0, slow);
    await expect(host.locator('.crib-match')).toBeFocused();
  }, pegging('5D 11C', '8C 7D'));
});

test('cribbage match: failed requests can be repeated, and offline says why nothing works', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, guest, hostContext, stored}) => {
    let fail = true;
    await hostContext.route('**/v1/pilot/matches/*', route => fail && route.request().method() === 'POST' ? route.abort() : route.fallback());
    await send(host, '2 of spades', '4 of hearts');
    await expect(failure(host)).toBeVisible();
    await expect(button(host, '2 of spades')).toHaveAttribute('aria-pressed', 'true');
    await expect(button(host, 'Send two to crib')).toBeFocused();
    await hostContext.setOffline(true);
    await expect(status(host)).toHaveText('Offline.');
    await expect(button(host, '2 of spades')).toHaveAttribute('aria-pressed', 'true');
    await expect(button(host, 'Send two to crib')).toHaveCSS('cursor', 'not-allowed');
    await expect(hand(host).first()).toHaveCSS('cursor', 'not-allowed');
    await button(host, 'Send two to crib').click({force: true});
    await hostContext.setOffline(false);
    await expect(status(host)).toHaveText('Choose two for Guest’s crib.');
    expect(stored().revision).toBe(1);
    fail = false;
    await button(host, 'Send two to crib').click();
    await expect(hand(host)).toHaveCount(4, slow);
    await send(guest, '6 of diamonds', 'Queen of clubs');
    await expect(status(host)).toContainText('Your turn.', slow);
    fail = true;
    await button(host, '5 of hearts').press('Enter');
    await expect(failure(host)).toBeVisible();
    await expect(button(host, '5 of hearts')).toBeFocused();
  }, choosing());
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, guest, hostContext}) => {
    await button(host, '5 of diamonds').click();
    await dialog(host).getByRole('button', {name: 'View game'}).click(slow);
    await hostContext.setOffline(true);
    await expect(status(host)).toContainText('their crib 7. Offline.');
    await expect(nextHand(host)).toBeDisabled();
    await hostContext.setOffline(false);
    await expect(nextHand(host)).toBeEnabled();
    let fail = true;
    await hostContext.route('**/v1/pilot/matches/*', route => fail && route.request().method() === 'POST' ? route.abort() : route.fallback());
    await nextHand(host).press('Enter');
    await expect(failure(host)).toBeVisible();
    await expect(nextHand(host)).toBeFocused();
    await host.reload();
    // Offline with the dialog open, its button gives the focus to the one on the board.
    await expect(dialog(host)).toBeVisible(slow);
    await hostContext.setOffline(true);
    await expect(status(host)).toContainText('Offline.');
    await dialog(host).getByRole('button', {name: 'Next hand'}).press('Enter');
    await expect(nextHand(host)).toBeFocused();
    await hostContext.setOffline(false);
    await host.reload();
    await dialog(host).getByRole('button', {name: 'Next hand'}).press('Enter', slow);
    await expect(failure(host)).toBeVisible();
    await expect(nextHand(host)).toBeFocused();
    fail = false;
    await expect(dialog(guest)).toBeVisible(slow);
    await nextHand(host).press('Enter');
    await expect(score(host)).toContainText('Hand 4', slow);
    await expect(hand(host).first()).toBeFocused();
  }, ending());
});

test('cribbage match: cards can be dragged to the crib and to the count', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, guest}) => {
    async function drag(page: Page, from: string, to: string) {
      await button(page, from).scrollIntoViewIfNeeded();
      const a = (await button(page, from).boundingBox())!, b = (await page.locator('.match-pilot ' + to).boundingBox())!;
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, {steps: 8});
      await page.mouse.up();
    }
    await drag(host, '2 of spades', '.crib-slot');
    await drag(host, '4 of hearts', '.crib-slot');
    await expect(slot(host)).toContainText('2 of 2 chosen');
    await button(host, 'Send two to crib').click();
    await send(guest, '6 of diamonds', 'Queen of clubs');
    await expect(status(host)).toContainText('Your turn.', slow);
    await drag(host, '5 of spades', '.crib-pile');
    await expect(status(host)).toHaveText('You played the 5 of spades. Count 5. Waiting for opponent.', slow);
  }, choosing());
});

test('cribbage match: two matches at once stay apart, and both are listed', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, id, another}) => {
    const second = await another();
    await send(host, '2 of spades', '4 of hearts');
    await expect(hand(host)).toHaveCount(4, slow);
    await menu(host, 'My matches');
    await expect(host.getByRole('dialog', {name: 'My matches'}).getByRole('button', {name: /Guest/}).filter({hasText: /Your turn|Waiting for opponent/})).toHaveCount(2);
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Cribbage/})).toHaveCount(2);
    await host.goto(`/games/cribbage/#match=${second}`);
    await expect(hand(host)).toHaveCount(6);
    await host.goto('/');
    await host.goto(`/games/cribbage/#match=${id}`);
    await expect(hand(host)).toHaveCount(4);
  }, choosing());
});

test('cribbage match: a re-invited guest gets the same hand, and a resignation shows no more cards', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, visitor, sent}) => {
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
    await expect(button(page, 'Queen of clubs')).toBeVisible(slow);
    await menu(page, 'Resign');
    await answerConfirm(page, true);
    await expect(dialog(host)).toContainText('You won by resignation', slow);
    for (const body of sent.host) expect(body).not.toContain('"C12"');
    await dialog(host).getByRole('button', {name: 'View game'}).click();
    await expect(hand(host)).toHaveCount(6);
    await expect(button(host, 'Send two to crib')).toHaveCount(0);
    await expect(host.locator('.match-pilot .crib-row')).toHaveCount(0);
  }, choosing());
});

test('cribbage match: each event is announced once, also after a lost connection', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, guest, guestContext}) => {
    const heard = await announcements(guest);
    await button(host, 'Jack of clubs').click();
    const told = 'Host played the Jack of clubs. Count 10. Your turn.';
    await expect(status(guest)).toHaveText(told, slow);
    await guestContext.setOffline(true);
    await expect(status(guest)).toHaveText('Offline.');
    await guestContext.setOffline(false);
    await expect(status(guest)).toHaveText(told);
    expect((await heard()).filter(said => said.includes('Host'))).toEqual([told]);
    await button(guest, '8 of clubs').click();
    await expect(status(host)).toContainText('Your turn.', slow);
    await button(host, '5 of diamonds').click();
    // The dialog tells how a hand ended, so the line below the board does not.
    await dialog(host).getByRole('button', {name: 'Next hand'}).click(slow);
    await expect(status(guest)).toContainText('Hand 4.', slow);
    const result = 'Hand 4. The result of hand 3 is below. Choose two for Host’s crib.';
    expect((await heard()).filter(said => /Host|scores|Hand/.test(said))).toEqual([result]);
    // The result is mentioned once, and not again after a refusal or the opponent's discard.
    for (const at of [0, 1, 2]) await hand(guest).nth(at).click();
    await expect(status(guest)).toContainText('You already chose two cards.');
    await hand(guest).nth(0).click();
    await expect(status(guest)).toHaveText('Choose two for Host’s crib.');
    for (const at of [0, 1]) await hand(host).nth(at).click();
    await button(host, 'Send two to crib').click();
    await expect(status(guest)).toHaveText('Host has sent two cards. Choose two for Host’s crib.', slow);
    expect((await heard()).filter(said => said.includes('result'))).toEqual([]);
  }, pegging('11C 5D', '8C'));
});

test('cribbage match: a player who was away is told that a hand ended', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, guest, id}) => {
    const text = 'Host played the 5 of diamonds. Count 13. Host played the 3 of hearts. Count 16. Last card for 1.';
    await guest.goto('about:blank');
    await button(host, '5 of diamonds').click();
    await expect(hand(host)).toHaveCount(1, slow);
    await button(host, '3 of hearts').click();
    await dialog(host).getByRole('button', {name: 'Next hand'}).click(slow);
    await expect(score(host)).toContainText('Hand 4', slow);
    await guest.goto(`/games/cribbage/#match=${id}`);
    await expect(status(guest)).toHaveText('Hand 4. The result of hand 3 is below. Choose two for Host’s crib.', slow);
    await expect(lastHand(guest).getByText(text)).toBeVisible();
    await expect(lastHand(guest).getByRole('img', {name: '5 of clubs', exact: true})).toBeVisible();
    // Away again until both have sent their cards.
    await hand(guest).nth(0).click();
    await hand(guest).nth(1).click();
    await button(guest, 'Send two to crib').click();
    await expect(hand(guest)).toHaveCount(4, slow);
    await host.evaluate(() => sessionStorage.clear());
    await hand(host).nth(0).click();
    await hand(host).nth(1).click();
    await button(host, 'Send two to crib').click();
    await expect(hand(host)).toHaveCount(4, slow);
    await host.evaluate(() => sessionStorage.clear());
    await host.reload();
    await expect(status(host)).toHaveText(/^Hand 3 has ended\. Its result is below\. The starter is /, slow);
    await expect(lastHand(host).getByText('Your hand scores')).toBeVisible();
  }, pegging('5D 3H', '', '8C'));
});

test('cribbage match: long names stay on the page', async ({browser, baseURL}) => {
  const sound = async (page: Page, stage: string) => {
    for (const size of ['100%', '200%']) {
      await page.evaluate(size => document.documentElement.style.setProperty('font-size', size, 'important'), size);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${stage} ${size}`).toBe(0);
    }
    await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
  };
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, guest}) => {
    for (const page of [host, guest]) await sound(page, 'pegging');
    await button(host, '5 of diamonds').click();
    for (const page of [host, guest]) {
      await dialog(page).getByRole('button', {name: 'View game'}).click(slow);
      await sound(page, 'result');
    }
    await nextHand(host).click();
    for (const page of [host, guest]) {
      await expect(score(page)).toContainText('Hand 4', slow);
      await sound(page, 'next hand');
    }
  }, {...ending(), size: [320, 640], names: ['W'.repeat(32), 'M'.repeat(32)]});
});

test('cribbage match: two browsers play a whole match', async ({browser, baseURL}) => {
  test.setTimeout(150_000);
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, guest, stored}) => {
    for (let step = 0; stored().outcome === null; step++) {
      const {revision, gameState} = stored(), state = JSON.parse(gameState);
      if (state.phase === 'round-end') await dialog(step % 2 ? host : guest).getByRole('button', {name: 'Next hand'}).click(slow);
      else if (state.phase === 'discard') {
        const page = state.hands[0].length === 6 ? host : guest;
        await expect(button(page, 'Send two to crib')).toBeVisible(slow);
        await hand(page).nth(0).click();
        await hand(page).nth(1).click();
        await button(page, 'Send two to crib').click();
      } else {
        const page = state.turn ? guest : host;
        await expect(status(page)).toContainText(/Your turn|Say Go/, slow);
        const fits = state.hands[state.turn].some((card: Card) => Math.min(card.rank, 10) + state.count <= 31);
        await (fits ? hand(page).and(page.locator(':not([aria-disabled])')).first() : button(page, 'Say Go')).click();
      }
      await expect.poll(() => stored().revision, slow).toBe(revision + 1);
      if (step === 4) await Promise.all([host.reload(), guest.reload()]);
    }
    for (const page of [host, guest]) await expect(dialog(page)).toContainText(/You (won|lost)/, slow);
    const {finishReason, gameState} = stored();
    expect([finishReason, Math.max(...JSON.parse(gameState).scores) >= 121]).toEqual(['played', true]);
  // High scores, so that the match ends within a few hands.
  }, {position: state => ({...state, scores: [95, 100]})});
});

for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) for (const [stage, position] of [
  ['start', choosing()], ['middle', pegging('5D 11C', '8C', '5S 7H 5H')], ['round', ending()], ['end', ending({scores: [100, 18]})],
] as const) test(`cribbage match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'cribbage', async ({host, guest}) => {
    await Promise.all([host, guest].map(page => page.emulateMedia({reducedMotion: 'reduce'})));
    const over = stage === 'round' || stage === 'end';
    if (over) {
      await button(host, '5 of diamonds').click();
      for (const page of [host, guest]) await dialog(page).getByRole('button', {name: 'View game'}).click(slow);
    }
    for (const page of [host, guest]) {
      const bottom = over ? nextHand(page) : status(page);
      await expect(bottom).toBeVisible();
      const sound = async () => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
        expect((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
      };
      const directory = process.env.ARCADE_MATCH_VISUAL_DIR;
      if (directory) await page.screenshot({path: `${directory}/crib-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
      expect.soft(await bottom.evaluate(el => el.getBoundingClientRect().bottom + scrollY)).toBeLessThanOrEqual(size[1]);
      if (!over) for (const control of [hand(page).first(), page.locator('.match-pilot .crib-action button')]) {
        const box = (await control.boundingBox())!;
        expect.soft(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }
      await sound();
      if (stage === 'round' && page === guest) {
        // The result of the last hand below the next one.
        await bottom.click();
        await expect(lastHand(page).getByText('Host’s hand scores 29')).toBeVisible(slow);
        if (directory) await page.screenshot({path: `${directory}/crib-next-${size.join('x')}.png`, fullPage: true});
        await sound();
      }
      await page.addStyleTag({content: 'html{font-size:200%!important}'});
      await sound();
    }
  }, {...position, size});
});
