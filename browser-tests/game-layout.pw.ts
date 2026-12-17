import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const games: { slug: string }[] = JSON.parse(
  await readFile(new URL('../src/game-catalog.json', import.meta.url), 'utf8')
);

test('game screens fit phones and desktops and use styled controls', async ({ page }) => {
  test.setTimeout(120_000);
  for (const { slug } of games) {
    await page.goto('/games/' + slug + '/');
    const game = page.locator('.game-content');
    await expect(game).toBeVisible();
    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const issues = await game.evaluate(root => {
        const problems: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth) problems.push('page overflow');
        const sample = document.body.appendChild(document.createElement('button'));
        const defaults = getComputedStyle(sample);
        for (const button of root.querySelectorAll('button')) {
          if (!button.offsetWidth) continue;
          const style = getComputedStyle(button);
          if (style.backgroundColor === defaults.backgroundColor &&
              style.borderStyle === defaults.borderStyle && style.color === defaults.color) {
            problems.push('unstyled button ' + button.textContent);
          }
        }
        sample.remove();
        return problems;
      });
      expect.soft(issues, slug + ' at ' + width).toEqual([]);
    }
  }
});

test('solo menu separates replacement actions from normal play on every game', async ({page}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({width:360,height:760});
  for (const {slug} of games) {
    await page.goto('/games/'+slug+'/');
    const trigger = page.getByRole('button',{name:'Game menu'});
    await trigger.click();
    const options = page.locator('#game-options');
    await expect(options.getByRole('link',{name:'Back to Lobby'})).toBeVisible();
    // Rock, Paper, Scissors has no unfinished round to replace.
    await expect(options.locator('.solo-options button'),slug).toHaveCount(slug==='rock-paper-scissors'?0:slug==='solitaire'?2:1);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await expect(options).toBeHidden();
  }
});
