import {test,expect,type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import {fresh,randomize,ready,sizes,type State} from '../src/games/battleship/engine';

const key='arcade:battleship:v1';
const old=JSON.parse(readFileSync('browser-tests/fixtures/battleship-save.json','utf8')) as State;
const saved=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key) as Promise<State>;
const button=(page:Page,name:string|RegExp)=>page.getByRole('button',{name});
const grid=(page:Page,name:RegExp)=>page.getByRole('group',{name});
const square=(page:Page,name:RegExp,row:number,column:number)=>grid(page,name).getByRole('button').nth(row*10+column-11);
const status=(page:Page)=>page.locator('.battleship-game .arc-message');
const mine=/^Your fleet\./,enemy=/^Enemy waters\./;
async function open(page:Page,state?:State){
  await page.addInitScript(([k,s])=>{if(s&&!localStorage.getItem(k))localStorage.setItem(k,s);},[key,state?JSON.stringify(state):'']);
  await page.goto('/games/battleship/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}
/** Ships of both sides in known rows: carrier on row 1 to destroyer on row 5, from the left edge. */
function known(sunkSquares=0):State{
  const ships=Array<number>(100).fill(-1);
  sizes.forEach((size,id)=>{for(let i=0;i<size;i++)ships[id*10+i]=id;});
  const shots=ships.map((id,i)=>id>=0&&ships.slice(0,i).filter(other=>other>=0).length<sunkSquares);
  return {...ready(randomize(fresh())),fleets:[{ships,shots:Array(100).fill(false)},{ships:[...ships],shots}],shots:sunkSquares*2};
}

test('battleship: Randomize then Ready starts a game in two actions',async({page})=>{
  await open(page);
  await expect(button(page,'Ready')).toBeDisabled();
  await button(page,'Randomize').click();
  await button(page,'Ready').click();
  await expect(grid(page,enemy)).toBeVisible();
  // Ready is gone, so the focus it had moves to the board.
  await expect(square(page,enemy,1,1)).toBeFocused();
});

test('battleship: ships are placed, moved, rotated, removed and kept through a refresh',async({page})=>{
  await open(page);
  await expect(status(page)).toHaveText(/Place the carrier across\.$/);
  await square(page,mine,1,1).click();
  await expect(square(page,mine,1,5)).toHaveAccessibleName('Row 1 column 5, your carrier');
  await expect(status(page)).toHaveText(/Place the battleship across\.$/);
  await square(page,mine,2,8).click();
  await expect(status(page)).toHaveText(/No room for the battleship there\.$/);
  await button(page,'Rotate').click();
  await expect(status(page)).toHaveText(/Place the battleship down\.$/);
  await square(page,mine,2,8).click();
  await expect(square(page,mine,5,8)).toHaveAccessibleName('Row 5 column 8, your battleship');
  await page.reload();
  await expect(page.locator('#account-trigger')).toBeEnabled();
  await expect(square(page,mine,5,8)).toHaveAccessibleName('Row 5 column 8, your battleship');
  await expect(status(page)).toHaveText(/Place the cruiser across\.$/);
  // A tap on a ship selects it; a tap on water then moves it.
  await square(page,mine,1,3).click();
  await expect(status(page)).toHaveText(/Move or rotate the carrier\.$/);
  await square(page,mine,9,2).click();
  await expect(square(page,mine,9,6)).toHaveAccessibleName('Row 9 column 6, your carrier, selected');
  await button(page,'Rotate').click();
  await expect(square(page,mine,6,2)).toHaveAccessibleName('Row 6 column 2, your carrier, selected');
  // Turning a ship at the edge slides it back onto the board, and says where it went.
  await expect(status(page)).toHaveText('The carrier is down from row 6, column 2. Move or rotate the carrier.');
  await button(page,'Remove').click();
  await expect(button(page,'Remove')).toBeFocused();
  await expect(button(page,/^carrier, 5 squares, not placed$/)).toBeVisible();
  await button(page,'Clear').click();
  expect((await saved(page)).placing!.every(ship=>ship===-1)).toBe(true);
});

test('battleship: New game during placement starts the layout over',async({page})=>{
  await open(page);
  await square(page,mine,1,1).click();
  await square(page,mine,1,9).click();
  await expect(status(page)).toHaveText(/No room for the battleship there\.$/);
  await button(page,/game menu/i).click();
  await page.locator('.end-match').click();
  await expect(status(page)).toHaveText('Place the carrier across.');
  await expect(button(page,/^carrier, 5 squares, not placed$/)).toHaveAttribute('aria-pressed','true');
});

test('battleship: a whole fleet can be placed from the keyboard',async({page})=>{
  await open(page);
  await square(page,mine,1,1).focus();
  for(let ship=0;ship<5;ship++){
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
  }
  await expect(status(page)).toHaveText(/All ships placed\. Press Ready\.$/);
  await button(page,'Ready').focus();
  await page.keyboard.press('Enter');
  await expect(square(page,enemy,1,1)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(square(page,enemy,1,2)).toBeFocused();
  await expect(square(page,enemy,1,2)).toHaveAccessibleName(/^Row 1 column 2, (hit|miss), last shot$/);
  await expect(page.locator('.battleship-game .ex-fleet-grid button[tabindex="0"]')).toHaveCount(2);
});

test('battleship: miss, hit, sunk and last shot each have their own mark and name',async({page})=>{
  await page.setViewportSize({width:1366,height:768});
  await open(page,known());
  const shoot=async(row:number,column:number)=>{
    await expect(square(page,enemy,row,column)).not.toHaveAttribute('aria-disabled','true');
    await square(page,enemy,row,column).click();
  };
  await shoot(10,10);
  await expect(square(page,enemy,10,10)).toHaveAccessibleName('Row 10 column 10, miss, last shot');
  await shoot(5,1);
  await expect(square(page,enemy,10,10)).toHaveAccessibleName('Row 10 column 10, miss');
  await expect(square(page,enemy,5,1)).toHaveAccessibleName('Row 5 column 1, hit, last shot');
  await expect(square(page,enemy,5,1)).toHaveText('✕');
  await shoot(5,2);
  await expect(status(page)).toHaveText('You sank the destroyer!');
  await expect(square(page,enemy,5,1)).toHaveAccessibleName('Row 5 column 1, destroyer sunk');
  await expect(square(page,enemy,5,1)).toHaveText('◆');
  await expect(page.getByRole('heading',{name:'Enemy waters · 4 ships left'})).toBeVisible();
  await expect(square(page,enemy,10,10)).toHaveText('•');
});

test('battleship: a game from the previous build resumes, and unhit enemy ships stay hidden',async({page})=>{
  await page.setViewportSize({width:1366,height:768});
  await open(page,old);
  await expect(grid(page,enemy)).toBeVisible();
  const cells=await grid(page,enemy).getByRole('button').evaluateAll(all=>all.map(cell=>[cell.getAttribute('aria-label'),cell.className,cell.textContent,cell.getAttribute('style')]));
  const [water]=old.fleets[1].ships.flatMap((ship,i)=>ship<0&&!old.fleets[1].shots[i]?[i]:[]);
  old.fleets[1].ships.forEach((ship,i)=>{
    if(old.fleets[1].shots[i])return;
    // An unhit ship looks exactly like open water.
    expect(cells[i][0]).toMatch(/^Row \d+ column \d+, unfired$/);
    expect(cells[i].slice(1)).toEqual(cells[water].slice(1));
  });
  const {fleets}=await saved(page);
  expect(fleets).toEqual(old.fleets);
});

test('battleship: the last hit wins once, and New game returns to placement',async({page})=>{
  await open(page,known(16));
  await square(page,enemy,5,2).click();
  await expect(page.locator('dialog.round-finish[open]')).toContainText('You win!');
  await page.reload();
  await expect(page.locator('#account-trigger')).toBeEnabled();
  expect((await saved(page)).record).toEqual([1,0]);
  await page.locator('.finish-review').click();
  await page.locator('.battleship-game .round-next').click();
  await expect(page.getByRole('heading',{name:'Place your fleet'})).toBeVisible();
  await expect(square(page,mine,1,1)).toBeFocused();
  expect((await saved(page)).record).toEqual([1,0]);
});

for(const [width,height] of [[320,640],[360,640],[1366,768]])test(`battleship: ${width}×${height} fits placement, play and the result, with no accessibility faults`,async({page})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width,height});
  await open(page);
  // CI and some phones use wider letters than this machine.
  const wide=()=>page.addStyleTag({content:'*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const fits=async(...parts:string[])=>{
    for(const part of parts){
      const box=(await page.locator(part).filter({visible:true}).last().boundingBox())!;
      expect(box.y+box.height,part).toBeLessThanOrEqual(height);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0);
    // No smaller than before this screen existed.
    const cell=(await page.locator('.ex-fleet-grid button').filter({visible:true}).first().boundingBox())!;
    expect(cell.width).toBeGreaterThanOrEqual(({320:27.4,360:31.4} as Record<number,number>)[width]??35);
    expect((await new AxeBuilder({page}).include('.battleship-game').analyze()).violations).toEqual([]);
  };
  await wide();
  await button(page,'Randomize').click();
  await fits('.ex-fleet-grid','.fleet-tools button','.fleet-ready','.arc-message');
  await button(page,'Ready').click();
  await fits('.ex-fleet-grid','.arc-message');
  await page.evaluate(([k,s])=>localStorage.setItem(k,s),[key,JSON.stringify({...known(17),winner:0,record:[1,0],message:'You sank the entire enemy fleet!'})]);
  await page.reload();
  await page.locator('.finish-review').click();
  await wide();
  await page.evaluate(()=>scrollTo(0,0));
  await fits('.ex-fleet-grid','.arc-message','.round-next');
});
