import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {start,play,type State} from '../server/src/word-tiles/engine.mjs';
import {newMatch,change,view} from '../server/src/pilot/matches.mjs';
import {answerConfirm} from './fixtures/confirm';
import v1Save from './fixtures/word-tiles-save.json' with {type:'json'};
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
for(const method of ['click','tap','keyboard'] as const){
 test.describe('word tiles: return from board by '+method,()=>{
  test.use({hasTouch:method==='tap',viewport:method==='tap'?{width:360,height:640}:{width:1366,height:768}});
  test('only the selected draft tile returns to its original rack position',async({page})=>{
   await page.addInitScript(s=>{if(!localStorage.getItem('arcade:word-tiles:v1'))localStorage.setItem('arcade:word-tiles:v1',JSON.stringify(s));},fixture());
   await page.goto('/games/word-tiles/');
   const rack=page.locator('.wt-rack button'),cell=(i:number)=>page.locator('[data-cell="'+i+'"]');
   const activate=async(target:ReturnType<typeof cell>)=>{
    if(method==='keyboard')await target.press('Enter');else if(method==='tap')await target.tap();else await target.click();
   };
   await expect(rack.first()).toBeEnabled();
   await activate(rack.nth(0));await activate(cell(60));
   await activate(rack.nth(1));await activate(cell(61));
   await expect(rack.nth(0)).toBeDisabled();
   await expect(rack.nth(1)).toBeDisabled();
   // An empty board square is a placement target, not an eligible return source.
   await activate(cell(62));
   await expect(rack.nth(0)).toBeDisabled();
   await activate(cell(62));
   await activate(cell(60));
   await expect(rack.nth(0)).toBeEnabled();
   await expect(rack.nth(1)).toBeEnabled();
   // Any empty slot returns the selected tile, not the tile associated with that hole.
   await expect(rack.nth(0)).toHaveAttribute('aria-label',/Empty rack slot.*return selected tile/);
   await page.screenshot({path:test.info().outputPath('return-target.png'),fullPage:true});
   if(method==='keyboard'){
    await page.keyboard.press('Tab');await expect(rack.nth(0)).toBeFocused();
    await page.keyboard.press('Tab');await expect(rack.nth(1)).toBeFocused();
    await page.keyboard.press('Enter');
   }else await activate(rack.nth(1));
   await expect(cell(60)).not.toHaveClass(/draft/);
   await expect(cell(61)).toHaveAttribute('aria-label',/A 1 points, draft/);
   await expect(rack.nth(0)).toHaveAttribute('aria-label',/C 3 points/);
   await expect(rack.nth(0)).toBeEnabled();
   await expect(rack.nth(1)).toBeDisabled();
   await expect(rack.nth(1)).toHaveAttribute('aria-label',/empty/i);
   await expect(page.locator('.wt-cell.selected-draft')).toHaveCount(0);
   await page.reload();
   await expect(rack.nth(0)).toBeEnabled();
   await expect(cell(60)).not.toHaveClass(/draft/);
   await expect(cell(61)).toHaveAttribute('aria-label',/A 1 points, draft/);
   await activate(cell(61));await activate(rack.nth(1));
   await expect(page.locator('.wt-cell.draft')).toHaveCount(0);
   await expect(rack.nth(1)).toHaveAttribute('aria-label',/A 1 points/);
  });
 });
}
test('word tiles: drag placement, movement, replacement and return preserve blank identity and rack order',async({page})=>{
 await page.addInitScript(s=>localStorage.setItem('arcade:word-tiles:v1',JSON.stringify(s)),fixture());
 await page.goto('/games/word-tiles/');
 const rack=page.locator('.wt-rack button'),cell=(i:number)=>page.locator('[data-cell="'+i+'"]');
 const blank=page.getByRole('group',{name:'Choose blank letter'});
 await expect(rack.first()).toBeEnabled();
 await rack.nth(0).dragTo(cell(60));
 await expect(cell(60)).toHaveAttribute('aria-label',/C 3 points, draft/);
 await rack.nth(4).dragTo(cell(61));
 await expect(blank).toBeVisible();
 await blank.getByRole('button',{name:'Cancel'}).click();
 await expect(cell(61)).not.toHaveClass(/draft/);
 await expect(rack.nth(4)).toBeEnabled();
 await rack.nth(4).dragTo(cell(61));
 await blank.getByRole('button',{name:'A',exact:true}).click();
 await expect(cell(61)).toHaveAttribute('aria-label',/A 0 points, draft/);
 await cell(61).dragTo(cell(60));
 await expect(cell(61)).not.toHaveClass(/draft/);
 await expect(cell(60)).toHaveAttribute('aria-label',/A 0 points, draft/);
 await expect(rack.nth(0)).toBeEnabled();
 await cell(60).dragTo(page.getByRole('group',{name:'Your tiles'}));
 await expect(cell(60)).not.toHaveClass(/draft/);
 await expect(rack.nth(4)).toHaveAttribute('aria-label',/blank/);
 await place(page,4,60);
 await blank.getByRole('button',{name:'T',exact:true}).click();
 await expect(cell(60)).toHaveAttribute('aria-label',/T 0 points, draft/);
 await page.getByRole('button',{name:'Shuffle'}).click();
 await cell(60).click();
 await page.getByRole('button',{name:/Empty rack slot.*return selected tile/}).click();
 await expect(cell(60)).not.toHaveClass(/draft/);
 await expect(page.getByRole('button',{name:/Tile 5:.*blank/})).toBeEnabled();
 await expect(rack).toHaveCount(7);
 await expect(page.locator('.wt-rack .wt-tile')).toHaveCount(7);
 await page.getByRole('button',{name:'Exchange',exact:true}).click();
 await page.getByRole('button',{name:/Tile 5:.*blank/}).click();
 await expect(page.getByRole('button',{name:'Exchange 1'})).toBeEnabled();
 await cell(60).click({force:true});
 await expect(cell(60)).not.toHaveClass(/draft/);
 await page.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(page.getByRole('button',{name:/Tile 5:.*blank/})).toHaveAttribute('aria-pressed','false');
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
  await host.locator('.match-pilot [data-cell="61"]').click();
  await host.locator('.match-pilot .wt-rack button').nth(2).click();
  await expect(host.locator('.match-pilot [data-cell="61"]')).not.toHaveClass(/draft/);
  await expect(host.locator('.match-pilot [data-cell="62"]')).toHaveAttribute('aria-label',/T 1 points, draft/);
  await expect.poll(()=>view(match,'host').wordTiles.draft?.length,{timeout:15000}).toBe(2);
  await expect(guest.locator('.match-pilot .wt-cell.draft')).toHaveCount(0);
  await host.reload();
  await expect(host.locator('.match-pilot .wt-cell.draft')).toHaveCount(2);
  await place(host,1,61);
  await expect.poll(()=>view(match,'host').wordTiles.draft?.length,{timeout:15000}).toBe(3);
  await host.reload();
  await expect(host.locator('.match-pilot .wt-cell.draft')).toHaveCount(3);
  await expect(guest.locator('.match-pilot .wt-cell.draft')).toHaveCount(0);
  await host.getByRole('button',{name:'Play · 10 pts'}).click();
  await expect(guest.locator('.match-pilot .wt-rack button').first()).toBeEnabled({timeout:15000});
  await expect(guest.locator('.match-pilot .wt-cell .wt-tile')).toHaveCount(3);
  await expect(guest.locator('.match-pilot [data-cell="60"]')).toHaveAttribute('aria-disabled','true');
  await guest.locator('.match-pilot .wt-rack button').first().click();
  await guest.locator('.match-pilot [data-cell="60"]').click({force:true});
  await expect(guest.locator('.match-pilot [data-cell="60"]')).not.toHaveClass(/draft/);
  await expect(guest.locator('.match-pilot [data-cell="60"]')).toHaveAttribute('aria-label',/C 3 points/);
  await expect(guest.locator('.match-pilot .wt-rack button').first()).toHaveAttribute('aria-pressed','true');
  await expect(host.locator('.match-pilot .wt-rack button').first()).toBeDisabled();
  expect(await boardGeometry(host)).toEqual(hostBoard);
  expect(await boardGeometry(guest)).toEqual(guestBoard);
  await guest.getByRole('button',{name:'Exchange',exact:true}).click();
  await guest.locator('.match-pilot .wt-rack button').first().click();
  await guest.getByRole('button',{name:'Exchange 1'}).click();
  await expect(host.locator('.match-pilot .wt-rack button').first()).toBeEnabled({timeout:15000});
  await guest.screenshot({path:test.info().outputPath('guest-waiting.png'),fullPage:true});
 } finally{await Promise.all(contexts.map(c=>c.close()));}
});

const saved=(state:unknown)=>(page:Page)=>page.addInitScript(s=>{if(!localStorage.getItem('arcade:word-tiles:v1'))localStorage.setItem('arcade:word-tiles:v1',JSON.stringify(s));},state);
const opened=()=>({...play(play(fixture(),{kind:'place',placements:[0,1,2].map(slot=>({slot,cell:60+slot,letter:'CAT'[slot]}))})!,{kind:'pass'})!,racks:[['S','O','N','E','?','R','L'],['D','O','G','A','S','T','E']],difficulty:'normal'});
const box=async(page:Page,selector:string)=>(await page.locator(selector).boundingBox())!;
test('word tiles: every square has a 24px target at 320px through the zoomed board',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,hasTouch:true,viewport:{width:320,height:640}}),page=await context.newPage();
 try{
  await saved(fixture())(page);await page.goto('/games/word-tiles/');
  await expect(page.locator('.wt-rack button').first()).toBeEnabled();
  const full=await box(page,'.wt-frame');
  await page.getByRole('button',{name:'Zoom board'}).tap();
  await expect(page.getByRole('button',{name:'Zoom board'})).toHaveAttribute('aria-pressed','true');
  expect(await box(page,'.wt-frame')).toMatchObject({width:full.width,height:full.height});
  const sizes=await page.locator('.wt-cell').evaluateAll(cells=>cells.map(cell=>{const r=cell.getBoundingClientRect();return Math.min(r.width,r.height);}));
  expect(sizes).toHaveLength(121);expect(Math.min(...sizes)).toBeGreaterThanOrEqual(24);
  // The corners pan into view inside the frame and take a tile; the page stays put sideways.
  for(const [slot,cell] of [[0,0],[1,120]]){
   await page.locator('.wt-rack button').nth(slot).tap();await page.locator('[data-cell="'+cell+'"]').tap();
   await expect(page.locator('[data-cell="'+cell+'"]')).toHaveClass(/draft/);
   expect(await page.evaluate(()=>[document.documentElement.scrollWidth<=innerWidth,scrollX])).toEqual([true,0]);
  }
  await page.getByRole('button',{name:'Zoom board'}).tap();
  expect((await box(page,'.wt-board')).width).toBeLessThanOrEqual(full.width);
  const targets=await page.locator('.wt-rack button,.wt-controls button').evaluateAll(all=>all.map(el=>{const r=el.getBoundingClientRect();return Math.min(r.width,r.height);}));
  expect(Math.min(...targets)).toBeGreaterThanOrEqual(43.99);
 }finally{await context.close();}
});
for(const [width,height] of [[360,640],[1366,768]])test('word tiles: board and controls share the first screen at '+width+'×'+height,async({page})=>{
 await page.setViewportSize({width,height});
 let end=opened() as State;while(end.outcome===null)end=play(end,{kind:'pass'})!;
 for(const state of [fixture(),opened(),{...end,difficulty:'normal'}]){
  await page.addInitScript(s=>localStorage.setItem('arcade:word-tiles:v1',JSON.stringify(s)),state);
  await page.goto('/games/word-tiles/');
  if((state as State).outcome!==null){
   await page.getByRole('button',{name:'View game'}).click();
   await expect(page.locator('.wt-controls').getByRole('button',{name:'New game'})).toBeFocused();
   await expect(page.locator('.wt-controls').getByRole('button',{name:'Pass'})).toHaveCount(0);
  }else await expect(page.locator('.wt-rack button').first()).toBeEnabled();
  // Fonts differ by device: slightly wider text must not wrap a hint and push the controls down.
  await page.addStyleTag({content:'.wt-game *{letter-spacing:.03em!important}'});
  await page.evaluate(()=>scrollTo(0,0));
  const fits=async()=>{for(const part of ['.wt-frame','.wt-rack','.wt-feedback','.wt-controls']){const b=await box(page,part);expect(b.y+b.height,part).toBeLessThanOrEqual(height+.5);}};
  await fits();
  if((state as State).outcome!==null)continue;
  await page.locator('.wt-rack button').first().click();await fits();
  await page.getByRole('button',{name:'Exchange',exact:true}).click();
  await page.locator('.wt-rack button').first().click();
  await expect(page.getByRole('button',{name:'Exchange 1'})).toBeEnabled();
  await page.evaluate(()=>scrollTo(0,0));await fits();
 }
});
test('word tiles: each reason that blocks Play is shown beside it',async({page})=>{
 await page.setViewportSize({width:360,height:640});await saved(opened())(page);await page.goto('/games/word-tiles/');
 await expect(page.locator('.wt-rack button').first()).toBeEnabled();
 const button=page.locator('.wt-controls .play');
 for(const [cells,reason] of [
  [[63,73],'Place tiles in a single row or column.'],
  [[63,65],'Fill the gaps in your word.'],
  [[0,1],'Connect to a tile already on the board.'],
  [[71,72],'CS is not in the dictionary.'],
 ] as [number[],string][]){
  for(const [slot,cell] of cells.entries())await place(page,slot,cell);
  await expect(button).toBeDisabled();
  await expect(button).toHaveAccessibleDescription(reason);
  await expect(page.locator('.wt-feedback')).toHaveText(reason);
  const [text,action]=[await box(page,'.wt-feedback'),await box(page,'.wt-controls .play')];
  expect(action.y-text.y-text.height).toBeLessThan(12);
  await page.getByRole('button',{name:'Recall'}).click();
 }
 await place(page,0,63);
 await expect(page.getByRole('button',{name:'Play · 7 pts'})).toBeEnabled();
});
test('word tiles: draft, last-played and older tiles differ by shape and name',async({page})=>{
 const state=play({...opened(),turn:2} as State,{kind:'place',placements:[{cell:63,slot:4,letter:'S'}]})!;
 await saved({...state,difficulty:'normal'})(page);await page.goto('/games/word-tiles/');
 await expect(page.locator('.wt-rack button').first()).toBeEnabled();
 await place(page,1,74);
 const look=(cell:number)=>page.locator('[data-cell="'+cell+'"] .wt-tile').evaluate(el=>[getComputedStyle(el).borderTopStyle,getComputedStyle(el,'::before').content!=='none']);
 expect(await look(60)).toEqual(['solid',false]);
 expect(await look(63)).toEqual(['solid',true]);
 expect(await look(74)).toEqual(['dashed',false]);
 await expect(page.locator('[data-cell="60"]')).toHaveAccessibleName('Row 6, column 6: C 3 points');
 await expect(page.locator('[data-cell="63"]')).toHaveAccessibleName('Row 6, column 9: S 1 points, last played');
 await expect(page.locator('[data-cell="74"]')).toHaveAccessibleName('Row 7, column 9: O 1 points, draft');
 await expect(page.locator('.wt-last')).toHaveText('Computer played CATS for 7 points.');
});
test('word tiles: keyboard play never loses focus or leaves the grid edge',async({page})=>{
 await saved(fixture())(page);await page.goto('/games/word-tiles/');
 const cell=(i:number)=>page.locator('[data-cell="'+i+'"]'),rack=page.locator('.wt-rack button');
 await expect(rack.first()).toBeEnabled();
 await expect(page.locator('.wt-cell[tabindex="0"]')).toHaveCount(1);
 await cell(10).focus();
 await page.keyboard.press('ArrowRight');await expect(cell(10)).toBeFocused();
 await page.keyboard.press('ArrowUp');await expect(cell(10)).toBeFocused();
 await rack.nth(0).press('Enter');await cell(60).press('Enter');
 await rack.nth(4).press('Enter');await cell(61).press('Enter');
 const letters=page.getByRole('group',{name:'Choose blank letter'});
 await expect(letters.getByRole('button',{name:'A',exact:true})).toBeFocused();
 await page.keyboard.press('Escape');
 await expect(letters).toHaveCount(0);await expect(cell(61)).toBeFocused();
 await expect(cell(61)).not.toHaveClass(/draft/);
 await page.getByRole('button',{name:'Recall'}).press('Enter');
 await expect(cell(61)).toBeFocused();
 for(const i of [0,1,2]){await rack.nth(i).press('Enter');await cell(60+i).press('Enter');}
 await page.getByRole('button',{name:'Play · 10 pts'}).press('Enter');
 await expect(cell(62)).toBeFocused();
 await expect(rack.first()).toBeEnabled({timeout:15000});
 await expect(cell(62)).toBeFocused();
 await page.getByRole('button',{name:'Pass',exact:true}).press('Enter');
 await answerConfirm(page,true,'Pass this turn?');
 await expect(page.locator('.wt-cell:focus')).toHaveCount(1);
});
test('word tiles: the blank picker shows every letter with the board on a short phone',async({page})=>{
 await page.setViewportSize({width:360,height:640});await saved(fixture())(page);await page.goto('/games/word-tiles/');
 await expect(page.locator('.wt-rack button').first()).toBeEnabled();
 await place(page,4,60);
 const picker=await box(page,'.wt-blank-picker'),frame=await box(page,'.wt-frame');
 expect(picker.y+picker.height).toBeLessThanOrEqual(640);expect(frame.y).toBeGreaterThan(56);
 const sizes=await page.locator('.wt-blank-picker button').evaluateAll(all=>all.map(el=>{const r=el.getBoundingClientRect();return Math.min(r.width,r.height);}));
 expect(sizes).toHaveLength(27);expect(Math.min(...sizes)).toBeGreaterThanOrEqual(43.99);
 for(const width of [320,350,360,480,800,1366]){
  await page.setViewportSize({width,height:768});
  for(const part of ['.wt-blank-picker','.wt-rack']){
   if(part==='.wt-rack')await page.keyboard.press('Escape');
   // Cancelling keeps the blank selected, so the square alone reopens the letters.
   else if(!await page.locator(part).isVisible())await page.locator('[data-cell="60"]').click();
   const buttons=await page.locator(part+' button').evaluateAll(all=>all.map(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,size:Math.min(r.width,r.height)};}));
   expect(Math.min(...buttons.map(b=>b.size)),part+' at '+width).toBeGreaterThanOrEqual(43.99);
   for(const [i,b] of buttons.entries())if(i&&b.top===buttons[i-1].top)expect(b.left,part+' overlap at '+width).toBeGreaterThanOrEqual(buttons[i-1].right-.01);
  }
 }
});
test('word tiles: a save made before this release loads unchanged',async({page})=>{
 await saved(v1Save)(page);await page.goto('/games/word-tiles/');
 await expect(page.locator('.wt-cell.draft')).toHaveCount(1);
 await expect(page.locator('.wt-player strong').first()).toHaveText('10');
 await expect(page.locator('.wt-last')).toHaveText('Computer played VAV for 9 points.');
 await expect(page.getByRole('button',{name:'Play · 7 pts'})).toBeEnabled();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('arcade:word-tiles:v1')!))).toEqual(v1Save);
});
test('word tiles: two matches in one browser keep separate drafts, racks and results',async({page})=>{
 const matches=['one','two'].map(invite=>{const m=newMatch('word-tiles','host','Host',invite);m.tileState=JSON.stringify(fixture());change(m,'guest',{type:'join',invite,name:'Guest '+invite});return m;});
 // The server stores drafts on a delay; dropping them proves each match restores its own local copy.
 await page.context().route('**/v1/pilot/matches**',async route=>{
  const id=new URL(route.request().url()).pathname.split('/matches/')[1],match=matches.find(m=>m.id===id);
  if(match&&route.request().method()==='POST'&&route.request().postDataJSON().type!=='draft')change(match,'host',route.request().postDataJSON());
  await route.fulfill({json:match?view(match,'host'):matches.map(m=>view(m,'host'))});
 });
 const board=page.locator('.match-pilot'),drafts=()=>board.locator('.wt-cell.draft').evaluateAll(cells=>cells.map(c=>Number((c as HTMLElement).dataset.cell)));
 const go=async(i:number)=>{await page.goto('/games/word-tiles/#match='+matches[i].id);await page.reload();await expect(board.locator('.wt-rack button').nth(6)).toBeEnabled();};
 await go(0);await place(page,0,60);await place(page,1,61);
 await go(1);expect(await drafts()).toEqual([]);await place(page,2,71);
 await go(0);expect(await drafts()).toEqual([60,61]);
 await go(1);expect(await drafts()).toEqual([71]);
 // Switching in place, without a reload, must not carry a draft or selection across.
 await board.locator('.wt-rack button').nth(3).click();
 await page.getByRole('button',{name:'Game menu'}).click();await page.locator('#game-options').getByRole('button',{name:'My matches'}).click();
 await page.locator('.match-list-card').filter({hasText:'Guest one'}).click();
 await expect.poll(drafts).toEqual([60,61]);
 await expect(board.locator('.wt-rack button[aria-pressed="true"]')).toHaveCount(0);
 // The opponent's rack never reaches this seat.
 expect(await board.locator('.wt-rack button').evaluateAll(all=>all.length)).toBe(7);
 expect(await board.locator('.wt-game').innerHTML()).not.toMatch(/Tile \d: [DG] /);
});
for(const [width,height] of [[360,640],[1366,768]])test('word tiles: a match keeps full-size squares, controls and result at '+width+'×'+height+' for both seats',async({browser,baseURL})=>{
 const match=newMatch('word-tiles','host','Host','invite');match.tileState=JSON.stringify(fixture());
 change(match,'guest',{type:'join',invite:'invite',name:'Guest'});
 const contexts=await Promise.all([1,2].map(()=>browser.newContext({baseURL,serviceWorkers:'block',viewport:{width,height}})));
 try{
  const pages=await Promise.all(contexts.map(async(context,i)=>{
   const identity=i?'guest':'host';
   await context.route('**/v1/pilot/matches**',route=>route.fulfill({json:route.request().url().includes(match.id)?view(match,identity):[view(match,identity)]}));
   const page=await context.newPage();await page.goto('/games/word-tiles/#match='+match.id);return page;
  }));
  const fits=async(page:Page)=>{
   await page.evaluate(()=>scrollTo(0,0));
   for(const part of ['.wt-frame','.wt-controls']){const b=await box(page,'.match-pilot '+part);expect(b.y+b.height,part).toBeLessThanOrEqual(height+.5);}
   expect((await box(page,'.match-pilot [data-cell="0"]')).width).toBeGreaterThanOrEqual(24);
  };
  const [host,guest]=pages.map(page=>page.locator('.match-pilot .wt-feedback'));
  await expect(host).toHaveText('Start a word across the center star.');await expect(guest).toHaveText('Waiting for opponent');
  for(const page of pages)await fits(page);
  for(const seat of ['host','guest','host','guest','host','guest'])change(match,seat,{type:'move',revision:match.revision,actionId:crypto.randomUUID(),target:{kind:'pass'}});
  expect(match.outcome).not.toBeNull();
  for(const [i,page] of pages.entries()){
   await page.reload();
   await page.getByRole('button',{name:'View game'}).click();
   await expect(page.locator('.match-pilot .wt-feedback')).toHaveText(match.outcome===i+1?'You won':'You lost');
   await expect(page.locator('.wt-controls').getByRole('button',{name:'Rematch'})).toBeFocused();
   await fits(page);
  }
 }finally{await Promise.all(contexts.map(c=>c.close()));}
});
for(const width of [360,1366])test('word tiles: a resignation while choosing a blank still shows the result at '+width+'px',async({page})=>{
 await page.setViewportSize({width,height:width===360?640:768});
 const match=newMatch('word-tiles','host','Host','invite');match.tileState=JSON.stringify({...fixture(),racks:[fixture().racks[0],Array(7).fill('J')],bag:Array(40).fill('X')});
 change(match,'guest',{type:'join',invite:'invite',name:'Guest'});
 await page.context().route('**/v1/pilot/matches**',route=>{
  const id=new URL(route.request().url()).pathname.split('/matches/')[1];
  return id&&id!==match.id?route.fulfill({status:404,json:{error:'Match not found'}}):route.fulfill({json:id?view(match,'host'):[view(match,'host')]});
 });
 await page.goto('/games/word-tiles/#match='+match.id);
 await expect(page.locator('.match-pilot .wt-rack button').first()).toBeEnabled();
 // Letters held only by the opponent (J) or the bag (X) never reach the page.
 expect(await page.locator('.match-pilot .wt-game').innerHTML()).not.toMatch(/[JX]/);
 await place(page,4,60);
 await expect(page.getByRole('group',{name:'Choose blank letter'})).toBeVisible();
 change(match,'guest',{type:'resign',revision:match.revision,actionId:crypto.randomUUID()});
 const result=page.getByRole('dialog',{name:/You won by resignation/});
 await expect(result).toBeVisible({timeout:15000});
 await expect(page.getByRole('group',{name:'Choose blank letter'})).toHaveCount(0);
 const [lobby,review]=await Promise.all([result.getByRole('link',{name:'Back to Lobby'}),result.getByRole('button',{name:'View game'})].map(x=>x.boundingBox()));
 expect(review!.y-lobby!.y-lobby!.height).toBeGreaterThanOrEqual(4);
 await result.getByRole('button',{name:'View game'}).click();
 const rematch=page.locator('.wt-controls').getByRole('button',{name:'Rematch',exact:true});
 await expect(rematch).toBeFocused();
 const [sent]=await Promise.all([page.waitForRequest(r=>r.method()==='POST'&&r.postDataJSON()?.type==='rematch'),rematch.press('Enter')]);
 expect(sent.url()).toContain(match.id);
});
test('word tiles: a turn change does not take focus back after the player leaves the board',async({page})=>{
 await saved({...opened(),turn:2})(page);await page.goto('/games/word-tiles/');
 await page.locator('[data-cell="60"]').click({force:true});
 await page.locator('.wt-last').click();
 await expect(page.locator('.wt-rack button').first()).toBeEnabled({timeout:15000});
 await expect(page.locator('.wt-game :focus')).toHaveCount(0);
});
