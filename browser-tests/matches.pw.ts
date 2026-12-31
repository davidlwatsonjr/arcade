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
  await page.addInitScript(()=>localStorage.setItem('arcade:match-guest','a'.repeat(64)));
  await page.setViewportSize({ width: 320, height: 740 });
  await page.route('**/v1/pilot/matches**', async route => {
    const id = new URL(route.request().url()).pathname.split('/matches/')[1];
    await route.fulfill({ json: id ? matches.find(m => m.id === id) : matches });
  });

  await page.goto('/');
  const progress=page.locator('#in-progress');
  await expect(progress.locator('.multiplayer-card')).toHaveCount(4);
  await expect(progress.locator('.game-card-link').first()).toHaveAccessibleName(/Tic-Tac-Toe Your turn vs Rematch opponent/);
  await page.getByRole('button',{name:'Open navigation'}).click();
  await page.getByRole('navigation',{name:'Arcade navigation'}).getByRole('button',{name:'My matches',exact:true}).click();
  const lobby = page.getByRole('dialog',{name:'My matches'});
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
  expect((await new AxeBuilder({ page }).include('#match-history-panel').analyze()).violations).toEqual([]);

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

test('dots lead from the menu to each unread match and updates can be marked read', async ({ page }) => {
  const event = (revision: number, type: string) => ({ revision, type, at: 1797090000000 + revision });
  const matches = [
    match('first', { names: ['Host', 'First'], revision: 3, notifications: [event(2, 'joined'), event(3, 'moved')] }),
    match('second', { names: ['Host', 'Second'], turn: 2, revision: 4, notifications: [event(4, 'rematch')] }),
    match('finished', { names: ['Host', 'Third'], outcome: 1, revision: 5, notifications: [event(5, 'resigned')] }),
    match('quiet', { names: ['Host', 'Quiet'] }),
  ];
  const stale = structuredClone(matches);
  const posts: string[] = [];
  let failing = '', serveStale = false;
  await page.addInitScript(() => localStorage.setItem('arcade:match-guest', 'a'.repeat(64)));
  await page.route('**/v1/pilot/matches**', async route => {
    const id = new URL(route.request().url()).pathname.split('/matches/')[1];
    if (route.request().method() !== 'POST') return route.fulfill({ json: serveStale ? stale : matches });
    const { type, through } = route.request().postDataJSON();
    posts.push(id + ':' + type + ':' + through);
    if (id === failing) return route.fulfill({ status: 500, json: { error: 'Match service unavailable.' } });
    const target = matches.find(m => m.id === id)! as { notifications?: { revision: number }[] };
    target.notifications = target.notifications!.filter(item => item.revision > through);
    return route.fulfill({ json: target });
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  const trigger = page.locator('#navigation-trigger');
  await expect(trigger.locator('.unread-dot')).toBeVisible();
  await trigger.click();
  const link = page.getByRole('navigation', { name: 'Arcade navigation' }).getByRole('button', { name: 'My matches', exact: true });
  await expect(link.locator('.unread-dot')).toBeVisible();
  await link.click();

  const dialog = page.getByRole('dialog', { name: 'My matches' });
  const updates = dialog.locator('.match-notifications');
  const card = (name: string) => dialog.locator('.match-list li').filter({ hasText: 'vs ' + name });
  await expect(updates.getByText('Match updates (4 unread)', { exact: true }).locator('.unread-dot')).toBeVisible();
  await expect(updates.getByRole('link')).toHaveCount(3);
  await expect(updates.getByText('+1 earlier update')).toBeVisible();
  await expect(card('First').locator('.unread-dot')).toBeVisible();
  await expect(card('Quiet').locator('.unread-dot')).toHaveCount(0);
  await expect(dialog.getByText('Finished (1)', { exact: true }).locator('.unread-dot')).toBeVisible();
  for (const width of [320, 768, 1366]) {
    await page.setViewportSize({ width, height: 640 });
    expect(await dialog.locator('.settings-dialog-body').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    for (const button of await dialog.locator('.match-read, .match-list-remove:visible').all()) {
      const box = (await button.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
  }
  expect((await new AxeBuilder({ page }).include('#match-history-panel').analyze()).violations).toEqual([]);

  // One match: every update in it is read, its dot goes, and focus stays in the dialog.
  await updates.getByRole('button', { name: 'Mark read: Tic-Tac-Toe with First' }).press('Enter');
  await expect(updates.getByText('Match updates (2 unread)', { exact: true })).toBeVisible();
  await expect(updates.locator('summary')).toBeFocused();
  await expect(card('First').locator('.unread-dot')).toHaveCount(0);
  expect(posts).toEqual(['first:markRead:3']);
  // A slower list response from before the change must not bring the dot back.
  serveStale = true;
  await page.waitForResponse(response => response.request().method() === 'GET' && response.url().endsWith('/matches'), { timeout: 15000 });
  await expect(updates.getByText('Match updates (2 unread)', { exact: true })).toBeVisible();
  serveStale = false;

  // A partial failure is reported and stays unread; retrying clears everything.
  failing = 'second';
  await updates.getByRole('button', { name: 'Mark all read' }).click();
  await expect(updates.getByRole('status')).toHaveText('Some updates couldn’t be marked as read. Try again.');
  await expect(updates.getByText('Match updates (1 unread)', { exact: true })).toBeVisible();
  failing = '';
  await updates.getByRole('button', { name: 'Mark read: Tic-Tac-Toe with Second' }).press('Enter');
  await expect(updates.locator('summary')).toHaveCount(0);
  await expect(dialog.getByRole('heading', { name: 'My matches' })).toBeFocused();
  await expect(page.locator('.unread-dot')).toHaveCount(0);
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
    await expect(viewer.getByText('You won. Your opponent starts the rematch.')).toBeVisible();
    await starter.locator('.round-finish[open]').getByRole('button',{name:'View game'}).click();
    await starter.getByRole('button',{name:'Game menu'}).click();
    await starter.locator('#game-options').getByRole('button', { name: 'Rematch', exact: true }).click();
    await expect(viewer).toHaveURL(new RegExp(nextId + '$'));
    await expect(viewer.locator('.match-board button').first()).toHaveAttribute('aria-label', /empty/);

    await historyPage.goto(url);
    await expect(historyPage.getByText('You won. Your opponent starts the rematch.')).toBeVisible();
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
  const matchesButton=page.getByRole('button',{name:'In Progress',exact:true});
  await expect(matchesButton).toHaveAccessibleDescription('1 item, 1 your turn, 1 unread');
  await page.getByRole('button',{name:'Open navigation'}).click();
  await page.getByRole('navigation',{name:'Arcade navigation'}).getByRole('button',{name:'My matches',exact:true}).click();
  await expect(page.getByText('Match updates (1 unread)', { exact: true })).toBeVisible();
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
  const rpsId='00000000-0000-4000-8000-222222222222';
  const matches=[match(id),match(rpsId,{game:'rock-paper-scissors',choice:null})];
  await page.route('**/v1/pilot/matches**',route=>{
    const matchId=new URL(route.request().url()).pathname.split('/matches/')[1];
    return route.fulfill({json:matchId?matches.find(m=>m.id===matchId):matches});
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto('/games/tic-tac-toe/#match='+id);
  const online=page.locator('.match-pilot');
  await expect(online.locator('.match-board')).toBeVisible();
  expect((await online.locator('.match-board').boundingBox())!.y).toBeLessThan((await online.locator('.arc-message').boundingBox())!.y);
  await page.goto('/games/rock-paper-scissors/#match='+rpsId);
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
    await expect(online.locator('.invitation-inline')).toBeVisible();
    await menu.click();
    await expect(page.locator('#game-options').getByRole('button',{name:'Share invitation',exact:true})).toBeEnabled();
    await expect(page.locator('#game-options').getByRole('button',{name:'Rematch',exact:true})).toHaveCount(0);
    await page.locator('#game-options').getByRole('button',{name:'Share invitation',exact:true}).click();
    await expect(page.getByRole('dialog',{name:'Invite a friend'})).toBeVisible();
  });
}

test('solo and match cards share one size in the lobby rows',async({page})=>{
 const unread=[{revision:1,type:'moved',at:3}];
 const matches=[
   match('active',{names:['Host','An opponent with a very long display name'],updated:3,notifications:unread}),
   match('waiting',{game:'rock-paper-scissors',names:['Host','Rival'],turn:2,updated:8,notifications:unread}),
   match('pending',{names:['Host'],updated:1}),
 ];
 await page.addInitScript(()=>{
   localStorage.setItem('arcade:match-guest','a'.repeat(64));
   localStorage.setItem('arcade:lobby:pins',JSON.stringify(['ultimate-tic-tac-toe','rock-paper-scissors','chess']));
 });
 await page.route('**/v1/pilot/matches**',route=>route.fulfill({json:matches}));
 await page.goto('/');
 await expect(page.locator('.lobby-rail .multiplayer-card')).toHaveCount(3);
 // Device fonts differ in width, so also check text wide enough to wrap.
 for(const spacing of ['normal','.4px','1.2px'])for(const width of [320,360,390,768,1366]){
   await page.setViewportSize({width,height:800});
   await page.locator('.lobby').evaluate((el,value)=>{(el as HTMLElement).style.letterSpacing=value},spacing);
   const sizes=await page.locator('.lobby-rail .game-card').evaluateAll(cards=>cards.map(card=>{
     const {width,height}=card.getBoundingClientRect();return Math.round(width)+'x'+Math.round(height);
   }));
   expect(sizes.length).toBeGreaterThan(8);
   expect([...new Set(sizes)],'one card size at '+width+'px, spacing '+spacing).toHaveLength(1);
   const pending=page.locator('.lobby-rail [data-match-id="pending"]');
   const [text,share]=await Promise.all([
     pending.locator('.card-match-status').evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);return range.getBoundingClientRect().right}),
     pending.locator('.invitation-share-icon').boundingBox()]);
   expect(text).toBeLessThanOrEqual(share!.x);
 }
});

test('unified progress preserves independent solo and multiplayer cards, pins, offline status and history',async({page,context})=>{
 const active=match('active',{names:['Host','First rival'],updated:3,notifications:[{revision:1,type:'moved',at:3}]});
 const waiting=match('waiting',{names:['Host','Second rival'],turn:2,updated:8});
 const pending=match('pending',{names:['Host'],updated:1});
 const finished=match('finished',{outcome:'draw',names:['Host','Finished rival'],notifications:[{revision:2,type:'finished',at:4}]});
 await page.addInitScript(()=>{
   localStorage.setItem('arcade:match-guest','a'.repeat(64));
   localStorage.setItem('arcade:ultimate-ttt:v1',JSON.stringify({moves:3,winner:null}));
 });
 // Seed a real solo Tic-Tac-Toe board, using the existing game save schema.
 await page.route('**/v1/pilot/matches**',route=>route.fulfill({json:[active,waiting,pending,finished]}));
 await page.goto('/games/tic-tac-toe/');
 await page.locator('.cell').nth(4).click();
 await expect(page.locator('.cell.computer')).toHaveCount(1);
 await page.goto('/');
 const progress=page.locator('#in-progress');
 await expect(progress.locator('.game-card')).toHaveCount(5);
 await expect(progress.locator('.game-card').first()).toHaveAttribute('data-match-id','active');
 expect(await progress.locator('.game-card').evaluateAll(cards=>cards.map(c=>c.getAttribute('data-match-id')))).toEqual(['active','pending','waiting',null,null]);
 await expect(progress.getByRole('link',{name:'Play Tic-Tac-Toe',exact:true})).toBeVisible();
 await expect(progress.getByRole('link',{name:/Finished rival/})).toHaveCount(0);
 const card=progress.locator('[data-match-id="active"]');
 await card.getByRole('button',{name:'Pin Tic-Tac-Toe'}).click();
 await expect(progress.locator('[data-match-id="waiting"]').getByRole('button',{name:'Unpin Tic-Tac-Toe'})).toBeVisible();
 await expect(page.locator('#pinned').getByRole('link',{name:'Play Tic-Tac-Toe'})).toBeVisible();
 expect((await page.locator('#in-progress').boundingBox())!.y).toBeLessThan((await page.locator('#pinned').boundingBox())!.y);
 await expect(page.getByRole('button',{name:'Open navigation'})).toHaveAccessibleDescription('2 unread match updates');
 for(const layout of ['Grid','List']){
   await page.getByRole('button',{name:new RegExp(layout+'$')}).click();
   for(const width of [320,360,768,1366]){
     await page.setViewportSize({width,height:800});
     expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
     const [glyph,pin]=await Promise.all([card.locator('.card-multiplayer-icon').boundingBox(),card.locator('.pin-game').boundingBox()]);
     expect(glyph!.x+glyph!.width).toBeLessThanOrEqual(pin!.x+1);
     expect((await pin!.width)).toBeGreaterThanOrEqual(44);
   }
 }
 expect((await new AxeBuilder({page}).include('#in-progress').analyze()).violations).toEqual([]);
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await context.setOffline(true);
 await expect(card.getByRole('link')).toHaveAttribute('aria-disabled','true');
 await expect(card.getByRole('link')).not.toHaveAttribute('href',/./);
 await expect(progress.getByRole('button',{name:'Share Tic-Tac-Toe invitation'})).toBeDisabled();
 await expect(progress.getByRole('link',{name:'Play Tic-Tac-Toe',exact:true})).toHaveAttribute('href','/games/tic-tac-toe/');
 await page.getByRole('button',{name:'Open navigation'}).click();
 const nav=page.getByRole('navigation',{name:'Arcade navigation'});
 await expect(nav.getByRole('button',{name:'My matches',exact:true})).toBeDisabled();
 await nav.getByRole('button',{name:'In Progress',exact:true}).click();
 expect((await nav.getByRole('button',{name:'In Progress',exact:true}).boundingBox())!.y).toBeLessThan((await nav.getByRole('button',{name:'Pinned',exact:true}).boundingBox())!.y);
 expect(await nav.locator('#nav-progress .nav-game-list a').evaluateAll(links=>links.map(a=>a.textContent))).toEqual(expect.arrayContaining([expect.stringContaining('First rival'),expect.stringContaining('Invitation pending'),expect.stringContaining('Second rival')]));
 const labels=await nav.locator('#nav-progress .nav-game-list a').allTextContents();
 expect(labels[0]).toContain('First rival');expect(labels[1]).toContain('Invitation pending');expect(labels[2]).toContain('Second rival');
 await expect(nav.getByRole('link',{name:/First rival/})).toHaveAttribute('aria-disabled','true');
 await expect(nav.getByRole('link',{name:'Tic-Tac-Toe',exact:true})).toBeVisible();
 await context.setOffline(false);
 await nav.getByRole('button',{name:'My matches',exact:true}).click();
 const history=page.getByRole('dialog',{name:'My matches'});
 await expect(history.getByText('Match updates (2 unread)')).toBeVisible();
 await history.getByText('Finished (1)',{exact:true}).click();
 await expect(history.locator('.match-list').getByRole('link',{name:/Finished rival/})).toBeVisible();
});

test('game My matches keeps the selected live board and only switches on explicit selection',async({page})=>{
 const first=match('00000000-0000-4000-8000-000000000001',{names:['Host','First'],board:[1,0,0,0,2,0,0,0,0]});
 const second=match('00000000-0000-4000-8000-000000000002',{names:['Host','Second'],turn:2});
 const list=[first,second];
 await page.route('**/v1/pilot/matches**',route=>{
   const id=new URL(route.request().url()).pathname.split('/matches/')[1];
   return route.fulfill({json:id?list.find(m=>m.id===id):list});
 });
 await page.goto('/games/tic-tac-toe/#match='+first.id);
 await expect(page.locator('.match-board')).toBeVisible();
 const openList=async()=>{
   await page.getByRole('button',{name:'Game menu'}).click();
   await page.locator('#game-options').getByRole('button',{name:'My matches',exact:true}).click();
 };
 await openList();
 const dialog=page.getByRole('dialog',{name:'My matches'});
 await expect(dialog.getByRole('button',{name:/Tic-Tac-Toe Your turn vs First/})).toBeVisible();
 await expect(page).toHaveURL(new RegExp(first.id+'$'));
 await expect(page.locator('[data-solo-game]')).toBeHidden();
 await dialog.getByRole('button',{name:'Close matches'}).click();
 await expect(page.locator('.match-board')).toBeVisible();
 await expect(page.locator('.match-board button').first()).toHaveText('X');
 await expect(page).toHaveURL(new RegExp(first.id+'$'));
 await openList();
 await dialog.getByRole('button',{name:/Tic-Tac-Toe Your turn vs First/}).click();
 await expect(dialog).toBeHidden();
 await expect(page).toHaveURL(new RegExp(first.id+'$'));
 await openList();
 await dialog.getByRole('button',{name:/Tic-Tac-Toe Waiting for opponent vs Second/}).click();
 await expect(dialog).toBeHidden();
 await expect(page).toHaveURL(new RegExp(second.id+'$'));
 await expect(page.locator('.match-players')).toHaveText('Host vs Second');
});

test('new matches from history and game menu preserve independent opponents and pending invitations',async({page,context},testInfo)=>{
  const originalId='10000000-0000-4000-8000-000000000001';
  const nextId='10000000-0000-4000-8000-000000000002';
  const thirdId='10000000-0000-4000-8000-000000000003';
  const fourthId='10000000-0000-4000-8000-000000000004';
  const original=match(originalId,{names:['Host','Original opponent'],turn:2,board:[1,0,0,0,2,0,0,0,0]});
  const matches=[original];
  const ids=[nextId,thirdId,fourthId];
  const tokens=['a'.repeat(48),'b'.repeat(48),'c'.repeat(48)];
  let creations=0;
  await page.addInitScript(()=>{
    localStorage.setItem('arcade:match-guest','a'.repeat(64));
    localStorage.setItem('arcade:match-name','Host');
  });
  await page.route('**/v1/pilot/matches**',async route=>{
    const request=route.request(),id=new URL(request.url()).pathname.split('/matches/')[1];
    if(request.method()==='POST'){
      expect(id).toBeUndefined();
      expect(request.postDataJSON()).toEqual({game:'tic-tac-toe',name:'Host'});
      const next=match(ids[creations],{names:['Host'],updated:Date.now(),revision:0});
      matches.push(next);
      return route.fulfill({json:{...next,invite:tokens[creations++]}});
    }
    return route.fulfill({json:id?matches.find(m=>m.id===id):matches});
  });
  await page.setViewportSize({width:360,height:640});
  await page.goto('/games/tic-tac-toe/#match='+originalId);
  await expect(page.getByText('Host vs Original opponent',{exact:true})).toBeVisible();
  const menu=page.getByRole('button',{name:'Game menu'});
  async function openList(){
    await menu.click();
    await page.locator('#game-options').getByRole('button',{name:'My matches',exact:true}).click();
    const list=page.getByRole('dialog',{name:'My matches'});
    await expect(list).toBeVisible();
    return list;
  }
  let list=await openList();
  const listNew=list.getByRole('button',{name:'New match',exact:true});
  await expect(list.getByText('Original opponent',{exact:false})).toBeVisible();
  for(const [width,height] of [[360,640],[768,1024],[1366,768]]){
    await page.setViewportSize({width,height});
    const create=(await listNew.boundingBox())!;
    const dismiss=(await list.locator('.settings-dialog-footer').getByRole('button',{name:'Close',exact:true}).boundingBox())!;
    const lastCard=(await list.locator('.match-list-rows>li').last().boundingBox())!;
    expect(create.height).toBeGreaterThanOrEqual(44);
    // The primary action sits bottom right, beside Close and below the matches.
    expect(create.y).toBeCloseTo(dismiss.y,0);
    expect(create.x).toBeGreaterThan(dismiss.x+dismiss.width);
    expect(create.y).toBeGreaterThan(lastCard.y+lastCard.height);
    expect(create.y+create.height).toBeLessThanOrEqual(height);
    await page.screenshot({path:testInfo.outputPath('new-match-'+width+'.png')});
  }
  await context.setOffline(true);
  await expect(listNew).toBeDisabled();
  await context.setOffline(false);
  await listNew.click();
  const form=page.getByRole('dialog',{name:'New match',exact:true});
  await expect(form.getByLabel('Nickname')).toHaveValue('Host');
  await expect(list).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();
  await expect(page).toHaveURL(new RegExp(originalId+'$'));
  expect(creations).toBe(0);
  await expect(page.getByText('Host vs Original opponent',{exact:true})).toBeVisible();

  await menu.click();
  await page.locator('#game-options').getByRole('button',{name:'New match',exact:true}).click();
  await form.getByRole('button',{name:'Create match'}).click();
  const share=page.getByRole('dialog',{name:'Invite a friend'});
  await expect(share.getByLabel('Invite link')).toHaveValue(new RegExp('#match='+nextId+'&invite='+tokens[0]));
  await share.getByRole('button',{name:'Close invitation'}).click();
  await expect(page).toHaveURL(new RegExp(nextId+'$'));

  // A pending match is not a reason to share the old link or prevent another creation.
  list=await openList();
  await list.getByRole('button',{name:'New match',exact:true}).click();
  await expect(form.getByLabel('Nickname')).toBeVisible();
  await form.getByRole('button',{name:'Create match'}).click();
  await expect(share.getByLabel('Invite link')).toHaveValue(new RegExp('#match='+thirdId+'&invite='+tokens[1]));
  await share.getByRole('button',{name:'Close invitation'}).click();
  await expect(page).toHaveURL(new RegExp(thirdId+'$'));
  list=await openList();
  await expect(list.getByRole('heading',{name:'Waiting (3)'})).toBeVisible();
  await list.getByRole('button',{name:/^Tic-Tac-Toe.*Original opponent/}).click();
  await expect(page).toHaveURL(new RegExp(originalId+'$'));
  await expect(page.getByText('Host vs Original opponent',{exact:true})).toBeVisible();

  // All-game history also supports creating the currently open title.
  await page.getByRole('button',{name:'Open navigation'}).click();
  await page.getByRole('navigation',{name:'Arcade navigation'}).getByRole('button',{name:'My matches',exact:true}).click();
  const history=page.getByRole('dialog',{name:'My matches'});
  await expect(history.locator('.settings-dialog-footer').getByRole('button')).toHaveText(['Close','New match']);
  await history.getByRole('button',{name:'New match',exact:true}).click();
  const picker=page.getByRole('dialog',{name:'Play a friend'});
  await expect(picker.getByRole('button',{name:/Game:.*Tic-Tac-Toe/})).toBeVisible();
  await picker.getByRole('button',{name:'Create match'}).click();
  await expect(share.getByLabel('Invite link')).toHaveValue(new RegExp('#match='+fourthId+'&invite='+tokens[2]));
  await share.getByRole('button',{name:'Close invitation'}).click();
  await expect(page).toHaveURL(new RegExp(fourthId+'$'));
  expect(creations).toBe(3);
  expect(matches[0]).toEqual(original);
  await page.goto('/');
  await expect(page.locator('#in-progress .multiplayer-card')).toHaveCount(4);
});

test('cancelling a new match keeps an unavailable match status',async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem('arcade:match-guest','a'.repeat(64));localStorage.setItem('arcade:match-name','Host');});
  await page.route('**/v1/pilot/matches**',route=>route.fulfill({status:404,json:{error:'Match not found'}}));
  await page.goto('/games/tic-tac-toe/#match=10000000-0000-4000-8000-000000000001');
  const status=page.getByText('Match unavailable. Ask the host for a new invitation.',{exact:true});
  await expect(status).toBeVisible();
  await page.getByRole('button',{name:'Game menu'}).click();
  await page.locator('#game-options').getByRole('button',{name:'New match',exact:true}).click();
  const form=page.getByRole('dialog',{name:'New match',exact:true});
  await expect(form.getByRole('button',{name:'Create match'})).toBeEnabled();
  await expect(form.getByRole('alert')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();
  await expect(status).toBeVisible();
  await expect(page.getByText('Opening match…',{exact:true})).toHaveCount(0);
});

test('a failed new match does not leave an error on the current board',async({page})=>{
  const id='10000000-0000-4000-8000-000000000001';
  const current=match(id,{names:['Host','Original opponent'],turn:1});
  await page.addInitScript(()=>{localStorage.setItem('arcade:match-guest','a'.repeat(64));localStorage.setItem('arcade:match-name','Host');});
  await page.route('**/v1/pilot/matches**',route=>route.request().method()==='POST'
    ?route.fulfill({status:503,json:{error:'Try again later'}}):route.fulfill({json:current}));
  await page.goto('/games/tic-tac-toe/#match='+id);
  const board=page.locator('.match-pilot');
  await expect(board).toHaveAttribute('data-match-turn','ready');
  await page.getByRole('button',{name:'Game menu'}).click();
  await page.locator('#game-options').getByRole('button',{name:'New match',exact:true}).click();
  const form=page.getByRole('dialog',{name:'New match',exact:true});
  await form.getByRole('button',{name:'Create match'}).click();
  await expect(form.getByRole('alert')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();
  await expect(page).toHaveURL(new RegExp(id+'$'));
  await expect(board).toHaveAttribute('data-match-turn','ready');
});
