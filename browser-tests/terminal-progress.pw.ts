import {expect,test} from '@playwright/test';
import {fresh,mark} from '../src/games/sum-logic/engine';

test('Sum Logic loss leaves lobby and drawer In Progress without deleting the board',async({page})=>{
  await page.setViewportSize({width:360,height:640});
  let puzzle:ReturnType<typeof fresh>={...fresh('Easy',undefined,'2026-12-29'),daily:null};
  const wrong=puzzle.puzzle.solution.flatMap((value,index)=>value===1?[index]:[]).slice(0,3);
  expect(wrong).toHaveLength(3);
  puzzle=mark(mark(puzzle,wrong[0],-1),wrong[1],-1);
  expect(puzzle.mistakes).toBe(2);
  await page.goto('/');
  await page.evaluate(save=>{
    localStorage.setItem('arcade:sum-logic:challenge','true');
    localStorage.setItem('arcade:sum-logic:v1',JSON.stringify(save));
  },puzzle);
  await page.reload();
  const library=page.getByRole('region',{name:'Game library'});
  const progress=library.getByRole('region',{name:'In Progress',exact:true});
  await expect(progress.getByRole('link',{name:'Play Sum Logic',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Open navigation'}).click();
  const nav=page.getByRole('navigation',{name:'Arcade navigation'});
  const drawerProgress=nav.getByRole('button',{name:'In Progress',exact:true});
  await expect(drawerProgress).toHaveAttribute('aria-description','1 item');
  await drawerProgress.click();
  await nav.locator('#nav-progress').getByRole('link',{name:'Sum Logic',exact:true}).click();
  await expect(page.locator('.arc-score')).toContainText('Lives 1');
  await page.getByRole('button',{name:/Erase/}).click();
  await page.locator('[data-sum-cell="'+wrong[2]+'"]').click();
  const result=page.getByRole('dialog',{name:'Out of lives'});
  await expect(result).toBeVisible();
  await result.getByRole('link',{name:'Back to Lobby'}).click();
  await expect(progress).toHaveCount(0);
  await page.getByRole('button',{name:'Open navigation'}).click();
  await expect(drawerProgress).toHaveAttribute('aria-description','0 items');
  await drawerProgress.click();
  await expect(nav.locator('#nav-progress')).toBeVisible();
  await expect(nav.locator('#nav-progress').getByRole('link',{name:'Sum Logic',exact:true})).toHaveCount(0);
  await expect(nav.getByRole('button',{name:'All Games',exact:true})).toBeVisible();
  await page.goto('/games/sum-logic/');
  await expect(page.locator('.arc-score')).toContainText('Lives 0');
  await expect(page.locator('[data-sum-cell="'+wrong[2]+'"]')).toHaveClass(/erased/);
  await expect(page.locator('[data-sum-cell="'+wrong[2]+'"]')).toBeDisabled();
  // The same saved board remains playable in ordinary mode, matching existing game rules.
  await page.evaluate(()=>localStorage.setItem('arcade:sum-logic:challenge','false'));
  await page.goto('/');
  await expect(progress.getByRole('link',{name:'Play Sum Logic',exact:true})).toBeVisible();
});
