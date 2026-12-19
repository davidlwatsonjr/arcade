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

  await lobby.getByRole('link', { name: /^Tic-Tac-Toe Your turn vs Rematch opponent/ }).click();
  await expect(page.locator('.match-board')).toBeVisible();
  await page.getByRole('button',{name:'Game menu'}).click();
  await page.getByRole('button', { name: 'My matches', exact: true }).click();
  const perGame = page.getByRole('region', { name: 'My matches' });
  await expect(perGame.getByRole('heading', { name: 'Waiting (1)' })).toBeVisible();
  await expect(perGame.getByText('Connect Four')).toHaveCount(0);
  await perGame.getByText('Finished (3)', { exact: true }).click();
  await expect(perGame.getByText('Rematch started', { exact: true })).toBeVisible();
  await perGame.getByRole('button', { name: /^Tic-Tac-Toe Your turn vs Rematch opponent/ }).click();
  await expect(page.locator('.match-board')).toBeVisible();
});

test('live viewers follow a rematch while history keeps the final board', async ({ browser, baseURL }) => {
  const oldId = '00000000-0000-4000-8000-000000000001';
  const hash = createHash('sha256').update('rematch:' + oldId).digest('hex').slice(0, 32);
  const nextId = hash.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
  let previous = match(oldId);
  let next: ReturnType<typeof match> | undefined;
  const contexts = await Promise.all(Array.from({ length: 3 }, () => browser.newContext({ baseURL, serviceWorkers: "block" })));
  try {
    const pages = await Promise.all(contexts.map(async context => {
      await context.route('**/v1/pilot/matches**', async route => {
        const id = new URL(route.request().url()).pathname.split('/matches/')[1];
        if (route.request().method() === 'POST') {
          next = match(nextId, { names: ['Guest', 'Host'], seat: 2 });
          await route.fulfill({ json: next });
        } else if (id === nextId && !next) {
          await route.fulfill({ status: 404, json: { error: 'Match unavailable.' } });
        } else {
          await route.fulfill({ json: id === oldId ? previous : id === nextId ? next : next ? [previous, next] : [previous] });
        }
      });
      return context.newPage();
    }));
    const [starter, viewer, historyPage] = pages;
    const url = '/games/tic-tac-toe/#match=' + oldId;
    await Promise.all([starter.goto(url), viewer.goto(url)]);
    await Promise.all([starter, viewer].map(page => expect(page.locator('.match-board button').first()).toBeEnabled()));
    previous = match(oldId, { outcome: 1, revision: 2, board: [1, 1, 1, 2, 2, 0, 0, 0, 0] });
    await expect(viewer.getByText('You won', { exact: true })).toBeVisible();
    await starter.locator('.round-finish[open]').getByRole('button',{name:'View game'}).click();
    await starter.getByRole('button',{name:'Game menu'}).click();
    await starter.locator('#game-options').getByRole('button', { name: 'Rematch', exact: true }).click();
    await expect(viewer).toHaveURL(new RegExp(nextId + '$'));
    await expect(viewer.locator('.match-board button').first()).toHaveAttribute('aria-label', /empty/);

    await historyPage.goto(url);
    await expect(historyPage.getByText('You won', { exact: true })).toBeVisible();
    await expect(historyPage).toHaveURL(new RegExp(oldId + '$'));
    await historyPage.locator('.round-finish[open]').getByRole('button',{name:'View game'}).click();
    await historyPage.getByRole('button',{name:'Game menu'}).click();
    await historyPage.locator('#game-options').getByRole('button', { name: 'Open rematch', exact: true }).click();
    await expect(historyPage).toHaveURL(new RegExp(nextId + '$'));
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
});

test('opening an unread update clears it while your turn stays actionable', async ({ page }) => {
  const id = '00000000-0000-4000-8000-000000000001';
  let unread = [{ revision: 1, type: 'moved', at: 1797090000000 }];
  await page.addInitScript(() => localStorage.setItem('arcade:match-guest', 'a'.repeat(64)));
  await page.route('**/v1/pilot/matches**', async route => {
    if (route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toEqual({ type: 'markRead', through: 1 });
      unread = [];
    }
    const data = match(id, { notifications: unread });
    await route.fulfill({ json: new URL(route.request().url()).pathname.endsWith(id) ? data : [data] });
  });

  await page.goto('/');
  const matchesButton=page.getByRole('button',{name:'Multiplayer matches',exact:true});
  await expect(matchesButton).toHaveAccessibleDescription('1 item, 1 your turn, 1 unread');
  await matchesButton.click();
  await page.getByText('Match updates (1 unread)', { exact: true }).click();
  await page.getByRole('link', { name: /Guest made a move/ }).click();
  await expect(page.locator('.match-board')).toBeVisible();
  await expect.poll(() => unread.length).toBe(0);
  await page.goto('/');
  await expect(matchesButton).toHaveAccessibleDescription('1 item, 1 your turn, 0 unread');
});

test('idle reminders wait for a playable multiplayer turn', async ({page}) => {
  await page.clock.install();
  await page.addInitScript(() => { Math.random = () => 0; });
  const id = '00000000-0000-4000-8000-123456789123';
  let current = match(id, {turn:2});
  await page.route('**/v1/pilot/matches**', route => route.fulfill({
    json: new URL(route.request().url()).pathname.endsWith(id) ? current : [current]
  }));
  await page.goto('/games/tic-tac-toe/#match=' + id);
  const game = page.locator('.match-pilot');
  await expect(game).toHaveAttribute('data-match-turn','waiting');
  await expect(page.locator('.match-board')).toBeVisible();
  await page.clock.fastForward(75000);
  await expect(page.locator('.move-reminder')).toBeHidden();
  current = match(id, {turn:1,revision:2});
  await page.clock.fastForward(5000);
  await expect(game).toHaveAttribute('data-match-turn','ready');
  await page.clock.fastForward(65000);
  await expect(page.locator('.move-reminder')).toBeVisible();
});

test('online boards and move choices precede match feedback',async({page})=>{
  const id='00000000-0000-4000-8000-111111111111';
  let current=match(id);
  await page.route('**/v1/pilot/matches**',route=>route.fulfill({json:new URL(route.request().url()).pathname.endsWith(id)?current:[current]}));
  await page.setViewportSize({width:390,height:844});
  await page.goto('/games/tic-tac-toe/#match='+id);
  const online=page.locator('.match-pilot');
  await expect(online.locator('.match-board')).toBeVisible();
  expect((await online.locator('.match-board').boundingBox())!.y).toBeLessThan((await online.locator('.arc-message').boundingBox())!.y);
  current=match(id,{game:'rock-paper-scissors',choice:null});
  await page.goto('/games/rock-paper-scissors/#match='+id);
  await expect(online.locator('.hidden-round-choices')).toBeVisible();
  const positions=await Promise.all(['.duel','.hidden-round-choices','.arc-message'].map(s=>online.locator(s).boundingBox()));
  expect(positions[0]!.y).toBeLessThan(positions[1]!.y);
  expect(positions[1]!.y).toBeLessThan(positions[2]!.y);
});

for (const game of ['tic-tac-toe','connect-four','reversi','hangman','rock-paper-scissors']) {
  test(game+' online continuation and invitation actions stay near the board',async({page})=>{
    const id='00000000-0000-4000-8000-111111111111';
    const board=game==='reversi'?Array(64).fill(1):game==='connect-four'?Array(42).fill(1):[1,1,1,2,2,0,0,0,0];
    let current=match(id,{game,board,width:game==='reversi'?8:game==='connect-four'?7:3,outcome:1,
      ...(game==='hangman'?{word:'CAT',guesses:['A','C','T']}:game==='rock-paper-scissors'?{choice:0,revealedChoices:{1:0,2:2}}:{})});
    await page.route('**/v1/pilot/matches**',route=>{
      const path=new URL(route.request().url()).pathname;
      if(path.endsWith(id))return route.fulfill({json:current});
      if(path.endsWith('/matches'))return route.fulfill({json:[current]});
      return route.fulfill({status:404,json:{error:'Match unavailable.'}});
    });
    await page.setViewportSize({width:360,height:640});
    await page.goto('/games/'+game+'/#match='+id);
    const online=page.locator('.match-pilot');
    await online.locator('.round-finish[open]').getByRole('button',{name:'View game'}).click();
    const action=online.getByRole('button',{name:'Rematch',exact:true});
    await expect(action).toBeEnabled();
    for(const [width,height] of [[360,640],[768,1024],[1366,768]]){
      await page.setViewportSize({width,height});
      expect(await action.evaluate(el=>{
        const parent=el.closest('.match-pilot')!;
        const status=parent.querySelector('.arc-message')!;
        const board=parent.querySelector('.match-board,.duel,.hm-panel')!;
        const score=parent.querySelector('.arc-score');
        return !!(board.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING)
          && !!(status.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING)
          && (!score||!!(el.compareDocumentPosition(score)&Node.DOCUMENT_POSITION_FOLLOWING))
          && el.getBoundingClientRect().height>=44;
      })).toBe(true);
    }
    const menu=page.getByRole('button',{name:'Game menu'});
    await menu.click();
    const menuRematch=page.locator('#game-options').getByRole('button',{name:'Rematch',exact:true});
    await expect(menuRematch).toBeEnabled();
    await page.context().setOffline(true);
    await expect(menuRematch).toBeDisabled();
    await expect(menuRematch).toHaveCSS('cursor','not-allowed');
    await expect(action).toBeDisabled();
    await page.context().setOffline(false);
    await expect(menuRematch).toBeEnabled();
    await menu.click();
    current=match(id,{game,board,width:game==='reversi'?8:game==='connect-four'?7:3,names:['Host']});
    await page.reload();
    const share=online.getByRole('button',{name:'Share invitation',exact:true});
    await expect(share).toBeVisible();
    await menu.click();
    await expect(page.locator('#game-options').getByRole('button',{name:'Share invitation',exact:true})).toBeEnabled();
    await expect(page.locator('#game-options').getByRole('button',{name:'Rematch',exact:true})).toHaveCount(0);
    await menu.click();
    await share.click();
    await expect(page.getByRole('dialog',{name:'Invite a friend'})).toBeVisible();
  });
}
