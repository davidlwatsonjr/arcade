import {test,expect,type Page} from '@playwright/test';

// Plays each game through its real controls: a natural mid-game reload, then
// (where a round is short enough) the result, one record and a fresh replay.
// Rules stay in the engine tests; this checks that the board can be played.
const solo='[data-solo-game] ';
type Action=string|{find:string;text:RegExp};
type Plan={
 id:string;slug:string;key:string;
 // First matching enabled control wins, so list decisions before openings.
 actions:Action[];
 // Moves before the reload, and the most moves a full round may need.
 moves:number;finish?:number;
 board:string;
};
const button=(text:RegExp):Action=>({find:solo+'button:enabled:not([aria-disabled=true])',text});
const plans:Plan[]=[
 {id:'I01',slug:'backgammon',key:'arcade:backgammon:v1',moves:6,board:'.bg-point',
  actions:[button(/^Roll dice$/),button(/^End turn$/),solo+'.bg-point.target',button(/^Bear off/),solo+'.bg-point.legal']},
 {id:'I02',slug:'battleship',key:'arcade:battleship:v1',moves:5,finish:100,board:'.ex-fleet-grid button',
  actions:[button(/^Ready$/),button(/^Randomize$/),solo+'[aria-label^="Enemy waters."] button:not([aria-disabled])']},
 {id:'I03',slug:'checkers',key:'arcade:checkers:v1',moves:6,finish:400,board:'.check-cell',
  actions:[solo+'.check-cell.target:enabled',solo+'.check-cell[aria-label*="your"]:enabled']},
 {id:'I04',slug:'chess',key:'arcade:chess:v1',moves:8,board:'.chess-cell',
  actions:[solo+'.chess-cell.target:enabled',solo+'.chess-cell[aria-label*=" White "]:enabled']},
 {id:'I05',slug:'chinese-checkers',key:'arcade:chinese-checkers:v1',moves:8,board:'.cc-board [role=button]',
  actions:[solo+'.cc-board g[role=button]:has(circle[fill="#acffd5"])',solo+'.cc-board g[aria-label^="Your checker"]']},
 {id:'I06',slug:'connect-four',key:'arcade:connectfour:board',moves:3,finish:25,board:'.connect-grid button',
  actions:[solo+'.connect-grid button:not([aria-disabled])']},
 {id:'I07',slug:'dominoes',key:'arcade:dominoes:v1',moves:3,finish:60,board:'.dom-hand button, .dom-chain .dom-tile',
  actions:[button(/Place (left|right)/),button(/^Pass$/),solo+'.dom-hand button:not([aria-disabled])']},
 {id:'I08',slug:'mancala',key:'arcade:mancala:v1',moves:4,finish:150,board:'.ex-mancala-line button',
  actions:[solo+'.ex-mancala-line button:not([aria-disabled])']},
 {id:'I09',slug:'reversi',key:'arcade:reversi:v1',moves:5,finish:40,board:'.ex-reversi button',
  actions:[solo+'.ex-reversi button:not([aria-disabled])']},
 {id:'I11',slug:'ultimate-tic-tac-toe',key:'arcade:ultimate-ttt:v1',moves:4,finish:45,board:'.utt-cell',
  actions:[solo+'.utt-cell:not([aria-disabled])']},
 {id:'I12',slug:'blackjack',key:'arcade:blackjack:v1',moves:1,finish:12,board:'.bj-card',
  actions:[button(/^Bet \$10$/),button(/^Stand$/)]},
 {id:'I13',slug:'cribbage',key:'arcade:cribbage:v1',moves:4,finish:20,board:'.ex-select-card',
  actions:[button(/^Send two to crib$/),button(/^Say Go$/),solo+'.ex-select-card:not(.chosen,[aria-disabled])']},
 {id:'I14',slug:'euchre',key:'arcade:euchre:v1',moves:3,finish:20,board:'button.ex-face',
  actions:[button(/^Order /),button(/^[♠♥♦♣]$/),solo+'button.ex-face:enabled']},
 {id:'I16',slug:'gin-rummy',key:'arcade:gin-rummy:v1',moves:7,finish:90,board:'.ex-select-card',
  actions:[button(/^Knock$/),button(/^Discard selected$/),solo+'button.ex-back-card:not([aria-disabled])',solo+'.ex-select-card:not([aria-disabled],[data-taken])']},
 {id:'I17',slug:'go-fish',key:'arcade:go-fish:v1',moves:4,finish:200,board:'.fish-rank',
  actions:[solo+'.fish-rank:enabled']},
 {id:'I18',slug:'hearts',key:'arcade:hearts:v1',moves:7,finish:30,board:'.hearts-card',
  actions:[button(/^Pass three cards$/),solo+'.hearts-card:not(.selected):enabled']},
 {id:'I23',slug:'uno',key:'arcade:uno:v2',moves:4,finish:250,board:'[data-uno-card]',
  actions:['.uno-color-option',solo+'[data-uno-card]:not([aria-disabled])',button(/^(Draw one|Pass)$/)]},
 {id:'I24',slug:'farkle',key:'arcade:farkle:v1',moves:9,board:'.dice-tray > *, .game-record, .arc-score',
  actions:[button(/^Keep [1-9]\d* points$/),button(/^Bank [1-9]/),button(/^Roll \d dice$/),
   solo+'[aria-pressed=false]:is([aria-label$="value 1"],[aria-label$="value 5"]):enabled',solo+'.dice-tray [aria-pressed=false]:enabled']},
 {id:'I26',slug:'hangman',key:'arcade:hangman:v1',moves:3,finish:26,board:'[aria-label="Letters"] button',
  actions:[solo+'[aria-label="Letters"] button:not([aria-disabled])']},
 {id:'I25',slug:'yahtzee',key:'arcade:yahtzee:v1',moves:6,finish:40,board:'.yh-scores button',
  actions:[button(/^Roll dice$/),solo+'.yh-scores button:enabled']},
];
const saved=(page:Page,key:string)=>page.evaluate(k=>localStorage.getItem(k),key);
const result=(page:Page)=>page.locator('dialog.round-finish[open]');
async function open(page:Page,slug:string){
 // A repeatable shuffle: the same moves are played on every run.
 await page.addInitScript(()=>{
  let seed=Number(sessionStorage.getItem('test-seed')??20261231);
  Math.random=()=>{
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   sessionStorage.setItem('test-seed',String(seed));
   return seed/4294967296;
  };
 });
 // Installed first so a computer's opening turn also runs on this clock.
 await page.clock.install();
 await page.goto('/games/'+slug+'/');
 await expect(page.locator('#account-trigger')).toBeEnabled();
}
// Runs computer turns and trick pauses until the player can act or the round ends.
async function settle(page:Page,plan:Plan){
 for(let i=0;i<60;i++){
  await page.clock.runFor(1000);
  if(await result(page).isVisible())return;
  if(!await page.locator(solo+'.turn-pulse').count()&&await next(page,plan))return;
 }
 throw Error(plan.slug+': the player never got a turn');
}
let turn=0;
async function next(page:Page,plan:Plan){
 for(const action of plan.actions){
  const all=typeof action==='string'?page.locator(action):page.locator(action.find).filter({hasText:action.text});
  const count=await all.count();
  if(count)return all.nth((turn*7)%count);
 }
 return null;
}
async function play(page:Page,plan:Plan){
 const control=await next(page,plan);
 if(!control)throw Error(plan.slug+': no legal control is available');
 turn++;
 await control.click();
 await settle(page,plan);
}
for(const plan of plans){
 test(plan.id+' '+plan.slug+' plays from its controls, resumes exactly'+(plan.finish?' and completes a round once':''),async({page})=>{
  test.setTimeout(150000);
  turn=0;
  const errors:string[]=[];
  page.on('pageerror',error=>errors.push(error.message));
  await open(page,plan.slug);
  const fresh=await saved(page,plan.key);
  await settle(page,plan);
  for(let i=0;i<plan.moves&&!await result(page).isVisible();i++)await play(page,plan);
  const state=await saved(page,plan.key);
  expect(state).not.toBeNull();
  expect(state).not.toBe(fresh);
  // A selected piece is not a move, so its highlighted destinations may reset.
  const board=()=>page.locator(solo+plan.board).evaluateAll(nodes=>nodes.map(node=>
   (node.getAttribute('aria-label')??'').replace(/, (legal destination|selected)[^,]*/,'')+'|'+node.textContent));
  const before=await board();
  expect(before.length).toBeGreaterThan(0);
  await page.reload();
  await expect(page.locator('#account-trigger')).toBeEnabled();
  expect(await saved(page,plan.key)).toBe(state);
  expect(await board()).toEqual(before);
  if(!plan.finish){
   await play(page,plan);
   for(let i=0;i<4&&await saved(page,plan.key)===state;i++)await play(page,plan);
   expect(await saved(page,plan.key)).not.toBe(state);
  }else{
   for(let i=0;i<plan.finish&&!await result(page).isVisible();i++)await play(page,plan);
   await expect(result(page)).toBeVisible();
   const finished=await saved(page,plan.key);
   // Reloading a finished board must not score the round a second time.
   await page.reload();
   await expect(page.locator('#account-trigger')).toBeEnabled();
   await page.clock.runFor(3000);
   expect(await saved(page,plan.key)).toBe(finished);
  }
  expect(errors).toEqual([]);
 });
}

test('I15 FreeCell keeps a move through a reload and undoes it',async({page})=>{
 await open(page,'freecell-solitaire');
 const piles=()=>page.locator('.stack-column').evaluateAll(all=>all.map(pile=>[...pile.querySelectorAll('.stack-card')].map(card=>card.getAttribute('aria-label'))));
 const dealt=await piles();
 expect(dealt.flat()).toHaveLength(52);
 const card=dealt[0].at(-1)!;
 await page.locator('.stack-column').first().locator('.stack-card').last().click();
 await page.getByRole('button',{name:'free 1 empty'}).click();
 await expect(page.getByRole('button',{name:'free 1 '+card})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('button',{name:'free 1 '+card})).toBeVisible();
 expect((await piles()).flat()).toHaveLength(51);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(page.getByRole('button',{name:'free 1 empty'})).toBeVisible();
 expect(await piles()).toEqual(dealt);
});

test('C3/I10 repeated Tic-Tac-Toe rounds each count once',async({page})=>{
 await open(page,'tic-tac-toe');
 const totals=()=>page.locator('.scoreboard strong').allTextContents().then(all=>all.reduce((sum,n)=>sum+Number(n),0));
 for(let round=1;round<=4;round++){
  while(!await result(page).isVisible()){
   const open=page.locator('.board .cell:not([aria-disabled])');
   await open.nth(round%Math.min(2,await open.count())).click();
   await expect.poll(async()=>{
    await page.clock.runFor(500);
    return await result(page).isVisible()||await open.count()>0;
   }).toBe(true);
  }
  expect(await totals()).toBe(round);
  if(round===2){
   await page.reload();
   await expect(result(page)).toBeVisible();
   expect(await totals()).toBe(round);
  }
  await result(page).getByRole('button',{name:'Play again'}).click();
  await expect(page.locator('.board .cell:not([aria-disabled])')).toHaveCount(9);
 }
});

for(const size of [12,24,36]){
 test('C4/I27 Memory with '+size+' tiles resumes mid-game and completes',async({page})=>{
  await page.addInitScript(tiles=>{
   if(!localStorage.getItem('arcade:memory:v1'))localStorage.setItem('arcade:memory:v1',JSON.stringify({size:tiles,cards:Array.from({length:tiles},(_,i)=>Math.floor(i/2)),open:[],matched:[],moves:0,seconds:0,best:{}}));
  },size);
  await open(page,'memory');
  const tile=(i:number)=>page.locator('.memory-tile').nth(i);
  await expect(page.locator('.memory-tile')).toHaveCount(size);
  // One pair, one miss and one lone tile, then leave.
  for(const i of [0,1,2,4])await tile(i).click();
  await page.clock.runFor(1000);
  await tile(3).click();
  await page.reload();
  await expect(page.locator('#account-trigger')).toBeEnabled();
  await expect(page.locator('[data-face=matched]')).toHaveCount(2);
  await expect(tile(3)).toHaveAttribute('data-face','open');
  await tile(2).click();
  for(let i=4;i<size;i++)await tile(i).click();
  await expect(page.getByRole('dialog',{name:'You matched them all!'})).toBeVisible();
  await expect(page.locator('.memory-best')).toContainText((size/2+1)+' attempts');
 });
}

test('C5 a chess stalemate is recorded as one draw and stays finished after a reload',async({page})=>{
 await page.addInitScript(()=>{
  if(!localStorage.getItem('arcade:chess:v1'))localStorage.setItem('arcade:chess:v1',JSON.stringify({fen:'7k/8/6K1/8/8/8/8/5Q2 w - - 0 1',history:[],complete:false,record:{wins:0,losses:0,draws:0}}));
 });
 await open(page,'chess');
 await page.locator('.chess-cell[aria-label*="Queen" i]').click();
 await page.locator('.chess-cell[aria-label^="f7" i]').click();
 for(let i=0;i<2;i++){
  await expect(result(page)).toBeVisible();
  await expect(result(page)).toContainText(/draw|stalemate/i);
  expect(JSON.parse((await saved(page,'arcade:chess:v1'))!).record).toEqual({wins:0,losses:0,draws:1});
  if(!i)await page.reload();
 }
});

test('G11/I32 swipes steer Snake without scrolling the page',async({browser,baseURL})=>{
 const page=await browser.newPage({baseURL,hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
 try{
  await open(page,'snake');
  await page.getByRole('button',{name:'Start',exact:true}).tap();
  const box=(await page.locator('.snake-field').boundingBox())!;
  const session=await page.context().newCDPSession(page);
  const x=box.x+box.width/2,y=box.y+box.height/2,scroll=await page.evaluate(()=>scrollY);
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(const step of [20,50,80])await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-step}]});
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const head=()=>page.locator('.snake-square').evaluateAll(all=>all.findIndex(square=>square.classList.contains('head')));
  const before=await head(),width=Math.sqrt(await page.locator('.snake-square').count());
  await page.clock.runFor(130);
  // Up the same column. The clock also runs in real time, so allow extra steps.
  const moved=before-await head();
  expect(moved).toBeGreaterThan(0);
  expect(moved%width).toBe(0);
  expect(await page.evaluate(()=>scrollY)).toBe(scroll);
 }finally{await page.close();}
});

test('C1 active time counts play but not menus, idling or a finished board',async({page})=>{
 await open(page,'tic-tac-toe');
 const seconds=async()=>Number(JSON.parse(await saved(page,'arcade:play-time:v1')??'{}')['tic-tac-toe']??0);
 const cell=page.locator('.board .cell:not([aria-disabled])').first();
 await cell.click();
 await page.clock.runFor(31000);
 const played=await seconds();
 expect(played).toBeGreaterThanOrEqual(15);expect(played).toBeLessThanOrEqual(31);
 // Opening the menu records the time so far, then stops the count.
 await page.getByRole('button',{name:'Game menu'}).click();
 await page.clock.runFor(2000);
 const paused=await seconds();
 expect(paused).toBeGreaterThanOrEqual(30);expect(paused).toBeLessThanOrEqual(45);
 await page.clock.runFor(60000);
 expect(await seconds()).toBe(paused);
 await page.keyboard.press('Escape');
 // Idle for five minutes: only the first 90 seconds can count.
 await cell.click();
 await page.clock.runFor(300000);
 const idle=await seconds();
 expect(idle-paused).toBeGreaterThan(0);expect(idle-paused).toBeLessThanOrEqual(92);
 await page.mouse.move(5,5);await page.keyboard.press('Shift');
 await page.clock.runFor(2000);
 while(!await result(page).isVisible()){
  await expect.poll(async()=>{await page.clock.runFor(500);return await cell.count()>0||await result(page).isVisible();}).toBe(true);
  if(await cell.count())await cell.click();
  await page.clock.runFor(1000);
 }
 await page.clock.runFor(2000);
 const finished=await seconds();
 await page.clock.runFor(60000);
 expect(await seconds()).toBe(finished);
 await page.reload();
 expect(await seconds()).toBe(finished);
});
