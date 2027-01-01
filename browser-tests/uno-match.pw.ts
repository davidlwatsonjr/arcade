import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, slowRendering, twoPlayers} from './fixtures/two-players';
import {canPlay, deck, type Card} from '../src/games/uno/engine';
import {rematchId} from '../server/src/pilot/matches.mjs';

const slow = {timeout: 15000};
const status = (page: Page) => page.locator('.match-pilot .arc-message');
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
const hand = (page: Page) => page.locator('.match-pilot .ex-uno-hand button');
const inHand = (page: Page, name: string) => page.locator('.match-pilot .ex-uno-hand').getByRole('button', {name: new RegExp('^' + name + '(,|$)')});
const button = (page: Page, name: string) => page.locator('.match-pilot .ex-actions').getByRole('button', {name, exact: true});
const color = (page: Page, name: string) => page.locator('#uno-color-picker').getByRole('button', {name, exact: true});
const seat = (page: Page) => page.locator('.match-pilot .uno-seat');
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}
const cards = deck().sort((a, b) => a.id - b.id);
/** Both hands, the top card and the next cards of the stock, by name. Every other card is in the stock. */
function table(mine: string[], theirs: string[], {top = 'red 5', next = [] as string[], ...extra} = {}) {
  const used = new Set<Card>(), take = (name: string) => {
    const [tone, kind] = name.includes(' ') ? name.split(' ') : [null, name], card = cards.find(c => c.color === tone && c.kind === kind && !used.has(c))!;
    used.add(card);
    return card;
  };
  const hands = [mine.map(take), theirs.map(take)], discard = [take(top)], coming = next.map(take).reverse();
  return {position: () => ({hands, discard, stock: [...cards.filter(card => !used.has(card)), ...coming], color: discard[0].color, turn: 0, direction: 1, drawnId: null, last: [], ...extra})};
}
const start = table(['red 1', 'red 9', 'blue 5', 'green 2', 'yellow 3', 'wild', 'blue skip'], ['red 2', 'green 1', 'blue 4', 'yellow 8', 'yellow reverse', 'green 9', 'wild4']);
const middle = table(['red 1', 'red 9', 'blue 5', 'green 2', 'yellow 3', 'wild', 'blue skip', 'green 7', 'yellow 9', 'green draw2'], ['red 2', 'green 1', 'blue 4'],
  {last: [{seat: 2, kind: 'play', card: cards.find(c => c.color === 'red' && c.kind === '5')!, color: 'red'}]});

test('uno match: both seats see the plays, colors and counts, and never the other hand', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'uno', async ({host, guest, sent, stored}) => {
    await expect(status(host)).toHaveText('Your turn.');
    await expect(status(guest)).toHaveText('Waiting for opponent.');
    await expect(seat(guest)).toHaveText('Host7 cards✦✦✦✦Playing');
    await inHand(host, 'Red skip').focus();
    await host.keyboard.press('Enter');
    await expect(status(host)).toHaveText('You played red skip. Guest misses a turn. Your turn.', slow);
    // The next card takes the focus of the one that was played.
    await expect(inHand(host, 'Red reverse')).toBeFocused();
    await expect(status(guest)).toHaveText('Host played red skip. You miss a turn. Waiting for opponent.', slow);
    await inHand(host, 'Red reverse').click();
    // Only what is new is told.
    await expect(status(guest)).toHaveText('Host played red reverse. You miss a turn. Waiting for opponent.', slow);
    await expect(status(host)).toContainText('red reverse. Guest misses a turn. Your turn', slow);
    await inHand(host, 'Red draw two').click();
    await expect(status(guest)).toHaveText('Host played red draw two. You draw 2 and miss a turn. Waiting for opponent.', slow);
    await expect(hand(guest)).toHaveCount(4);
    await expect(seat(host)).toContainText('4 cards');
    await inHand(host, 'Wild').click();
    await color(host, 'green').click();
    await expect(status(host)).toHaveText('You played wild and chose green. Waiting for opponent.', slow);
    await expect(status(guest)).toHaveText('Host played wild and chose green. Your turn.', slow);
    await expect(guest.locator('.match-pilot .ex-uno-center')).toContainText('Current color: GREEN');
    await Promise.all([host.reload(), guest.reload()]);
    await expect(guest.locator('.match-pilot .ex-uno-center')).toContainText('Current color: GREEN', slow);
    await expect(seat(guest)).toContainText('3 cards');
    await inHand(guest, 'Green 1').click();
    await expect(status(host)).toHaveText('Guest played green 1. Your turn.', slow);
    expect(stored().events.map((event: {type: string}) => event.type)).toEqual(['joined', 'moved', 'moved']);
    expect([...sent.host, ...sent.guest].join()).not.toMatch(/hands|gameState|discard/);
    for (const body of sent.host) expect(JSON.parse(body).gameView?.hand.some((card: Card) => card.color === 'yellow')).not.toBe(true);
  }, table(['red skip', 'red reverse', 'red draw2', 'wild', 'blue 1', 'blue 2', 'green 8'], ['green 1', 'yellow 4'], {next: ['yellow 1', 'yellow 2']}));
});

test('uno match: the next card takes the focus on a busy device', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'uno', async ({host}) => {
    await slowRendering(host);
    await inHand(host, 'Red skip').press('Enter');
    await expect(status(host)).toHaveText('You played red skip. Guest misses a turn. Your turn.', slow);
    await expect(inHand(host, 'Red reverse')).toBeFocused();
  }, table(['red skip', 'red reverse', 'blue 1'], ['green 1', 'yellow 4']));
});

test('uno match: drawing, playing the drawn card and passing', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'uno', async ({host, guest, sent}) => {
    await inHand(host, 'Green 1').click({force: true});
    await expect(status(host)).toHaveText('Green 1 does not match red or 5.');
    await button(host, 'Draw one').focus();
    await host.keyboard.press('Enter');
    await expect(status(host)).toHaveText('You drew red 7. Play it or pass.', slow);
    await expect(button(host, 'Pass')).toBeFocused();
    await expect(inHand(host, 'Red 7')).toHaveAccessibleName('Red 7, just drawn, can be played');
    await expect(status(guest)).toHaveText('Host drew a card. Waiting for opponent.', slow);
    await host.reload();
    await expect(button(host, 'Play red 7')).toBeVisible(slow);
    await button(host, 'Play red 7').press('Enter');
    await expect(status(host)).toContainText('You played red 7. Waiting for opponent', slow);
    await expect(hand(host).nth(1)).toBeFocused();
    await expect(status(guest)).toHaveText('Host played red 7. Your turn.', slow);
    await button(guest, 'Draw one').click();
    await expect(status(guest)).toHaveText('You drew yellow 9. It cannot be played. Waiting for opponent.', slow);
    await expect(status(host)).toHaveText('Guest drew a card and passed. Your turn.', slow);
    await button(host, 'Draw one').click();
    await expect(status(host)).toHaveText('You drew red 8. Play it or pass.', slow);
    await button(host, 'Pass').click();
    await expect(status(host)).toHaveText('You passed. Waiting for opponent.', slow);
    await expect(status(guest)).toContainText('Host passed. Your turn.', slow);
    for (const body of sent.host) expect(body).not.toContain('yellow');
    for (const body of sent.guest) expect(JSON.parse(body).gameView?.drawnId ?? null).toBeNull();
  }, table(['green 1', 'green 2'], ['blue 2', 'blue 3'], {next: ['red 7', 'yellow 9', 'red 8']}));
});

test('uno match: one card left is told to both, and a draw card wins at once; a rematch swaps seats', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'uno', async ({host, guest, id}) => {
    await inHand(host, 'Red skip').click();
    await expect(status(host)).toHaveText('You played red skip. Guest misses a turn. You have one card left. Your turn.', slow);
    await expect(status(guest)).toHaveText('Host played red skip. You miss a turn. Host has one card left. Waiting for opponent.', slow);
    await expect(seat(guest)).toContainText('UNO!');
    await inHand(host, 'Wild draw four').click();
    await expect(color(host, 'blue')).toBeVisible();
    await color(host, 'blue').click();
    for (const [page, result, told] of [[host, 'You won', 'You played wild draw four and chose blue'], [guest, 'You lost', 'Host played wild draw four and chose blue']] as const) {
      await expect(dialog(page)).toContainText(result, slow);
      await expect(dialog(page)).toContainText(`${told}. ${page === guest ? 'Guest vs Host' : 'Host vs Guest'}. ${page === guest ? 'You start' : 'Your opponent starts'} the rematch`);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(`${told}. ${result}.`);
    }
    await expect(seat(host)).toContainText('2 cards');
    await guest.locator('.match-pilot .round-next').press('Enter');
    for (const page of [guest, host]) {
      await expect(page).toHaveURL(new RegExp(rematchId(id)), slow);
      await expect(page.locator('.match-players')).toHaveText('Guest vs Host');
      await expect(hand(page)).toHaveCount(7);
    }
    await expect(status(guest)).toHaveText('Your turn.');
    await expect(hand(guest).first()).toBeFocused();
  }, table(['red skip', 'wild4'], ['green 1', 'green 2']));
});

test('uno match: a failed play can be repeated, and offline says why nothing works', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'uno', async ({host, hostContext, stored}) => {
    let fail = true;
    await hostContext.route('**/v1/pilot/matches/*', route => fail && route.request().method() === 'POST' ? route.abort() : route.fallback());
    await inHand(host, 'Red 1').click();
    await expect(host.locator('.match-pilot > p[role=status]')).toBeVisible();
    await expect(inHand(host, 'Red 1')).toBeFocused();
    await expect(hand(host)).toHaveCount(10);
    fail = false;
    // A color picker that is open when the connection drops closes, and nothing is sent.
    await inHand(host, 'Wild').click();
    await expect(color(host, 'blue')).toBeVisible();
    await hostContext.setOffline(true);
    await expect(color(host, 'blue')).toBeHidden();
    await expect(status(host)).toHaveText('Offline.');
    await expect(button(host, 'Draw one')).toHaveCSS('cursor', 'not-allowed');
    await button(host, 'Draw one').click({force: true});
    await hostContext.setOffline(false);
    await expect(status(host)).toContainText('Your turn');
    expect(stored().revision).toBe(1);
    await inHand(host, 'Red 1').click();
    await expect(status(host)).toHaveText('You played red 1. Waiting for opponent.', slow);
  }, middle);
});

test('uno match: a card can be dragged onto the pile', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'uno', async ({host}) => {
    const from = (await inHand(host, 'Blue 5').boundingBox())!, to = (await host.locator('.match-pilot .ex-uno-center').boundingBox())!;
    await host.mouse.move(from.x + 20, from.y + 20);
    await host.mouse.down();
    await host.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {steps: 6});
    await host.mouse.up();
    await expect(status(host)).toHaveText('You played blue 5. Waiting for opponent.', slow);
  }, start);
});

test('uno match: two matches at once stay apart, and both are listed', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'uno', async ({host, id, another}) => {
    const second = await another();
    await button(host, 'Draw one').click();
    await expect(hand(host)).toHaveCount(11, slow);
    await menu(host, 'My matches');
    await expect(host.getByRole('dialog', {name: 'My matches'}).getByRole('button', {name: /Guest/}).filter({hasText: /Your turn|Waiting for opponent/})).toHaveCount(2);
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Uno/})).toHaveCount(2);
    await host.goto(`/games/uno/#match=${second}`);
    await expect(hand(host)).toHaveCount(7);
    await host.goto('/');
    await host.goto(`/games/uno/#match=${id}`);
    await expect(hand(host)).toHaveCount(11);
  }, middle);
});

test('uno match: a re-invited guest gets the same hand, and a resignation shows no more cards', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'uno', async ({host, visitor, sent}) => {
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
    await expect(hand(page)).toHaveCount(3, slow);
    await expect(inHand(page, 'Green 1')).toBeVisible();
    await menu(page, 'Resign');
    await answerConfirm(page, true);
    await expect(dialog(host)).toContainText('You won by resignation', slow);
    for (const body of sent.host) expect(JSON.parse(body).gameView?.hand.length ?? 10).toBe(10);
    await dialog(host).getByRole('button', {name: 'View game'}).click();
    await expect(seat(host)).toContainText('3 cards');
    await expect(button(host, 'Draw one')).toHaveCount(0);
  }, middle);
});

test('uno match: each event is announced once, also after a lost connection', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'uno', async ({host, guest, guestContext}) => {
    const heard = await announcements(guest);
    await inHand(host, 'Red skip').click();
    await expect(status(guest)).toContainText('red skip', slow);
    await expect(status(host)).toContainText('Your turn', slow);
    await inHand(host, 'Red 1').click();
    const last = 'Host played red 1. Your turn.';
    await expect(status(guest)).toHaveText(last, slow);
    await guestContext.setOffline(true);
    await expect(status(guest)).toHaveText('Offline.');
    await guestContext.setOffline(false);
    await expect(status(guest)).toHaveText(last);
    await inHand(guest, 'Red 2').click();
    await expect(status(guest)).toHaveText('You played red 2. Waiting for opponent.', slow);
    expect((await heard()).filter(said => said.includes('played'))).toEqual(['Host played red skip. You miss a turn. Waiting for opponent.', last, 'You played red 2. Waiting for opponent.']);
  }, table(['red skip', 'red 1', 'blue 1', 'blue 2'], ['red 2', 'green 1', 'green 2']));
});

test('uno match: two browsers play a whole game', async ({browser, baseURL}) => {
  test.setTimeout(120_000);
  await twoPlayers(browser, baseURL, 'uno', async ({host, guest, stored}) => {
    for (let step = 0; stored().outcome === null; step++) {
      const {turn, revision, gameState} = stored(), page = turn === 1 ? host : guest, state = JSON.parse(gameState);
      await expect(status(page)).toContainText(/Your turn|Play it or pass/, slow);
      const card = state.hands[turn - 1].find((item: Card) => canPlay(state, item));
      if (card) {
        await page.locator(`.match-pilot [data-uno-card="${card.id}"]`).click();
        if (!card.color) await color(page, 'red').click();
      } else await button(page, 'Draw one').click();
      await expect.poll(() => stored().revision, slow).toBe(revision + 1);
      if (step === 4) await Promise.all([host.reload(), guest.reload()]);
    }
    for (const page of [host, guest]) await expect(dialog(page)).toContainText(/You (won|lost)/, slow);
    expect(stored().finishReason).toBe('played');
  // Small hands, so that the game ends soon.
  }, {position: state => ({...state, hands: state.hands.map((cards: Card[]) => cards.slice(0, 3)), stock: [...state.hands.flatMap((cards: Card[]) => cards.slice(3)), ...state.stock]})});
});

const end = table(['red 1'], ['red 2', 'green 1', 'blue 4', 'yellow 8']);
for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) for (const [stage, position] of [
  ['start', start], ['middle', middle], ['end', end],
] as const) test(`uno match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'uno', async ({host, guest}) => {
    await Promise.all([host, guest].map(page => page.emulateMedia({reducedMotion: 'reduce'})));
    if (stage === 'end') {
      await inHand(host, 'Red 1').click();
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
      if (directory) await page.screenshot({path: `${directory}/uno-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
      expect.soft(await bottom.evaluate(el => el.getBoundingClientRect().bottom + scrollY)).toBeLessThanOrEqual(size[1]);
      if (stage !== 'end') for (const control of [hand(page).first(), button(page, 'Draw one')]) {
        const box = (await control.boundingBox())!;
        expect.soft(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }
      await sound();
      await page.addStyleTag({content: 'html{font-size:200%!important}'});
      await sound();
    }
  }, {...position, size});
});

test('uno match: a device that missed turns is told the whole latest turn', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'uno', async ({host, guest, hostContext, id, stored}) => {
    await expect(status(host)).toHaveText('Guest played red 5. Your turn.');
    // End the request that waits for a change too, so this device sees nothing in between.
    let away = true;
    await hostContext.route('**/v1/pilot/matches/*', route => away ? route.abort() : route.fallback());
    await host.evaluate(() => dispatchEvent(new Event('online')));
    await expect(host.locator('.match-pilot > p[role=status]')).toContainText('Could not refresh');
    // The host plays on another device.
    const played = await guest.evaluate(async ([id, revision, card]) => (await fetch(`/v1/pilot/matches/${id}`, {method: 'POST',
      headers: {authorization: 'Guest ' + 'a'.repeat(64), 'content-type': 'application/json'},
      body: JSON.stringify({type: 'move', actionId: crypto.randomUUID(), revision, target: {kind: 'play', card}})})).status,
    [id, stored().revision, cards.find(c => c.color === 'red' && c.kind === '1')!.id] as const);
    expect(played).toBe(200);
    await inHand(guest, 'Red skip').click(slow);
    await expect(status(guest)).toContainText('Your turn', slow);
    await inHand(guest, 'Red 2').click();
    await expect(status(guest)).toContainText('Waiting for opponent', slow);
    away = false;
    await expect(status(host)).toHaveText('Guest played red skip. You miss a turn. Guest played red 2. Your turn.', slow);
  }, table(['red 1', 'red 9', 'blue 5'], ['red skip', 'red 2', 'green 1', 'blue 4'],
    {last: [{seat: 2, kind: 'play', card: cards.find(c => c.color === 'red' && c.kind === '5')!, color: 'red'}]}));
});
