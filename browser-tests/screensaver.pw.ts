import { expect, test } from '@playwright/test';

test('lobby screensaver waits for inactivity and wakes without activating the lobby', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  await expect(settings).toBeVisible();
  const box = (await settings.boundingBox())!;
  const screensaver = page.getByRole('dialog', { name: 'Arcade screensaver' });

  await page.clock.fastForward(120_000);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.clock.fastForward(120_000);
  await expect(screensaver).toBeHidden();
  await page.clock.fastForward(60_000);
  await expect(screensaver).toBeVisible();
  await expect(page.locator('html')).toHaveCSS('overflow-y', 'hidden');

  await page.mouse.down();
  await page.mouse.up();
  await expect(screensaver).toBeHidden();
  await expect(page.getByRole('dialog', { name: 'Settings', exact: true })).toBeHidden();
  await settings.click();
  await page.getByLabel('Lobby screensaver after 3 minutes').uncheck();
  await page.reload();
  await expect(settings).toBeVisible();
  await page.clock.fastForward(180_000);
  await expect(screensaver).toBeHidden();
});

test('screensaver respects reduced motion and is absent on game pages', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();
  await page.clock.fastForward(180_000);
  const screensaver = page.getByRole('dialog', { name: 'Arcade screensaver' });
  await expect(screensaver).toBeVisible();
  await expect(screensaver.locator('.screensaver-lane')).toHaveCSS('animation-name', 'none');
  const dismiss = screensaver.getByRole('button', { name: 'Return to Arcade' });
  await expect(dismiss).toHaveCSS('opacity', '0');
  await page.keyboard.press('Tab');
  await expect(dismiss).toBeFocused();
  await expect(dismiss).toHaveCSS('opacity', '1');
  await page.keyboard.press('Enter');
  await expect(screensaver).toBeHidden();
  await page.clock.fastForward(181_000);
  await expect(screensaver).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(screensaver).toBeHidden();

  await page.goto('/games/chess/');
  await expect(page.getByRole('group', { name: 'Chess board' })).toBeVisible();
  await page.clock.fastForward(180_000);
  await expect(page.locator('.lobby-screensaver')).toHaveCount(0);
});
