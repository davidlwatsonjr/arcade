import {expect, test, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {announcements, twoPlayers} from './fixtures/two-players';
import {rematchId} from '../server/src/pilot/matches.mjs';

const slow = {timeout: 15000};
/** Both rows count from the viewer's left, so your pit 1 is the other player's view of pit 6. */
const pit = (page: Page, number: number, side = 'Your') => page.locator('.match-pilot').getByRole('button', {name: new RegExp(`^${side} pit ${number},`)});
const store = (page: Page, side = 'Your') => page.locator('.match-pilot .ex-stores>div').filter({hasText: side + ' store'}).locator('strong');
const status = (page: Page) => page.locator('.match-pilot .arc-message');
const dialog = (page: Page) => page.locator('dialog.round-finish[open]');
const still = (...pages: Page[]) => Promise.all(pages.map(page => page.emulateMedia({reducedMotion: 'reduce'})));
async function menu(page: Page, item: string) {
  await page.getByRole('button', {name: 'Game menu'}).click();
  await page.locator('#game-options').getByRole('button', {name: item, exact: true}).click();
}
/** Seat 1's pits and store, then seat 2's. Seat 1, the host, is on turn. */
const at = (...pits: number[]) => ({position: (state: any) => ({...state, pits})});
const beforeCapture = at(1, 0, 0, 0, 0, 3, 10, 1, 1, 1, 1, 6, 1, 23);
/** The host's pit 1 captures and empties the guest's side. */
const nearly = at(1, 0, 0, 0, 0, 3, 20, 0, 0, 0, 0, 4, 0, 20);

test('mancala match: each player has their own pits in the bottom row, also after a refresh', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'mancala', async ({host, guest}) => {
    await expect(status(host)).toHaveText('You start. Choose one of your pits in the bottom row.');
    await expect(status(guest)).toHaveText('Waiting for opponent.');
    await expect(guest.locator('.match-pilot .ex-mancala-line button:not([aria-disabled])')).toHaveCount(0);
    // By keyboard: the focus stays on the pit after the move.
    await pit(host, 1).focus();
    await host.keyboard.press('ArrowRight');
    await expect(pit(host, 2)).toBeFocused();
    await host.keyboard.press('Enter');
    await expect(status(guest)).toHaveText('Host sowed 4 seeds from their pit 5. Your turn.', slow);
    await expect(status(host)).toHaveText('You sowed 4 seeds from pit 2. Waiting for opponent.', slow);
    await expect(pit(host, 2)).toBeFocused();
    const same = async () => {
      await expect(pit(host, 2)).toHaveAccessibleName('Your pit 2, 0 seeds, sown last');
      await expect(pit(guest, 5, 'Host')).toHaveAccessibleName('Host pit 5, 0 seeds, sown last');
      await expect(pit(host, 6)).toHaveAccessibleName('Your pit 6, 5 seeds, last seed');
      await expect(pit(guest, 1, 'Host')).toHaveAccessibleName('Host pit 1, 5 seeds, last seed');
      await expect(pit(guest, 1)).toHaveAccessibleName('Your pit 1, 4 seeds, playable');
      await expect(status(guest)).toHaveText('Host sowed 4 seeds from their pit 5. Your turn.');
      for (const page of [host, guest]) {
        const [mine, theirs] = await Promise.all([pit(page, 1), pit(page, 1, page === host ? 'Guest' : 'Host')].map(button => button.boundingBox()));
        expect(mine!.y).toBeGreaterThan(theirs!.y);
        expect(mine!.x).toBeCloseTo(theirs!.x, 0);
      }
    };
    await same();
    await Promise.all([host.reload(), guest.reload()]);
    await same();
    await pit(guest, 3).click();
    await expect(status(host)).toHaveText('Guest sowed 4 seeds from their pit 4 and ended in their store. They play again.', slow);
    await expect(status(guest)).toHaveText('You sowed 4 seeds from pit 3 and ended in your store. Play again.');
    for (const [page, side] of [[host, 'Guest'], [guest, 'Your']] as const) await expect(store(page, side)).toHaveText('1');
  });
});

test('mancala match: the other side and empty pits send nothing', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'mancala', async ({host, guest, stored}) => {
    const before = stored();
    await pit(host, 2).click({force: true}); // empty
    await pit(host, 1, 'Guest').click({force: true});
    await pit(guest, 1).click({force: true}); // not their turn
    await expect(status(host)).toHaveText('Your turn.');
    expect(stored()).toEqual(before);
  }, beforeCapture);
});

test('mancala match: both see each seed of a capture, then the text and the marks', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'mancala', async ({host, guest}) => {
    await expect(status(guest)).toHaveText('Waiting for opponent.');
    const heard = await Promise.all([host, guest].map(announcements));
    // Each step of the board, from the guest's side.
    await guest.evaluate(() => {
      const steps: string[] = (window as any).steps = [], board = document.querySelector('.match-pilot .ex-mancala')!;
      const look = () => {const now = [...board.querySelectorAll('button')].map(button => button.textContent).join(); if (now !== steps.at(-1)) steps.push(now);};
      look();
      new MutationObserver(look).observe(board, {childList: true, subtree: true, characterData: true});
    });
    await pit(host, 1).click();
    await expect(status(guest)).toHaveText('Host sowed 1 seed from their pit 6 and captured 6 seeds. Your turn.', slow);
    await expect(status(host)).toHaveText('You sowed 1 seed from pit 1 and captured 6 seeds. Waiting for opponent.', slow);
    expect(await guest.evaluate(() => (window as any).steps)).toEqual([
      '3,0,0,0,0,1,1,1,1,1,6,1', '3,0,0,0,0,0,1,1,1,1,6,1', '3,0,0,0,1,0,1,1,1,1,6,1', '3,0,0,0,0,0,1,1,1,1,0,1']);
    await expect(pit(guest, 5)).toHaveAccessibleName('Your pit 5, 0 seeds, captured');
    await expect(pit(guest, 5, 'Host')).toHaveAccessibleName('Host pit 5, 0 seeds, captured');
    await expect(store(host)).toHaveText('17');
    expect((await heard[0]()).filter(text => text.includes('sowed'))).toEqual(['You sowed 1 seed from pit 1 and captured 6 seeds. Waiting for opponent.']);
    expect(await heard[1]()).toEqual(['Host sowed 1 seed from their pit 6 and captured 6 seeds. Your turn.']);
  }, beforeCapture);
});

test('mancala match: an unchanged answer from the API does not start the sowing again', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'mancala', async ({host, guest}) => {
    await expect(status(guest)).toHaveText('Waiting for opponent.');
    await guest.evaluate(() => {
      const falls: string[] = (window as any).falls = [], board = document.querySelector('.match-pilot .ex-mancala')!;
      new MutationObserver(() => {const at = board.querySelector('[data-last]')?.getAttribute('aria-label')?.split(',')[0] ?? 'store'; if (at !== falls.at(-1)) falls.push(at);})
        .observe(board, {attributes: true, subtree: true, attributeFilter: ['data-last']});
    });
    await pit(host, 1).click();
    await expect.poll(() => guest.evaluate(() => (window as any).falls.length), slow).toBeGreaterThan(1);
    // Returning to the page asks for the match again, in the middle of the sowing.
    await guest.evaluate(() => {window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange'));});
    await expect(status(guest)).toHaveText(/Your turn\.$/, slow);
    expect(await guest.evaluate(() => (window as any).falls)).toEqual([5, 4, 3, 2].map(number => 'Host pit ' + number));
  });
});

for (const [name, setup, results, totals] of [
  ['a win', nearly, ['You won. You sowed 1 seed from pit 1 and captured 4 seeds. You have 28 seeds and Guest has 20. Guest’s pits were empty, so you kept your last 3 seeds.',
    'You lost. Host sowed 1 seed from their pit 6 and captured 4 seeds. You have 20 seeds and Host has 28. Your pits were empty, so Host kept their last 3 seeds.'], ['28 to 20 seeds', '20 to 28 seeds']],
  ['a draw', at(1, 0, 0, 0, 0, 0, 19, 0, 0, 0, 0, 4, 0, 24), ['Draw. You sowed 1 seed from pit 1 and captured 4 seeds. You have 24 seeds and Guest has 24.',
    'Draw. Host sowed 1 seed from their pit 6 and captured 4 seeds. You have 24 seeds and Host has 24.'], Array(2).fill('24 to 24 seeds')],
] as const) test(`mancala match: ${name} shows after the last seed with the same count for both, then a rematch swaps seats`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'mancala', async ({host, guest, id}) => {
    await pit(host, 1).click();
    for (const [i, page, note] of [[0, host, 'Your opponent starts'], [1, guest, 'You start']] as const) {
      await expect(dialog(page)).toContainText(`${totals[i]}. ${page === guest ? 'Guest vs Host' : 'Host vs Guest'}. ${note} the rematch`, slow);
      await dialog(page).getByRole('button', {name: 'View game'}).click();
      await expect(status(page)).toHaveText(results[i]);
    }
    await guest.locator('.match-pilot .round-next').press('Enter');
    for (const page of [guest, host]) await expect(page).toHaveURL(new RegExp(rematchId(id)), slow);
    await expect(status(guest)).toHaveText('You start. Choose one of your pits in the bottom row.');
    await expect(pit(guest, 1)).toBeFocused();
    await expect(status(host)).toHaveText('Waiting for opponent.');
  }, setup);
});

test('mancala match: a lost move can be played again, and each event is announced once', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'mancala', async ({host, guest, guestContext, stored}) => {
    await still(host, guest);
    await expect(status(guest)).toHaveText('Waiting for opponent.');
    const heard = await announcements(guest), moved = 'Host sowed 4 seeds from their pit 6. Your turn.';
    await pit(host, 1).click();
    await expect(status(guest)).toHaveText(moved, slow);
    let drop = () => {};
    const dropped = new Promise<void>(resolve => {drop = resolve;});
    const block = async (route: any) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await dropped;
      await route.abort();
    };
    await guestContext.route('**/v1/pilot/matches/*', block);
    await pit(guest, 2).click();
    await expect(status(guest)).toHaveText('Sending…');
    await guestContext.setOffline(true);
    drop();
    await expect(status(guest)).toHaveText('Offline');
    await expect(pit(guest, 2)).toHaveAttribute('aria-disabled', 'true');
    await expect(pit(guest, 2)).toHaveCSS('cursor', 'not-allowed');
    await guestContext.unroute('**/v1/pilot/matches/*', block);
    await guestContext.setOffline(false);
    await expect(status(guest)).toHaveText(moved);
    expect((await heard()).filter(text => text === moved || text === 'Offline')).toEqual([moved]);
    expect(stored().revision).toBe(2);
    await pit(guest, 2).click();
    await expect(status(host)).toHaveText('Guest sowed 4 seeds from their pit 5. Your turn.', slow);
  });
});

test('mancala match: resigning, two matches at once and a re-invited guest', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'mancala', async ({host, guest, id, another, visitor}) => {
    const second = await another();
    await pit(host, 1).click();
    await expect(status(guest)).toHaveText(/Your turn\.$/, slow);
    await host.goto('/');
    await expect(host.locator('#in-progress').getByRole('link', {name: /Mancala/})).toHaveCount(2);
    await host.goto(`/games/mancala/#match=${second}`);
    await expect(status(host)).toHaveText(/^You start\./);
    await menu(host, 'Resign');
    await answerConfirm(host, true);
    await expect(dialog(host)).toContainText('You resigned', slow);
    await dialog(host).getByRole('button', {name: 'View game'}).click();
    await expect(status(host)).toHaveText('You resigned.');
    await host.goto('/');
    await host.goto(`/games/mancala/#match=${id}`);
    await menu(host, 'Re-invite guest');
    await answerConfirm(host, true);
    const panel = host.getByRole('dialog', {name: 'Re-invite guest'});
    await expect(panel.getByLabel('Invite link')).toHaveValue(/#match=.*&invite=/);
    const link = await panel.getByLabel('Invite link').inputValue();
    await panel.getByRole('button', {name: 'Close invitation'}).click();
    const {page} = await visitor();
    await page.goto(link);
    await page.getByLabel('Nickname').fill('New guest');
    await page.getByRole('button', {name: 'Join match'}).click();
    await expect(status(page)).toHaveText('Host sowed 4 seeds from their pit 6. Your turn.', slow);
    await pit(page, 1).click();
    await expect(status(host)).toHaveText('New guest sowed 4 seeds from their pit 6. Your turn.', slow);
  });
});

test('mancala match: two browsers play a whole game', async ({browser, baseURL}) => {
  test.setTimeout(120_000);
  await twoPlayers(browser, baseURL, 'mancala', async ({host, guest, stored}) => {
    await still(host, guest);
    for (let n = 0; stored().outcome === null; n++) {
      const {pits, turn} = JSON.parse(stored().gameState), page = turn ? guest : host, {revision} = stored();
      const full = [0, 1, 2, 3, 4, 5].filter(at => pits[turn * 7 + at]);
      await expect(page.locator('.match-pilot .ex-mancala-line button:not([aria-disabled])')).toHaveCount(full.length, slow);
      await pit(page, full[n * 5 % full.length] + 1).click();
      await expect.poll(() => stored().revision, slow).toBe(revision + 1);
    }
    for (const page of [host, guest]) await expect(dialog(page)).toBeVisible(slow);
    expect(stored().finishReason).toBe('played');
  });
});

for (const size of [[320, 640], [360, 640], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) for (const stage of ['start', 'middle', 'end'] as const)
  test(`mancala match: the ${stage} fits ${size.join('×')} from both seats`, async ({browser, baseURL}) => {
    await twoPlayers(browser, baseURL, 'mancala', async ({host, guest}) => {
      await still(host, guest);
      if (stage !== 'start') await pit(host, 1).click();
      if (stage === 'middle') await expect(status(guest)).toHaveText(/Your turn\.$/, slow);
      if (stage === 'end') for (const page of [host, guest]) await dialog(page).getByRole('button', {name: 'View game'}).click(slow);
      for (const page of [host, guest]) {
        const last = stage === 'end' ? page.locator('.match-pilot .round-next') : status(page);
        await expect(last).toBeVisible();
        const bottom = () => last.evaluate(el => el.getBoundingClientRect().bottom + scrollY);
        expect.soft(await bottom()).toBeLessThanOrEqual(size[1]);
        // CI and some phones use wider letters than this machine.
        const wide = await page.addStyleTag({content: '.arc-message{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
        expect.soft(await bottom()).toBeLessThanOrEqual(size[1]);
        await wide.evaluate(el => (el as Element).remove());
        const box = (await pit(page, 1).boundingBox())!;
        expect.soft(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(size[0] < 360 ? 40 : 44);
        const sound = async () => {
          expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
          expect.soft((await new AxeBuilder({page}).include('.match-pilot').analyze()).violations).toEqual([]);
        };
        await sound();
        expect.soft(await page.locator('.match-pilot .ex-stores span').evaluateAll(all => all.filter(el => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1).length)).toBe(0);
        const directory = process.env.ARCADE_MATCH_VISUAL_DIR;
        if (directory) await page.screenshot({path: `${directory}/mancala-${stage}-${size.join('x')}-${page === host ? 1 : 2}.png`});
        await page.addStyleTag({content: 'html{font-size:200%!important}'});
        await sound();
      }
    }, {...(stage === 'end' ? nearly : stage === 'middle' ? beforeCapture : {}), size});
  });

test('mancala match: the longest nickname stays inside the board', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'mancala', async ({host, id, visitor}) => {
    await menu(host, 'Re-invite guest');
    await answerConfirm(host, true);
    const panel = host.getByRole('dialog', {name: 'Re-invite guest'}), link = panel.getByLabel('Invite link');
    await expect(link).toHaveValue(new RegExp(id + '&invite='));
    const url = await link.inputValue();
    await panel.getByRole('button', {name: 'Close invitation'}).click();
    const {page} = await visitor(), name = 'W'.repeat(32);
    await page.goto(url);
    await page.getByLabel('Nickname').fill(name);
    await page.getByRole('button', {name: 'Join match'}).click();
    await expect(store(host, name)).toHaveText('0', slow);
    const [board, label] = await Promise.all(['.ex-mancala', '.ex-stores>.bot'].map(part => host.locator('.match-pilot ' + part).boundingBox()));
    expect(label!.x).toBeGreaterThan(board!.x);
    expect(label!.width).toBeLessThan(board!.width / 2);
    expect(label!.height).toBeLessThan(90);
    // The words of your own label stay whole.
    const own = host.locator('.match-pilot .ex-stores>div:not(.bot)>span');
    expect(await own.evaluate(el => {const line = document.createRange(); line.selectNodeContents(el); return line.getClientRects().length <= 2 && el.scrollWidth <= el.clientWidth + 1;})).toBe(true);
    expect(await host.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }, {size: [320, 640]});
});

for (const size of [[740, 360], [844, 390]]) test(`mancala match: pits stay large enough to tap at ${size.join('×')}`, async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'mancala', async ({host}) => {
    const box = (await pit(host, 1).boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    expect(await host.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }, {size});
});

test('mancala match: a reply during the sowing waits until your move was shown', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'mancala', async ({host, guest}) => {
    await still(guest);
    const heard = await announcements(host);
    // Twelve seeds take 1.5 seconds. The guest sees them at once and replies.
    await pit(host, 1).click();
    await pit(guest, 1).click(slow);
    await expect(status(host)).toHaveText(/^Guest sowed .* Your turn\.$/, slow);
    const said = (await heard()).filter(text => text.includes('sowed'));
    expect(said).toEqual(['You sowed 12 seeds from pit 1. Waiting for opponent.', expect.stringMatching(/^Guest sowed/)]);
    await expect(pit(host, 1)).toBeVisible();
  }, at(12, 1, 1, 1, 1, 1, 7, 4, 4, 4, 4, 4, 4, 0));
});

test('mancala match: a player who returns is told every pit of the other player’s turn', async ({browser, baseURL}) => {
  await twoPlayers(browser, baseURL, 'mancala', async ({host, guest}) => {
    await still(host, guest);
    const address = guest.url();
    await guest.goto('/');
    await pit(host, 3).click();
    await expect(status(host)).toHaveText('You sowed 4 seeds from pit 3 and ended in your store. Play again.', slow);
    await pit(host, 6).click();
    // The player who sowed is told only the new move.
    await expect(status(host)).toHaveText('You sowed 5 seeds from pit 6. Waiting for opponent.', slow);
    await guest.goto(address);
    await expect(status(guest)).toHaveText('Host first sowed from pit 4. Host sowed 5 seeds from their pit 1. Your turn.', slow);
  });
});
