import { test, expect } from '@playwright/test';

test('email sign-in is opt-in and exposes the callback without indexing it', async ({ page }) => {
  test.skip(process.env.VITE_ARCADE_EMAIL_LINK_ENABLED !== 'true', 'Run against a build with email links explicitly enabled.');
  let sent: Record<string, unknown> | undefined;
  await page.route('https://identitytoolkit.googleapis.com/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('accounts:sendOobCode')) {
      sent = route.request().postDataJSON();
      await route.fulfill({ json: { email: 'test@example.com' } });
    } else if (path.endsWith('accounts:signInWithEmailLink')) {
      await route.fulfill({ status: 400, json: { error: { code: 400, message: 'EXPIRED_OOB_CODE' } } });
    } else {
      await route.fulfill({ status: 400, json: { error: { code: 400, message: 'OPERATION_NOT_ALLOWED' } } });
    }
  });
  await page.goto('/#sign-in');
  await page.getByLabel('Email address').fill('test@example.com');
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByText('Check your email for the link.')).toBeVisible();
  expect(sent).toMatchObject({ email: 'test@example.com', requestType: 'EMAIL_SIGNIN' });
  expect(new URL(String(sent?.continueUrl)).pathname).toBe('/auth/email-link/');
  expect(String(sent?.continueUrl)).not.toContain('test@example.com');

  await page.goto('/auth/email-link/?mode=signIn&oobCode=expired-fixture&apiKey=local-test');
  await expect(page).toHaveURL(/\/auth\/email-link\/$/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expect(page.getByLabel('Email address')).toHaveValue('test@example.com');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert')).toContainText('This link expired or was already used');
});

test('a fresh browser asks for email before exchanging the action code', async ({ page }) => {
  test.skip(process.env.VITE_ARCADE_EMAIL_LINK_ENABLED !== 'true', 'Run against a build with email links explicitly enabled.');
  await page.goto('/auth/email-link/?mode=signIn&oobCode=fresh-profile&apiKey=local-test');
  await expect(page.getByLabel('Email address')).toHaveValue('');
  await expect(page).toHaveURL(/\/auth\/email-link\/$/);
  await expect(page.getByRole('button', { name: 'Continue' })).toHaveCSS('background-color','rgb(168, 134, 244)');
});

for (const width of [320, 1280]) {
  test('email fields fit the form at ' + width + 'px', async ({ page }) => {
    test.skip(process.env.VITE_ARCADE_EMAIL_LINK_ENABLED !== 'true', 'Run against a build with email links explicitly enabled.');
    await page.setViewportSize({ width, height: 800 });
    async function expectUsableField() {
      const field = page.getByRole('textbox', { name: 'Email address' });
      await expect(field).toBeVisible();
      const box = (await field.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(200);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }

    await page.goto('/games/connect-four/');
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await expectUsableField();
    await page.goto('/auth/email-link/?mode=signIn&oobCode=layout-fixture&apiKey=local-test');
    await expectUsableField();
  });
}
