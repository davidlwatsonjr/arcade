import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {start} from '../server/src/word-tiles/engine.mjs';
import {newMatch,change,view} from '../server/src/pilot/matches.mjs';
const fixture=()=>({...start(()=>.5),racks:[['C','A','T','S','?','E','R'],['D','O','G','A','S','T','E']],difficulty:'normal'});
async function place(page:any,slot:number,cell:number){
 await page.locator('.wt-game:visible .wt-rack button').nth(slot).click();await page.locator('.wt-game:visible [data-cell="'+cell+'"]').click();
}
test('word tiles: score preview, recall, blank, solo turn and resume',async({page})=>{
 await page.addInitScript(s=>{if(!localStorage.getItem('arcade:word-tiles:v1'))localStorage.setItem('arcade:word-tiles:v1',JSON.stringify(s));},fixture());
 await page.setViewportSize({width:360,height:640});await page.goto('/games/word-tiles/');
 await expect(page.locator('.wt-board')).toBeVisible();
 await place(page,0,60);await place(page,1,61);await place(page,2,62);
 await expect(page.getByRole('button',{name:'Play · 10 pts'})).toBeEnabled();
 await page.getByRole('button',{name:'Recall'}).click();await expect(page.locator('.wt-cell.draft')).toHaveCount(0);
 await place(page,4,60);await page.getByRole('group',{name:'Choose blank letter'}).getByRole('button',{name:'C',exact:true}).click();
 await place(page,1,61);await place(page,2,62);
 await expect(page.getByRole('button',{name:'Play · 4 pts'})).toBeEnabled();
 await page.screenshot({path:test.info().outputPath('solo-phone.png'),fullPage:true});
 await page.getByRole('button',{name:'Play · 4 pts'}).click();
 await expect.poll(async()=>page.evaluate(()=>JSON.parse(localStorage.getItem('arcade:word-tiles:v1')!).moves),{timeout:15000}).toBe(2);
 await expect(page.locator('.wt-cell .wt-tile').first()).toBeVisible();
 await page.reload();await expect(page.locator('.wt-game')).toBeVisible();await expect(page.locator('.wt-cell .wt-tile').first()).toBeVisible();
 expect((await new AxeBuilder({page}).include('.wt-game').analyze()).violations).toEqual([]);
 for(const [width,height] of [[320,640],[768,1024],[1024,768],[1366,768]]){
  await page.setViewportSize({width,height});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.screenshot({path:test.info().outputPath('solo-'+width+'.png'),fullPage:true});
 }
});
test('word tiles: two seats use private racks and exchange turns',async({browser,baseURL})=>{
 const match=newMatch('word-tiles','host','Host','invite');match.tileState=JSON.stringify(fixture());
 change(match,'guest',{type:'join',invite:'invite',name:'Guest'});
 const contexts=await Promise.all([1,2].map(()=>browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:390,height:844}})));
 try {
  const [host,guest]=await Promise.all(contexts.map(async(context,i)=>{
   const identity=i?'guest':'host';await context.route('**/v1/pilot/matches**',async route=>{
    const id=new URL(route.request().url()).pathname.split('/matches/')[1];
    if(route.request().method()==='POST')change(match,identity,route.request().postDataJSON());
    await route.fulfill({json:id?view(match,identity):[view(match,identity)]});
   });const page=await context.newPage();await page.goto('/games/word-tiles/#match='+match.id);return page;
  }));
  await expect(host.locator('.match-pilot .wt-rack button').first()).toHaveAttribute('aria-label',/C 3/);
  await expect(guest.locator('.match-pilot .wt-rack button').first()).toHaveAttribute('aria-label',/D 2/);
  await expect(guest.locator('.match-pilot .wt-rack button').first()).toBeDisabled();
  await place(host,0,60);await place(host,1,61);await place(host,2,62);
  await host.getByRole('button',{name:'Play · 10 pts'}).click();
  await expect(guest.locator('.match-pilot .wt-rack button').first()).toBeEnabled({timeout:15000});
  await expect(guest.locator('.match-pilot .wt-cell .wt-tile')).toHaveCount(3);
  await guest.getByRole('button',{name:'Exchange',exact:true}).click();
  await guest.locator('.match-pilot .wt-rack button').first().click();
  await guest.getByRole('button',{name:'Exchange 1'}).click();
  await expect(host.locator('.match-pilot .wt-rack button').first()).toBeEnabled({timeout:15000});
  await guest.screenshot({path:test.info().outputPath('guest-waiting.png'),fullPage:true});
 } finally{await Promise.all(contexts.map(c=>c.close()));}
});
