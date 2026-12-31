import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {Chess} from 'chess.js';
import {fresh,type Game} from '../src/games/chess/engine';
import previousSave from './fixtures/chess-save.json' with {type:'json'};

const key='arcade:chess:v1';
const cell=(page:Page,square:string)=>page.locator(`.chess-cell[aria-label^="${square}"]`);
const message=(page:Page)=>page.locator('.arc-message:visible');
const saved=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!) as Game,key);
const undo=(page:Page)=>page.getByRole('button',{name:'Undo',exact:true});
const moves=(page:Page)=>page.getByRole('region',{name:'Move history'});
async function open(page:Page,state?:unknown){
  await page.addInitScript(([k,s])=>{if(s&&!localStorage.getItem(k as string))localStorage.setItem(k as string,JSON.stringify(s));},[key,state??null]);
  await page.goto('/games/chess/');
  // The board remounts once when the account check settles.
  await expect(page.locator('#account-trigger')).toBeEnabled();
  await expect(page.locator('.chess-board')).toBeVisible();
}
const game=(history:string,extra:Partial<Game>={}):Game=>{
  const chess=new Chess();history.split(' ').forEach(move=>chess.move(move));
  return {...fresh(),fen:chess.fen(),history:chess.history(),...extra};
};
const at=(fen:string,extra:Partial<Game>={}):Game=>({...fresh(),fen,...extra});
const long=game('e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Nc3 Nxe4 O-O Bxc3 d5 Bf6 Re1 Ne7 Rxe4 d6');

test('chess: a save from the previous version loads unchanged, as White on Medium',async({page})=>{
  await open(page,previousSave);
  await expect(message(page)).toHaveText('Computer: knight takes knight on f3. You are in check.');
  expect(await saved(page)).toEqual(previousSave);
  await expect(cell(page,'a1')).toHaveAccessibleName(/White rook/);
  await expect(moves(page).getByRole('listitem')).toHaveCount(3);
  await page.getByRole('button',{name:/game menu/i}).click();
  await expect(page.getByText('Difficulty: Medium')).toBeVisible();
});
test('chess: a repetition that began before a reload ends the game with its reason',async({page})=>{
  await open(page,game('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1',{side:'b',record:{wins:1,losses:2,draws:3}}));
  await cell(page,'f6').click();await cell(page,'g8').click();
  await expect(page.locator('dialog.round-finish[open]')).toContainText('Draw by threefold repetition');
  await page.reload();
  await page.getByRole('button',{name:'View game'}).click();
  await expect(message(page)).toHaveText('Draw by threefold repetition');
  await expect(page.locator('.arc-score:visible')).toHaveText('Wins 1 · Draws 4 · Losses 2');
});
for(const [reason,state,from,to,score] of [
  ['You win by checkmate',game('f3 e5 g4',{side:'b'}),'d8','h4','Wins 1 · Draws 0 · Losses 0'],
  ['Draw by stalemate',at('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1'),'f1','f7','Wins 0 · Draws 1 · Losses 0'],
  ['Draw by insufficient material',at('7k/8/8/8/8/8/6q1/7K w - - 0 1'),'h1','g2','Wins 0 · Draws 1 · Losses 0'],
  ['Draw by fifty-move rule',at('7k/8/8/8/8/R7/8/K7 w - - 99 80'),'a3','b3','Wins 0 · Draws 1 · Losses 0'],
] as const)test('chess: '+reason+' is shown, counted once and kept after a reload',async({page})=>{
  await open(page,state);
  await cell(page,from).click();await cell(page,to).click();
  await expect(page.locator('dialog.round-finish[open]')).toContainText(reason);
  await page.reload();
  await page.getByRole('button',{name:'View game'}).click();
  await expect(message(page)).toHaveText(reason);
  await expect(page.locator('.arc-score:visible')).toHaveText(score);
});
test('chess: playing Black turns the board, and the computer opens',async({page})=>{
  await open(page);
  await expect(page.locator('.chess-cell').first()).toHaveAccessibleName('a8 Black rook');
  await page.getByRole('radio',{name:'Black'}).check();
  await expect(page.locator('.chess-cell').first()).toHaveAccessibleName('h1 White rook');
  await expect(message(page)).toHaveText(/^Computer: (pawn|knight) to [a-h][34]\. Your move\.$/);
  expect(await saved(page)).toMatchObject({side:'b',history:[expect.any(String)]});
  await expect(undo(page)).toHaveCount(0); // the opening move cannot be taken back
  await cell(page,'e7').click();await cell(page,'e5').click();
  await expect(page.getByRole('radio',{name:'White'})).toHaveCount(0);
  await expect.poll(async()=>(await saved(page)).history.length).toBe(3);
  await expect(message(page)).toHaveText(/Your move\.$|You are in check\.$/);
});
test('chess: promotion offers four pieces, and cancelling leaves the pawn unmoved',async({page})=>{
  const start=at('7k/P7/8/8/8/8/8/K7 w - - 0 1');
  await open(page,start);
  const choose=async()=>{await cell(page,'a7').click();await cell(page,'a8').click();};
  const dialog=page.getByRole('dialog',{name:'Promote your pawn'});
  await choose();
  await expect(dialog.getByRole('button',{name:/^(Queen|Rook|Bishop|Knight)$/})).toHaveCount(4);
  expect((await new AxeBuilder({page}).include('#chess-promotion').analyze()).violations).toEqual([]);
  for(const cancel of [()=>page.keyboard.press('Escape'),()=>dialog.getByRole('button',{name:'Cancel',exact:true}).click()]){
    await cancel();
    await expect(dialog).toHaveCount(0);
    await expect(cell(page,'a7')).toBeFocused();
    await expect(cell(page,'a7')).toHaveAccessibleName('a7 White pawn');
    expect((await saved(page)).fen).toBe(start.fen);
    if(await cell(page,'a7').getAttribute('aria-pressed')==='true')await cell(page,'a7').click();
    await choose();
  }
  await dialog.getByRole('button',{name:'Knight'}).click();
  await expect(cell(page,'a8')).toHaveAccessibleName(/^a8 White knight/);
  await expect(cell(page,'a8')).toBeFocused();
});
test('chess: a draw while in check does not call the king checkmated',async({page})=>{
  const chess=new Chess();
  const history='e4 f6 Qh5+ g6 Qe2 g5 Qh5#'.split(' ');
  history.forEach(move=>chess.move(move));
  await open(page,{...fresh('b'),fen:chess.fen(),history});
  await expect(cell(page,'e8')).toHaveAccessibleName('e8 Black king, checkmated');
  await page.evaluate(([k,s])=>localStorage.setItem(k as string,JSON.stringify(s)),[key,at('6k1/6p1/8/7Q/8/8/1q4PP/r5BK w - - 99 90')]);
  await page.reload();
  await expect(page.locator('#account-trigger')).toBeEnabled();
  await cell(page,'h5').click();await cell(page,'e8').click();
  await expect(message(page)).toHaveText('Draw by fifty-move rule');
  await expect(cell(page,'g8')).toHaveAccessibleName('g8 Black king, in check');
});
test('chess: squares stay usable and hold their pieces at 200% browser zoom on a laptop',async({page})=>{
  await page.setViewportSize({width:683,height:384});
  await open(page,long);
  const sizes=await page.locator('.chess-cell span').evaluateAll(pieces=>pieces.map(piece=>{
    const box=piece.getBoundingClientRect(),square=piece.closest('button')!.getBoundingClientRect();
    return {square:square.width,spare:Math.min(square.width-box.width,square.height-box.height)};
  }));
  expect(Math.min(...sizes.map(size=>size.square))).toBeGreaterThan(38);
  expect(Math.min(...sizes.map(size=>size.spare))).toBeGreaterThanOrEqual(0);
});
test('chess: undo returns to your last turn, and a late reply is never played',async({page})=>{
  await open(page,game('e4 e5'));
  await expect(message(page)).toHaveText('Computer: pawn to e5. Your move.');
  await cell(page,'g1').click();await cell(page,'f3').click();
  await undo(page).click(); // while the computer is thinking
  await expect(cell(page,'g1')).toHaveAccessibleName('g1 White knight');
  await page.waitForTimeout(1500);
  expect((await saved(page)).history).toEqual(['e4','e5']);
  await cell(page,'g1').click();await cell(page,'f3').click();
  await expect.poll(async()=>(await saved(page)).history.length).toBe(4);
  await undo(page).click();
  expect((await saved(page)).history).toEqual(['e4','e5']);
  await undo(page).click();
  expect((await saved(page)).history).toEqual([]);
  await expect(cell(page,'e2')).toBeFocused(); // Undo is gone, so focus moves to the board
  await expect(page.getByRole('radio',{name:'White'})).toBeChecked();
});
test('chess: a new game while the computer is thinking starts clean',async({page})=>{
  await open(page,game('e4 e5'));
  await cell(page,'g1').click();await cell(page,'f3').click();
  await page.getByRole('button',{name:/game menu/i}).click();
  await page.locator('.end-match').click();
  await page.locator('.confirm-accept').click();
  await page.waitForTimeout(1500);
  expect((await saved(page)).history).toEqual([]);
});
test('chess: check, legal moves and the last move show in names as well as marks',async({page})=>{
  await open(page,game('e4 e5 Bc4 d6 Nf3 Bg4 Nc3 Nf6 Bxf7+',{side:'b'}));
  await expect(message(page)).toHaveText('Computer: bishop takes pawn on f7. You are in check.');
  await expect(cell(page,'e8')).toHaveAccessibleName('e8 Black king, in check');
  await expect(cell(page,'f7')).toHaveAccessibleName('f7 White bishop, last move');
  await expect(cell(page,'c4')).toHaveAccessibleName('c4 empty, last move');
  await cell(page,'a7').click();
  await expect(message(page)).toHaveText('You are in check. That piece cannot stop it.');
  await cell(page,'e8').click();
  await expect(cell(page,'f7')).toHaveAccessibleName('f7 White bishop, legal capture, last move');
  await expect(cell(page,'e7')).toHaveAccessibleName('e7 empty, legal destination');
  await expect(page.locator('.chess-cell.target')).toHaveCount(3);
  expect(await page.locator('.chess-game :is([aria-live=polite],[role=status])').count()).toBe(1);
});
test('chess: the board is one tab stop and the game plays from the keyboard',async({page})=>{
  await open(page);
  await expect(page.locator('.chess-board [tabindex="0"]')).toHaveCount(1);
  await cell(page,'e2').focus();
  await page.keyboard.press('Enter');
  await expect(cell(page,'e2')).toHaveAttribute('aria-pressed','true');
  await page.keyboard.press('ArrowUp');await page.keyboard.press('ArrowUp');
  await expect(cell(page,'e4')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(message(page)).toHaveText(/^Computer: .* Your move\.$/);
  await expect(cell(page,'e4')).toBeFocused();
  await page.keyboard.press('Tab');await expect(moves(page)).toBeFocused();
  await page.keyboard.press('Tab');await expect(undo(page)).toBeFocused();
});
test('chess: every move stays in the history, scrolled to the newest',async({page})=>{
  await page.setViewportSize({width:360,height:640});
  await open(page,long);
  await expect(moves(page).getByRole('listitem')).toHaveCount(11);
  await expect(moves(page).getByRole('listitem').first()).toHaveText('1. e4 e5');
  await expect(moves(page).getByRole('listitem').last()).toHaveText('11. Rxe4 d6');
  await expect(moves(page).getByRole('listitem').last()).toBeInViewport();
});
const hard=async(page:Page)=>{
  await page.getByRole('button',{name:/game menu/i}).click();
  await page.getByText('Difficulty: Medium').click();
  await page.getByRole('radio',{name:'Hard'}).check();
  await page.reload();
  await expect(page.locator('#account-trigger')).toBeEnabled();
};
test('chess: the difficulty choice is kept, and each level answers within 5 seconds at Slow speed',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('arcade:accessibility:v2',JSON.stringify({speed:'slow'})));
  await open(page,long);
  await expect(page.locator('html')).toHaveAttribute('data-game-speed','slow');
  for(const level of ['Easy','Medium','Hard']){
    await page.getByRole('button',{name:/game menu/i}).click();
    await page.getByText(/^Difficulty: /).click();
    await page.getByRole('radio',{name:level}).check();
    await page.keyboard.press('Escape');
    await cell(page,'c1').click();
    const start=Date.now();
    await cell(page,'g5').click();
    await expect.poll(async()=>(await saved(page)).history.length,{timeout:8000,intervals:[50]}).toBe(24);
    expect(Date.now()-start).toBeLessThan(5000);
    await undo(page).click();
  }
  await page.reload();
  await page.getByRole('button',{name:/game menu/i}).click();
  await expect(page.getByText('Difficulty: Hard')).toBeVisible();
});
for(const [name,leave,after] of [
  ['undo',(page:Page)=>undo(page).click(),long.history],
  ['a new game',async(page:Page)=>{await page.getByRole('button',{name:/game menu/i}).click();await page.locator('.end-match').click();await page.locator('.confirm-accept').click();},[]],
  ['leaving',(page:Page)=>page.getByRole('link',{name:/Back to Lobby|Arcade/}).first().click(),[...long.history,'Bg5']],
] as const)test('chess: '+name+' cancels a search that is under way',async({page})=>{
  await open(page,long);
  await hard(page);
  await cell(page,'c1').click();
  const searching=page.waitForEvent('worker');
  await cell(page,'g5').click();
  const worker=await searching;
  const closed=worker.waitForEvent('close');
  await leave(page);
  await closed;
  await page.waitForTimeout(4000);
  expect((await saved(page)).history).toEqual(after);
});
for(const [width,height] of [[320,640],[360,640],[390,844],[768,1024],[1024,768],[1366,768]])test(`chess: board and controls fit ${width}×${height}`,async({page})=>{
  await page.setViewportSize({width,height});
  // Fonts differ by device, so measure with a wide one.
  const fits=async(selector:string)=>{
    await page.addStyleTag({content:'.chess-game :not(.chess-cell *){font-family:"DejaVu Sans",Verdana,sans-serif!important;letter-spacing:.02em!important}'});
    expect(await page.locator(selector).evaluate(el=>el.getBoundingClientRect().bottom+scrollY)).toBeLessThanOrEqual(height+1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect((await new AxeBuilder({page}).include('.chess-game').analyze()).violations).toEqual([]);
  };
  await open(page);
  await fits('.chess-history');
  expect((await page.locator('.chess-cell').first().boundingBox())!.width).toBeGreaterThanOrEqual(36);
  for(const label of await page.locator('.chess-sides label').all())expect((await label.boundingBox())!.height).toBeGreaterThanOrEqual(43.99);
  const load=async(state:Game)=>{await page.evaluate(([k,s])=>localStorage.setItem(k as string,JSON.stringify(s)),[key,state]);await page.reload();await expect(page.locator('#account-trigger')).toBeEnabled();};
  await load(game('e4 e5 Bc4 d6 Nf3 Bg4 Nc3 Nf6 Bxf7+',{side:'b'})); // the longest message
  await fits('.chess-history');
  await load(game('f3 e5 g4 Qh4#',{complete:true}));
  await page.getByRole('button',{name:'View game'}).click();
  await fits('.chess-game .round-next');
});
