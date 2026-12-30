import {answerConfirm} from './fixtures/confirm';
import { expect, test } from '@playwright/test';

test('computer move waits, then a win offers replay, lobby or board review', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto('/games/tic-tac-toe/');
  const cells = page.locator('.board .cell');
  await cells.first().click();
  await expect(page.locator('.turn-pulse')).toBeVisible();
  await expect(page.locator('.board .computer')).toHaveCount(1);
  await page.evaluate(() => localStorage.setItem('arcade.tictactoe.board.v1',
    JSON.stringify(['X','X',null,'O','O',null,null,null,null])));
  await page.reload();
  await cells.nth(2).click();
  const result = page.getByRole('dialog', {name:'You win!'});
  await expect(result).toBeVisible();
  await expect(result.getByRole('link', {name:'Back to Lobby'})).toHaveAttribute('href','/');
  await expect(page.locator('html')).toHaveCSS('overflow','hidden');
  const resultUrl=page.url();
  await page.goBack();
  await expect(page).toHaveURL(resultUrl);
  await expect(result).toBeHidden();
  await expect(cells.nth(2)).toHaveText('X');
  await page.getByRole('button',{name:/Play again/}).click();
  await expect(cells.first()).toHaveText('');
});

test('one move per reveal and a fresh choice after replay', async ({ page }) => {
  await page.goto('/games/rock-paper-scissors/');
  await page.getByRole('button', {name:'Rock',exact:true}).click();
  await expect(page.getByRole('button',{name:'Paper',exact:true})).toBeDisabled();
  const result = page.getByRole('dialog');
  await expect(result).toContainText('You: Rock');
  await result.getByRole('button',{name:'Play again'}).click();
  await expect(page.getByRole('button',{name:'Paper',exact:true})).toBeEnabled();
  await expect(page.locator('.arc-score')).toHaveText(/Wins 1 · Losses 0 · Draws 0|Wins 0 · Losses 1 · Draws 0|Wins 0 · Losses 0 · Draws 1/);
});

test('Snake pauses when opening game actions and stays paused on cancellation', async ({page})=>{
  await page.goto('/games/snake/');
  await page.getByRole('button',{name:'Start',exact:true}).click();
  await page.getByRole('button',{name:'Game menu'}).click();
  const resume = page.getByRole('button',{name:'Resume',exact:true});
  await expect(resume).toBeVisible();
  await page.getByRole('button',{name:'New game'}).click();
  await answerConfirm(page,false);
  await expect(resume).toBeVisible();
});

test('result close icon and backdrop review the finished board without replaying',async({page})=>{
  await page.setViewportSize({width:360,height:640});
  for(const method of ['icon','backdrop']){
    // Seed away from the running game: its first save waits for account state and
    // could land after the fixture and replace it.
    await page.goto('/robots.txt');
    await page.evaluate(()=>localStorage.setItem('arcade.tictactoe.board.v1',
      JSON.stringify(['X','X',null,'O','O',null,null,null,null])));
    await page.goto('/games/tic-tac-toe/');
    const cells=page.locator('.board .cell');
    await cells.nth(2).click();
    const result=page.getByRole('dialog',{name:'You win!'});
    await expect(result).toBeVisible();
    if(method==='icon')await result.getByRole('button',{name:'Close result'}).click();
    else await page.mouse.click(2,2);
    await expect(result).toBeHidden();
    await expect(cells.nth(2)).toHaveText('X');
    await expect(page.getByRole('button',{name:'Play again',exact:true})).toBeFocused();
    // A non-Back close retires the temporary history entry asynchronously.
    // Finish that traversal before the next fixture navigates/reloads.
    await page.waitForFunction(()=>!history.state?.__dwatsonModalHistory);
  }
});
