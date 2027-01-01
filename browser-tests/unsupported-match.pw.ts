import {expect, test} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Blackjack has no two-player match, so it stays a game this version cannot open.
const link = '/games/blackjack/#match=00000000-0000-4000-8000-000000000001&invite=' + 'a'.repeat(48);

test('a match link for an unsupported game asks for an update and keeps the link', async ({page}) => {
  const requests: string[] = [];
  page.on('request', request => {if (request.url().includes('/v1/pilot/matches')) requests.push(request.url());});
  await page.setViewportSize({width: 320, height: 640});
  await page.goto(link);
  const notice = page.getByRole('region', {name: 'Update Arcade to open this match'});
  await expect(notice).toContainText('can’t open Blackjack matches yet');
  await expect(page.locator('[data-solo-game]')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  for (const button of await notice.getByRole('button').all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect((await new AxeBuilder({page}).include('.match-unsupported').analyze()).violations).toEqual([]);

  // The skip link changes the fragment, but must keep the notice and the match link.
  await page.getByRole('link', {name: 'Skip to main content'}).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
  await expect.poll(() => new URL(page.url()).hash).toBe(new URL(link, 'http://x').hash);
  await expect(notice).toBeVisible();

  await page.context().setOffline(true);
  await expect(notice.getByRole('button', {name: 'Check for update'})).toBeDisabled();
  await expect(notice).toContainText('Reconnect to update Arcade');
  await page.context().setOffline(false);

  await Promise.all([page.waitForEvent('load'), notice.getByRole('button', {name: 'Check for update'}).click()]);
  await expect(notice).toBeVisible();
  expect(new URL(page.url()).pathname + new URL(page.url()).hash).toBe(link);

  await notice.getByRole('button', {name: 'Play solo'}).click();
  await expect(notice).toHaveCount(0);
  await expect(page.locator('[data-solo-game]')).toBeVisible();
  await expect(page.getByRole('button', {name: 'Game menu'})).toBeFocused();
  expect(new URL(page.url()).hash).toBe('');

  // A link opened in the same tab changes only the fragment.
  await page.evaluate(hash => {location.hash = hash;}, new URL(link, 'http://x').hash);
  await expect(notice).toBeVisible();
  expect(requests).toEqual([]);
});
