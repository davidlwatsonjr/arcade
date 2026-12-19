import {expect,test} from '@playwright/test';

test('empty personal sections are hidden and populated disclosures persist across reload and disappearance',async({page})=>{
 const match={id:'pending',game:'tic-tac-toe',names:['Host'],width:3,seat:1,turn:1,revision:0,updated:Date.now(),outcome:null,board:Array(9).fill(0)};
 let matches:unknown[]=[];
 await page.addInitScript(()=>localStorage.setItem('arcade:match-guest','a'.repeat(64)));
 await page.route('**/v1/pilot/matches**',route=>route.fulfill({json:matches}));
 await page.goto('/');
 await expect(page.locator('#account-trigger')).toBeEnabled();
 await expect(page.locator('#main-content .stat')).toHaveCount(0);
 const library=page.getByRole('region',{name:'Game library'});
 const sections=['Pinned','In Progress','Multiplayer matches'];
 for(const name of sections)await expect(library.getByRole('region',{name,exact:true})).toHaveCount(0);
 const catalog=library.getByRole('region',{name:'All Games'});
 await expect(catalog.getByRole('button',{name:'Play a friend',exact:true})).toBeEnabled();
 await catalog.getByRole('button',{name:'Pin Chess',exact:true}).click();
 await page.evaluate(()=>localStorage.setItem('arcade:ultimate-ttt:v1',JSON.stringify({moves:3,winner:null})));
 matches=[match];
 await page.reload();
 for(const name of sections){
   const button=library.getByRole('button',{name,exact:true});
   await expect(button).toHaveAttribute('aria-expanded','true');
   await button.focus();await page.keyboard.press('Enter');
   await expect(button).toHaveAttribute('aria-expanded','false');
   await expect(button).toBeFocused();
 }
 await page.getByRole('button',{name:/List$/}).click();
 await page.getByRole('button',{name:'Category',exact:true}).click();
 await page.reload();
 for(const name of sections)await expect(library.getByRole('button',{name,exact:true})).toHaveAttribute('aria-expanded','false');
 await expect(page.getByRole('button',{name:/List$/})).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('button',{name:'Category',exact:true})).toHaveAttribute('aria-pressed','true');
 await catalog.getByRole('button',{name:'Unpin Chess',exact:true}).click();
 await expect(library.getByRole('region',{name:'Pinned',exact:true})).toHaveCount(0);
 await catalog.getByRole('button',{name:'Pin Chess',exact:true}).click();
 await expect(library.getByRole('button',{name:'Pinned',exact:true})).toHaveAttribute('aria-expanded','false');
 await expect(catalog.getByRole('link',{name:'Play Wordle'})).toBeVisible();
 await page.goto('/#multiplayer-matches');
 await page.reload();
 await expect(library.getByRole('button',{name:'Multiplayer matches',exact:true})).toHaveAttribute('aria-expanded','true');
 await library.getByRole('button',{name:'Multiplayer matches',exact:true}).click();
 await expect(library.getByRole('button',{name:'Multiplayer matches',exact:true})).toHaveAttribute('aria-expanded','false');
 for(const width of [320,360,768,1366]){
   await page.setViewportSize({width,height:800});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
});

test('Wordle uses the same compact tile symbol in lobby, game and sidebar',async({page})=>{
 await page.goto('/');
 const icon=page.getByRole('region',{name:'All Games'}).locator('.game-card').filter({has:page.getByRole('heading',{name:'Wordle',exact:true})}).locator('.game-icon');
 await expect(icon.locator('.wordle-glyph i')).toHaveCount(6);
 await page.getByRole('region',{name:'All Games'}).getByRole('link',{name:'Play Wordle'}).click();
 await expect(page.locator('.game-title .wordle-glyph i')).toHaveCount(6);
 await page.getByRole('button',{name:'Open navigation'}).click();
 const nav=page.getByRole('navigation',{name:'Arcade navigation'});
 await nav.getByRole('button',{name:'All Games',exact:true}).click();
 await nav.getByRole('searchbox').fill('wordle');
 await expect(nav.getByRole('link',{name:'Wordle',exact:true}).locator('.wordle-glyph i')).toHaveCount(6);
});
