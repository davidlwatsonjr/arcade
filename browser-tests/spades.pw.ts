import {answerConfirm} from './fixtures/confirm';
import {expect,test} from '@playwright/test';
import {legalCards,placeBid,playCard,resolveTrick,startHand} from '../src/games/spades/engine';

test('Spades bidding starts blank on a new hand and a fresh match',async({page})=>{
  let game=startHand();
  for(const amount of [3,3,3,3])game=placeBid(game,game.currentPlayer,amount);
  while(game.stage==='playing'||game.stage==='trick-end'){
    if(game.stage==='trick-end'){
      game=resolveTrick(game);
    }else{
      const seat=game.currentPlayer;
      const [card]=legalCards(game.hands[seat],game.trick,game.spadesBroken);
      game=playCard(game,seat,card);
    }
  }
  await page.addInitScript(saved=>localStorage.setItem('arcade.spades.match.v1',JSON.stringify(saved)),game);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/games/spades/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
  await page.getByRole('button',{name:/Deal next hand/}).click();
  const confirm=page.getByRole('button',{name:'Confirm bid',exact:true});
  await expect(confirm).toBeDisabled();
  await expect(page.getByRole('button',{name:'3',exact:true})).toHaveAttribute('aria-pressed','false');
  await page.getByRole('button',{name:'Nil',exact:true}).click();
  const confirmNil=page.getByRole('button',{name:/Confirm Nil bid/});
  const scoreboard=page.getByRole('group',{name:'Match scoreboard'});
  const newMatch=page.getByRole('button',{name:'New match'});
  await expect(confirmNil).toBeEnabled();
  await expect(scoreboard).toBeVisible();
  const ordered=await confirmNil.evaluate(el=>{
    const score=document.querySelector('[aria-label="Match scoreboard"]')!;
    return score.getBoundingClientRect().top>el.getBoundingClientRect().bottom;
  });
  await page.getByRole('button',{name:'Game menu'}).click();
  const newMatchBounds=(await newMatch.boundingBox())!;
  expect(ordered).toBe(true);
  await expect(page.locator('#game-options')).toContainText('New match');
  expect(newMatchBounds.x+newMatchBounds.width).toBeLessThan(390);
  await newMatch.click();
  await answerConfirm(page,true);
  await expect(confirm).toBeDisabled();
  await expect(page.getByRole('button',{name:'Nil',exact:true})).toHaveAttribute('aria-pressed','false');
  await expect(page.getByRole('group',{name:'Four-player spades table'})).toBeFocused();
});

test('Spades fits the full hand at 768px and keeps it swipeable on mobile',async({page})=>{
  let game=startHand();
  for(const amount of [3,3,3,3])game=placeBid(game,game.currentPlayer,amount);
  await page.addInitScript(saved=>{
    localStorage.setItem('arcade.spades.match.v1',JSON.stringify(saved));
    localStorage.setItem('arcade:spades:early-leads','true');
  },game);
  await page.setViewportSize({width:768,height:900});
  await page.goto('/games/spades/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
  const hand=page.getByRole('group',{name:'Your cards'});
  await expect(hand.getByRole('button')).toHaveCount(13);
  await expect.poll(()=>hand.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
  await page.setViewportSize({width:390,height:844});
  await expect(hand).toHaveCSS('overflow-x','auto');
  await hand.scrollIntoViewIfNeeded();
  const firstCards=hand.getByRole('button');
  await expect(firstCards.nth(4)).toBeEnabled();
  const card=(await firstCards.nth(4).boundingBox())!;
  const x=card.x+card.width/2, y=card.y+card.height/2;
  const touch=await page.context().newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true});
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(const distance of [30,60,90,120]){
    await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-distance,y}]});
  }
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect.poll(()=>hand.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
  await expect(firstCards).toHaveCount(13);
});

test('Spades early leads are optional, apply to the current hand, and persist',async({page})=>{
  let game=startHand();
  for(const amount of [3,3,3,3])game=placeBid(game,game.currentPlayer,amount);
  game.hands[0]=[{suit:'S',rank:2},{suit:'H',rank:7}];
  await page.addInitScript(saved=>localStorage.setItem('arcade.spades.match.v1',JSON.stringify(saved)),game);
  await page.goto('/games/spades/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
  const spade=page.getByRole('group',{name:'Your cards'}).getByRole('button',{name:'2 of spades'});
  const setting=page.getByRole('checkbox',{name:'Allow leading unbroken spades'});
  const openSettings=async()=>{
    await page.getByRole('button',{name:'Game menu'}).click();
  };
  await expect(spade).toBeDisabled();
  await openSettings();
  await expect(setting).not.toBeChecked();
  await setting.check();
  await page.keyboard.press('Escape');
  await expect(spade).toBeEnabled();
  await page.reload();
  await expect(spade).toBeEnabled();
  await spade.click();
  await expect(spade).toHaveCount(0);
});

test('Spades keeps the hand above bids and feedback below actions',async({page})=>{
  const game=startHand();
  await page.addInitScript(saved=>localStorage.setItem('arcade.spades.match.v1',JSON.stringify(saved)),game);
  await page.goto('/games/spades/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
  for(const width of [360,1280]){
    await page.setViewportSize({width,height:800});
    const selectors=['.sp-table','.sp-hand','.sp-bidding','.sp-message','.sp-match-footer'];
    for(const selector of selectors)await expect(page.locator(selector)).toBeVisible();
    // Automatic bid-phase scrolling can move the viewport between separate
    // locator calls. Measure all sections in the same rendering frame.
    const boxes=await page.evaluate(items=>items.map(selector=>{
      const {top,bottom}=document.querySelector(selector)!.getBoundingClientRect();
      return {top,bottom};
    }),selectors);
    for(let i=1;i<boxes.length;i++)
      expect(boxes[i].top,`${width}px: ${selectors[i]} follows ${selectors[i-1]}`).toBeGreaterThanOrEqual(boxes[i-1].bottom);
  }
  await page.getByRole('button',{name:'Nil',exact:true}).click();
  await page.getByRole('button',{name:'Confirm Nil bid →'}).click();
  await expect(page.locator('.sp-bidding')).toHaveCount(0);
  await expect(page.locator('.sp-hand')).toBeVisible();
  await expect(page.locator('.sp-message')).toBeVisible();
});

test('Spades keeps remaining cards visible during trick resolution',async({page})=>{
  let game=startHand();
  for(const amount of [3,3,3,3])game=placeBid(game,game.currentPlayer,amount);
  while(game.stage==='playing'){
    const seat=game.currentPlayer;
    game=playCard(game,seat,legalCards(game.hands[seat],game.trick,game.spadesBroken)[0]);
  }
  expect(game.stage).toBe('trick-end');
  await page.clock.install();
  await page.addInitScript(saved=>localStorage.setItem('arcade.spades.match.v1',JSON.stringify(saved)),game);
  await page.goto('/games/spades/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
  const hand=page.getByRole('group',{name:'Your cards'});
  await expect(hand.getByRole('button')).toHaveCount(12);
  await expect(hand).toBeVisible();
  await expect(hand.getByRole('button').first()).toBeDisabled();
});

for(const viewport of [{width:360,height:640},{width:768,height:1024},{width:1280,height:800}]){
  test('Spades follows bidding and returns to play at '+viewport.width+'px',async({page})=>{
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.setViewportSize(viewport);
    await page.goto('/games/spades/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
    const hand=page.locator('.sp-hand');
    await expect.poll(()=>hand.evaluate(el=>Math.round(el.getBoundingClientRect().top-document.querySelector('.shell>header')!.getBoundingClientRect().bottom))).toBe(8);
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(0);
    // Picking/changing a bid should not snap the viewport back to the hand.
    const nil=page.getByRole('button',{name:'Nil',exact:true});
    await nil.click();
    await page.evaluate(()=>window.scrollBy({top:-24,behavior:'instant'}));
    const y=await page.evaluate(()=>scrollY);
    await nil.click();
    expect(await page.evaluate(()=>scrollY)).toBe(y);
    await page.getByRole('button',{name:'Confirm Nil bid →'}).click();
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
    await expect(page.locator('.sp-bidding')).toHaveCount(0);
    await expect(page.locator('.sp-hand button.selectable').first()).toBeEnabled();
    expect(await page.evaluate(()=>scrollY)).toBe(0);
  });
}

test('Spades defers automatic bidding scroll until settings close',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:390,height:844});
  await page.clock.install();
  let game=startHand([0,0],[0,0],0,2);
  game=placeBid(game,game.currentPlayer,3);
  game=placeBid(game,game.currentPlayer,3);
  await page.addInitScript(saved=>localStorage.setItem('arcade.spades.match.v1',JSON.stringify(saved)),game);
  await page.goto('/games/spades/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
  await page.getByRole('button',{name:'Settings',exact:false}).click();
  await page.clock.fastForward(3000);
  await expect(page.locator('.sp-bidding')).toBeVisible();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect.poll(()=>page.locator('.sp-hand').evaluate(el=>Math.round(el.getBoundingClientRect().top-document.querySelector('.shell>header')!.getBoundingClientRect().bottom))).toBe(8);
});

test('Spades smooth phase scrolling also works on a landscape tablet',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:1024,height:768});
  await page.goto('/games/spades/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
  await expect.poll(()=>page.locator('.sp-hand').evaluate(el=>Math.round(el.getBoundingClientRect().top-document.querySelector('.shell>header')!.getBoundingClientRect().bottom))).toBe(8);
  await page.getByRole('button',{name:'2',exact:true}).click();
  await page.getByRole('button',{name:'Confirm 2 bid →'}).click();
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
  await expect(page.locator('.sp-hand button.selectable').first()).toBeEnabled();
  expect(await page.evaluate(()=>scrollY)).toBe(0);
});

test('all played Spades cards remain separate on short viewports',async({page})=>{
  let game=startHand();
  for(let i=0;i<4;i++)game=placeBid(game,game.currentPlayer,3);
  while(game.stage==='playing'){
    const seat=game.currentPlayer;
    game=playCard(game,seat,legalCards(game.hands[seat],game.trick,game.spadesBroken)[0]);
  }
  await page.clock.install();
  await page.addInitScript(saved=>localStorage.setItem('arcade.spades.match.v1',JSON.stringify(saved)),game);
  await page.goto('/games/spades/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
  for(const viewport of [{width:360,height:640},{width:1024,height:768}]){
    await page.setViewportSize(viewport);
    const cards=page.locator('.sp-played .sp-card');
    await expect(cards).toHaveCount(4);
    const boxes=await cards.evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom}}));
    for(let i=0;i<4;i++)for(let j=i+1;j<4;j++){
      const a=boxes[i],b=boxes[j];
      expect(Math.min(a.right,b.right)-Math.max(a.x,b.x)<=1||Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)<=1).toBe(true);
    }
  }
});
