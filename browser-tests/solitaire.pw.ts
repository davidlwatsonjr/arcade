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
  await expect(page.locator('#account-trigger')).toBeVisible();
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
  await expect(page.locator('#account-trigger')).toBeVisible();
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
      // Retired preferences must not prevent mouse or touch dragging.
      localStorage.setItem('arcade:accessibility:v2',JSON.stringify({drag:false}));
      localStorage.setItem('arcade:game-overrides:v1',JSON.stringify({solitaire:{drag:false}}));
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
  await expect(page.locator('#account-trigger')).toBeVisible();
    const hearts=page.getByRole('button',{name:'Ace of hearts',exact:true});
    const clubs=page.getByRole('button',{name:'Ace of clubs',exact:true});
    const slot=(i:number)=>page.locator('[data-card-drop="foundation:'+i+'"]');
    const waste=page.locator('[data-card-drop="waste"]');
    const twice=async (target:typeof hearts)=>{
      if (touch) { await target.tap(); await page.waitForTimeout(240); await target.tap(); }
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
  await expect(page.locator('#account-trigger')).toBeVisible();
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('arcade:solitaire:v1')!));
  const menu=page.getByRole('button',{name:'Game menu'});
  const stock=page.getByRole('button',{name:'Draw from stock'});
  const timer=page.locator('.game-timer');
  const score=page.locator('.arc-score');
  const switchMode=async(count:number)=>{
    await menu.click();
    await page.locator('#game-options summary').filter({hasText:'Draw mode:'}).click();
    await page.getByRole('radio',{name:count+'-card draw'}).check();
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');
  };
  await expect.poll(saved).not.toBeNull();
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
  await page.locator('#game-options summary').filter({hasText:'Draw mode:'}).click();
  await page.getByRole('radio',{name:'1-card draw'}).click();
  await page.keyboard.press('Escape');await page.keyboard.press('Escape');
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

test('hints are opt-in, highlight a legal move, and undo restores a saved deal and its score',async({page})=>{
  await page.setViewportSize({width:375,height:812});
  await page.addInitScript(()=>{
    if (localStorage.getItem('arcade:solitaire:v1')) return;
    const ace={id:'H1',suit:'H',rank:1,up:true};
    const hidden={id:'S6',suit:'S',rank:6,up:false};
    localStorage.setItem('arcade:solitaire:v1',JSON.stringify({
      stock:[],waste:[],tableau:[[hidden,ace],[],[],[],[],[],[]],
      foundations:{S:[],H:[],D:[],C:[]},moves:0,wins:0
    }));
  });
  await page.goto('/games/solitaire/');
  await expect(page.locator('#account-trigger')).toBeVisible();
  const menu=page.getByRole('button',{name:'Game menu'});
  const score=page.locator('.arc-score');
  const undo=page.getByRole('button',{name:'Undo',exact:true});
  await menu.click();
  await expect(undo).toBeDisabled();
  await expect(page.getByRole('button',{name:'Hint',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Auto-complete'})).toHaveCount(0);
  await page.keyboard.press('Escape');
  await menu.click();
  const checkbox=page.getByLabel('Enable hints');
  await expect(checkbox).not.toBeChecked();
  await checkbox.check();
  await page.keyboard.press('Escape');
  await menu.click();
  await page.getByRole('button',{name:'Hint',exact:true}).click();
  const ace=page.getByRole('button',{name:'Ace of hearts',exact:true});
  const slot=page.getByRole('button',{name:'Foundation 1, empty'});
  await expect(ace).toHaveAttribute('data-hint','source');
  await expect(slot).toHaveAttribute('data-hint','destination');
  await expect(page.locator('.arc-message')).toContainText('Ace of hearts');
  await expect(score).toContainText('Moves 0');
  await ace.click();
  await slot.click();
  await expect(score).toContainText('Score 15');
  await expect(page.locator('[data-hint]')).toHaveCount(0);
  await page.reload();
  await menu.click();
  await expect(page.getByRole('button',{name:'Hint',exact:true})).toBeVisible();
  await undo.click();
  await expect(score).toContainText('Moves 0');
  await expect(score).toContainText('Score 0');
  await expect(ace).toBeVisible();
  await expect(page.getByRole('button',{name:'Face down card'})).toHaveCount(1);
  await menu.click();
  let prompted=false;
  page.once('dialog',async dialog=>{ prompted=true; await dialog.dismiss(); });
  await page.getByRole('button',{name:'New deal'}).click();
  expect(prompted).toBe(true);
  await expect(ace).toBeVisible();
});

test('auto-complete requires a menu action and records a result only once',async({page})=>{
  await page.setViewportSize({width:375,height:812});
  await page.addInitScript(()=>{
    if (localStorage.getItem('arcade:solitaire:v1')) return;
    const card=(suit:string,rank:number)=>({id:suit+rank,suit,rank,up:true});
    const foundations=Object.fromEntries(['S','H','D','C'].map(suit=>[suit,
      Array.from({length:suit==='H'||suit==='C'?12:13},(_,i)=>card(suit,i+1))]));
    localStorage.setItem('arcade:solitaire:v1',JSON.stringify({
      stock:[],waste:[],tableau:[[card('H',13)],[card('C',13)],[],[],[],[],[]],
      foundations,foundationSlots:['C','D','S','H'],moves:10,wins:3,drawCount:3,seconds:30,score:100,started:true,
      stats:{1:{played:1,wins:1,bestMoves:42,bestSeconds:60,bestScore:300},
        3:{played:1,wins:0,bestMoves:null,bestSeconds:null,bestScore:null}}
    }));
  });
  await page.goto('/games/solitaire/');
  await expect(page.locator('#account-trigger')).toBeVisible();
  const menu=page.getByRole('button',{name:'Game menu'});
  const finish=page.getByRole('button',{name:'Auto-complete'});
  const score=page.locator('.arc-score');
  await expect(finish).toBeHidden();
  await expect(score).toContainText('Moves 10');
  await expect(page.getByRole('button',{name:'King of hearts',exact:true})).toBeVisible();
  await menu.click();
  await expect(finish).toBeVisible();
  // Closing the menu does not move cards.
  await page.keyboard.press('Escape');
  await expect(score).toContainText('Moves 10');
  await menu.click();
  await finish.click();
  await expect(page.getByRole('dialog',{name:'You win!'})).toBeVisible();
  await expect(score).toContainText('Moves 12');
  await expect(score).toContainText('Score 120');
  await page.getByRole('button',{name:'View game'}).click();
  await menu.click();
  await expect(finish).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Statistics',exact:true}).click();
  const stats=page.getByRole('dialog',{name:'Solitaire statistics'});
  await expect(stats).toBeVisible();
  await expect(stats.getByRole('region',{name:'Draw 1 statistics'})).toContainText('Best score300');
  await expect(stats.getByRole('region',{name:'Draw 3 statistics'})).toContainText('Best score120');
  await expect(stats).toContainText('2 earlier wins');
  await expect(page.locator('html')).toHaveCSS('overflow','hidden');
  await stats.getByRole('button',{name:'Close statistics'}).click();
  await expect(stats).toBeHidden();
  await page.reload();
  await expect(page.getByRole('dialog',{name:'You win!'})).toBeVisible();
  await expect(score).toContainText('Wins 4');
});
