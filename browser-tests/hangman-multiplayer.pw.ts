import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { newMatch, change, view } from '../server/src/pilot/matches.mjs';

test('D4 multiplayer Hangman keeps the board stable and handles phrases for both seats', async ({ browser, baseURL }) => {
  const match = newMatch('hangman', 'host', 'Host', 'invite');
  change(match, 'guest', { type: 'join', invite: 'invite', name: 'Guest' });
  const contexts = await Promise.all(['host', 'guest'].map(() => browser.newContext({ baseURL, serviceWorkers: 'block', viewport: { width: 360, height: 640 } })));
  try {
    const [host, guest] = await Promise.all(contexts.map(async (context, i) => {
      const identity = i === 0 ? 'host' : 'guest';
      await context.route('**/v1/pilot/matches**', async route => {
        const id = new URL(route.request().url()).pathname.split('/matches/')[1];
        if (id && id !== match.id) return route.fulfill({ status: 404, json: { error: 'Match unavailable.' } });
        if (route.request().method() === 'POST') change(match, identity, route.request().postDataJSON());
        return route.fulfill({ json: id ? view(match, identity) : [view(match, identity)] });
      });
      const page = await context.newPage();
      await page.goto('/games/hangman/#match=' + match.id);
      return page;
    }));
    const waiting = guest.locator('.match-pilot .hm-panel');
    await expect(waiting).toBeVisible();
    await expect(waiting.getByText(/waiting.*choose/i)).toBeVisible();
    const waitingKeys = guest.getByRole('group', { name: 'Letters' });
    await expect(waitingKeys).toBeVisible();
    await expect(waitingKeys.locator('button[aria-disabled]')).toHaveCount(26);
    const scene = (await guest.locator('.match-pilot .hm-scene').boundingBox())!;
    await guest.screenshot({ path: test.info().outputPath('waiting.png') });
    const entry = host.getByRole('textbox', { name: 'Secret word or phrase' });
    await expect(entry).toBeVisible();
    await host.screenshot({ path: test.info().outputPath('setter-entry.png') });
    await entry.fill('  c@a7t   n-a!p  ');
    await expect(entry).toHaveValue('CAT NAP ');
    await entry.fill('A'.repeat(40));
    await expect(entry).toHaveValue('A'.repeat(32));
    await entry.press('Home');
    await entry.press('B');
    await expect(entry).toHaveValue('A'.repeat(32));
    await entry.fill('A B');
    await expect(host.getByRole('button', { name: 'Set word or phrase' })).toBeDisabled();
    await entry.fill('cat nap');
    await host.getByRole('button', { name: 'Set word or phrase' }).click();
    await expect(waitingKeys.getByRole('button', { name: 'A', exact: true })).toBeEnabled();
    await expect(guest.locator('.match-pilot .hm-word')).toHaveText(/blank blank blank.*blank blank blank/);
    const activeScene = (await guest.locator('.match-pilot .hm-scene').boundingBox())!;
    expect(Math.abs(activeScene.y - scene.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(activeScene.height - scene.height)).toBeLessThanOrEqual(2);
    await expect(host.getByRole('group', { name: 'Letters' })).toHaveCount(0);
    await guest.getByRole('button', { name: 'A', exact: true }).click();
    await expect(host.locator('.match-pilot .hm-tile.found')).toHaveCount(2);
    await expect(host.locator('.match-pilot .hm-tile.revealed')).toHaveCount(4);
    expect(await host.locator('.match-pilot .hm-tile.found').first().evaluate(el => getComputedStyle(el).textDecorationLine)).toContain('underline');
    await guest.getByRole('button', { name: 'Z', exact: true }).click();
    await expect(host.locator('.match-pilot .hm-meter')).toContainText('5 misses left');
    await expect(host.locator('.match-pilot .hm-panel')).toContainText('Z');
    expect((await new AxeBuilder({ page: host }).include('.match-pilot .hm-board').analyze()).violations).toEqual([]);
    await host.screenshot({ path: test.info().outputPath('setter-progress.png') });
    await guest.screenshot({ path: test.info().outputPath('guesser-progress.png') });
    for (const letter of ['C', 'T', 'N', 'P']) await guest.getByRole('button', { name: letter, exact: true }).click();
    await expect(guest.getByText('You won. You set the word in the rematch.')).toBeVisible();
    await expect(host.getByText('You lost. You guess in the rematch.')).toBeVisible();
    await guest.screenshot({ path: test.info().outputPath('solved.png') });
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
});

test('D4 long phrases remain legible and fit phone, tablet and desktop boards', async ({ page }) => {
  const match = newMatch('hangman', 'host', 'Host', 'invite');
  change(match, 'guest', { type: 'join', invite: 'invite', name: 'Guest' });
  change(match, 'host', { type: 'move', target: 'EXTRAORDINARILY LONG PHRASE HERE', revision: match.revision, actionId: randomUUID() });
  await page.route('**/v1/pilot/matches**', route => route.fulfill({ json: new URL(route.request().url()).pathname.endsWith('/matches') ? [view(match, 'guest')] : view(match, 'guest') }));
  for (const [width, height] of [[320, 640], [360, 640], [768, 1024], [1024, 768], [1366, 768]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/games/hangman/#match=' + match.id);
    const tiles = page.locator('.match-pilot .hm-tile');
    await expect(tiles).toHaveCount(29);
    const bounds = (await page.locator('.match-pilot .hm-panel').boundingBox())!;
    for (const tile of await tiles.all()) {
      const box = (await tile.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(16);
      expect(box.x).toBeGreaterThanOrEqual(bounds.x);
      expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width);
    }
    // Every word stays on one line.
    expect(await page.locator('.match-pilot .hm-token').evaluateAll(words => words.map(word => new Set([...word.children].map(tile => (tile as HTMLElement).offsetTop)).size))).toEqual([1, 1, 1, 1]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: test.info().outputPath('hangman-' + width + '.png') });
  }
});
