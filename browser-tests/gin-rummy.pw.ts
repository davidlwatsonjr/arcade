import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {start, type Card, type State, type Suit} from '../src/games/gin-rummy/engine';

const key = 'arcade:gin-rummy:v1';
/** Left during your discard by the release before this polish. */
const saved: State = JSON.parse(readFileSync(new URL('./fixtures/gin-rummy-save.json', import.meta.url), 'utf8'));
const suits: Record<string, Suit> = {s: '♠', h: '♥', d: '♦', c: '♣'};
/** '4s 10h' is the 4 of spades and the 10 of hearts. */
const cards = (text: string): Card[] => text.split(' ').map(item => {
  const suit = suits[item.at(-1)!], rank = Number(item.slice(0, -1));
  return {id: suit + rank, rank, suit};
});
const stock = cards('1c 1d 4c 4h 5c 5d 7c 8c 8d 10c 11c 12d 13d');
const round = (yours: string, theirs: string, more: Partial<State> = {}): State =>
  ({...start([34, 18], 3), hands: [cards(yours), cards(theirs)], stock, discard: cards('9s'), ...more});
const mine = '5s 6s 7s 9h 9d 9c 1h 2h 3h 4d', theirs = '8s 10h 11h 12h 13h 6d 6h 6c 2c 2d';

const button = (page: Page, name: string | RegExp) => page.locator('.gin-game').getByRole('button', {name, exact: true});
const message = (page: Page) => page.locator('.gin-game .arc-message');
const hand = (page: Page) => page.locator('.gin-hand button');
const state = (page: Page): Promise<State> => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key);
const names = (page: Page) => hand(page).evaluateAll(all => all.map(el => el.getAttribute('aria-label')));

async function load(page: Page, save: State) {
  await page.addInitScript(([k, value]) => {if (!localStorage.getItem(k)) localStorage.setItem(k, value);}, [key, JSON.stringify(save)] as const);
  await page.goto('/games/gin-rummy/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}

test('gin rummy: an older save opens unchanged and plays on', async ({page}) => {
  await load(page, saved);
  await expect(hand(page)).toHaveCount(11);
  await expect(page.locator('.arc-score')).toHaveText(`Round ${saved.round} · Your score ${saved.scores[0]} · Computer ${saved.scores[1]} · First to 100`);
  await expect(message(page)).toHaveText('Choose a card to discard.');
  expect(await state(page)).toEqual(saved);
  await page.locator('.gin-hand button:not([data-taken])').last().click();
  await button(page, 'Discard selected').click();
  await expect(message(page)).toHaveText(/^The computer (took|drew)|knocked|gin/, {timeout: 15000});
});

test('gin rummy: the card just taken is refused with a reason, and a knock shows its deadwood first', async ({page}) => {
  await load(page, round(mine, theirs, {discard: cards('12c')}));
  await button(page, 'Take discard: Queen of clubs').click();
  await expect(message(page)).toHaveText('You took the Queen of clubs. Choose another card to discard.');
  await button(page, 'Queen of clubs, just taken').click();
  await expect(message(page)).toHaveText('You just took the Queen of clubs, so you cannot discard it this turn.');
  for (const name of ['Discard selected', 'Knock']) await expect(button(page, name)).toBeDisabled();
  await button(page, '6 of spades').click();
  await expect(message(page)).toHaveText('Discarding the 6 of spades leaves 26 deadwood. You need 10 or fewer to knock.');
  await expect(button(page, 'Discard selected')).toBeEnabled();
  await expect(button(page, 'Knock')).toBeDisabled();
  await button(page, '4 of diamonds').click();
  await expect(message(page)).toHaveText('Discarding the 4 of diamonds leaves 10 deadwood. You can knock.');
  // A refresh keeps the turn and the refusal.
  await page.reload();
  await expect(button(page, 'Queen of clubs, just taken')).toBeVisible();
});

test('gin rummy: the menu cannot skip a round, and dropping a card on an illegal knock says why', async ({page}) => {
  await load(page, round(`${mine} 12c`, theirs, {phase: 'discard', drawnId: '♣12'}));
  await page.getByRole('button', {name: 'Game menu'}).click();
  await expect(page.locator('#game-options').getByRole('button', {name: 'New game', exact: true})).toBeVisible();
  await expect(page.locator('#game-options').getByRole('button', {name: 'Next round'})).toHaveCount(0);
  await page.keyboard.press('Escape');
  const from = (await button(page, '6 of spades').boundingBox())!, to = (await button(page, 'Knock').boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {steps: 8});
  await page.mouse.up();
  await expect(message(page)).toHaveText('Discarding the 6 of spades leaves 26 deadwood. You need 10 or fewer to knock.');
  await expect(hand(page)).toHaveCount(11);
});

test('gin rummy: hand order groups melds or follows rank', async ({page}) => {
  await load(page, round(mine, theirs));
  await expect(page.locator('.gin-meld')).toHaveCount(3);
  await expect(page.locator('.gin-game .arc-subtitle')).toHaveText('Your hand · 4 deadwood');
  expect((await names(page)).at(-1)).toBe('4 of diamonds');
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options summary', {hasText: 'Hand order: Melds together'}).click();
  await page.locator('#game-options').getByRole('radio', {name: 'By rank'}).check();
  await page.keyboard.press('Escape');
  await expect(page.locator('.gin-meld')).toHaveCount(0);
  expect((await names(page)).slice(0, 5)).toEqual(['Ace of hearts', '2 of hearts', '3 of hearts', '4 of diamonds', '5 of spades']);
});

test('gin rummy: a layoff causes an undercut, and the result shows the calculation, also after a refresh', async ({page}) => {
  await load(page, round(`${mine} 12c`, theirs, {phase: 'discard', drawnId: '♣12'}));
  await button(page, 'Queen of clubs, just drawn').click();
  await button(page, 'Knock').click();
  const text = 'Undercut! You knocked with 4. The computer laid off the 8 of spades and has 4. 25 + 0 = 25 points for the computer.';
  await expect(page.getByRole('dialog', {name: 'Computer wins the round!'})).toHaveAccessibleDescription(text + ' First to 100: You 34 · Computer 43.');
  await page.reload();
  await page.getByRole('button', {name: 'View game'}).click();
  await expect(message(page)).toHaveText(text);
  await expect(page.locator('.arc-score')).toHaveText('Round 3 · Your score 34 · Computer 43 · First to 100');
  await expect(page.getByRole('group', {name: 'Laid off: 8 of spades'})).toBeVisible();
  await expect(page.getByRole('group', {name: /^Meld: /})).toHaveCount(5);
  await expect(page.getByRole('group', {name: 'Deadwood: 2 of clubs, 2 of diamonds'})).toBeVisible();
});

test('gin rummy: a round finished by an older version shows both hands and its own words', async ({page}) => {
  await load(page, round(mine, theirs, {phase: 'round-end', winner: 0, message: 'Knock! 8 points.'}));
  await page.getByRole('button', {name: 'View game'}).click();
  await expect(message(page)).toHaveText('Knock! 8 points.');
  await expect(page.locator('.gin-shown')).toHaveCount(2);
  await expect(page.locator('[data-kind="Laid off"]')).toHaveCount(0);
});

const old: Record<'below' | 'playing' | 'between', State> = JSON.parse(readFileSync(new URL('./fixtures/gin-rummy-target-saves.json', import.meta.url), 'utf8'));
const score = (page: Page) => page.locator('.gin-game .arc-score');
const menuButton = (page: Page, name: string) => page.locator('#game-options').getByRole('button', {name, exact: true});

test('gin rummy: 100 points end the game, and New game starts at zero', async ({page}) => {
  await load(page, round('1s 2s 3s 4s 9h 9d 9c 9s 11h 11d 11c', theirs, {phase: 'discard', drawnId: '♠4', scores: [63, 99]}));
  await button(page, 'Ace of spades').click();
  await button(page, 'Knock').click();
  const text = 'You went gin. The computer has 12. 25 + 12 = 37 points for you.', dialog = page.getByRole('dialog', {name: 'You win the game!'});
  await expect(dialog).toHaveAccessibleDescription(text + ' Final scores: You 100 · Computer 99.');
  await expect(dialog.getByRole('button', {name: 'Next round'})).toHaveCount(0);
  await page.reload();
  await dialog.getByRole('button', {name: 'View game'}).click();
  await expect(message(page)).toHaveText(text + ' You win the game!');
  await expect(page.locator('.gin-shown')).toHaveCount(2);
  await page.locator('.round-next').press('Enter');
  await expect(button(page, /^Draw stock/)).toBeFocused();
  await expect(score(page)).toHaveText('Round 1 · Your score 0 · Computer 0 · First to 100');
  await page.goto('/');
  await expect(page.getByRole('region', {name: 'In Progress'}).getByRole('link', {name: 'Play Gin Rummy'})).toHaveCount(0);
});

test('gin rummy: between rounds the game stays in progress, and New game in the menu asks first', async ({page}) => {
  await load(page, round(mine, theirs, {phase: 'round-end', winner: 1, scores: [34, 99]}));
  const dialog = page.getByRole('dialog', {name: 'Computer wins the round!'});
  await dialog.getByRole('link', {name: 'Back to Lobby'}).click();
  await page.getByRole('region', {name: 'In Progress'}).getByRole('link', {name: 'Play Gin Rummy'}).click();
  await dialog.getByRole('button', {name: 'View game'}).click();
  await page.getByRole('button', {name: 'Game menu'}).click();
  await expect(menuButton(page, 'Next round')).toBeVisible();
  await menuButton(page, 'New game').click();
  await answerConfirm(page, false, 'New game?');
  await expect(score(page)).toHaveText('Round 3 · Your score 34 · Computer 99 · First to 100');
  if (await page.getByRole('button', {name: 'Game menu'}).getAttribute('aria-expanded') === 'false') await page.getByRole('button', {name: 'Game menu'}).click();
  await menuButton(page, 'New game').click();
  await answerConfirm(page, true);
  await expect(score(page)).toHaveText('Round 1 · Your score 0 · Computer 0 · First to 100');
  await expect(hand(page)).toHaveCount(10);
});

test('gin rummy: saves from before the winning score play on, and show their winner between rounds', async ({page}) => {
  await load(page, old.playing);
  await expect(score(page)).toHaveText('Round 11 · Your score 96 · Computer 119 · First to 100');
  await expect(button(page, /^Draw stock/)).toBeEnabled();
  expect(await state(page)).toEqual(old.playing);
  const next = async (save: State) => {await page.evaluate(([k, s]) => localStorage.setItem(k, s), [key, JSON.stringify(save)] as const); await page.reload();};
  await next(old.below);
  await expect(score(page)).toHaveText('Round 9 · Your score 57 · Computer 89 · First to 100');
  await expect(hand(page)).toHaveCount(10);
  await next(old.between);
  await expect(page.getByRole('dialog', {name: 'Computer wins the game!'})).toContainText('Final scores: You 116 · Computer 119.');
});

test('gin rummy: plays by keyboard, and the computer’s hand stays hidden', async ({page}) => {
  await load(page, round(mine, theirs));
  await expect(page.locator('.gin-hand button[tabindex="0"]')).toHaveCount(1);
  await button(page, 'Draw stock · 13 cards').press('Enter');
  await expect(message(page)).toHaveText('You drew the King of diamonds. Choose a card to discard.');
  await expect(button(page, 'Draw stock · 12 cards')).toBeFocused();
  await hand(page).first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(hand(page).nth(1)).toBeFocused();
  const html = await page.locator('.gin-game .ex-card-table').innerHTML();
  for (const secret of ['King of hearts', 'Jack', '♥', 'K<']) expect(html).not.toContain(secret);
  await button(page, 'King of diamonds, just drawn').press('Enter');
  await button(page, 'Discard selected').press('Enter');
  await expect(button(page, 'Discard selected')).toBeFocused();
  await expect(hand(page)).toHaveCount(10);
  await expect(message(page)).toHaveText(/^The computer (took|drew)/, {timeout: 15000});
});

for (const [width, height] of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) test(`gin rummy: ${width}×${height} keeps the piles, hand, actions and result in view`, async ({page}) => {
  await page.setViewportSize({width, height});
  // Two melds of four and one of three need the most rows.
  await load(page, round('1s 2s 3s 4s 9h 9d 9c 9s 11h 11d 11c', theirs, {phase: 'discard', drawnId: '♠4', discard: cards('7d')}));
  // CI and some phones use wider letters than this machine.
  await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const bottom = (selector: string) => page.locator(selector).filter({visible: true}).last().evaluate(el => el.getBoundingClientRect().bottom + scrollY);
  const sound = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.gin-game').analyze()).violations).toEqual([]);
  };
  const enlarged = async () => {
    const enlarge = await page.addStyleTag({content: 'html{font-size:200%!important}'});
    await sound();
    await enlarge.evaluate(el => (el as Element).remove());
  };
  await sound();
  expect(await bottom('.gin-actions')).toBeLessThanOrEqual(height);
  for (const selector of ['.gin-hand button', '.ex-center-row button', '.gin-actions button']) {
    const box = await page.locator(selector).first().boundingBox();
    expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
  }
  const before = await page.locator('.gin-hand').boundingBox();
  await button(page, 'Ace of spades').click();
  expect(await page.locator('.gin-hand').boundingBox()).toEqual(before);
  await expect(message(page)).toHaveText('Discarding the Ace of spades leaves no deadwood. Knock to go gin.');
  await enlarged();
  await button(page, 'Knock').click();
  await expect(page.getByRole('dialog', {name: 'You win the round!'})).toHaveAccessibleDescription('You went gin. The computer has 12. 25 + 12 = 37 points for you. First to 100: You 71 · Computer 18.');
  await page.getByRole('button', {name: 'View game'}).click();
  expect(await bottom('.round-next')).toBeLessThanOrEqual(height);
  await sound();
  await enlarged();
  await page.locator('.round-next').press('Enter');
  await expect(button(page, /^Draw stock/)).toBeFocused();
  await expect(page.locator('.arc-score')).toHaveText('Round 4 · Your score 71 · Computer 18 · First to 100');
});
