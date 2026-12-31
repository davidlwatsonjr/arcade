import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {start, type Card, type State} from '../src/games/cribbage/engine';

const key = 'arcade:cribbage:v1';
/** Left while pegging by the release before this polish. */
const saved: State = JSON.parse(readFileSync(new URL('./fixtures/cribbage-save.json', import.meta.url), 'utf8'));
/** '4S 11H' is the 4 of spades and the Jack of hearts. */
const cards = (text: string): Card[] => text.split(' ').filter(Boolean).map(item => {
  const suit = item.at(-1) as Card['suit'], rank = Number(item.slice(0, -1));
  return {id: suit + rank, rank, suit};
});
const pegging = (yours: string, theirs: string, table: string, more: Partial<State> = {}): State => {
  const sequence = cards(table);
  return {...start([34, 18], 1, 3), phase: 'peg', hands: [cards(yours), cards(theirs)], original: [cards('5S 5H 5D 11C'), cards('6S 7H 7D 8C')], crib: cards('2S 4H 6D 12C'),
    deck: cards('1C 2C 3C'), starter: cards('5C')[0], sequence, count: sequence.reduce((sum, card) => sum + Math.min(card.rank, 10), 0), last: 1, played: sequence, message: '', ...more};
};
const button = (page: Page, name: string | RegExp) => page.locator('.crib-game').getByRole('button', {name, exact: true});
const message = (page: Page) => page.locator('.crib-game .arc-message');
const hand = (page: Page) => page.locator('.crib-hand button');
const state = (page: Page): Promise<State> => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key);

async function load(page: Page, save: State) {
  await page.addInitScript(([k, value]) => {if (!localStorage.getItem(k)) localStorage.setItem(k, value);}, [key, JSON.stringify(save)] as const);
  await page.goto('/games/cribbage/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}

test('cribbage: a save made while pegging by an older version resumes with the same count and lead', async ({page}) => {
  await load(page, saved);
  await expect(page.locator('.crib-pile h2')).toHaveText(`Pegging count: ${saved.count}/31`);
  await expect(hand(page)).toHaveCount(saved.hands[0].length);
  await expect(message(page)).toHaveText(`Count ${saved.count}. Your turn.`);
  await expect(page.locator('.crib-slot')).toContainText('Your cribYou deal');
  expect(await state(page)).toEqual(saved);
  await page.reload();
  await expect(page.locator('.crib-pile h2')).toHaveText(`Pegging count: ${saved.count}/31`);
  await hand(page).and(page.locator(':not([aria-disabled])')).first().click();
  await expect(message(page)).toHaveText(/^You played the /);
});

test('cribbage: sends two cards to the named crib', async ({page}) => {
  await load(page, {...start([10, 20], 0, 2), hands: [cards('5S 5H 5D 11C 2S 4H'), cards('6S 7H 7D 8C 6D 12C')], deck: cards('1C 11D')});
  await expect(message(page)).toHaveText('Choose two cards for your crib.');
  await button(page, '2 of spades').click();
  await expect(button(page, 'Send two to crib')).toBeDisabled();
  await button(page, '4 of hearts').click();
  await expect(page.locator('.crib-slot')).toContainText('2 of 2 chosen');
  // A third card is not taken.
  await button(page, 'Jack of clubs').click();
  await expect(button(page, 'Jack of clubs')).toHaveAttribute('aria-pressed', 'false');
  await expect(message(page)).toHaveText('You already chose two cards. Unselect one first.');
  await button(page, 'Send two to crib').click();
  expect((await state(page)).scores).toEqual([12, 20]);
  await expect(page.locator('.crib-slot')).toContainText('4 cards, face down');
  await expect(message(page)).toHaveText(/The computer played|His heels for 2: you deal/);
});

test('cribbage: says why a card does not fit, and offers Go only when nothing does', async ({page}) => {
  await load(page, pegging('5D 11C', '8C', '5S 7H 5H 7D'));
  await expect(button(page, 'Say Go')).toBeDisabled();
  await button(page, 'Jack of clubs, would make 34').click({force: true});
  await expect(message(page)).toHaveText('The Jack of clubs would make 34, over 31.');
  await expect(hand(page)).toHaveCount(2);
});

test('cribbage: after a Go the player who did not play the last card leads', async ({page}) => {
  await load(page, pegging('9H 8S', '10H 7D', '10C 10D 10S'));
  await expect(message(page)).toHaveText('None of your cards fit under 31. Say Go.');
  await button(page, 'Say Go').press('Enter');
  await expect(message(page)).toHaveText('You said Go. The computer gets Go for 1. A new count starts. Your turn.');
  await expect(button(page, 'Say Go')).toBeFocused();
  await expect(page.locator('.crib-pile h2')).toHaveText('Pegging count: 0/31');
  await expect(page.getByRole('list', {name: 'Cards of the last count'}).getByRole('listitem')).toHaveCount(3);
  await expect(page.locator('.arc-score')).toHaveText('You 34 · Computer 19 · Hand 3 · First to 121');
});

test('cribbage: an older save that passed 121 ends at once, and an older result lists no hand that did not count', async ({page}) => {
  await load(page, pegging('7D 2C', '8S', '', {scores: [121, 119], message: 'New count — peg again.'}));
  await expect(page.getByRole('dialog', {name: 'You win!'})).toHaveAccessibleDescription('You win, 121 to 119.');
  await page.evaluate(([k, value]) => localStorage.setItem(k, value), [key, JSON.stringify(pegging('', '', '10C 4H', {phase: 'match-end', winner: 0, scores: [121, 119], message: 'You win!'}))] as const);
  await page.reload();
  await page.getByRole('button', {name: 'View game'}).click();
  await expect(page.locator('.crib-row')).toHaveCount(0);
});

test('cribbage: playing your last card by keyboard keeps the focus in the game', async ({page}) => {
  await load(page, pegging('5D', '13S 12H', '8C'));
  await button(page, '5 of diamonds').press('Enter');
  await expect(page.locator('.crib-game')).toBeFocused();
});

test('cribbage: plays by keyboard, and the computer’s cards stay hidden', async ({page}) => {
  await load(page, pegging('5D 3C 2H', '13S 12H', '8C'));
  await expect(page.locator('.crib-hand button[tabindex="0"]')).toHaveCount(1);
  await hand(page).first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(hand(page).nth(1)).toBeFocused();
  const html = await page.locator('.crib-game').innerHTML();
  for (const secret of ['King', 'Queen', 'data-label="K"', 'data-label="Q"']) expect(html).not.toContain(secret);
  await page.keyboard.press('Enter');
  await expect(hand(page).nth(1)).toBeFocused();
  await expect(message(page)).toHaveText(/^The computer played the (King|Queen)/, {timeout: 15000});
});

test('cribbage: lists every item, apart from the match score, also after a refresh', async ({page}) => {
  await load(page, pegging('5D', '', '8C'));
  await button(page, '5 of diamonds').click();
  const text = 'You played the 5 of diamonds. Count 13. Last card for 1. Your hand scores 29, the computer’s hand 14 and its crib 7.';
  await expect(page.getByRole('dialog', {name: 'Hand complete'})).toHaveAccessibleDescription(text);
  await page.reload();
  await page.getByRole('button', {name: 'View game'}).click();
  const scoring = page.getByRole('region', {name: 'How this hand scored'});
  await expect(scoring.getByRole('heading')).toHaveText(['Your hand · 29', 'Computer’s hand · 14', 'Computer’s crib · 7', 'You pegged · 1']);
  await expect(scoring.locator('div').nth(0).getByRole('listitem')).toHaveCount(10);
  await expect(scoring.locator('div').nth(0)).toContainText('Four of a kind for 12');
  await expect(scoring.locator('div').nth(0)).toContainText('His nobs for 1');
  await expect(page.locator('.arc-score')).toHaveText('You 64 · Computer 39 · Hand 3 · First to 121');
});

test('cribbage: 121 while pegging ends the match before any hand counts', async ({page}) => {
  await load(page, pegging('7H 1S', '1C', '8C', {scores: [119, 120]}));
  await button(page, '7 of hearts').click();
  await expect(page.getByRole('dialog', {name: 'You win!'})).toHaveAccessibleDescription('You played the 7 of hearts. Count 15. Fifteen for 2. You win, 121 to 120.');
  await page.getByRole('button', {name: 'View game'}).click();
  await expect(page.getByRole('region', {name: 'How this hand scored'}).getByRole('heading')).toHaveText(['You pegged · 2']);
  // The winning cards stay on the table.
  await expect(page.locator('.crib-pile').getByRole('listitem')).toHaveCount(2);
});

for (const [width, height] of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) test(`cribbage: ${width}×${height} keeps the count, hand, actions and result in view`, async ({page}) => {
  await page.setViewportSize({width, height});
  await load(page, {...start([34, 18], 1, 3), hands: [cards('5S 5H 5D 11C 2S 4H'), cards('6S 7H 7D 8C 6D 12C')], deck: cards('1C 5C')});
  // CI and some phones use wider letters than this machine.
  await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const bottom = (selector: string) => page.locator(selector).filter({visible: true}).last().evaluate(el => el.getBoundingClientRect().bottom + scrollY);
  const sound = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.crib-game').analyze()).violations).toEqual([]);
  };
  const all = async () => {
    await sound();
    const enlarge = await page.addStyleTag({content: 'html{font-size:200%!important}'});
    await sound();
    await enlarge.evaluate(el => (el as Element).remove());
  };
  await all();
  expect(await bottom('.crib-action')).toBeLessThanOrEqual(height);
  for (const selector of ['.crib-hand button', '.crib-action button']) {
    const box = await page.locator(selector).first().boundingBox();
    expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
  }
  const top = () => page.locator('.crib-hand').evaluate(el => el.getBoundingClientRect().top + scrollY);
  const before = await top();
  await button(page, '2 of spades').click();
  await button(page, '4 of hearts').click();
  expect(await top()).toBe(before);
  await button(page, 'Send two to crib').click();
  await expect(message(page)).toHaveText('The starter is the 5 of clubs. Your turn.');
  await all();
  // The hand keeps its place through a whole round of pegging.
  const tops = new Set<number>();
  await expect(async () => {
    // The hand can finish at any moment, so read it in one step.
    const now = await page.evaluate(() => {
      const hand = document.querySelector('.crib-hand'), next = document.querySelector<HTMLElement>('.crib-action button:not([aria-disabled]), .crib-hand button:not([aria-disabled])');
      next?.click();
      return hand && hand.getBoundingClientRect().top + scrollY;
    });
    if (now !== null) tops.add(now);
    expect(now).toBeNull();
  }).toPass({timeout: 40000, intervals: [100]});
  expect([...tops]).toEqual([before]);
  await page.getByRole('button', {name: 'View game'}).click();
  expect(await bottom('.round-next')).toBeLessThanOrEqual(height);
  await all();
  await page.locator('.round-next').press('Enter');
  await expect(hand(page).first()).toBeFocused();
  await expect(page.locator('.crib-slot')).toContainText('Your crib');
});
