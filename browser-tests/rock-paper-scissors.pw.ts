import {expect, test, type Browser, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {change, newMatch, view} from '../server/src/pilot/matches.mjs';

const key = 'arcade:rps:v1';
const sizes = [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]];
/** A solo round stays in the page, hidden, behind a match. */
const pick = (page: Page, name: string) => page.locator('.hidden-round-choices').filter({visible: true}).getByRole('button', {name, exact: true});
const message = (page: Page) => page.locator('.arc-message').filter({visible: true});
const sides = (page: Page) => page.locator('.duel').filter({visible: true}).locator('> div');

async function solo(page: Page, save?: object) {
  await page.addInitScript(([k, value]) => {if (value && !localStorage.getItem(k)) localStorage.setItem(k, value);}, [key, save ? JSON.stringify(save) : ''] as const);
  await page.goto('/games/rock-paper-scissors/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}
/** Both seats of one match, on the real rules. An `older` server does not send `opponentChosen`. */
async function seats(browser: Browser, baseURL: string | undefined, run: (host: Page, guest: Page, sent: string[]) => Promise<void>, older = false) {
  const match = newMatch('rock-paper-scissors', 'host', 'Host', 'invite'), sent: string[] = [];
  change(match, 'guest', {type: 'join', invite: 'invite', name: 'Guest'});
  const contexts = await Promise.all(['host', 'guest'].map(() => browser.newContext({baseURL, serviceWorkers: 'block', viewport: {width: 360, height: 640}})));
  try {
    const [host, guest] = await Promise.all(contexts.map(async (context, i) => {
      const identity = ['host', 'guest'][i];
      await context.route('**/v1/pilot/matches**', async route => {
        const id = new URL(route.request().url()).pathname.split('/matches/')[1];
        if (id && id !== match.id) return route.fulfill({status: 404, json: {error: 'Match unavailable.'}});
        try {
          if (route.request().method() === 'POST') change(match, identity, route.request().postDataJSON());
        } catch (error) {
          return route.fulfill({status: 409, json: {error: (error as Error).message}});
        }
        const seen = view(match, identity);
        if (older) delete (seen as {opponentChosen?: boolean}).opponentChosen;
        const json = id ? seen : [seen];
        if (identity === 'guest') sent.push(JSON.stringify(json));
        return route.fulfill({json});
      });
      const page = await context.newPage();
      await page.goto('/games/rock-paper-scissors/#match=' + match.id);
      await expect(pick(page, 'Rock')).toBeEnabled();
      return page;
    }));
    await run(host, guest, sent);
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
}

test('rps: an older save shows its round, now with the reason', async ({page}) => {
  await solo(page, {round: {player: 1, computer: 0}, score: {wins: 3, losses: 1, draws: 2}});
  await expect(page.getByRole('dialog', {name: 'You win!'})).toHaveAccessibleDescription('You: Paper · Computer: Rock. Paper covers Rock.');
  await page.getByRole('button', {name: 'View game'}).click();
  await expect(message(page)).toHaveText('Paper covers Rock. You win!');
  await expect(sides(page)).toHaveText(['YouPaper✓ Winner', 'ComputerRock']);
  await page.locator('.round-next').press('Enter');
  await expect(pick(page, 'Rock')).toBeFocused();
  await expect(page.locator('.arc-score')).toHaveText('Wins 3 · Losses 1 · Draws 2');
});

test('rps: your solo choice locks, survives a refresh and counts once', async ({page}) => {
  await page.clock.install();
  await solo(page);
  await pick(page, 'Scissors').focus();
  await page.keyboard.press('Enter');
  await expect(message(page)).toHaveText('You chose Scissors. The computer is choosing.');
  await expect(sides(page).first()).toHaveText('YouScissors✓ Locked in');
  await expect(pick(page, 'Scissors')).toBeFocused();
  await expect(pick(page, 'Scissors')).toHaveAttribute('aria-pressed', 'true');
  await pick(page, 'Rock').click({force: true});
  await expect(sides(page).first()).toContainText('Scissors');
  // The computer's answer is already fixed, so another device would end the round the same way.
  const {computer} = await page.evaluate(k => JSON.parse(localStorage.getItem(k)!).pending, key);
  await page.reload();
  await expect(message(page)).toHaveText('You chose Scissors. The computer is choosing.');
  await page.clock.runFor(3000);
  await expect(page.getByRole('dialog')).toContainText('You: Scissors');
  const saved = await page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key);
  expect(saved.round).toEqual({player: 2, computer});
  expect(saved.pending).toBeUndefined();
  expect(saved.score.wins + saved.score.losses + saved.score.draws).toBe(1);
});

test('rps: a match shows only that a choice was made until both have chosen', async ({browser, baseURL}) => {
  await seats(browser, baseURL, async (host, guest, sent) => {
    await expect(message(host)).toHaveText('Choose your move. Neither choice shows until both are made');
    await pick(host, 'Paper').press('Enter');
    await expect(message(host)).toHaveText('You chose Paper. Waiting for your opponent to choose');
    await expect(sides(host)).toHaveText(['YouPaper✓ Locked in', 'Opponent?Choosing…']);
    await expect(pick(host, 'Paper')).toBeFocused();
    await expect(message(guest)).toHaveText('Your opponent has chosen. Your turn');
    await expect(sides(guest)).toHaveText(['You?Choose', 'Opponent?Hidden✓ Locked in']);
    // Nothing on the guest's page or in its responses tells which.
    await expect(guest.locator('.match-pilot [aria-pressed=true]')).toHaveCount(0);
    await expect(guest.locator('.match-pilot .duel .move-art')).toHaveCount(0);
    for (const response of sent) {
      expect(response).toContain('"choice":null');
      expect(response).toContain('"revealedChoices":null');
      expect(response).not.toContain('"choices"');
    }
    await host.reload();
    await expect(sides(host).first()).toHaveText('YouPaper✓ Locked in');
    await pick(host, 'Rock').click({force: true});
    // The host is away when the guest chooses, and gets the reveal on returning.
    await host.context().setOffline(true);
    await pick(guest, 'Rock').click();
    await expect(guest.getByRole('dialog', {name: 'You lost.'})).toHaveAccessibleDescription('Paper covers Rock');
    await expect(host.getByRole('dialog')).toHaveCount(0);
    await host.context().setOffline(false);
    await expect(host.getByRole('dialog', {name: 'You won!'})).toHaveAccessibleDescription('Paper covers Rock', {timeout: 10000});
    await host.getByRole('button', {name: 'View game'}).click();
    await expect(message(host)).toHaveText('Paper covers Rock. You won');
    await expect(sides(host)).toHaveText(['YouPaper✓ Winner', 'OpponentRock']);
    await expect(host.locator('.round-next')).toHaveText('Rematch');
  });
});

test('rps: an older server does not say whether the opponent chose, and offline choices look unavailable', async ({browser, baseURL}) => {
  await seats(browser, baseURL, async (host, guest) => {
    await pick(host, 'Paper').click();
    await expect(sides(host)).toHaveText(['YouPaper✓ Locked in', 'Opponent?Hidden']);
    await expect(sides(guest)).toHaveText(['You?Choose', 'Opponent?Hidden']);
    await guest.context().setOffline(true);
    await expect(pick(guest, 'Rock')).toBeDisabled();
    await expect(pick(guest, 'Rock')).toHaveCSS('cursor', 'not-allowed');
    await expect(guest.getByText('Offline. Reconnect to play your turn.')).toBeVisible();
  }, true);
});

test('rps: a drawn match still leads to a rematch', async ({browser, baseURL}) => {
  await seats(browser, baseURL, async (host, guest) => {
    await Promise.all([pick(host, 'Rock').click(), pick(guest, 'Rock').click()]);
    for (const page of [host, guest]) {
      const dialog = page.getByRole('dialog', {name: 'Draw.'});
      await expect(dialog).toHaveAccessibleDescription('Both chose Rock', {timeout: 10000});
      await expect(dialog.getByRole('button', {name: 'Rematch'})).toBeEnabled();
    }
  });
});

test('rps: leaving after one choice never shows it', async ({browser, baseURL}) => {
  await seats(browser, baseURL, async (host, guest) => {
    await pick(host, 'Paper').click();
    await expect(message(guest)).toHaveText('Your opponent has chosen. Your turn');
    await host.getByRole('button', {name: 'Game menu'}).click();
    await host.locator('#game-options').getByRole('button', {name: 'Resign'}).click();
    await answerConfirm(host, true);
    await expect(guest.getByRole('dialog', {name: 'You won by resignation!'})).toBeVisible({timeout: 10000});
    await guest.getByRole('button', {name: 'View game'}).click();
    // The guest never chose, so nothing of the guest's is hidden.
    await expect(sides(guest)).toHaveText(['You?No choice', 'Opponent?Hidden']);
    await expect(guest.locator('.match-pilot')).not.toContainText('Paper');
  });
});

/** The board, choices and result stay in view, with sound names, at normal and doubled text. */
async function fits(page: Page, [width, height]: number[], scope: string) {
  await page.setViewportSize({width, height});
  const bottom = await page.locator('.round-next, .hidden-round-choices').filter({visible: true}).last().evaluate(el => el.getBoundingClientRect().bottom + scrollY);
  expect(bottom, `${width}×${height}`).toBeLessThanOrEqual(height);
  const sound = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include(scope).analyze()).violations).toEqual([]);
  };
  await sound();
  const enlarge = await page.addStyleTag({content: 'html{font-size:200%!important}'});
  await sound();
  await enlarge.evaluate(el => (el as Element).remove());
}

test('rps: solo fits every screen at the start and the end, and the choices keep their place', async ({page}) => {
  test.setTimeout(90000);
  await page.clock.install();
  await solo(page);
  // CI and some phones use wider letters than this machine.
  await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const top = () => page.locator('.hidden-round-choices').evaluate(el => el.getBoundingClientRect().top + scrollY);
  for (const size of sizes) await fits(page, size, '.rps-game');
  await page.setViewportSize({width: 360, height: 640});
  const before = await top();
  await pick(page, 'Rock').click();
  // The match test covers the same board while it waits.
  expect(await top()).toBe(before);
  await page.clock.runFor(3000);
  await page.getByRole('button', {name: 'View game'}).click();
  for (const size of sizes) await fits(page, size, '.rps-game');
});

test('rps: a match fits every screen while waiting and at the end', async ({browser, baseURL}) => {
  test.setTimeout(90000);
  await seats(browser, baseURL, async (host, guest) => {
    for (const page of [host, guest]) await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
    await pick(host, 'Scissors').click();
    await expect(message(guest)).toHaveText('Your opponent has chosen. Your turn');
    for (const page of [host, guest]) for (const size of sizes) await fits(page, size, '.match-pilot');
    await pick(guest, 'Rock').click();
    for (const page of [host, guest]) {
      await page.getByRole('button', {name: 'View game'}).click({timeout: 10000});
      for (const size of sizes) await fits(page, size, '.match-pilot');
    }
  });
});
