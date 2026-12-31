import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const games: { slug: string; name: string }[] = JSON.parse(
  await readFile(new URL('../src/game-catalog.json', import.meta.url), 'utf8')
);

test('game screens fit phones and desktops and use styled controls', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({reducedMotion:'reduce'});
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
      // Measure all three elements in one frame: phase-aware scrolling may move the page.
      const [titleBox,menuBox,toolbarBox]=await toolbar.evaluate(el=>[el.querySelector('h1')!,el.querySelector('#game-menu')!,el].map(node=>{
        const {x,y,width,height}=node.getBoundingClientRect();
        return {x,y,width,height};
      }));
      expect(titleBox.x).toBeCloseTo(toolbarBox.x,0);
      expect(titleBox.x+titleBox.width).toBeLessThanOrEqual(menuBox.x);
      expect(menuBox.x+menuBox.width).toBeCloseTo(toolbarBox.x+toolbarBox.width,0);
      expect(titleBox.y+titleBox.height/2).toBeCloseTo(menuBox.y+menuBox.height/2,0);
      if(slug==='spades'){
        const seatBounds=await game.locator('.sp-table').evaluate(table=>{
          const frame=table.getBoundingClientRect();
          return {left:frame.left,right:frame.right,seats:Array.from(table.children).map(seat=>{const b=seat.getBoundingClientRect();return {left:b.left,right:b.right};})};
        });
        expect.soft(seatBounds.left,'Spades table left at '+width).toBeGreaterThanOrEqual(0);
        expect.soft(seatBounds.right,'Spades table right at '+width).toBeLessThanOrEqual(width+1);
        for(const seat of seatBounds.seats){
          expect.soft(seat.left,'Spades seat left at '+width).toBeGreaterThanOrEqual(seatBounds.left-1);
          expect.soft(seat.right,'Spades seat right at '+width).toBeLessThanOrEqual(seatBounds.right+1);
        }
      }
      if(width===320)continue; // Narrow title layout; full game overflow baseline remains 360px and up.
      const issues = await game.evaluate(root => {
        const problems: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth) {
          const offenders=Array.from(root.querySelectorAll('*'))
            .filter(el=>el.getClientRects().length&&el.getBoundingClientRect().right>innerWidth+1)
            .slice(0,12).map(el=>({tag:el.tagName,classes:typeof el.className==='string'?el.className:'',right:Math.round(el.getBoundingClientRect().right)}));
          problems.push('page overflow '+document.documentElement.scrollWidth+'/'+innerWidth+' '+JSON.stringify(offenders));
        }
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
    await expect(options.getByRole('link',{name:'Back to Lobby'})).toHaveCount(0);
    // Rock, Paper, Scissors has no unfinished round to replace. Tonk offers both New round and a full score reset.
    await expect(options.locator('.solo-options button'),slug).toHaveCount(slug==='rock-paper-scissors'?0:['solitaire','spider-solitaire'].includes(slug)?3:['sudoku','sum-logic','wordle','tonk'].includes(slug)?2:1);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await expect(options).toBeHidden();
  }
});

test('solo game flows put boards and hands before actions, feedback and records',async({page})=>{
  test.setTimeout(120_000);
  const flows: Record<string,string[]> = {
    'tic-tac-toe':['.board','.status','.scoreboard'],
    'connect-four':['.connect-grid','.arc-message','.arc-score'],
    'ultimate-tic-tac-toe':['.utt-board','.arc-message','.arc-score'],
    'chess':['.chess-board','.arc-message','.chess-history','.arc-score'],
    'checkers':['.checkers-grid','.arc-message','.arc-score'],
    'chinese-checkers':['.cc-board','.arc-message','.arc-score'],
    'reversi':['.ex-reversi','.arc-message','.arc-score'],
    'mancala':['.ex-mancala','.arc-message','.arc-score'],
    'backgammon':['.bg-board','.bg-dice','.arc-message','.arc-score'],
    'battleship':['.ex-fleet-grid','.fleet-ships','.fleet-tools','.arc-message','.arc-score'],
    'hearts':['.hearts-table','.hearts-hand','.arc-info','.arc-message','.arc-score'],
    'euchre':['.ex-card-table','.euchre-hand','.arc-message','.game-record'],
    'cribbage':['.ex-card-row','.card-drop-zone','.arc-message','.arc-score'],
    'tonk':['.tonk-table','.tonk-hand','.arc-message','.arc-score'],
    'gin-rummy':['.ex-card-table','.arc-subtitle','.arc-message','.arc-score'],
    'go-fish':['.fish-table','.arc-message','.arc-score'],
    'dominoes':['.dom-table','.dom-hand','.arc-message','.arc-score'],
    'uno':['.ex-uno-table','.ex-uno-hand','.arc-message','.game-record'],
    'blackjack':['.bj-table','.bj-actions','.arc-message','.game-record'],
    'farkle':['.dice-tray','.ex-actions','.arc-message','.game-record'],
    'yahtzee':['.yh-dice','.yh-scores','.arc-message','.arc-score'],
    'wordle':['.word-grid','.word-keyboard','.arc-message','.arc-score'],
    'hangman':['.hm-panel','.hm-keys','.hm-tools'],
    'rock-paper-scissors':['.duel','.hidden-round-choices','.arc-message','.arc-score'],
    'freecell-solitaire':['.free-top','.free-board','.stack-tools','.arc-message','.arc-score'],
    'spider-solitaire':['.spider-board','.stack-play-actions','.arc-message','.arc-score'],
    'snake':['.snake-field','.snake-actions','.snake-pad','.arc-message'],
    'memory':['.memory-score','.memory-board','.memory-status','.memory-best'],
    'solitaire':['.sol-top','.sol-tableau','.arc-message'],
    'sudoku':['.sudoku-board','.sudoku-tools','.sudoku-numbers','.arc-message'],
    'sum-logic':['.sum-grid','.sum-play-actions','.arc-message']
  };
  await page.setViewportSize({width:390,height:844});
  for(const [slug,selectors] of Object.entries(flows)){
    await page.goto('/games/'+slug+'/');
    await expect(page.locator('.game-content'),slug).toBeVisible();
    const positions=await page.locator('.game-content').evaluate((root,items)=>items.map(s=>{
      const element=root.querySelector(s);
      return element?element.getBoundingClientRect().top:null;
    }),selectors);
    expect.soft(positions.every((y,i)=>y!==null&&(!i||positions[i-1]!==null&&y>positions[i-1]!)),slug+' '+selectors.join(' → ')).toBe(true);
  }
});
