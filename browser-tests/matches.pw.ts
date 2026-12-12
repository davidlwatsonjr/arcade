import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

function match(id: string, overrides = {}) {
  return {
    id, game: 'tic-tac-toe', board: Array(9).fill(0), names: ['Host', 'Guest'],
    width: 3, turn: 1, seat: 1, outcome: null, revision: 1, updated: 1797090000000,
    ...overrides,
  };
}

test('lobby and per-game lists share grouping, results and rematch history', async ({ page }) => {
  const oldId = '00000000-0000-4000-8000-000000000001';
  const hash = createHash('sha256').update('rematch:' + oldId).digest('hex').slice(0, 32);
  const rematchId = hash.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
  const matches = [
    match(oldId, { outcome: 1, board: [1, 1, 1, 2, 2, 0, 0, 0, 0] }),
    match(rematchId, { names: ['Host', 'Rematch opponent'], updated: 1797090010000 }),
    match('older', { names: ['Host', 'Older opponent'] }),
    match('connect', { game: 'connect-four', width: 7, turn: 2, board: Array(42).fill(0) }),
    match('resigned', { outcome: 2 }),
    match('draw', { outcome: 'draw' }),
    match('pending', { names: ['Host'] }),
  ];
  await page.setViewportSize({ width: 320, height: 740 });
  await page.route('**/v1/pilot/matches**', async route => {
    const id = new URL(route.request().url()).pathname.split('/matches/')[1];
    await route.fulfill({ json: id ? matches.find(m => m.id === id) : matches });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Multiplayer matches' }).click();
  const lobby = page.locator('#lobby-matches');
  await expect(lobby.getByRole('heading', { name: 'Your turn (2)' })).toBeVisible();
  await expect(lobby.getByRole('heading', { name: 'Waiting (2)' })).toBeVisible();
  await expect(lobby.getByRole('link').first()).toContainText('Rematch opponent');
  await expect(lobby.getByText('You resigned')).toBeHidden();
  await lobby.getByText('Finished (3)', { exact: true }).click();
  await expect(lobby.getByText('Rematch started', { exact: true })).toBeVisible();
  await expect(lobby.getByText('No rematch yet', { exact: true })).toHaveCount(2);
  await expect(lobby.getByText('You resigned', { exact: true })).toBeVisible();
  await expect(lobby.getByText('Draw', { exact: true })).toBeVisible();
  await expect(lobby.getByText('Updated', { exact: false }).first()).toBeVisible();
  expect((await new AxeBuilder({ page }).include('#lobby-matches').analyze()).violations).toEqual([]);

  await lobby.getByRole('link', { name: /Rematch opponent/ }).click();
  await expect(page.locator('.match-board')).toBeVisible();
  await page.getByRole('button', { name: 'My matches', exact: true }).click();
  const perGame = page.getByRole('region', { name: 'My matches' });
  await expect(perGame.getByRole('heading', { name: 'Waiting (1)' })).toBeVisible();
  await expect(perGame.getByText('Connect Four')).toHaveCount(0);
  await perGame.getByText('Finished (3)', { exact: true }).click();
  await expect(perGame.getByText('Rematch started', { exact: true })).toBeVisible();
  await perGame.getByRole('button', { name: /Rematch opponent/ }).click();
  await expect(page.locator('.match-board')).toBeVisible();
});
