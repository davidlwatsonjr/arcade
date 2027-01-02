import {test, expect, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {change, newMatch, rematchId, view} from '../server/src/pilot/matches.mjs';

const key = 'arcade:hangman:v1';
const letter = (page: Page, name: string) => page.locator('.hm-keys button').nth(name.charCodeAt(0) - 65);
const guesses = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!).guesses.join(''), key);
async function open(page: Page, answer: string, guessed = '') {
  await page.addInitScript(([k, value]) => {if (!localStorage.getItem(k)) localStorage.setItem(k, value);},
    [key, JSON.stringify({answer, history: [answer], guesses: [...guessed]})]);
  await page.goto('/games/hangman/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}

test('hangman: used letters say whether they were correct or missed', async ({page}) => {
  await open(page, 'PIZZA', 'AE');
  await expect(letter(page, 'A')).toHaveAccessibleName('A correct');
  await expect(letter(page, 'E')).toHaveAccessibleName('E missed');
  await expect(letter(page, 'B')).toHaveAccessibleName('B');
  await expect(page.locator('.hm-meter')).toContainText('5 misses left');
  await letter(page, 'Q').click();
  await expect(page.locator('.hm-reader')).toHaveText(/^Q is not in the word\. blank blank blank blank A\. 4 incorrect guesses left\.$/);
  // A repeated guess costs nothing.
  await letter(page, 'Q').click({force: true});
  await page.keyboard.press('q');
  expect(await guesses(page)).toBe('AEQ');
});

test('hangman: typed letters and on-screen keys give the same round', async ({page}) => {
  await open(page, 'PIZZA');
  await page.keyboard.press('z');
  await page.keyboard.press('Shift+E');
  await letter(page, 'P').click();
  expect(await guesses(page)).toBe('ZEP');
  // Neither a shortcut nor a dialog guesses.
  await page.keyboard.press('Control+b');
  await page.getByRole('button', {name: 'Settings', exact: true}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('i');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.keyboard.press('i');
  expect(await guesses(page)).toBe('ZEP');
});

test('hangman: typed guesses count as play', async ({page}) => {
  await page.clock.install({time: new Date('2026-12-31T12:00:00Z')});
  await open(page, 'WOODPECKER');
  for (const typed of 'woodpck') {
    await page.keyboard.press(typed);
    await page.clock.runFor(15_000);
  }
  // Seven guesses in 105 seconds: no idle reminder, and the time is recorded.
  await expect(page.getByText('Ready to keep playing?')).toBeHidden();
  await page.goto('/');
  const played = await page.evaluate(() => JSON.stringify(localStorage));
  expect(Number(/hangman\\*":(\d+)/.exec(played.slice(played.indexOf('play-time')))?.[1])).toBeGreaterThan(60);
});

test('hangman: the letters are one tab stop and keep the focus through a round', async ({page}) => {
  await open(page, 'PIZZA', 'PZA');
  await expect(page.locator('.hm-keys button[tabindex="0"]')).toHaveCount(1);
  await letter(page, 'A').focus();
  await page.keyboard.press('ArrowRight');
  await expect(letter(page, 'B')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(letter(page, 'I')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(letter(page, 'H')).toBeFocused();
  await page.keyboard.press('i');
  const result = page.getByRole('dialog');
  await expect(result).toContainText('You guessed it!');
  await expect(result).toContainText('PIZZA');
  await result.getByRole('button', {name: 'Play again'}).press('Enter');
  await expect(letter(page, 'A')).toBeFocused();
  expect(await guesses(page)).toBe('');
});

test('hangman: the last miss ends the round and reveals the word', async ({page}) => {
  await open(page, 'PIZZA', 'BCDEF');
  await expect(page.locator('.hm-meter')).toContainText('1 miss left');
  await letter(page, 'G').click();
  await expect(page.getByRole('dialog')).toContainText('Out of guesses');
  await page.getByRole('button', {name: 'View game'}).click();
  await expect(page.locator('.hm-tile')).toHaveText([...'PIZZA']);
  await page.keyboard.press('p');
  expect(await guesses(page)).toBe('BCDEFG');
});

test('hangman: roles are named, swap in the rematch, and the secret stays with its setter', async ({browser, baseURL}) => {
  let next: ReturnType<typeof newMatch> | undefined;
  const match = newMatch('hangman', 'host', 'Hana', 'invite');
  change(match, 'guest', {type: 'join', invite: 'invite', name: 'Gus'});
  const seen: string[] = [];
  let refuse = false;
  const contexts = await Promise.all([0, 1].map(() => browser.newContext({baseURL, serviceWorkers: 'block', viewport: {width: 360, height: 640}})));
  try {
    const [host, guest] = await Promise.all(contexts.map(async (context, i) => {
      const identity = i ? 'guest' : 'host';
      await context.route('**/v1/pilot/matches**', async route => {
        if (route.request().method() === 'POST') await new Promise(done => setTimeout(done, 200));
        if (route.request().method() === 'POST' && refuse) return route.fulfill({status: 503, json: {error: 'Try again.'}});
        const id = new URL(route.request().url()).pathname.split('/matches/')[1];
        const action = route.request().method() === 'POST' && route.request().postDataJSON();
        const send = (json: unknown) => {if (i) seen.push(JSON.stringify(json));return route.fulfill({json});};
        if (action?.type === 'rematch') {
          next ??= {...newMatch('hangman', 'guest', 'Gus', ''), id: rematchId(match.id), seats: ['guest', 'host'], names: ['Gus', 'Hana'], invite: null};
          return send(view(next, identity));
        }
        if (next && id === next.id) return send(view(next, identity));
        if (id && id !== match.id) return route.fulfill({status: 404, json: {error: 'Match unavailable.'}});
        if (action) {
          try {change(match, identity, action);}
          catch (error: any) {return route.fulfill({status: error.status ?? 500, json: {error: error.message}});}
        }
        return send(id ? view(match, identity) : [view(match, identity)]);
      });
      const page = await context.newPage();
      await page.goto('/games/hangman/#match=' + match.id);
      return page;
    }));
    const status = (page: Page) => page.locator('.match-pilot .arc-message');
    const keys = guest.locator('.match-pilot .hm-keys button');
    await expect(host.locator('.match-pilot')).toContainText('You set the word. Gus guesses.');
    await expect(guest.locator('.match-pilot')).toContainText('You guess. Waiting for Hana to choose a word or phrase.');
    await host.getByLabel('Secret word or phrase').fill('Jazz Hop');
    // A failed attempt keeps the focus where it was.
    const set = host.getByRole('button', {name: 'Set word or phrase'});
    refuse = true;
    await set.press('Enter');
    await expect(host.getByText('Try again.')).toBeVisible();
    await expect(set).toBeFocused();
    refuse = false;
    await set.press('Enter');
    await expect(status(host)).toHaveText('You set the word. Gus is guessing.');
    await expect(host.locator('.match-pilot .hm-panel')).toBeFocused();
    await expect(status(guest)).toHaveText('You guess. Hana set the word.', {timeout: 15000});
    // Typing reaches the match, not the solo round behind it.
    await guest.keyboard.press('z');
    await expect(keys.nth(25)).toHaveAccessibleName('Z correct');
    expect(match.guesses).toEqual(['Z']);
    expect(await guest.evaluate(k => JSON.parse(localStorage.getItem(k) ?? '{"guesses":[]}').guesses, key)).toEqual([]);
    await keys.nth(16).click();
    await expect(keys.nth(16)).toHaveAccessibleName('Q missed');
    await expect(keys.nth(16)).toBeFocused();
    // The random part of an asset's file name can contain any three letters.
    const content = (await guest.content()).replace(/\/assets\/[\w.-]+/g, '');
    for (const text of [...seen, content]) expect(text).not.toMatch(/JAZZ|J A Z Z|HOP|H O P/i);
    // Letters typed while a guess is still being sent wait their turn.
    await guest.keyboard.type('jahjop', {delay: 20});
    await expect.poll(() => match.guesses?.join('')).toBe('ZQJAHOP');
    for (const [page, text] of [[host, 'You lost. You guess in the rematch.'], [guest, 'You won. You set the word in the rematch.']] as const) {
      const result = page.getByRole('dialog');
      await expect(result).toContainText('JAZZ HOP. ' + text.split('. ')[1], {timeout: 15000});
      await result.getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(text);
      expect((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
    }
    await guest.getByRole('button', {name: 'Rematch', exact: true}).press('Enter');
    await expect(guest.getByLabel('Secret word or phrase')).toBeFocused();
    await expect(host.locator('.match-pilot')).toContainText('You guess. Waiting for Gus', {timeout: 15000});
    await expect(host.locator('.match-pilot .hm-keys button').first()).toBeFocused();
  } finally {await Promise.all(contexts.map(context => context.close()));}
});

for (const [width, height] of [[320, 640], [360, 640], [768, 1024], [1024, 768], [1366, 768]]) test(`hangman: ${width}×${height} keeps the word, letters and result on screen`, async ({page}) => {
  await page.setViewportSize({width, height});
  await open(page, 'WOODPECKER', 'OEDXYZQV');
  // CI and some phones use wider letters than this machine.
  await page.addStyleTag({content: '*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const sound = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.hm-solo').analyze()).violations).toEqual([]);
  };
  for (const box of await page.locator('.hm-keys button').evaluateAll(all => all.map(el => el.getBoundingClientRect().toJSON()))) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  // At 320 the letters need a fifth row to stay easy to tap.
  if (width > 320) expect(await page.locator('.hm-keys').evaluate(el => el.getBoundingClientRect().bottom + scrollY)).toBeLessThanOrEqual(height);
  await sound();
  await letter(page, 'J').click();
  await page.getByRole('button', {name: 'View game'}).click();
  await sound();
  // The misses left stay readable with enlarged text.
  await page.addStyleTag({content: 'html{font-size:200%!important}'});
  expect(await page.locator('.hm-meter span').evaluateAll(parts => parts.every(part => {
    const box = part.getBoundingClientRect(), panel = part.closest('.hm-panel')!.getBoundingClientRect();
    return box.left >= panel.left && box.right <= panel.right;
  }))).toBe(true);
});
