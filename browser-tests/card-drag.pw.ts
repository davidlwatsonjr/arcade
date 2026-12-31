import {test, expect} from '@playwright/test';

// The controls to press, in order, until there is a card to drag.
const games: [slug: string, ...start: RegExp[]][] = [['blackjack', /^Bet/], ['cribbage'], ['dominoes'], ['euchre', /^Order/], ['freecell-solitaire'], ['gin-rummy'],
  ['go-fish'], ['hearts'], ['solitaire'], ['spades', /^3$/, /^Confirm/], ['spider-solitaire'], ['tonk'], ['uno']];

/** What a player sees of a card and everything on it. */
const look = (element: Element) => [element, ...element.querySelectorAll('*')].map(part => [null, '::before', '::after'].map(pseudo => {
  const style = getComputedStyle(part, pseudo);
  return [part.tagName + (pseudo ?? ''), ...['content', 'width', 'height', 'color', 'background-color', 'background-image', 'border-top-width', 'border-top-color', 'border-radius', 'padding', 'font-size', 'font-weight']
    .map(name => `${name}: ${style.getPropertyValue(name)}`)].join('; ');
}));

for (const [slug, ...start] of games) test(`card drag: ${slug} shows the same card under the pointer`, async ({page}) => {
  await page.addInitScript(() => {
    let seed = 20;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  });
  await page.goto(`/games/${slug}/`);
  await expect(page.locator('#account-trigger')).toBeEnabled();
  for (const name of start) await page.locator('.game-content').getByRole('button', {name}).first().click();
  const card = page.locator('.game-content [data-card-drag]:visible').first();
  await expect(card).toBeVisible({timeout: 15_000});
  await card.scrollIntoViewIfNeeded();
  // Keep the pointer off the card while its resting look is read.
  await page.mouse.move(1, 1);
  await card.evaluate(element => element.setAttribute('data-under-test', ''));
  const resting = await card.evaluate(look);
  const box = (await card.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height / 2, 12));
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + 60, {steps: 4});
  const ghost = page.locator('.card-drag-ghost');
  await expect(ghost).toHaveCount(1);
  expect(await ghost.evaluate(look)).toEqual(resting);
  const shown = (await ghost.boundingBox())!;
  expect(Math.abs(shown.x + shown.width / 2 - (box.x + box.width / 2 + 40))).toBeLessThan(2);
  expect(Math.abs(shown.y + shown.height / 2 - (box.y + 60))).toBeLessThan(2);
  await page.mouse.move(1, 1);
  await page.mouse.up();
  await expect(ghost).toHaveCount(0);
});
