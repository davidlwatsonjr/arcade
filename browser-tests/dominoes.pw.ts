import {test,expect,type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {deal,makeSet,type DominoState,type Tile} from '../src/games/dominoes/engine';

const key='arcade:dominoes:v1';
const t=(a:number,b:number):Tile=>({a,b,id:Math.min(a,b)+'-'+Math.max(a,b)});
/** Your turn, with the ends 2 and 5. */
const table=(hand:Tile[],extra:Partial<DominoState>={}):DominoState=>({...deal(),chain:[t(2,4),t(4,5)],left:2,right:5,turn:0,
  hands:[hand,[t(6,6),t(3,6)],[t(0,0)],[t(1,1)]],scores:[24,62,0,37],history:'East played 4–5.',...extra});
/** One line through the first `n` tiles of a chain that uses the whole set. */
function line(n:number):Tile[]{
  const rest=makeSet(),stack=[3],path:number[]=[];
  while(stack.length){
    const end=stack[stack.length-1],at=rest.findIndex(x=>x.a===end||x.b===end);
    if(at<0)path.unshift(stack.pop()!);
    else{const [x]=rest.splice(at,1);stack.push(x.a===end?x.b:x.a);}
  }
  return path.slice(1,n+1).map((b,i)=>t(path[i],b));
}
const saved=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!) as DominoState,key);
const message=(page:Page)=>page.locator('.dom-game .arc-message');
const tile=(page:Page,name:string|RegExp)=>page.locator('.dom-hand').getByRole('button',{name});
const button=(page:Page,name:string|RegExp)=>page.getByRole('button',{name});
async function open(page:Page,state:DominoState){
  await page.addInitScript(([k,s])=>{if(!localStorage.getItem(k))localStorage.setItem(k,s);},[key,JSON.stringify(state)]);
  await page.goto('/games/dominoes/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}

test('dominoes: playable tiles are marked, and others say why not',async({page})=>{
  await open(page,table([t(0,1),t(1,2),t(3,3)]));
  await expect(page.getByRole('button',{name:'1–2, can be played',exact:true})).toBeVisible();
  await expect(tile(page,/cannot be played/)).toHaveCount(2);
  await expect(button(page,/^Pass$/)).toHaveCount(0);
  await tile(page,/^0–1/).click({force:true});
  await expect(message(page)).toHaveText('0–1 does not match 2 or 5.');
  await tile(page,/^1–2/).click();
  await expect(message(page)).toHaveText('You played 1–2.');
  await expect(page.getByRole('img',{name:'Chain of 3 tiles: 1–2, 2–4, 4–5'})).toBeVisible();
  await expect(page.locator('.dom-chain .last')).toHaveCount(1);
});

test('dominoes: a tile that fits both ends asks which one, by keyboard too',async({page})=>{
  await open(page,table([t(2,5),t(0,1),t(3,3)]));
  await tile(page,/^2–5/).focus();
  await page.keyboard.press('Enter');
  await expect(message(page)).toHaveText('2–5 fits both ends. Choose one.');
  await expect(button(page,/Place left: 2/)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button(page,/Place left/)).toHaveCount(0);
  await expect(tile(page,/^2–5/)).toBeFocused();
  expect((await saved(page)).chain).toHaveLength(2);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(button(page,/Place right: 5/)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('img',{name:'Chain of 3 tiles: 2–4, 4–5, 5–2'})).toBeVisible();
  await expect(tile(page,/^0–1/)).toBeFocused();
  await expect(page.locator('.dom-hand button[tabindex="0"]')).toHaveCount(1);
});

async function drag(page:Page,name:RegExp,target:string){
  const from=(await tile(page,name).boundingBox())!,to=(await page.locator(target).last().boundingBox())!;
  await page.mouse.move(from.x+20,from.y+30);
  await page.mouse.down();
  await page.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:6});
  await page.mouse.up();
}
test('dominoes: a tile can be dragged to the end of your choice, also while choosing',async({page})=>{
  const state=table([t(2,5),t(1,2),t(0,1)]);
  await open(page,state);
  await tile(page,/^2–5/).click();
  await drag(page,/^1–2/,'.dom-ends button');
  await expect(message(page)).toHaveText('1–2 does not match the right end, 5.');
  expect((await saved(page)).chain).toHaveLength(2);
  await drag(page,/^2–5/,'.dom-chain');
  await expect(button(page,/Place right: 5/)).toBeVisible();
  await drag(page,/^2–5/,'.dom-ends button');
  await expect(page.getByRole('img',{name:'Chain of 3 tiles: 2–4, 4–5, 5–2'})).toBeVisible();
});

test('dominoes: holding Enter does not choose an end',async({page})=>{
  await open(page,table([t(2,5),t(0,1)]));
  await tile(page,/^2–5/).focus();
  await page.keyboard.down('Enter');
  await expect(button(page,/Place left: 2/)).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await page.waitForTimeout(150);
  expect((await saved(page)).chain).toHaveLength(2);
});

test('dominoes: Pass appears only when nothing fits, and passes are counted for each seat',async({page})=>{
  await open(page,table([t(0,1),t(3,3)],{passed:[0,2,1,0]}));
  await expect(page.locator('.dom-players>div')).toContainText(['You','2 passes','1 pass','1 tile']);
  await expect(message(page)).toContainText('No tile of yours fits, so pass.');
  await button(page,/^Pass$/).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.dom-players>div').first()).toContainText('1 pass');
  await expect(button(page,/^Pass$/)).toHaveCount(0);
  await expect(tile(page,/^0–1/)).toBeFocused();
});

test('dominoes: a blocked tie is a draw with the pips shown, and the scores carry on',async({page})=>{
  await open(page,table([t(0,3)],{hands:[[t(0,3)],[t(6,6)],[t(1,1),t(0,1)],[t(3,6)]],passes:3}));
  await button(page,/^Pass$/).click();
  await expect(page.getByRole('dialog',{name:'Round drawn'})).toContainText('You and North tie on 3 pips, so nobody scores.');
  await button(page,'View game').click();
  await expect(page.locator('.dom-players>div')).toContainText(['3 pips1 pass','12 pips','3 pips','9 pips']);
  await button(page,'Next round').first().click();
  await expect(page.locator('.dom-game .arc-score')).toHaveText('Round 2 · You 24 · West 62 · North 0 · East 37 · First to 100');
});

test('dominoes: a round from the previous build resumes with the same hands, chain and scores',async({page})=>{
  const old=JSON.parse(readFileSync('browser-tests/fixtures/dominoes-save.json','utf8')) as DominoState;
  await open(page,old);
  await expect(page.locator('.dom-chain .dom-tile')).toHaveCount(old.chain.length);
  await expect(page.locator('.dom-hand button')).toHaveCount(old.hands[0].length);
  expect(await saved(page)).toEqual(old);
});

const old=JSON.parse(readFileSync('browser-tests/fixtures/dominoes-target-saves.json','utf8')) as Record<'below'|'playing'|'between',DominoState>;
const score=(page:Page)=>page.locator('.dom-game .arc-score');
/** Opens the menu and picks a winning score. */
async function setTarget(page:Page,points:number){
  const trigger=button(page,'Game menu');
  if(await trigger.getAttribute('aria-expanded')==='false')await trigger.click();
  const choice=page.locator('.game-setting-choice').filter({hasText:'Winning score:'});
  if(await choice.getAttribute('open')===null)await choice.locator('summary').click();
  await choice.getByRole('radio',{name:points+' points',exact:true}).click();
}
const last=(scores:number[],extra:Partial<DominoState>={})=>table([t(1,2)],{scores,...extra});

test('dominoes: below the winning score the next round keeps the scores, and at it the game is won',async({page})=>{
  await open(page,last([60,62,0,37]));
  await tile(page,/^1–2/).click();
  await expect(page.getByRole('dialog',{name:'You win the round!'})).toHaveAccessibleDescription('You win the round and score 23. First to 100: You 83 · West 62 · North 0 · East 37.');
  await button(page,'Next round').click();
  await expect(score(page)).toHaveText('Round 2 · You 83 · West 62 · North 0 · East 37 · First to 100');
  await page.evaluate(([k,s])=>localStorage.setItem(k,s),[key,JSON.stringify(last([83,62,0,37],{round:2}))]);
  await page.reload();
  await expect(page.locator('#account-trigger')).toBeEnabled();
  await tile(page,/^1–2/).press('Enter');
  const dialog=page.getByRole('dialog',{name:'You win the game!'});
  await expect(dialog).toHaveAccessibleDescription('You win the round and score 23. Final scores: You 106 · West 62 · North 0 · East 37.');
  await expect(dialog.getByRole('button',{name:'Next round'})).toHaveCount(0);
  await page.reload();
  await dialog.getByRole('button',{name:'View game'}).click();
  await expect(message(page)).toHaveText('You win the round and score 23. You win the game!');
  await page.locator('.round-next').press('Enter');
  await expect(score(page)).toHaveText('Round 1 · You 0 · West 0 · North 0 · East 0 · First to 100');
  await expect(tile(page,/./).first()).toBeFocused();
});

test('dominoes: a new winning score keeps the game, or asks when a score has reached it',async({page})=>{
  await open(page,table([t(0,1),t(1,2)],{round:4}));
  await setTarget(page,150);
  await expect(score(page)).toHaveText('Round 4 · You 24 · West 62 · North 0 · East 37 · First to 150');
  await setTarget(page,50);
  await answerConfirm(page,false,'Start a new game to 50 points?');
  await expect(page.getByRole('radio',{name:'150 points'})).toBeChecked();
  expect(await saved(page)).toMatchObject({target:150,round:4,scores:[24,62,0,37]});
  await setTarget(page,50);
  await answerConfirm(page,true);
  await expect(score(page)).toHaveText('Round 1 · You 0 · West 0 · North 0 · East 0 · First to 50');
  await page.reload();
  await expect(score(page)).toContainText('First to 50');
});

test('dominoes: New game asks while a game is in progress, and keeps the winning score',async({page})=>{
  await open(page,table([t(0,1),t(1,2)],{round:4,target:200}));
  const again=async()=>{await button(page,'Game menu').click();await page.locator('.solo-options').getByRole('button',{name:'New game',exact:true}).click();};
  await again();
  await answerConfirm(page,false);
  await expect(score(page)).toContainText('Round 4');
  await again();
  await answerConfirm(page,true);
  await expect(score(page)).toHaveText('Round 1 · You 0 · West 0 · North 0 · East 0 · First to 200');
});

test('dominoes: saves from before the winning score play on, and show their winner between rounds',async({page})=>{
  await open(page,old.playing);
  await expect(score(page)).toHaveText('Round 13 · You 72 · West 48 · North 101 · East 40 · First to 100');
  await expect(page.locator('.dom-hand button')).toHaveCount(old.playing.hands[0].length);
  expect(await saved(page)).toEqual(old.playing);
  const load=async(state:DominoState)=>{await page.evaluate(([k,s])=>localStorage.setItem(k,s),[key,JSON.stringify(state)]);await page.reload();};
  await load(old.below);
  await expect(score(page)).toHaveText('Round 8 · You 61 · West 20 · North 39 · East 40 · First to 100');
  await load(old.between);
  await expect(page.getByRole('dialog',{name:'North wins the game!'})).toContainText('Final scores: You 72 · West 60 · North 101 · East 40.');
  await expect(page.getByRole('dialog').getByRole('button',{name:'New game'})).toBeVisible();
});

for(const [width,height] of [[320,640],[360,640],[768,1024],[1366,768]])test(`dominoes: ${width}×${height} shows the chain, its ends and your tiles together`,async({page})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width,height});
  // CI and some phones use wider letters than this machine.
  const wide=(text='')=>page.addStyleTag({content:`*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}${text}`});
  const load=async(state:DominoState)=>{
    await page.evaluate(([k,s])=>localStorage.setItem(k,s),[key,JSON.stringify(state)]);
    await page.reload();
    await expect(page.locator('#account-trigger')).toBeEnabled();
  };
  const bottom=(selector:string)=>page.locator(selector).filter({visible:true}).last().evaluate(el=>el.getBoundingClientRect().bottom+scrollY);
  const sound=async()=>{
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.dom-game').analyze()).violations).toEqual([]);
  };
  const seven=[t(0,1),t(1,2),t(3,3),t(6,6),t(0,6),t(1,3),t(3,6)];
  await open(page,table(seven,{hands:[seven,[t(0,0)],[t(1,1)],[t(4,4)]]}));
  await wide();
  if(width>=360)expect(await bottom('.dom-hand')).toBeLessThanOrEqual(height);
  const top=await page.locator('.dom-hand').evaluate(el=>el.getBoundingClientRect().top);
  for(const one of await page.locator('.dom-hand button').all()){
    const box=(await one.boundingBox())!;
    expect(Math.min(box.width,box.height)).toBeGreaterThanOrEqual(43.9);
  }
  await sound();
  // The longest possible chain takes no more room, and needs no scrolling of its own.
  const chain=line(28);
  await load({...table([]),chain,left:chain[0].a,right:chain[27].b,hands:[[],[],[],[]],finished:0,history:'You win the round and score 0.'});
  await wide();
  await button(page,'View game').click();
  await expect(page.locator('.dom-chain .dom-tile')).toHaveCount(28);
  expect(await page.locator('.dom-chain').evaluate(el=>[el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight])).toEqual([0,0]);
  expect(await page.locator('.dom-hand').evaluate(el=>el.getBoundingClientRect().top+scrollY)).toBeLessThanOrEqual(top+2);
  expect(await bottom('.dom-ends')).toBeLessThanOrEqual(height);
  expect(await bottom('.dom-game .round-next')).toBeLessThanOrEqual(height);
  await sound();
  // At 200% text the ends still show.
  await page.evaluate(()=>{
    const all=[...document.querySelectorAll<HTMLElement>('main *')].map(el=>[el,parseFloat(getComputedStyle(el).fontSize)*2] as const);
    for(const [el,size] of all)el.style.fontSize=size+'px';
  });
  await expect(page.locator('.dom-end')).toHaveText([/Left end: 3/,/Right end: \d/]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0);
});
