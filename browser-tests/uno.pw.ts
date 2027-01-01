import {test,expect,type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import {answerConfirm} from './fixtures/confirm';
import {deck,pointsGame,start,type State} from '../src/games/uno/engine';

const key='arcade:uno:v2';
const cards=deck();
const find=(name:string)=>{const [color,kind]=name.includes(' ')?name.split(' '):[null,name];return cards.find(c=>c.color===color&&c.kind===kind)!;};
/** A whole deck with these cards in your hand and one on the pile. Computers hold 4, 1 and 9 cards. */
function table(names:string[],top='blue 7',extra:Partial<State>={}):State{
  const hand=names.map(find),pile=find(top),used=new Set([pile,...hand].map(c=>c.id));
  const rest=cards.filter(c=>!used.has(c.id)).sort((a,b)=>a.id-b.id);
  const hands=[hand,rest.splice(0,4),rest.splice(0,1),rest.splice(0,9)] as State['hands'];
  return {...start([3,1,0,2]),hands,discard:[rest.pop()!,pile],stock:rest,color:pile.color??'blue',message:'East played '+top+'.',...extra};
}
const saved=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!) as State,key);
const message=(page:Page)=>page.locator('.uno-game .arc-message');
const inHand=(page:Page,name:string|RegExp)=>page.locator('.ex-uno-hand').getByRole('button',{name});
const button=(page:Page,name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'});
async function open(page:Page,state?:State){
  await page.addInitScript(([k,s])=>{if(s&&!localStorage.getItem(k))localStorage.setItem(k,s);},[key,state?JSON.stringify(state):'']);
  await page.goto('/games/uno/');
  await expect(page.locator('#account-trigger')).toBeEnabled();
}
const mixed=['red 5','blue 2','green 7','yellow skip','wild','wild4'];

test('uno: playable cards are marked by shape and name, and others say why not',async({page})=>{
  await open(page,table(mixed));
  await expect(inHand(page,/can be played/)).toHaveCount(3);
  await expect(page.getByRole('button',{name:'Blue 2, can be played',exact:true})).toBeVisible();
  const tick=(name:string)=>inHand(page,name).evaluate(el=>getComputedStyle(el,'::after').content);
  expect(await tick('Blue 2, can be played')).toContain('✓');
  expect(await tick('Red 5, cannot be played')).toBe('none');
  await inHand(page,/^Red 5/).click({force:true});
  await expect(message(page)).toHaveText('Red 5 does not match blue or 7.');
  await inHand(page,/^Wild draw four/).click({force:true});
  await expect(message(page)).toHaveText('You can play a wild draw four only without a blue card.');
  expect((await saved(page)).hands[0]).toHaveLength(6);
  await inHand(page,/^Blue 2/).click();
  await expect(message(page)).toHaveText('You played blue 2.');
});

test('uno: drawing, playing the drawn card and passing are separate steps',async({page})=>{
  const state=table(['red 5','yellow 1']);
  const nine=find('blue 9');
  state.stock=[...state.stock.filter(c=>c.id!==nine.id),nine];
  if(!state.stock.some(c=>c.id===nine.id)||state.hands.flat().some(c=>c.id===nine.id))throw Error('blue 9 must be in the stock');
  await open(page,state);
  await button(page,'Draw one').click();
  await expect(message(page)).toHaveText('You drew blue 9. Play it or pass.');
  await expect(button(page,'Pass')).toBeFocused();
  await inHand(page,/^Red 5/).click({force:true});
  await expect(message(page)).toHaveText('Only the card you just drew can be played.');
  await page.reload();
  await expect(page.locator('#account-trigger')).toBeEnabled();
  await expect(inHand(page,'Blue 9, just drawn, can be played')).toBeVisible();
  await button(page,'Play blue 9').click();
  await expect(message(page)).toHaveText('You played blue 9.');
});

test('uno: turn, direction, color, counts and the last card are written out',async({page})=>{
  await open(page,table(mixed,'blue 7',{direction:-1}));
  await expect(page.locator('.uno-turn')).toHaveText('Your turn · Counterclockwise ↺');
  await expect(page.locator('.uno-arrow')).toHaveText(['←','←']);
  await expect(page.locator('.ex-uno-center')).toContainText('Current color: BLUE');
  await expect(page.locator('.uno-seat').nth(0)).toContainText('4 cards');
  await expect(page.locator('.uno-seat').nth(1)).toContainText('1 card');
  await expect(page.locator('.uno-seat').nth(1)).toContainText('UNO!');
  await expect(page.locator('.uno-seat').nth(2)).not.toContainText('UNO!');
});

test('uno: the hand is one tab stop, and the keyboard focus stays in it after a play',async({page})=>{
  await open(page,table(mixed));
  await expect(page.locator('.ex-uno-hand button[tabindex="0"]')).toHaveCount(1);
  await inHand(page,/^Red 5/).focus();
  await page.keyboard.press('ArrowRight');
  await expect(inHand(page,/^Blue 2/)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(message(page)).toHaveText('You played blue 2.');
  await expect(inHand(page,/^Green 7/)).toBeFocused();
});

test('uno: a wild played from the end of the hand leaves the hand reachable by keyboard',async({page})=>{
  await open(page,table(['red 5','green 1','wild']));
  await inHand(page,/^Wild/).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').getByRole('button',{name:'red'}).click();
  await expect(page.locator('.ex-uno-hand button')).toHaveCount(2);
  await expect(page.locator('.ex-uno-hand button[tabindex="0"]')).toHaveCount(1);
});

test('uno: playing the drawn card from its button keeps the keyboard focus in the game',async({page})=>{
  const nine=find('blue 9'),state=table(['red 5','yellow 1','blue 9'],'blue 7',{drawnId:nine.id});
  await open(page,state);
  await button(page,'Play blue 9').focus();
  await page.keyboard.press('Enter');
  await expect(message(page)).toHaveText('You played blue 9.');
  await expect(inHand(page,/^Yellow 1/)).toBeFocused();
});

test('uno: a finished game keeps its result, and your turn is announced after the discards are recycled',async({page})=>{
  await open(page,table(['red 5'],'blue 7',{winner:2,message:'North wins!'}));
  await button(page,'View game').click();
  await inHand(page,/^Red 5/).click({force:true});
  await expect(message(page)).toHaveText('North wins!');
  const recycled=table(['red 5']);
  recycled.stock.push(...recycled.discard.splice(0,1));
  await page.evaluate(([k,s])=>localStorage.setItem(k,s),[key,JSON.stringify({...recycled,message:'East drew a card and passed.'})]);
  await page.reload();
  await expect(message(page)).toHaveText('East drew a card and passed. Your turn.');
});

test('uno: a game from the previous build resumes with the same cards, color, direction and turn',async({page})=>{
  const old=JSON.parse(readFileSync('browser-tests/fixtures/uno-save.json','utf8')) as State;
  await open(page,old);
  await expect(page.locator('.uno-turn')).toHaveText('Your turn · Counterclockwise ↺');
  await expect(page.locator('.ex-uno-hand button')).toHaveCount(6);
  expect(await saved(page)).toEqual(old);
});

test('uno: Hard is kept, thinks in a worker, and never plays into a new game',async({page})=>{
  await open(page,table(mixed));
  await button(page,/game menu/i).click();
  await page.getByText('Difficulty: Medium').click();
  await page.getByRole('radio',{name:'Hard'}).check();
  await page.reload();
  await expect(page.locator('#account-trigger')).toBeEnabled();
  const worker=page.waitForEvent('worker');
  await inHand(page,/^Blue 2/).click();
  await worker;
  await button(page,/game menu/i).click();
  await expect(page.getByText('Difficulty: Hard')).toBeVisible();
  await page.locator('.end-match,.uno-game ~ * .end-match').first().click();
  await page.locator('.confirm-accept').click();
  await expect(page.locator('.uno-turn')).toContainText('Your turn');
  const fresh=await saved(page);
  await page.waitForTimeout(2500);
  expect(await saved(page)).toEqual(fresh);
  // And it does answer when left alone.
  await button(page,'Draw one').click();
  if(await button(page,'Pass').count())await button(page,'Pass').click();
  await expect(page.locator('.uno-turn')).toContainText('Your turn',{timeout:20000});
});

/** Opens the menu and picks a game length. */
async function setLength(page:Page,name:string){
  const trigger=button(page,'Game menu');
  if(await trigger.getAttribute('aria-expanded')==='false')await trigger.click();
  const choice=page.locator('.game-setting-choice').filter({hasText:'Game length:'});
  if(await choice.getAttribute('open')===null)await choice.locator('summary').click();
  await choice.getByRole('radio',{name,exact:true}).click();
}
/** One card from winning. The others hold 97 points. */
const last=(scores:number[],wins:State['wins']=[3,1,0,2]):State=>({...table(['blue 2']),wins,game:{...pointsGame(),round:6,scores:scores as State['wins']},
  hands:[[find('blue 2')],[find('red 7')],[find('green skip'),find('red draw2')],[find('wild')]]});

test('uno: a 500-point game keeps its scores between rounds and counts one win at the end',async({page})=>{
  await open(page,last([300,120,0,45]));
  await expect(page.locator('.uno-points')).toHaveText('Round 6 · You 300 · West 120 · North 0 · East 45 · First to 500');
  await inHand(page,/^Blue 2/).click();
  await expect(page.getByRole('dialog',{name:'You win the round!'})).toHaveAccessibleDescription('You win the round and score 97. First to 500: You 397 · West 120 · North 0 · East 45.');
  await page.reload();
  await button(page,'Next round').click();
  await expect(page.locator('.uno-points')).toHaveText('Round 7 · You 397 · West 120 · North 0 · East 45 · First to 500');
  await expect(page.locator('.game-record')).toHaveText('You 3 wins · West 1 win · North 0 wins · East 2 wins');
  await page.evaluate(([k,s])=>localStorage.setItem(k,s),[key,JSON.stringify(last([403,120,0,45]))]);
  await page.reload();
  await expect(page.locator('#account-trigger')).toBeEnabled();
  await inHand(page,/^Blue 2/).press('Enter');
  const dialog=page.getByRole('dialog',{name:'You win the game!'});
  await expect(dialog).toHaveAccessibleDescription('You win the round and score 97. Final scores: You 500 · West 120 · North 0 · East 45.');
  await page.reload();
  await expect(dialog.getByRole('button',{name:'Next round'})).toHaveCount(0);
  await dialog.getByRole('button',{name:'View game'}).click();
  await expect(message(page)).toHaveText('You win the round and score 97. You win the game!');
  await expect(page.locator('.uno-turn')).toHaveText('You win the game');
  await expect(page.locator('.game-record')).toHaveText('You 4 wins · West 1 win · North 0 wins · East 2 wins');
  await page.locator('.round-next').press('Enter');
  await expect(page.locator('.uno-points')).toHaveText('Round 1 · You 0 · West 0 · North 0 · East 0 · First to 500');
  await expect(page.locator('.game-record')).toContainText('You 4 wins');
});

test('uno: a new game length starts a new game, asks first during one, and keeps the record',async({page})=>{
  await open(page,table(mixed));
  await expect(page.locator('.uno-points')).toHaveCount(0);
  await setLength(page,'500 points');
  await answerConfirm(page,false,'Change the game length?');
  await expect(page.getByRole('radio',{name:'Single round'})).toBeChecked();
  expect((await saved(page)).hands[0]).toHaveLength(6);
  await setLength(page,'500 points');
  await answerConfirm(page,true);
  await expect(page.locator('.uno-points')).toHaveText('Round 1 · You 0 · West 0 · North 0 · East 0 · First to 500');
  // An untouched game has nothing to lose.
  await setLength(page,'Single round');
  await expect(page.locator('.uno-points')).toHaveCount(0);
  expect(await saved(page)).not.toHaveProperty('game');
  await expect(page.locator('.game-record')).toHaveText('You 3 wins · West 1 win · North 0 wins · East 2 wins');
  await page.evaluate(([k,s])=>localStorage.setItem(k,s),[key,JSON.stringify({...last([300,120,0,45]),winner:1,message:'West wins the round and scores 20.'})]);
  await page.reload();
  await page.getByRole('dialog',{name:'West wins the round!'}).getByRole('button',{name:'View game'}).click();
  await setLength(page,'Single round');
  await answerConfirm(page,false);
  await expect(page.locator('.uno-points')).toContainText('You 300');
});

const twenty=[...mixed,...['1','2','3','4','5','6','8','9'].map(n=>'green '+n),...['1','2','3','4','5','6'].map(n=>'yellow '+n)];
for(const [width,height] of [[320,640],[360,640],[768,1024],[1366,768]])test(`uno: ${width}×${height} keeps the table, hand and controls together, and 20 cards readable`,async({page})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width,height});
  // CI and some phones use wider letters than this machine.
  const wide=()=>page.addStyleTag({content:'*{font-family:"DejaVu Sans"!important;letter-spacing:.02em}'});
  const bottom=(selector:string)=>page.locator(selector).filter({visible:true}).last().evaluate(el=>el.getBoundingClientRect().bottom+scrollY);
  const sound=async()=>{
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0);
    expect((await new AxeBuilder({page}).include('.uno-game').analyze()).violations).toEqual([]);
  };
  const load=async(state:State)=>{
    await page.evaluate(([k,s])=>localStorage.setItem(k,s),[key,JSON.stringify(state)]);
    await page.reload();
    await expect(page.locator('#account-trigger')).toBeEnabled();
    await wide();
  };
  await open(page,table([...mixed,'red 9']));
  await wide();
  expect(await bottom('.ex-actions')).toBeLessThanOrEqual(height);
  await sound();
  await load(table(twenty));
  await expect(page.locator('.ex-uno-hand button')).toHaveCount(20);
  for(const card of await page.locator('.ex-uno-hand button').all()){
    const box=(await card.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(43.9);
    expect(box.height).toBeGreaterThanOrEqual(43.9);
  }
  // No card covers another.
  const overlap=await page.locator('.ex-uno-hand button').evaluateAll(all=>{const r=all.map(el=>el.getBoundingClientRect());
    return r.some((a,i)=>r.some((b,j)=>j>i&&a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1));});
  expect(overlap).toBe(false);
  await sound();
  await load({...table(['red 5']),winner:0,wins:[4,1,0,2],message:'You win!'});
  await button(page,'View game').click();
  expect(await bottom('.uno-game .round-next')).toBeLessThanOrEqual(height);
  await sound();
  await load({...last([480,495,470,499]),hands:[[],...table([]).hands.slice(1)] as State['hands'],winner:0,game:{...pointsGame(),round:12,scores:[577,495,470,499]},message:'You win the round and score 97.'});
  await button(page,'View game').click();
  expect(await bottom('.uno-game .round-next')).toBeLessThanOrEqual(height);
  await sound();
});
