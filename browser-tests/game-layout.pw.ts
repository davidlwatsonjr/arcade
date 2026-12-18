import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const games: { slug: string; name: string }[] = JSON.parse(
  await readFile(new URL('../src/game-catalog.json', import.meta.url), 'utf8')
);

test('game screens fit phones and desktops and use styled controls', async ({ page }) => {
  test.setTimeout(120_000);
  for (const { slug, name } of games) {
    await page.goto('/games/' + slug + '/');
    const game = page.locator('.game-content');
    await expect(game).toBeVisible();
    const toolbar=page.locator('.game-tools');
    const heading=toolbar.getByRole('heading',{name,level:1,exact:true});
    const menu=toolbar.getByRole('button',{name:'Game menu'});
    await expect(heading).toBeVisible();
    await expect(page.getByRole('banner').getByRole('heading',{level:1})).toHaveCount(0);
    for (const width of [320,360, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const titleBox=(await heading.boundingBox())!,menuBox=(await menu.boundingBox())!,toolbarBox=(await toolbar.boundingBox())!;
      expect(titleBox.x).toBeCloseTo(toolbarBox.x,0);
      expect(titleBox.x+titleBox.width).toBeLessThanOrEqual(menuBox.x);
      expect(menuBox.x+menuBox.width).toBeCloseTo(toolbarBox.x+toolbarBox.width,0);
      expect(titleBox.y+titleBox.height/2).toBeCloseTo(menuBox.y+menuBox.height/2,0);
      if(width===320)continue; // Narrow title layout; full game overflow baseline remains 360px and up.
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
    await expect(options.locator('.solo-options button'),slug).toHaveCount(slug==='rock-paper-scissors'?0:slug==='solitaire'?4:1);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await expect(options).toBeHidden();
  }
});
