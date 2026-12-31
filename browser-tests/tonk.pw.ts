import {readFileSync} from 'node:fs';
import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {fresh, shuffle, type Card, type State, type Suit} from '../src/games/tonk/engine';
import {answerConfirm} from './fixtures/confirm';

const key = 'arcade:tonk:v1';
/** Left after drawing by the release before this polish. */
const saved: State = JSON.parse(readFileSync(new URL('./fixtures/tonk-save.json', import.meta.url), 'utf8'));
const cards = (text: string): Card[] => text.split(' ').map(id => ({id: id.slice(-1) + id.slice(0, -1), rank: Number(id.slice(0, -1)), suit: id.slice(-1) as Suit}));
/** A legal table. `next` is on top of the stock. */
function table(yours: string, theirs: string, more: Partial<State>, next: string): State {
  const hands: State['hands'] = [cards(yours), cards(theirs)], discard = more.discard ?? cards('9♥');
  const used = new Set([...hands.flat(), ...discard, ...(more.melds ?? []).flat(2), ...cards(next)].map(card => card.id));
  return {...fresh(() => .5), hands, discard, deck: [...shuffle(() => .999999).filter(card => !used.has(card.id)), ...cards(next)], phase: 'draw', started: true, message: 'Your turn: draw a card.', scores: [3, 2], round: 4, ...more};
}
const melds: State['melds'] = [[cards('2♠ 3♠ 4♠')], [cards('7♠ 7♥ 7♣'), cards('9♦ 10♦ 11♦')]];
const message = (page: Page) => page.locator('.arc-message');
const held = (page: Page, name: string) => page.locator('.tonk-hand').getByRole('button', {name: new RegExp('^' + name)});
const button = (page: Page, name: string | RegExp) => page.locator('.tonk-game').getByRole('button', {name});

async function load(page: Page, save: State) {
  await page.addInitScript(([k, value]) => {if (!localStorage.getItem(k)) localStorage.setItem(k, value);}, [key, JSON.stringify(save)] as const);
  await page.goto('/games/tonk/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}

test('tonk: an older save opens unchanged after its draw, and plays on', async ({page}) => {
  await load(page, saved);
  await expect(message(page)).toHaveText('You drew a card.');
  await expect(page.locator('.tonk-hand button')).toHaveCount(6);
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key)).toEqual(saved);
  await held(page, 'Queen of diamonds').click();
  await button(page, 'Discard selected').click();
  await expect(message(page)).toHaveText(/^The computer /, {timeout: 15000});
});

test('tonk: drawing comes first, then only legal plays', async ({page}) => {
  await load(page, table('7♦ 12♣ 13♥ 1♥ 4♥', '6♥ 6♣', {melds}, '5♠'));
  await expect(button(page, 'Lay meld')).toHaveCount(0);
  await held(page, '7 of diamonds').click({force: true});
  await expect(message(page)).toHaveText('Draw a card first.');
  await button(page, 'Draw stock').click();
  await expect(message(page)).toHaveText('You drew the 5 of spades.');
  await expect(held(page, '5 of spades')).toHaveAccessibleName('5 of spades, new');
  await expect(button(page, /^Stock,/)).toBeDisabled();
  await button(page, 'Discard selected').click({force: true});
  await expect(message(page)).toHaveText('Select one card to discard.');
  await held(page, 'Ace of hearts').click();
  await expect(message(page)).toHaveText('Discarding the Ace of hearts leaves 36 points.');
  await expect(page.locator('.tonk-groups button')).toHaveCount(0);
  await held(page, 'Ace of hearts').click();
  // The 7 fits the computer's set, and nothing else.
  await held(page, '7 of diamonds').click();
  await expect(page.locator('.tonk-groups button')).toHaveCount(1);
  await button(page, 'Add the 7 of diamonds to the computer’s meld, three 7s').click();
  await expect(message(page)).toHaveText('You added the 7 of diamonds to the computer’s meld.');
  await expect(page.getByRole('img', {name: 'four 7s'})).toBeVisible();
  await expect(page.locator('.tonk-hand button')).toHaveCount(5);
});

test('tonk: a card just taken from the discard pile stays for the turn', async ({page}) => {
  await load(page, table('9♠ 9♣ 13♥ 1♥ 4♥', '6♥ 6♣ 8♦', {}, '5♠'));
  await button(page, 'Take discard, 9 of hearts').click();
  await held(page, '9 of hearts').click();
  await expect(button(page, 'Discard selected')).toBeDisabled();
  await expect(message(page)).toHaveText('You just took the 9 of hearts, so it cannot be discarded this turn.');
  await held(page, '9 of hearts').click();
  await button(page, 'Lay meld (0)').click({force: true});
  await expect(message(page)).toHaveText(/^To lay a meld/);
  // A dragged card replaces the refusal.
  await held(page, '9 of hearts').dragTo(button(page, 'Lay meld'));
  await expect(message(page)).toHaveText('You just took the 9 of hearts, so it cannot be discarded this turn.');
  await held(page, '9 of clubs').click();
  await held(page, '9 of spades').click();
  await expect(message(page)).toHaveText('These cards make a meld. Laying them down leaves 15 points.');
  await button(page, 'Lay meld (3)').click();
  await expect(message(page)).toHaveText('You laid down three 9s.');
});

test('tonk: the keyboard plays a whole turn without losing its place', async ({page}) => {
  await load(page, table('7♦ 12♣ 13♥ 1♥ 4♥', '6♥ 6♣ 8♦ 10♣', {melds}, '5♠'));
  await button(page, 'Draw stock').focus();
  await page.keyboard.press('Enter');
  await expect(button(page, /^Stock,/)).toBeFocused();
  await expect(page.locator('.tonk-hand [tabindex="0"]')).toHaveCount(1);
  await held(page, 'Ace of hearts').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(held(page, '5 of spades')).toBeFocused();
  await page.keyboard.press('Space');
  const target = button(page, 'Add the 5 of spades to your meld, 2 to 4 of spades');
  await target.focus();
  await page.keyboard.press('Enter');
  await expect(message(page)).toHaveText('You added the 5 of spades to your meld.');
  await expect(page.locator('.tonk-hand :focus')).toHaveCount(1);
  await held(page, 'King of hearts').focus();
  await page.keyboard.press('Enter');
  await button(page, 'Discard selected').focus();
  await page.keyboard.press('Enter');
  await expect(message(page)).toHaveText('You discarded the King of hearts. The computer’s turn.');
  await expect(button(page, /^Stock,/)).toBeFocused();
  await expect(button(page, 'Draw stock')).toBeFocused({timeout: 15000});
  await expect(message(page)).toHaveText(/^The computer (drew|took).* and discarded the .*\. Your turn: draw a card\.$/);
});

test('tonk: a knock shows both hands, totals and points, and counts once', async ({page}) => {
  await load(page, table('5♠ 7♦', '6♥ 6♣ 8♣', {melds}, '5♦'));
  await expect(page.locator('.tonk-game')).not.toContainText('20 points');
  await button(page, 'Knock (12 points)').click();
  await answerConfirm(page, true);
  await expect(page.getByRole('dialog', {name: 'You win!'})).toHaveAccessibleDescription('You knocked with 12. The computer has 20. You win 1 point.');
  await page.reload();
  await page.getByRole('button', {name: 'View game'}).click();
  await expect(page.locator('.tonk-opponent')).toContainText('Computer · 20 points');
  await expect(page.getByRole('img', {name: 'Computer’s hand: 6 of clubs, 6 of hearts, 8 of clubs'})).toBeVisible();
  await expect(page.locator('.arc-score')).toHaveText('Round 4 · Your points 4 · Computer points 2');
  await page.evaluate(() => {Math.random = () => .5;});
  await page.locator('.round-next').press('Enter');
  await expect(button(page, 'Draw stock')).toBeFocused();
  await expect(page.locator('.arc-score')).toHaveText('Round 5 · Your points 4 · Computer points 2');
});

test('tonk: a phone on its side shows the piles and the melds together', async ({page}) => {
  await page.setViewportSize({width: 844, height: 390});
  await load(page, table('7♦ 12♣ 13♥ 1♥ 4♥', '6♥ 6♣ 8♦ 10♣', {melds}, '5♠'));
  const felt = (await page.locator('.tonk-table').boundingBox())!;
  // The release before needed 240 px here, which left no room for the hand.
  expect(felt.y + felt.height).toBeLessThan(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(844);
  expect((await new AxeBuilder({page}).include('.tonk-game').analyze()).violations).toEqual([]);
});

for (const [width, height] of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) test(`tonk: ${width}×${height} keeps the table, hand, actions and result in view`, async ({page}) => {
  await page.setViewportSize({width, height});
  await load(page, table('7♦ 12♣ 13♥ 1♥ 4♥', '6♥ 6♣', {melds}, '5♠'));
  // CI and some phones use wider letters than this machine.
  await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const bottom = (selector: string) => page.locator(selector).filter({visible: true}).last().evaluate(el => el.getBoundingClientRect().bottom + scrollY);
  const sound = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.tonk-game').analyze()).violations).toEqual([]);
  };
  const all = async () => {
    await sound();
    const enlarge = await page.addStyleTag({content: 'html{font-size:200%!important}'});
    await sound();
    await enlarge.evaluate(el => (el as Element).remove());
  };
  const top = () => page.locator('.tonk-hand').evaluate(el => el.getBoundingClientRect().top + scrollY);
  expect(await bottom('.tonk-turn-actions')).toBeLessThanOrEqual(height);
  await all();
  await button(page, 'Draw stock').click();
  const before = await top();
  await held(page, '5 of spades').click();
  // Marking a meld does not move your cards. At 320 px, these wider letters make the melds and actions wrap.
  if (width > 320) {
    expect(await top()).toBe(before);
    expect(await bottom('.tonk-turn-actions')).toBeLessThanOrEqual(height);
  }
  await all();
  await button(page, 'Knock').click();
  await answerConfirm(page, true);
  await page.getByRole('button', {name: 'View game'}).click();
  // The result stays above the fold on every size but the smallest.
  if (width > 320) expect(await bottom('.round-next')).toBeLessThanOrEqual(height);
  await all();
});
