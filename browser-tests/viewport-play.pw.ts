import {expect,test,type Page} from '@playwright/test';
import {start as startUno} from '../src/games/uno/engine';
import {startHand,placeBid} from '../src/games/spades/engine';
import {start as startGin,draw as ginDraw,deadwood} from '../src/games/gin-rummy/engine';
import {fresh as startTonk,total as tonkTotal} from '../src/games/tonk/engine';

async function fits(page:Page, selectors:string[]){
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  const bounds=await page.evaluate(sels=>sels.map(s=>{
    const elements=Array.from(document.querySelectorAll(s)).filter(el=>el.getClientRects().length);
    return {selector:s,count:elements.length,bottom:Math.round(Math.max(0,...elements.map(el=>el.getBoundingClientRect().bottom)))};
  }),selectors);
  const height=page.viewportSize()!.height;
  for(const item of bounds){expect(item.count,item.selector).toBeGreaterThan(0);expect(item.bottom,item.selector+' bottom at '+height).toBeLessThanOrEqual(height+2)}
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
}
const viewports=[{width:360,height:640},{width:390,height:844},{width:768,height:1024},{width:1024,height:768},{width:1366,height:768},{width:1440,height:900}];
for(const viewport of viewports){
  test('active play fits '+viewport.width+' × '+viewport.height,async({page})=>{
    test.setTimeout(90000);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.setViewportSize(viewport);
    let spades=startHand();
    for(let i=0;i<4;i++)spades=placeBid(spades,spades.currentPlayer,3);
    await page.addInitScript(saved=>localStorage.setItem('arcade.spades.match.v1',JSON.stringify(saved)),spades);
    const boards:Record<string,string[]>={
      sudoku:['.sudoku-board','.sudoku-controls'],
      snake:['.snake-field','.snake-actions','.snake-pad'],
      'ultimate-tic-tac-toe':['.utt-board'],
      wordle:['.word-grid','.word-keyboard','.word-submit'],
      'sum-logic':['.sum-grid','.sum-play-actions'],
      spades:['.sp-table','.sp-hand'],
      uno:['.ex-uno-table','.ex-uno-hand','.uno-game .ex-actions'],
      memory:['.memory-board'],
      battleship:['.ex-fleet-grid'],
      hearts:['.hearts-table','.hearts-hand','.phase-decision'],
      euchre:['.ex-card-table','.euchre-hand'],
      cribbage:['.phase-decision']
    };
    for(const [slug,selectors] of Object.entries(boards)){
      await page.goto('/games/'+slug+'/');
      await expect(page.locator('.game-content')).toBeVisible();
      await expect(page.locator('#account-trigger')).toBeEnabled();
      if(slug==='memory'){await page.getByRole('button',{name:'Game menu'}).click();await page.locator('#game-options summary').filter({hasText:'Board size:'}).click();await page.getByRole('radio',{name:'36 tiles'}).check();await page.keyboard.press('Escape');await page.keyboard.press('Escape');}
      await fits(page,selectors);
      if(slug==='battleship'){
        await page.getByRole('button',{name:'Randomize'}).click();
        await page.getByRole('button',{name:'Ready'}).click();
        await fits(page,selectors);
      }
      if(slug==='battleship'&&viewport.width<=700){
        await expect(page.getByRole('group',{name:'Enemy waters'})).toBeVisible();
        await expect(page.getByRole('group',{name:'Your fleet'})).toBeHidden();
        await page.getByRole('button',{name:/Your fleet/}).click();
        await expect(page.getByRole('group',{name:'Your fleet'})).toBeVisible();
        await fits(page,['.fleet-switch','.ex-fleet-grid']);
        await page.getByRole('button',{name:/Enemy waters/}).click();
        await expect(page.getByRole('group',{name:'Enemy waters'})).toBeVisible();
      }
    }
    // A naturally dealt Tonk legitimately ends immediately, hiding Draw stock.
    // Fix the deal for this layout test and retain the real draw transition.
    const tonk=startTonk(()=>0.5);
    expect(tonk.phase).toBe('draw');
    expect(tonkTotal(tonk.hands[0])).not.toBe(50);
    expect(tonkTotal(tonk.hands[1])).not.toBe(50);
    await page.addInitScript(state=>localStorage.setItem('arcade:tonk:v1',JSON.stringify(state)),tonk);
    await page.goto('/games/tonk/');
    await expect(page.getByRole('button',{name:'Draw stock'})).toBeVisible();
    await fits(page,['.tonk-table','.tonk-hand','.tonk-turn-actions']);
    await page.getByRole('button',{name:'Draw stock'}).click();
    await expect(page.getByRole('button',{name:'Discard selected'})).toBeVisible();
    await fits(page,['.tonk-table','.tonk-hand','.tonk-turn-actions']);
    await page.goto('/games/gin-rummy/');
    await page.locator('button.ex-back-card').click();
    await fits(page,['.ex-card-table','.gin-hand','.gin-actions']);
    await expect(page.getByRole('button',{name:'Discard selected'})).toBeDisabled();
    await page.locator('.gin-hand button').first().click();
    await expect(page.getByRole('button',{name:'Discard selected'})).toBeEnabled();
  });
}
test('Uno wild choice locks scrolling, cancels without playing and chooses only one color',async({page})=>{
  await page.setViewportSize({width:360,height:640});
  const state=startUno();
  // Keep a real complete deck: move an existing wild to the human hand.
  if(!state.hands[0].some(c=>c.kind==='wild')){
    const pile=[state.stock,...state.hands.slice(1)].find(cards=>cards.some(c=>c.kind==='wild'))!;
    const index=pile.findIndex(c=>c.kind==='wild');
    [state.hands[0][0],pile[index]]=[pile[index],state.hands[0][0]];
  }
  await page.addInitScript(s=>localStorage.setItem('arcade:uno:v2',JSON.stringify(s)),state);
  await page.goto('/games/uno/');
  const wild=page.getByRole('button',{name:'Wild, can be played',exact:true}).first();
  const initial=await page.locator('.ex-uno-hand button').count();
  await wild.click();
  const dialog=page.getByRole('dialog',{name:'Choose the new color'});
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(()=>document.body.style.position)).toBe('fixed');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(wild).toBeFocused();
  await expect(page.locator('.ex-uno-hand button')).toHaveCount(initial);
  await wild.click();
  const yellow=dialog.getByRole('button',{name:'yellow'});
  await yellow.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.ex-uno-hand button')).toHaveCount(initial-1);
  await expect(page.locator('.ex-uno-center')).toContainText('YELLOW');
});
test('Gin Rummy shared actions apply the selected card and enforce knock legality',async({page})=>{
  const state=ginDraw(startGin(),'stock');
  await page.addInitScript(s=>{localStorage.setItem('arcade:gin-rummy:v1',JSON.stringify(s));localStorage.setItem('arcade:gin-rummy:order','"rank"');},state);
  await page.goto('/games/gin-rummy/');
  const cards=page.locator('.gin-hand button');
  await expect(cards).toHaveCount(11);
  const sorted=state.hands[0].slice().sort((a,b)=>a.rank-b.rank||a.suit.localeCompare(b.suit));
  await cards.first().click();
  await expect(cards.first()).toHaveAttribute('aria-pressed','true');
  const knock=page.getByRole('button',{name:'Knock',exact:true});
  if(deadwood(state.hands[0].filter(c=>c.id!==sorted[0].id))<=10)await expect(knock).toBeEnabled();
  else await expect(knock).toBeDisabled();
  await page.getByRole('button',{name:'Discard selected'}).click();
  await expect(cards).toHaveCount(10);
});
test('phase decisions stay stable on selection and restore play after confirmation',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:360,height:500});
  await page.goto('/games/hearts/');
  // Account hydration can temporarily make the game inert. Test scroll stability during real play.
  await expect(page.locator('[data-solo-game]')).not.toHaveAttribute('aria-busy','true');
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(0);
  const y=await page.evaluate(()=>scrollY);
  for(let i=0;i<3;i++)await page.locator('.hearts-hand button').nth(i).click();
  expect(await page.evaluate(()=>scrollY)).toBe(y);
  await page.getByRole('button',{name:'Pass three cards'}).click();
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
  await page.goto('/games/cribbage/');
  await page.locator('.phase-decision button').nth(0).click();
  await page.locator('.phase-decision button').nth(1).click();
  await page.getByRole('button',{name:'Send two to crib'}).click();
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
  await expect(page.getByText(/Pegging count:/)).toBeVisible();
});

test('Euchre guides a short-screen trump decision and returns to the trick table',async({page})=>{
  await page.setViewportSize({width:360,height:500});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/euchre/');
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(0);
  await page.getByRole('button',{name:/^Order /}).click();
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
  await expect(page.locator('.arc-score').filter({hasText:/^Trump:/})).toBeVisible();
});
