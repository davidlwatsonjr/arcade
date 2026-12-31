import {readFileSync} from 'node:fs';
import { expect,test,type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { State,Card } from '../src/games/go-fish/engine';

const key='arcade:go-fish:v1';
function fixture():State{
  const hands:Card[][]=[
    [{rank:1,suit:0},{rank:1,suit:1},{rank:7,suit:0}],
    [{rank:1,suit:2},{rank:7,suit:1},{rank:5,suit:0}]
  ];
  const deck=Array.from({length:52},(_,i)=>({rank:i%13+1,suit:Math.floor(i/13)}))
    .filter(c=>!hands.flat().some(h=>h.rank===c.rank&&h.suit===c.suit));
  return {hands,deck,books:[[],[]],turn:0,phase:'playing',message:'Ask the computer for a rank you hold.',round:1};
}

test('Go Fish has one ask target per held rank and supports click, keyboard and drag',async({page})=>{
  await page.addInitScript(({key,state})=>localStorage.setItem(key,JSON.stringify(state)),{key,state:fixture()});
  await page.setViewportSize({width:390,height:844});
  await page.goto('/games/go-fish/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
  const hand=page.getByRole('group',{name:'Your ranks'});
  const ace=hand.getByRole('button',{name:'Ask for A, 2 in hand'});
  await expect(hand.getByRole('button')).toHaveCount(2);
  await expect(page.getByRole('heading',{name:'Ask the computer for…'})).toHaveCount(0);
  await expect(page.locator('.fish-table').getByRole('button')).toHaveCount(2);
  await ace.focus();
  await page.keyboard.press('Enter');
  await expect(hand.getByRole('button',{name:'Ask for A, 3 in hand'})).toBeVisible();
  await expect(page.locator('.arc-message')).toHaveText('You asked for aces. The computer gave you 1. Ask again.');
  const seven=hand.getByRole('button',{name:'Ask for 7, 1 in hand'});
  const from=(await seven.boundingBox())!,to=(await page.locator('[data-card-drop="ask"]').boundingBox())!;
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);
  await page.mouse.down();
  await page.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:10});
  await page.mouse.up();
  await expect(hand.getByRole('button',{name:'Ask for 7, 2 in hand'})).toBeVisible();
  const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
  await expect.poll(async()=> (await stored()).round).toBe(3);
  await hand.getByRole('button',{name:'Ask for A, 3 in hand'}).click();
  await expect(page.locator('.arc-message')).toContainText('You asked for aces. Go fish! You drew');
});

/** Left in midgame by the release before this polish. */
const saved:State=JSON.parse(readFileSync(new URL('./fixtures/go-fish-save.json',import.meta.url),'utf8'));
const cards=(...ranks:number[]):Card[]=>ranks.map((rank,i)=>({rank,suit:ranks.slice(0,i).filter(other=>other===rank).length}));
const message=(page:Page)=>page.locator('.arc-message');
const rank=(page:Page,name:string)=>page.getByRole('group',{name:'Your ranks'}).getByRole('button',{name:new RegExp(`^Ask for ${name},`)});

async function load(page:Page,save:State){
  await page.addInitScript(({key,state})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state))},{key,state:save});
  await page.goto('/games/go-fish/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}

test('go fish: an older save opens unchanged and plays on',async({page})=>{
  await load(page,saved);
  await expect(message(page)).toHaveText('You received 1 K. Go again.');
  await expect(page.getByRole('list',{name:'Your books'}).getByRole('listitem')).toHaveText(['2']);
  await expect(page.getByRole('list',{name:'Computer’s books'}).getByRole('listitem')).toHaveText(['J']);
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key)).toEqual(saved);
  await rank(page,'10').click();
  await expect(message(page)).toHaveText('You asked for 10s. The computer gave you 3. That is a book of 10s for you. Ask again.');
});

test('go fish: the page never shows a card of the computer that the rules keep hidden',async({page})=>{
  // The computer draws a king here, which stays hidden, then asks for a rank you cannot give.
  await load(page,{...fixture(),hands:[cards(1,1,5),cards(12)],deck:cards(4,9,13,3),turn:0});
  await rank(page,'A').click();
  await expect(message(page)).toHaveText('You asked for aces. Go fish! You drew a 3. The computer’s turn.');
  await expect(rank(page,'3')).toHaveAccessibleName('Ask for 3, 1 in hand, just received');
  await expect(message(page)).toHaveText('The computer asked for queens. Go fish! It drew a card. Your turn.',{timeout:15000});
  await expect(page.locator('.fish-table')).toContainText('Computer 2 cards');
  await expect(page.locator('.fish-game')).not.toContainText(/king|K/);
});

test('go fish: arrow keys and Enter play, and the focus survives a book and the computer’s turn',async({page})=>{
  await load(page,{...fixture(),hands:[cards(5,7,7,9),cards(7,7,9)],deck:cards(2,3,12,13,4)});
  await rank(page,'5').focus();
  await page.keyboard.press('ArrowRight');
  await expect(rank(page,'7')).toBeFocused();
  await expect(page.locator('.fish-cards [tabindex="0"]')).toHaveCount(1);
  await page.keyboard.press('Enter');
  // The book of 7s leaves the hand.
  await expect(message(page)).toContainText('That is a book of 7s for you.');
  await expect(rank(page,'9')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(message(page)).toHaveText(/^You asked for 5s\. Go fish!/);
  await expect(rank(page,'5')).toBeFocused();
  await expect(rank(page,'5')).toBeDisabled();
  // The computer takes your 9, then draws.
  await expect(message(page)).toHaveText(/Your turn\.$/,{timeout:15000});
  await expect(rank(page,'9')).toHaveCount(0);
  await expect(page.getByRole('region',{name:'Earlier this turn'}).getByRole('listitem')).toHaveText(['The computer asked for 9s. You gave it 1. It asks again.']);
  await expect(page.locator('.fish-cards :focus')).toHaveCount(1);
});

test('go fish: a refill and an empty stock are explained, and the last book ends the game once',async({page})=>{
  await load(page,{...fixture(),hands:[cards(1,1,6),cards(1,1,6,6,6)],deck:[],books:[[2,3,4,5,7,8,9],[10,11,12,13]],round:60});
  await expect(page.locator('.fish-table')).toContainText('Stock empty');
  await rank(page,'A').click();
  await rank(page,'6').click();
  await expect(page.getByRole('dialog',{name:'You win!'})).toHaveAccessibleDescription('You asked for 6s. The computer gave you 3. That is a book of 6s for you. You win, 9 books to 4.');
  await page.getByRole('button',{name:'View game'}).click();
  await expect(message(page)).toHaveText('You asked for 6s. The computer gave you 3. That is a book of 6s for you. You win, 9 books to 4.');
  await page.locator('.round-next').press('Enter');
  await expect(page.locator('.fish-cards :focus')).toHaveCount(1);
  await expect(message(page)).toContainText('Ask the computer for a rank you hold.');
});

for(const [width,height] of [[320,640],[360,640],[390,844],[768,1024],[1024,768],[1366,768]])test(`go fish: ${width}×${height} keeps the table, a large hand, the message and the result in view`,async({page})=>{
  await page.setViewportSize({width,height});
  // Eleven ranks, and the longest message.
  const text='You asked for queens. The computer gave you 2. That is a book of queens for you. You had no cards left, so you drew a queen. Ask again.';
  const state={...fixture(),hands:[cards(1,2,3,4,5,6,7,8,9,10,10,10),cards(10,1,2)],deck:[],books:[[11,12],[13]],round:30,message:text,added:9};
  await load(page,state);
  // CI and some phones use wider letters than this machine.
  await page.addStyleTag({content:'*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const bottom=(selector:string)=>page.locator(selector).filter({visible:true}).last().evaluate(el=>el.getBoundingClientRect().bottom+scrollY);
  const sound=async()=>{
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.fish-game').analyze()).violations).toEqual([]);
  };
  const all=async()=>{
    await sound();
    const enlarge=await page.addStyleTag({content:'html{font-size:200%!important}'});
    await sound();
    await enlarge.evaluate(el=>(el as Element).remove());
  };
  expect(await bottom('.fish-cards')).toBeLessThanOrEqual(height);
  // At 320 px, a hand this large leaves only the end of a long message below the fold.
  if(width>320)expect(await bottom('.arc-message')).toBeLessThanOrEqual(height);
  expect(await page.locator('.fish-rank').evaluateAll(all=>Math.min(...all.map(el=>Math.min(el.getBoundingClientRect().width,el.getBoundingClientRect().height))))).toBeGreaterThanOrEqual(52);
  await all();
});
