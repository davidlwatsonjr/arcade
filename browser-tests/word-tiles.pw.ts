import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {start} from '../server/src/word-tiles/engine.mjs';
import {newMatch,change,view} from '../server/src/pilot/matches.mjs';
const fixture=()=>({...start(()=>.5),racks:[['C','A','T','S','?','E','R'],['D','O','G','A','S','T','E']],difficulty:'normal'});
async function place(page:any,slot:number,cell:number){
 await page.locator('.wt-game:visible .wt-rack button').nth(slot).click();await page.locator('.wt-game:visible [data-cell="'+cell+'"]').click();
}
async function boardGeometry(page:any){
 return page.locator('.wt-board:visible .wt-cell').evaluateAll((cells:HTMLElement[])=>{
  const board=cells[0].parentElement!.getBoundingClientRect();
  return cells.map(cell=>{const r=cell.getBoundingClientRect();return [r.x-board.x,r.y-board.y,r.width,r.height];});
 });
}
for(const [width,height] of [[360,640],[768,1024],[1366,768]]){
 test('word tiles: stable square cells at '+width+'px',async({page})=>{
  await page.addInitScript(s=>localStorage.setItem('arcade:word-tiles:v1',JSON.stringify(s)),fixture());
  await page.setViewportSize({width,height});await page.goto('/games/word-tiles/');
  await expect(page.locator('.wt-board')).toBeVisible();
  await expect(page.locator('.wt-rack button').first()).toBeEnabled();
  const initial=await boardGeometry(page);
  expect(initial).toHaveLength(121);
  for(const [, ,w,h] of initial)expect(Math.abs(w-h)).toBeLessThan(1);
  await place(page,0,60);
  await expect(page.locator('.wt-cell.draft')).toHaveCount(1);
  expect(await boardGeometry(page)).toEqual(initial);
  await place(page,4,61);
  await page.getByRole('group',{name:'Choose blank letter'}).getByRole('button',{name:'A',exact:true}).click();
  await expect(page.locator('.wt-cell.draft')).toHaveCount(2);
  expect(await boardGeometry(page)).toEqual(initial);
  await page.getByRole('button',{name:'Recall'}).click();
  expect(await boardGeometry(page)).toEqual(initial);
  await place(page,0,60);await place(page,1,61);await place(page,2,62);
  await page.getByRole('button',{name:'Play · 10 pts'}).click();
  await expect(page.locator('.wt-cell.last')).not.toHaveCount(0);
  expect(await boardGeometry(page)).toEqual(initial);
 });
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
for(const difficulty of ['easy','hard'] as const){
 test('word tiles: '+difficulty+' worker makes a legal opening and returns control',async({page})=>{
  const opening={...fixture(),turn:2,difficulty};
  await page.addInitScript(s=>localStorage.setItem('arcade:word-tiles:v1',JSON.stringify(s)),opening);
  await page.goto('/games/word-tiles/');
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('arcade:word-tiles:v1')!).moves),{timeout:15000}).toBe(1);
  const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('arcade:word-tiles:v1')!));
  expect(state.turn).toBe(1);
  expect(state.last.kind).toBe('place');
  expect(state.last.score).toBeGreaterThan(0);
  expect(state.board[60]).not.toBeNull();
  await expect(page.locator('.wt-rack button').first()).toBeEnabled();
 });
}
test('word tiles: replacement, movement and refresh retain draft',async({page})=>{
 await page.addInitScript(s=>{if(!localStorage.getItem('arcade:word-tiles:v1'))localStorage.setItem('arcade:word-tiles:v1',JSON.stringify(s));},fixture());
 await page.goto('/games/word-tiles/');
 await place(page,0,60);await place(page,1,61);
 await page.locator('.wt-rack button').nth(2).click();await page.locator('[data-cell="60"]').click();
 await expect(page.locator('[data-cell="60"]')).toHaveAttribute('aria-label',/T 1 points, draft/);
 await expect(page.locator('.wt-rack button').nth(0)).toBeEnabled();
 await page.locator('[data-cell="61"]').click();await page.locator('[data-cell="62"]').click();
 await expect(page.locator('[data-cell="62"]')).toHaveClass(/draft/);
 await page.locator('[data-cell="60"]').click();await page.locator('.wt-rack button').nth(3).click();
 await expect(page.locator('[data-cell="60"]')).toHaveAttribute('aria-label',/S 1 points, draft/);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('arcade:word-tiles:v1')!).draft?.map((p:{cell:number;letter:string})=>[p.cell,p.letter]))).toEqual([[62,'A'],[60,'S']]);
 await page.reload();
 await expect(page.locator('[data-cell="60"]')).toHaveAttribute('aria-label',/S 1 points, draft/);
 await expect(page.locator('[data-cell="62"]')).toHaveClass(/draft/);
 await page.getByRole('button',{name:'Recall'}).click();
 await expect(page.locator('.wt-cell.draft')).toHaveCount(0);
 await page.locator('[data-cell="60"]').click();await page.locator('.wt-rack button').nth(0).click();
 await expect(page.locator('[data-cell="60"]')).toHaveClass(/draft/);
 await page.locator('[data-cell="60"]').click();await page.locator('[data-cell="60"]').click();
 await expect(page.locator('.wt-cell.draft')).toHaveCount(0);
 await place(page,0,60);await place(page,1,61);
 await page.locator('[data-cell="60"]').click();await page.locator('[data-cell="61"]').click();
 await expect(page.locator('[data-cell="60"]')).not.toHaveClass(/draft/);
 await expect(page.locator('[data-cell="61"]')).toHaveAttribute('aria-label',/C 3 points, draft/);
 await expect(page.locator('.wt-rack button').nth(1)).toBeEnabled();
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
  const hostBoard=await boardGeometry(host),guestBoard=await boardGeometry(guest);
  expect(hostBoard).toHaveLength(121);expect(guestBoard).toHaveLength(121);
  await place(host,0,60);await place(host,1,61);await place(host,2,62);
  expect(await boardGeometry(host)).toEqual(hostBoard);
  await expect.poll(()=>view(match,'host').wordTiles.draft?.length,{timeout:15000}).toBe(3);
  await host.reload();
  await expect(host.locator('.match-pilot .wt-cell.draft')).toHaveCount(3);
  await expect(guest.locator('.match-pilot .wt-cell.draft')).toHaveCount(0);
  await host.getByRole('button',{name:'Play · 10 pts'}).click();
  await expect(guest.locator('.match-pilot .wt-rack button').first()).toBeEnabled({timeout:15000});
  await expect(guest.locator('.match-pilot .wt-cell .wt-tile')).toHaveCount(3);
  expect(await boardGeometry(host)).toEqual(hostBoard);
  expect(await boardGeometry(guest)).toEqual(guestBoard);
  await guest.getByRole('button',{name:'Exchange',exact:true}).click();
  await guest.locator('.match-pilot .wt-rack button').first().click();
  await guest.getByRole('button',{name:'Exchange 1'}).click();
  await expect(host.locator('.match-pilot .wt-rack button').first()).toBeEnabled({timeout:15000});
  await guest.screenshot({path:test.info().outputPath('guest-waiting.png'),fullPage:true});
 } finally{await Promise.all(contexts.map(c=>c.close()));}
});
