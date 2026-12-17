import {test, expect} from '@playwright/test';

for (const touch of [false, true]) {
  test(`Solitaire moves only legal exposed cards by double ${touch ? 'tap' : 'click'}`, async ({browser,baseURL}) => {
    const page = await browser.newPage({baseURL, hasTouch:touch, viewport:touch ? {width:375,height:812} : undefined});
    await page.addInitScript(() => {
      const heart = (rank:number,up=true) => ({id:'H'+rank,suit:'H',rank,up});
      localStorage.setItem('arcade:solitaire:v1', JSON.stringify({
        stock:[], waste:[heart(2)], tableau:[[heart(3,false),heart(1)],[],[],[],[],[],[]],
        foundations:{S:[],H:[],D:[],C:[]}, moves:0,wins:0
      }));
    });
    await page.goto('/games/solitaire/');
    const twice = async (selector:string) => {
      const card = page.locator(selector);
      if (touch) { await card.tap(); await card.tap(); }
      else await card.dblclick();
    };
    const waste = '[data-card-drop="waste"]';
    await twice(waste);
    await expect(page.locator('.arc-score')).toContainText('Moves 0');
    await twice('.sol-table-card:not(.down)');
    await expect(page.locator('.sol-table-card')).toHaveAccessibleName('3 of hearts');
    await twice(waste);
    await expect(page.locator('[data-card-drop="foundation:0"]')).toHaveAccessibleName(/2 of hearts/);
    await expect(page.locator('.arc-score')).toContainText('Moves 2');
    await page.close();
  });
}

test('New deal protects a started deal and leaves fresh deals immediate', async ({page}) => {
  await page.goto('/games/solitaire/');
  const menu = page.getByRole('button',{name:'Game menu'});
  const deal = page.getByRole('button',{name:'New deal'});
  const score = page.locator('.arc-score');
  await expect(deal).toBeHidden();
  const prompts:string[] = [];
  page.on('dialog',async dialog=>{
    prompts.push(dialog.message());
    if (prompts.length===1) await dialog.dismiss();
    else await dialog.accept();
  });
  await menu.click();
  await deal.click();
  expect(prompts).toHaveLength(0);
  await page.getByRole('button',{name:'Draw from stock'}).click();
  await expect(score).toContainText('Moves 1');
  const saved = () => page.evaluate(()=>{
    const {seconds,...deal}=JSON.parse(localStorage.getItem('arcade:solitaire:v1')!);
    return deal;
  });
  const before = await saved();
  await menu.click();
  await deal.click();
  await expect(score).toContainText('Moves 1');
  expect(await saved()).toEqual(before);
  await menu.click();
  await deal.click();
  await expect(score).toContainText('Moves 0');
  expect(prompts).toHaveLength(2);
});

for (const touch of [false,true]) {
  test(`Solitaire keeps freely placed foundation stacks on ${touch?'mobile':'desktop'}`,async ({browser,baseURL})=>{
    const page=await browser.newPage({baseURL,hasTouch:touch,viewport:touch?{width:375,height:812}:{width:1200,height:800}});
    await page.addInitScript(()=>{
      const card=(suit:string,rank:number)=>({id:suit+rank,suit,rank,up:true});
      if (!localStorage.getItem('arcade:solitaire:v1')) {
        localStorage.setItem('arcade:solitaire:v1',JSON.stringify({
          stock:[],waste:[card('H',2)],
          tableau:[[card('H',1)],[card('C',1)],[],[],[],[],[]],
          foundations:{S:[],H:[],D:[],C:[]},moves:0,wins:0
        }));
      }
    });
    await page.goto('/games/solitaire/');
    const hearts=page.getByRole('button',{name:'Ace of hearts',exact:true});
    const clubs=page.getByRole('button',{name:'Ace of clubs',exact:true});
    const slot=(i:number)=>page.locator('[data-card-drop="foundation:'+i+'"]');
    const waste=page.locator('[data-card-drop="waste"]');
    const twice=async (target:typeof hearts)=>{
      if (touch) { await target.tap(); await page.waitForTimeout(380); await target.tap(); }
      else await target.dblclick();
    };
    for (let i=0;i<4;i++) await expect(slot(i)).toHaveAccessibleName('Foundation '+(i+1)+', empty');
    // Use the rightmost spot for a heart, which was previously reserved for clubs.
    if (touch) {
      const session=await page.context().newCDPSession(page);
      const a=(await hearts.boundingBox())!, b=(await slot(3).boundingBox())!;
      const point=(x:number,y:number)=>({x,y});
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(a.x+a.width/2,a.y+a.height/2)]});
      await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(b.x+b.width/2,b.y+b.height/2)]});
      await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    } else {
      await hearts.dragTo(slot(3));
    }
    await expect(slot(3)).toHaveAccessibleName(/Ace of hearts/);
    await expect(page.locator('.arc-score')).toContainText('Moves 1');
    // A previously selected card must still auto-move on a subsequent double-tap.
    if (touch) await clubs.tap(); else await clubs.click();
    await page.waitForTimeout(650);
    await twice(clubs);
    await expect(slot(0)).toHaveAccessibleName(/Ace of clubs/);
    await twice(waste);
    await expect(slot(3)).toHaveAccessibleName(/2 of hearts/);
    await expect(page.locator('.arc-score')).toContainText('Moves 3');
    await page.reload();
    await expect(slot(3)).toHaveAccessibleName(/2 of hearts/);
    await expect(slot(0)).toHaveAccessibleName(/Ace of clubs/);
    await page.close();
  });
}

test('draw mode changes protect started deals, retain draw count on replay, and track active time',async({page})=>{
  await page.setViewportSize({width:375,height:812});
  await page.clock.install();
  await page.goto('/games/solitaire/');
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('arcade:solitaire:v1')!));
  const menu=page.getByRole('button',{name:'Game menu'});
  const stock=page.getByRole('button',{name:'Draw from stock'});
  const timer=page.locator('.game-timer');
  const score=page.locator('.arc-score');
  const switchMode=async(count:number)=>{
    await menu.click();
    await page.getByRole('button',{name:'Switch to '+count+'-card draw'}).click();
  };
  const initial=await saved();
  await expect(score).toContainText('Draw 1');
  await page.clock.runFor(2000);
  await expect(timer).toContainText('0:00');
  const prompts:string[]=[];
  page.on('dialog',async dialog=>{
    prompts.push(dialog.message());
    if (prompts.length===1) await dialog.dismiss();
    else await dialog.accept();
  });
  // An untouched deal keeps exactly the same cards.
  await switchMode(3);
  await expect(score).toContainText('Draw 3');
  expect((await saved()).stock).toEqual(initial.stock);
  expect(prompts).toHaveLength(0);
  await stock.click();
  const drawn=await saved();
  expect(drawn.stock).toHaveLength(21);
  expect(drawn.waste).toHaveLength(3);
  await expect(page.locator('.sol-waste-peek')).toHaveCount(2);
  await page.clock.runFor(2200);
  await expect(timer).toContainText('0:02');
  await menu.click();
  await page.clock.runFor(2000);
  await expect(timer).toContainText('0:02');
  await page.getByRole('button',{name:'Switch to 1-card draw'}).click();
  await expect(score).toContainText('Draw 3');
  expect((await saved()).stock).toEqual(drawn.stock);
  expect((await saved()).waste).toEqual(drawn.waste);
  await switchMode(1);
  await expect(score).toContainText('Draw 1');
  await expect(score).toContainText('Moves 0');
  await expect(timer).toContainText('0:00');
  expect((await saved()).stock).toHaveLength(24);
  await switchMode(3);
  await stock.click();
  await page.clock.runFor(1200);
  await page.reload();
  await expect(score).toContainText('Draw 3');
  await expect(timer).toContainText('0:01');
  await menu.click();
  await page.getByRole('button',{name:'New deal'}).click();
  await expect(score).toContainText('Draw 3');
  await expect(timer).toContainText('0:00');
  expect((await saved()).stock).toHaveLength(24);
});
