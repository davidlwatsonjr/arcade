import { expect, test, type Page } from '@playwright/test';

test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', viewport: { width: 390, height: 844 } });
test.skip(process.env.VITE_ARCADE_EMAIL_LINK_ENABLED !== 'true', 'Run against a build with email links explicitly enabled.');

const emailed = 'https://demo-arcade-acceptance.firebaseapp.com/__/auth/action?apiKey=local-test&mode=signIn&oobCode=pasted-code&continueUrl='
  + encodeURIComponent('http://127.0.0.1:4173/auth/email-link/') + '&lang=en';

async function openSettings(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Gameplay' }).click();
}

test('an iPhone browser tab explains how to get notifications', async ({ page }) => {
  // iOS does not define PushManager outside Home Screen web apps.
  await page.addInitScript(() => { Reflect.deleteProperty(window, 'PushManager'); });
  await openSettings(page);
  const section = page.getByRole('region', { name: 'Browser notifications' });
  await expect(section).toContainText('Add to Home Screen');
  await expect(section.getByRole('button')).toHaveCount(0);
});

test('the installed app signs in with a pasted email link', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); });
  let exchanged: Record<string, unknown> | undefined;
  await page.route('https://identitytoolkit.googleapis.com/**', route => {
    if (new URL(route.request().url()).pathname.endsWith('accounts:signInWithEmailLink')) exchanged = route.request().postDataJSON();
    return route.fulfill({ status: 400, json: { error: { code: 400, message: 'EXPIRED_OOB_CODE' } } });
  });
  await page.goto('/#sign-in');
  const link = page.getByLabel('Link from your email');
  const submit = page.getByRole('button', { name: 'Sign in with pasted link' });
  await link.fill('not a link');
  await submit.click();
  await expect(page.getByText('That isn’t an Arcade email link.')).toBeVisible();
  await link.fill(emailed);
  await submit.click();
  await expect(page.getByText('Enter the email address that received the link above.')).toBeVisible();
  await page.getByLabel('Email address').fill('test@example.com');
  await submit.click();
  await expect(page.getByText('This link expired or was already used')).toBeVisible();
  expect(exchanged).toMatchObject({ email: 'test@example.com', oobCode: 'pasted-code' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a successful pasted sign-in is announced and keeps focus', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); });
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const idToken = part({ alg: 'none' }) + '.' + part({ sub: 'pasted-user', user_id: 'pasted-user', iat: now, exp: now + 3600 }) + '.signature';
  await page.route('http://127.0.0.1:8080/**', route => route.abort());
  await page.route('https://identitytoolkit.googleapis.com/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('accounts:signInWithEmailLink')) return route.fulfill({ json: { idToken, refreshToken: 'fixture', expiresIn: '3600', localId: 'pasted-user', email: 'test@example.com' } });
    if (path.endsWith('accounts:lookup')) return route.fulfill({ json: { users: [{ localId: 'pasted-user', email: 'test@example.com', emailVerified: true, providerUserInfo: [] }] } });
    return route.abort();
  });
  await page.goto('/#sign-in');
  await page.getByLabel('Email address').fill('test@example.com');
  await page.getByLabel('Link from your email').fill(emailed);
  await page.getByRole('button', { name: 'Sign in with pasted link' }).click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  const status = page.getByText('You’re signed in.');
  await expect(status).toBeVisible();
  await expect(status).toBeFocused();
});

test('the browser landing page offers the link to the installed app without using it', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { sessionStorage.setItem('copied', text); } } });
  });
  let requests = 0;
  await page.route('https://identitytoolkit.googleapis.com/**', route => { requests++; return route.abort(); });
  await page.goto('/auth/email-link/?mode=signIn&oobCode=copied-code&apiKey=local-test');
  await page.getByRole('button', { name: 'Copy link for the app' }).click();
  await expect(page.getByText('Link copied.')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('copied'))).toContain('oobCode=copied-code');
  expect(requests).toBe(0);
});

test.describe('other devices', () => {
  test.use({ userAgent: undefined, viewport: { width: 1280, height: 800 } });
  test('see no iPhone or iPad guidance', async ({ page }) => {
    await page.goto('/#sign-in');
    await expect(page.getByLabel('Email address')).toBeVisible();
    await expect(page.getByLabel('Link from your email')).toHaveCount(0);
    await page.goto('/auth/email-link/?mode=signIn&oobCode=desktop&apiKey=local-test');
    await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Copy link for the app' })).toHaveCount(0);
  });
});
