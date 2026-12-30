import {expect,test,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm,confirmation} from './fixtures/confirm';

async function started(page:Page){
  await page.goto('/games/solitaire/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
  await page.getByRole('button',{name:'Draw from stock'}).click();
  await expect(page.locator('.arc-score')).toContainText('Moves 1');
}
async function ask(page:Page){
  await page.getByRole('button',{name:'Game menu'}).click();
  await page.locator('.solo-options').getByRole('button',{name:'New deal',exact:true}).click();
  await expect(confirmation(page)).toBeVisible();
}

for(const [width,height] of [[320,568],[667,320],[1280,800]]){
  test(`every dismissal keeps the game and restores focus at ${width}x${height}`,async({page})=>{
    await page.setViewportSize({width,height});
    await started(page);
    const url=page.url();
    const dialog=confirmation(page);
    const cancel=dialog.getByRole('button',{name:'Cancel',exact:true});
    const routes:Record<string,()=>Promise<unknown>>={
      cancel:()=>cancel.click(),
      close:()=>dialog.getByRole('button',{name:'Close confirmation'}).click(),
      escape:()=>page.keyboard.press('Escape'),
      enter:()=>page.keyboard.press('Enter'),
      backdrop:()=>page.mouse.click(4,4),
      back:()=>page.evaluate(()=>history.back()),
    };
    for(const [name,dismiss] of Object.entries(routes)){
      await ask(page);
      await expect(cancel,name).toBeFocused();
      await dismiss();
      await expect(dialog,name).toHaveCount(0);
      await expect(page.locator('.arc-score'),name).toContainText('Moves 1');
      await expect(page.getByRole('button',{name:'Game menu'}),name).toBeFocused();
      expect(page.url()).toBe(url);
      // Let the retired history guard finish before the next question.
      await expect.poll(()=>page.evaluate(()=>Object.keys(history.state??{}).includes('__dwatsonModalHistory')),name).toBe(false);
    }
    await ask(page);
    const box=(await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x+box.width).toBeLessThanOrEqual(width);
    expect(box.y+box.height).toBeLessThanOrEqual(height);
    for(const button of await dialog.getByRole('button').all())
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // A drag that starts inside and ends on the backdrop is not a dismissal.
    await page.mouse.move(box.x+box.width/2,box.y+12);
    await page.mouse.down();await page.mouse.move(3,3);await page.mouse.up();
    await expect(dialog).toBeVisible();
    const audit=await new AxeBuilder({page}).include('.confirm-dialog').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
    expect(audit.violations.map(v=>v.id)).toEqual([]);
    await answerConfirm(page,true,'New deal?');
    await expect(page.locator('.arc-score')).toContainText('Moves 0');
  });
}

test('keyboard focus stays in the confirmation and one answer changes the game once',async({page})=>{
  await started(page);
  await ask(page);
  const dialog=confirmation(page);
  for(let i=0;i<5;i++){
    await page.keyboard.press('Tab');
    expect(await page.evaluate(()=>document.activeElement===document.body||!!document.activeElement?.closest('.confirm-dialog'))).toBe(true);
  }
  await dialog.locator('.confirm-accept').evaluate((button:HTMLButtonElement)=>{button.click();button.click();});
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.arc-score')).toContainText('Moves 0');
  await page.getByRole('button',{name:'Draw from stock'}).click();
  await expect(page.locator('.arc-score')).toContainText('Moves 1');
});

for(const change of ['none','joined'] as const)
  test('cancelling an invitation '+(change==='joined'?'never resigns a match the guest just joined':'uses the current revision once'),async({page})=>{
    const id='12345678-1234-4000-8000-123456789012';
    let match={id,game:'tic-tac-toe',names:['Host'],width:3,seat:1,turn:1,revision:0,updated:Date.now(),outcome:null as number|null,board:Array(9).fill(0)};
    const actions:{type:string;revision:number}[]=[];
    let reads=0;
    await page.addInitScript(()=>localStorage.setItem('arcade:match-guest','a'.repeat(64)));
    await page.route('**/v1/pilot/matches**',async route=>{
      if(route.request().method()==='POST'&&route.request().postDataJSON()?.type==='resign'){
        actions.push(route.request().postDataJSON());
        match={...match,outcome:2,revision:match.revision+1};
      }else reads++;
      await route.fulfill({json:new URL(route.request().url()).pathname.endsWith(id)?match:[match]});
    });
    await page.goto('/games/tic-tac-toe/#match='+id);
    const menu=page.getByRole('button',{name:'Game menu'});
    await expect(page.locator('.match-board')).toBeVisible();
    await menu.click();
    await page.locator('#game-options').getByRole('button',{name:'Cancel invitation',exact:true}).click();
    await expect(confirmation(page)).toContainText('Cancel this invitation?');
    match=change==='joined'?{...match,names:['Host','Guest'],revision:3}:{...match,revision:3};
    const before=reads;
    await expect.poll(()=>reads,{timeout:20000}).toBeGreaterThan(before+1);
    await answerConfirm(page,true);
    if(change==='none')await expect.poll(()=>actions.length).toBe(1);
    else await page.waitForTimeout(300);
    expect(actions.map(({type,revision})=>({type,revision}))).toEqual(change==='none'?[{type:'resign',revision:3}]:[]);
  });
