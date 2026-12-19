import {expect,test} from '@playwright/test';

test('lobby personal sections use matching accessible disclosures; catalog remains open',async({page})=>{
 await page.route('**/v1/pilot/matches**',route=>route.fulfill({json:[]}));
 await page.goto('/');
 await expect(page.locator('#account-trigger')).toBeEnabled();
 await expect(page.locator('#main-content .stat')).toHaveCount(0);
 const library=page.getByRole('region',{name:'Game library'});
 const pinned=library.getByRole('button',{name:'Pinned',exact:true});
 const progress=library.getByRole('button',{name:'In Progress',exact:true});
 const matches=library.getByRole('button',{name:'Multiplayer matches',exact:true});
 await expect(pinned).toHaveAttribute('aria-expanded','false');
 await expect(progress).toHaveAttribute('aria-expanded','false');
 await expect(matches).toHaveAttribute('aria-expanded','false');
 for(const button of [pinned,progress,matches]){
   const open=await button.getAttribute('aria-expanded')==='true';
   await button.focus();await page.keyboard.press('Enter');
   await expect(button).toHaveAttribute('aria-expanded',String(!open));
   const content=page.locator('#'+await button.getAttribute('aria-controls'));
   if(open)await expect(content).toBeHidden();else await expect(content).toBeVisible();
   await expect(button).toBeFocused();
 }
 await expect(library.getByRole('region',{name:'All Games'}).getByRole('link',{name:'Play Wordle'})).toBeVisible();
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
