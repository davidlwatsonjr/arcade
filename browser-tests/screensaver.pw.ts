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
  await page.getByRole('tab',{name:'Appearance'}).click();
  await page.getByLabel('Screensaver & reminders').uncheck();
  await page.reload();
  await expect(settings).toBeVisible();
  await page.clock.fastForward(180_000);
  await expect(screensaver).toBeHidden();
});

test('screensaver respects reduced motion in the lobby and in games', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();
  await page.clock.fastForward(180_000);
  const screensaver = page.getByRole('dialog', { name: 'Arcade screensaver' });
  await expect(screensaver).toBeVisible();
  await expect(screensaver.locator('.screensaver-lane')).toHaveCSS('animation-name', 'none');
  await expect(screensaver).toHaveCSS('outline-style', 'none');
  await expect(screensaver.locator('button')).toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(screensaver).toBeHidden();
  await page.clock.fastForward(181_000);
  await expect(screensaver).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(screensaver).toBeHidden();

  await page.goto('/games/chess/');
  await expect(page.getByRole('group', { name: 'Chess board' })).toBeVisible();
  await page.clock.fastForward(180_000);
  await expect(screensaver).toBeVisible();
});

test('game reminders fade twice, then wake input leaves the board intact', async ({page}) => {
  await page.clock.install();
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('/games/tic-tac-toe/');
  const cell = page.locator('.cell').first();
  const prompt = page.locator('.move-reminder');
  const saver = page.getByRole('dialog', { name: 'Arcade screensaver' });
  await expect(cell).toBeEnabled();
  await cell.click();
  await page.clock.fastForward(2000);
  await expect(page.locator('.cell.computer')).toHaveCount(1);
  await page.clock.fastForward(70_000);
  await expect(prompt).toBeHidden();
  await page.clock.fastForward(3000);
  await expect(prompt).toBeVisible();
  await page.clock.fastForward(5000);
  await expect(prompt).toBeHidden();
  await page.clock.fastForward(65_000);
  await expect(prompt).toBeVisible();
  await page.clock.fastForward(35_000);
  await expect(prompt).toBeHidden();
  await expect(saver).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(saver).toBeHidden();
  await expect(cell).toHaveText('X');
  await expect(page.locator('.cell.human')).toHaveCount(1);
});

test('activity dismisses a reminder and restarts the countdown', async ({page}) => {
  await page.clock.install();
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('/games/wordle/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
  const nudge = page.locator('.move-reminder');
  await expect(page.locator('.word-grid')).toBeVisible();
  await page.clock.fastForward(75000);
  await expect(nudge).toBeVisible();
  await page.keyboard.press('a');
  await expect(nudge).toBeHidden();
  await page.clock.fastForward(180000);
  await expect(page.locator('.arcade-screensaver')).toBeVisible();
  await page.keyboard.press('b');
  await expect(page.locator('.word-row').first()).toHaveText('A');
});

test('no reminders while reviewing a result', async ({page}) => {
  await page.clock.install();
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('/games/rock-paper-scissors/');
  await page.getByRole('button',{name:'Rock',exact:true}).click();
  await page.clock.fastForward(2000);
  await page.clock.fastForward(1000);
  await page.getByRole('button',{name:'View game'}).click();
  await page.clock.fastForward(75000);
  await expect(page.locator('.move-reminder')).toBeHidden();
});

test('puzzle clock pauses under the screensaver and resumes after wake', async ({page}) => {
  await page.clock.install();
  await page.goto('/games/sudoku/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
  const time = page.locator('.sudoku-game .game-timer');
  await expect(time).toBeAttached();
  await page.clock.fastForward(180_000);
  await expect(page.locator('.arcade-screensaver')).toBeVisible();
  const paused = await time.innerText();
  await page.clock.runFor(3000);
  await expect(time).toHaveText(paused);
  await page.keyboard.press('Escape');
  await page.clock.runFor(1200);
  await expect(time).not.toHaveText(paused);
});

test('pointer activity defers a nudge without resetting game progress time', async ({page}) => {
  await page.clock.install();
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('/games/wordle/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
  await expect(page.locator('.word-grid')).toBeVisible();
  await page.clock.fastForward(70000);
  await page.mouse.move(30,50);
  await page.clock.fastForward(5000);
  await expect(page.locator('.move-reminder')).toBeHidden();
  await page.clock.fastForward(5500);
  await expect(page.locator('.move-reminder')).toBeVisible();
  await page.clock.fastForward(100000);
  await expect(page.locator('.arcade-screensaver')).toBeHidden();
});

test('returning from the background wakes Arcade without touching the board or closing an open modal',async({page})=>{
  await page.clock.install();
  await page.goto('/games/tic-tac-toe/');
  await expect(page.locator('.cell').first()).toBeEnabled();
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  const settings=page.getByRole('dialog',{name:'Settings',exact:true});
  const saver=page.locator('.arcade-screensaver');
  await page.clock.fastForward(180000);
  await expect(saver).toBeVisible();
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.fastForward(180000);
  await expect(saver).toBeVisible();
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:false});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(saver).toBeHidden();
  await expect(settings).toBeVisible();
  await expect(page.locator('.cell.human')).toHaveCount(0);
  await page.clock.fastForward(179000);
  await expect(saver).toBeHidden();
  await page.clock.fastForward(1000);
  await expect(saver).toBeVisible();
});

test('a matching notification wake signal dismisses only the screensaver',async({page})=>{
  const id='00000000-0000-4000-8000-000000000001';
  const match={id,game:'tic-tac-toe',board:Array(9).fill(0),names:['Host','Guest'],width:3,turn:1,seat:1,outcome:null,revision:1,updated:Date.now()};
  await page.route('**/v1/pilot/matches**',route=>route.fulfill({json:match}));
  await page.clock.install();
  await page.goto('/games/tic-tac-toe/#match='+id);
  await expect(page.locator('.match-board')).toBeVisible();
  await page.clock.fastForward(180000);
  const saver=page.locator('.arcade-screensaver');
  await expect(saver).toBeVisible();
  await page.evaluate(()=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{type:'arcade:notification-wake',url:location.origin+'/games/reversi/#match=00000000-0000-4000-8000-000000000002'}})));
  await expect(saver).toBeVisible();
  await page.evaluate(()=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{type:'arcade:notification-wake',url:location.href}})));
  await expect(saver).toBeHidden();
  await expect(page.locator('.match-board button').first()).toBeEnabled();
  await expect(page).toHaveURL(new RegExp(id+'$'));
});

test('installed touch app focus wakes the saver even without a visibility event',async({page})=>{
  await page.addInitScript(()=>{
    const media=window.matchMedia.bind(window);
    window.matchMedia=query=>{
      const result=media(query);
      if(query==='(display-mode: standalone)'||query==='(pointer: coarse)')Object.defineProperty(result,'matches',{value:true});
      return result;
    };
  });
  await page.clock.install();
  await page.goto('/');
  await expect(page.getByRole('button',{name:'Settings',exact:true})).toBeVisible();
  await page.clock.fastForward(180000);
  const saver=page.locator('.arcade-screensaver');
  await expect(saver).toBeVisible();
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(saver).toBeHidden();
  await page.clock.fastForward(179000);
  await expect(saver).toBeHidden();
});
