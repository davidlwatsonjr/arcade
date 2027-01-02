import {test,expect,type BrowserContext,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {answerConfirm} from './fixtures/confirm';
import {emailedCode,routeAuth,signIn} from './fixtures/emulator';

test.beforeEach(()=>{
 test.skip(process.env.ARCADE_EMULATOR_BROWSER!=='1','Run only in the isolated emulator browser job');
 test.setTimeout(120000);
});
const email=()=>randomUUID()+'@example.test';
const cells=(page:Page)=>page.locator('.match-board button');
const synced=(page:Page)=>expect(page.locator('.live-save')).toHaveText('Synced',{timeout:20000});
/** Plays both opening dice in Backgammon. */
async function playTurn(page:Page){
 const board=page.locator('.match-pilot');
 for(let move=0;move<2;move++){await board.locator('.bg-point.legal').first().click();await board.locator('.bg-point.target').first().click();}
 await board.getByRole('button',{name:'End turn'}).click();
}
async function menu(page:Page,item:string){
 await page.getByRole('button',{name:'Game menu'}).click();
 await page.locator('#game-options').getByRole('button',{name:item,exact:true}).click();
}
async function host(page:Page,game:string){
 await page.goto('/games/'+game+'/');
 await menu(page,'Play a friend');
 await page.getByRole('button',{name:'Create match'}).click();
 const invite=page.getByRole('dialog',{name:'Invite a friend'}).getByLabel('Invite link');
 await expect(invite).toHaveValue(/&invite=/);
 return invite.inputValue();
}
async function join(page:Page,link:string,nickname?:string){
 await page.goto('/');await page.goto(link);
 const dialog=page.getByRole('dialog',{name:'Join match'});
 if(nickname)await dialog.getByLabel('Nickname').fill(nickname);
 await dialog.getByRole('button',{name:'Join match'}).click();
}
const board=(link:string)=>link.replace(/&invite=.*/,'');
const visit=async(page:Page,url:string)=>{await page.goto('/');await page.goto(url);};
async function withContexts(browser:import('@playwright/test').Browser,baseURL:string|undefined,count:number,run:(contexts:BrowserContext[])=>Promise<void>){
 const contexts=await Promise.all(Array.from({length:count},()=>browser.newContext({baseURL,serviceWorkers:'block'})));
 try{await run(contexts);}finally{await Promise.all(contexts.map(c=>c.close()));}
}

test('D1/D6/D7/E2: signed-in players run two matches, recover, finish and rematch',async({browser,baseURL,request})=>{
 await withContexts(browser,baseURL,4,async contexts=>{
  const alice=email();
  const [a,b,stranger]=[await signIn(contexts[0],request,alice),await signIn(contexts[1],request,email()),await signIn(contexts[2],request,email())];
  const first=await host(a,'tic-tac-toe');
  await join(b,first);
  await expect(cells(b).first()).toBeVisible();
  const second=await host(a,'tic-tac-toe');
  expect(board(second)).not.toBe(board(first));
  await join(b,second);
  await expect(cells(b).first()).toBeVisible();
  // Each match keeps its own board and turn.
  await visit(a,board(first));
  await cells(a).nth(0).click();
  await expect(cells(a).nth(0)).toHaveText('X');
  await expect(cells(b).nth(0)).toHaveText('');
  await visit(a,board(second));
  await cells(a).nth(8).click();
  await expect(cells(b).nth(8)).toHaveText('X');
  await expect(cells(b).nth(0)).toHaveText('');
  await visit(b,board(first));
  await expect(cells(b).nth(0)).toHaveText('X');
  await expect(cells(b).nth(8)).toHaveText('');

  // D6: a player who loses their connection keeps the board and catches up.
  await visit(a,board(first));
  await contexts[1].setOffline(true);
  await expect(b.getByText('Offline. Reconnect to play your turn.')).toBeVisible();
  await expect(cells(b).nth(3)).toBeDisabled();
  await expect(cells(b).nth(0)).toHaveText('X');
  await contexts[1].setOffline(false);
  await cells(b).nth(3).click();
  await expect(cells(a).nth(3)).toHaveText('O');
  await contexts[1].setOffline(true);
  await cells(a).nth(1).click();
  await expect(cells(a).nth(1)).toHaveText('X');
  await contexts[1].setOffline(false);
  await expect(cells(b).nth(1)).toHaveText('X',{timeout:10000});

  // D7: someone else's account sees neither the board nor the list entry.
  await visit(stranger,board(first));
  await expect(stranger.getByText('Match unavailable. Ask the host for a new invitation.',{exact:true})).toBeVisible();
  await expect(cells(stranger)).toHaveCount(0);

  // D3: a second signed-in device finds the match without the link.
  const device=await signIn(contexts[3],request,alice);
  await device.goto('/games/tic-tac-toe/');
  await menu(device,'My matches');
  await expect(device.getByRole('dialog',{name:'My matches'}).getByText('No matches yet.')).toHaveCount(0);
  await visit(device,board(first));
  await expect(cells(device).nth(1)).toHaveText('X');
  await cells(b).nth(4).click();
  await expect(cells(device).nth(4)).toHaveText('O');
  await cells(device).nth(2).click();
  for(const page of [a,device])await expect(page.getByRole('dialog',{name:'You won!'})).toBeVisible();
  await expect(b.locator('dialog.round-finish[open]')).toBeVisible();

  await b.locator('dialog.round-finish[open]').getByRole('button',{name:'Rematch'}).click();
  await expect.poll(()=>b.url()).not.toContain(board(first).split('match=')[1]);
  await expect.poll(()=>new URL(a.url()).hash,{timeout:10000}).toBe(new URL(b.url()).hash);
  // The other player starts the rematch.
  await cells(b).nth(4).click();
  await expect(cells(a).nth(4)).toHaveText('X');
  // The second match was untouched by all of this.
  await visit(b,board(second));
  await expect(cells(b).nth(8)).toHaveText('X');
  await expect(cells(b).nth(0)).toBeEnabled();
 });
});

test('G18/D9/E3/E4: a signed-in host replaces a lost guest and the board continues',async({browser,baseURL,request})=>{
 await withContexts(browser,baseURL,3,async contexts=>{
  const a=await signIn(contexts[0],request,email());
  const [lost,guest]=[await contexts[1].newPage(),await contexts[2].newPage()];
  const link=await host(a,'connect-four');
  await join(lost,link,'Lost guest');
  await expect(cells(lost).first()).toBeVisible();
  await visit(a,board(link));
  await cells(a).nth(3).click();
  await expect(cells(lost).nth(3)).toHaveAttribute('aria-label',/Row 6: first player disc/);
  // E3: a used link explains itself and admits nobody.
  await join(guest,link,'Someone else');
  await expect(guest.getByRole('dialog',{name:'Join match'}).getByRole('alert')).toBeVisible();
  await expect(cells(guest)).toHaveCount(0);

  await a.getByRole('button',{name:'Game menu'}).click();
  const reinvite=a.locator('#game-options').getByRole('button',{name:'Re-invite guest',exact:true});
  await contexts[0].setOffline(true);
  await expect(reinvite).toBeDisabled();
  await contexts[0].setOffline(false);
  await expect(reinvite).toBeEnabled();
  await reinvite.click();
  await answerConfirm(a,true);
  const field=a.getByRole('dialog',{name:'Re-invite guest'}).getByLabel('Invite link');
  await expect(field).toHaveValue(/&invite=[a-f0-9]{48}&rejoin=1$/);
  const fresh=await field.inputValue();
  await expect(lost.getByText('Match unavailable. Ask the host for a new invitation.',{exact:true})).toBeVisible();
  // The old browser cannot return with its identity or the original link.
  await visit(lost,board(link));
  await expect(cells(lost)).toHaveCount(0);
  await join(lost,link);
  await expect(lost.getByRole('dialog',{name:'Join match'}).getByRole('alert')).toBeVisible();

  // E4: losing the connection on the join form keeps the invitation usable.
  await visit(guest,fresh);
  const dialog=guest.getByRole('dialog',{name:'Join match'});
  await dialog.getByLabel('Nickname').fill('New guest');
  await contexts[2].setOffline(true);
  await expect(dialog.getByRole('button',{name:'Join match'})).toBeDisabled();
  await contexts[2].setOffline(false);
  await dialog.getByRole('button',{name:'Join match'}).click();
  await expect(cells(guest).nth(3)).toHaveAttribute('aria-label',/Row 6: first player disc/);
  await cells(guest).nth(3).click();
  await visit(a,board(link));
  await expect(cells(a).nth(3)).toHaveAttribute('aria-label',/Row 5: second player disc/);
  await expect(a.locator('.match-players')).toContainText('New guest');
 });
});

test('A2/A3/A4/A8: offline play, a timed puzzle and a paused game continue on another device',async({browser,baseURL,request})=>{
 await withContexts(browser,baseURL,2,async contexts=>{
  const address=email();
  const [first,second]=[await signIn(contexts[0],request,address),await signIn(contexts[1],request,address)];
  const state=(page:Page,key:string)=>page.evaluate(k=>{
   // Signed-in saves are kept under an account-specific form of the same key.
   const stored=Object.keys(localStorage).filter(name=>name!==k&&name.endsWith(k));
   if(stored.length!==1)return null;
   return JSON.parse(localStorage.getItem(stored[0])!);
  },key);

  // A8/A2: moves made offline upload after reconnecting, even to a device that slept.
  for(const page of [first,second]){await page.goto('/games/connect-four/');await synced(page);}
  await contexts[1].setOffline(true);
  await contexts[0].setOffline(true);
  await expect(first.locator('.live-save')).toHaveAttribute('data-sync','offline');
  const key='arcade:connectfour:board';
  await first.getByRole('button',{name:/column 4/i}).first().click();
  await expect(first.locator('.connect-grid [aria-label*="computer" i]')).toHaveCount(1);
  const offline=JSON.stringify(await state(first,key));
  expect(offline).toContain('2');
  await contexts[0].setOffline(false);
  await synced(first);
  await contexts[1].setOffline(false);
  await expect.poll(async()=>JSON.stringify(await state(second,key)),{timeout:20000}).toBe(offline);
  await synced(second);

  // A3: elapsed time and entries travel together; time away is not counted.
  await first.goto('/games/sudoku/');
  await synced(first);
  await first.waitForTimeout(3000);
  await first.getByRole('group',{name:'Sudoku board'}).getByRole('button',{name:/empty|blank/i}).first().click();
  await first.keyboard.press('5');
  await expect.poll(async()=>(await state(first,'arcade:sudoku:v1'))?.board.filter(Boolean).length).toBeGreaterThan(0);
  await synced(first);
  await first.goto('/');
  const sudoku=await state(first,'arcade:sudoku:v1');
  expect(sudoku.seconds).toBeGreaterThanOrEqual(2);
  await second.waitForTimeout(3000);
  await second.goto('/games/sudoku/');
  await expect.poll(async()=>JSON.stringify((await state(second,'arcade:sudoku:v1'))?.board),{timeout:20000}).toBe(JSON.stringify(sudoku.board));
  expect((await state(second,'arcade:sudoku:v1')).seconds-sudoku.seconds).toBeLessThan(5);

  // A4: a paused Snake reopens paused and does not move by itself.
  await first.goto('/games/snake/');
  await synced(first);
  await first.getByRole('button',{name:'Start',exact:true}).click();
  await first.waitForTimeout(500);
  await first.getByRole('button',{name:'Pause',exact:true}).click();
  await expect.poll(async()=>(await state(first,'arcade:snake:checkpoint:v1'))?.status).toBe('paused');
  await synced(first);
  const paused=await state(first,'arcade:snake:checkpoint:v1');
  await second.goto('/games/snake/');
  await expect.poll(()=>state(second,'arcade:snake:checkpoint:v1'),{timeout:20000}).toEqual(paused);
  await expect(second.getByRole('button',{name:'Resume',exact:true})).toBeVisible();
  await second.waitForTimeout(1000);
  expect(await state(second,'arcade:snake:checkpoint:v1')).toEqual(paused);
 });
});

test('E6/E7/E8: keyboard email sign-in returns to the game, on another device and after a bad attempt',async({browser,baseURL,request})=>{
 await withContexts(browser,baseURL,2,async contexts=>{
  const address=email();
  for(const context of contexts)await routeAuth(context,request);
  const page=await contexts[0].newPage();
  await page.goto('/games/reversi/');
  await page.getByRole('button',{name:'Sign In',exact:true}).click();
  const field=page.getByLabel('Email address');
  await field.fill('not-an-address');
  await field.press('Enter');
  await expect(page.getByText('Check your email for the link.')).toHaveCount(0);
  expect(await emailedCode(request,address)).toBeUndefined();
  const sent=page.waitForRequest(/accounts:sendOobCode/);
  await field.fill(address);
  await field.press('Enter');
  await expect(page.getByText('Check your email for the link.')).toBeVisible();
  const next=new URL((await sent).postDataJSON().continueUrl);
  const link=async()=>{
   const url=new URL(next);
   url.searchParams.set('mode','signIn');url.searchParams.set('apiKey','local-test');
   url.searchParams.set('oobCode',(await emailedCode(request,address))!);
   return url.href;
  };
  // E7: open it on a device that never requested it. E8: correct a wrong address there.
  const other=await contexts[1].newPage();
  await other.goto(await link());
  const confirm=other.getByLabel('Email address');
  await confirm.fill('someone-else@example.test');
  await confirm.press('Enter');
  await expect(other.getByRole('alert')).toBeVisible();
  await confirm.fill(address);
  await confirm.press('Enter');
  await expect(other.getByText('You’re signed in.')).toBeVisible();
  await other.getByRole('link',{name:'Return to game'}).click();
  await expect(other).toHaveURL(/\/games\/reversi\/$/);
  await expect(other.getByRole('button',{name:'Profile',exact:true})).toBeVisible();
  // The used link is refused, and a new one works.
  await page.goto(await link());
  await page.getByRole('button',{name:'Continue'}).click();
  await expect(page.getByRole('alert')).toContainText('expired or was already used');
  await page.goto('/games/reversi/');
  await page.getByRole('button',{name:'Sign In',exact:true}).click();
  await page.getByLabel('Email address').fill(address);
  await page.getByLabel('Email address').press('Enter');
  await expect(page.getByText('Check your email for the link.')).toBeVisible();
  await page.goto(await link());
  await page.getByRole('button',{name:'Continue'}).click();
  await expect(page.getByText('You’re signed in.')).toBeVisible();
 });
});

// D1-D5, D8: a signed-in host, a guest opponent, and the host's second device,
// which finds the match without its link.
const choice=(page:Page,name:string)=>page.locator('.match-pilot').getByRole('button',{name,exact:true}).click();
const games:{id:string;game:string;title:string;board:string;first:(a:Page)=>Promise<void>;finish:(a:Page,b:Page)=>Promise<void>}[]=[
 {id:'D2',game:'connect-four',title:'Connect Four',board:'.match-board button',
  first:a=>cells(a).nth(0).click(),
  finish:async(a,b)=>{for(const [page,column,row] of [[b,1,5],[a,0,4],[b,1,4],[a,0,3],[b,1,3],[a,0,2]] as const){
   await cells(page).nth(column).click();
   await expect(cells(page).nth(column)).toHaveAttribute('aria-label',new RegExp(`Row ${row+1}: `));
  }}},
 {id:'D3/D8',game:'reversi',title:'Reversi',board:'.match-board button',
  first:a=>a.locator('.match-board button:not([aria-disabled])').first().click(),
  finish:async(a,b)=>{
   for(const page of [b,a,b])await page.locator('.match-board button:not([aria-disabled])').first().click();
   await expect(a.locator('.match-board button:not([aria-disabled])').first()).toBeVisible();
   await menu(b,'Resign');await answerConfirm(b,false);
   await expect(a.locator('dialog.round-finish[open]')).toHaveCount(0);
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'I11',game:'ultimate-tic-tac-toe',title:'Ultimate Tic-Tac-Toe',board:'.utt-cell',
  first:async a=>{await a.locator('.match-pilot .utt-cell').nth(40).click();},
  finish:async(a,b)=>{
   await expect(b.locator('.match-pilot .arc-message')).toContainText('Play in the center board.');
   await b.locator('.match-pilot .utt-cell').nth(36).click();
   await expect(a.locator('.match-pilot .arc-message')).toHaveText('Opponent played row 1, column 1 of the center board. Play in the top-left board.');
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'I04',game:'chess',title:'Chess',board:'.chess-cell',
  first:async a=>{for(const at of ['e2','e4'])await a.locator(`.match-pilot .chess-cell[aria-label^="${at}"]`).click();},
  finish:async(a,b)=>{
   await expect(b.locator('.match-pilot .arc-message')).toHaveText('Opponent: pawn to e4. Your turn.');
   for(const at of ['e7','e5'])await b.locator(`.match-pilot .chess-cell[aria-label^="${at}"]`).click();
   await expect(a.locator('.match-pilot .arc-message')).toHaveText('Opponent: pawn to e5. Your turn.');
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'I03',game:'checkers',title:'Checkers',board:'.check-cell',
  first:async a=>{for(const at of [40,33])await a.locator('.match-pilot .check-cell').nth(at).click();},
  finish:async(a,b)=>{
   // Each side has its own pieces at the bottom, so both play the same squares.
   await expect(b.locator('.match-pilot .arc-message')).toContainText('Your turn');
   for(const at of [40,33])await b.locator('.match-pilot .check-cell').nth(at).click();
   await expect(a.locator('.match-pilot .arc-message')).toHaveText('Opponent moved to row 4, column 7. Your turn.');
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'I03',game:'yahtzee',title:'Yahtzee',board:'.yh-dice button',
  first:async a=>{await a.locator('.match-pilot .yh-roll').click();await expect(a.locator('.match-pilot .arc-message')).toContainText('hold or score');await a.locator('.yh-card[data-own] .yh-scores').getByRole('button',{name:/^Chance/}).click();},
  finish:async(a,b)=>{
   await expect(b.locator('.match-pilot .arc-message')).toContainText('in Chance');
   await b.locator('.match-pilot .yh-roll').click();
   await expect(a.locator('.match-pilot .arc-message')).toContainText('2 rolls left');
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'I03',game:'battleship',title:'Battleship',board:'.ex-fleet-grid button',
  first:async a=>{await choice(a,'Randomize');await a.locator('.match-pilot .fleet-ready').click();},
  finish:async(a,b)=>{
   await expect(b.locator('.match-pilot')).toContainText('is ready.');
   await choice(b,'Randomize');await b.locator('.match-pilot .fleet-ready').click();
   await expect(a.locator('.match-pilot .arc-message')).toContainText('Your turn');
   await a.locator('.enemy-fleet button').first().click();
   await expect(b.locator('.match-pilot .arc-message')).toContainText('Your turn');
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'I03',game:'memory',title:'Memory',board:'.memory-tile',
  first:a=>a.locator('.match-pilot .memory-tile').first().click(),
  finish:async(a,b)=>{
   await expect(b.locator('.match-pilot .arc-message')).toContainText('turned over');
   await a.locator('.match-pilot .memory-tile').nth(1).click();
   await expect(b.locator('.match-pilot .memory-tile').nth(1)).not.toHaveAccessibleName(/face down/);
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'I03',game:'uno',title:'Uno',board:'.ex-uno-hand button',
  first:a=>a.locator('.match-pilot').getByRole('button',{name:'Draw one'}).click(),
  finish:async(a,b)=>{
   await expect(b.locator('.match-pilot .arc-message')).toContainText('drew a card');
   await expect(a.locator('.match-pilot .ex-uno-hand button')).toHaveCount(8);
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'I03',game:'dominoes',title:'Dominoes',board:'.dom-hand button',
  // Either seat can hold the highest double. Only that seat can open.
  first:async a=>{
   await expect(a.locator('.match-pilot .dom-hand button')).toHaveCount(7);
   if(await a.locator('.match-pilot .dom-hand .fits').count())await a.locator('.match-pilot .dom-hand .fits').first().click();
  },
  finish:async(a,b)=>{
   await expect(b.locator('.match-pilot .dom-hand button').first()).toBeVisible();
   if(!await b.locator('.match-pilot .dom-chain .dom-tile').count())await b.locator('.match-pilot .dom-hand .fits').first().click();
   await expect(a.locator('.match-pilot .dom-chain .dom-tile')).toHaveCount(1);
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'I03',game:'mancala',title:'Mancala',board:'.ex-mancala-line button',
  first:a=>a.locator('.match-pilot').getByRole('button',{name:/^Your pit 1,/}).click(),
  finish:async(a,b)=>{
   await expect(b.locator('.match-pilot .arc-message')).toContainText('from their pit 6. Your turn.');
   await b.locator('.match-pilot').getByRole('button',{name:/^Your pit 1,/}).click();
   await expect(a.locator('.match-pilot .arc-message')).toContainText('from their pit 6. Your turn.');
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'I05',game:'chinese-checkers',title:'Chinese Checkers',board:'.cc-board [role=button]',
  first:async a=>{await a.locator('.match-pilot [data-hole="5,-1,-4"]').click();await a.locator('.match-pilot [data-hole="4,0,-4"]').click();},
  finish:async(a,b)=>{
   await expect(b.locator('.match-pilot .arc-message')).toContainText('Select one of your checkers.');
   await b.locator('.match-pilot [data-hole="5,-1,-4"]').click();await b.locator('.match-pilot [data-hole="4,0,-4"]').click();
   await expect(a.locator('.match-pilot .arc-message')).toContainText('Select one of your checkers.');
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'I05',game:'tonk',title:'Tonk',board:'.tonk-hand button',
  first:async()=>{},
  finish:async(a,b)=>{await expect(a.locator('.match-pilot .tonk-hand button')).toHaveCount(5);await menu(b,'Resign');await answerConfirm(b,true);}},
 {id:'I16',game:'gin-rummy',title:'Gin Rummy',board:'.gin-hand button',
  // Either seat can start.
  first:async a=>{
   await expect(a.locator('.match-pilot .gin-hand button')).toHaveCount(10);
   if(await a.locator('.match-pilot [data-ready]').count()){await a.locator('.match-pilot').getByRole('button',{name:/^Draw stock/}).click();await expect(a.locator('.match-pilot .gin-hand button')).toHaveCount(11);}
  },
  finish:async(a,b)=>{
   await expect(b.locator('.match-pilot .gin-hand button')).toHaveCount(10);
   if(await b.locator('.match-pilot [data-ready]').count())await b.locator('.match-pilot').getByRole('button',{name:/^Draw stock/}).click();
   await expect(a.locator('.match-pilot .ex-back-card').last()).toHaveAccessibleName('Draw stock · 30 cards');
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'I13',game:'cribbage',title:'Cribbage',board:'.crib-hand button',
  first:async a=>{
   const own=a.locator('.match-pilot .crib-hand button');
   await own.nth(0).click();await own.nth(1).click();await choice(a,'Send two to crib');await expect(own).toHaveCount(4);
  },
  finish:async(a,b)=>{
   const own=b.locator('.match-pilot .crib-hand button');
   await expect(b.locator('.match-pilot .arc-message')).toContainText('has sent two cards.');
   await own.nth(0).click();await own.nth(1).click();await choice(b,'Send two to crib');
   await expect(a.locator('.match-pilot .arc-message')).toContainText('The starter is the');
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'I03',game:'farkle',title:'Farkle',board:'.dice-tray',
  first:a=>a.locator('.match-pilot .ex-actions').getByRole('button',{name:/^Roll/}).click(),
  finish:async(a,b)=>{
   // Six dice can lose the turn at once; both players then see the losing roll.
   await expect(b.locator('.match-pilot .arc-message')).toContainText(/rolled \d, \d, \d, \d, \d, \d\./);
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'I03',game:'backgammon',title:'Backgammon',board:'.bg-point',
  // Either seat can win the roll for the start. Only that seat can move.
  first:async a=>{
   await expect(a.locator('.match-pilot .arc-message')).toContainText('with these dice');
   if(await a.locator('.match-pilot .bg-point.legal').count())await playTurn(a);
  },
  finish:async(a,b)=>{
   await expect(b.locator('.match-pilot .bg-point').first()).toBeVisible();
   if(await b.locator('.match-pilot .arc-message').getByText('so you start').count())await playTurn(b);
   for(const page of [a,b])await expect(page.locator('.match-pilot .bg-point[data-to]').first()).toBeVisible();
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'I03',game:'go-fish',title:'Go Fish',board:'.fish-rank',
  first:async a=>{
   const text=a.locator('.match-pilot .arc-message');
   await expect(text).toContainText('for a rank you hold');
   // Ask until the turn passes.
   for(let asks=0;asks<40&&!await text.getByText('Waiting for opponent').count();asks++){
    const before=await text.textContent();
    await a.locator('.match-pilot .fish-rank').first().click();
    // "Sending…" shows while the ask is on its way. Only the text after it tells whose turn it is.
    await expect.poll(async()=>{const now=await text.textContent();return now!==before&&!now!.includes('Sending…');},{timeout:20000}).toBe(true);
   }
  },
  finish:async(a,b)=>{
   await expect(b.locator('.match-pilot .arc-message')).toContainText('asked for',{timeout:20000});
   await menu(b,'Resign');await answerConfirm(b,true);
  }},
 {id:'D4',game:'hangman',title:'Hangman',board:'.hm-word, .hm-letters, [aria-label="Letters"] button',
  first:async a=>{await a.getByLabel('Secret word or phrase').fill('CAT NAP');await choice(a,'Set word or phrase');},
  finish:async(a,b)=>{
   // The word is never sent to the guesser, only its shape and the letters found.
   expect(await b.evaluate(()=>document.body.textContent)).not.toContain('CAT NAP');
   for(const letter of 'ZCATNP')await b.getByRole('group',{name:'Letters'}).getByRole('button',{name:letter,exact:true}).click();
  }},
 {id:'D5',game:'rock-paper-scissors',title:'Rock, Paper, Scissors',board:'.duel',
  first:a=>choice(a,'Rock'),
  finish:async(a,b)=>{
   await expect(b.locator('.match-pilot .duel')).not.toContainText(/rock/i);
   await choice(b,'Scissors');
  }},
];
for(const plan of games){
 test(plan.id+': '+plan.title+' recovers on the host’s second device, finishes for both players and rematches',async({browser,baseURL,request})=>{
  await withContexts(browser,baseURL,3,async contexts=>{
   const address=email();
   const a=await signIn(contexts[0],request,address),guest=await contexts[1].newPage();
   const link=await host(a,plan.game);
   await join(guest,link,'Guest');
   await expect(guest.locator('.match-players')).toBeVisible();
   await visit(a,board(link));
   await expect(a.locator('.match-players')).toContainText('Guest');
   await plan.first(a);
   const second=await signIn(contexts[2],request,address);
   await second.goto('/games/'+plan.game+'/');
   await menu(second,'My matches');
   await second.getByRole('dialog',{name:'My matches'}).getByRole('button',{name:/Guest/}).first().click();
   await expect.poll(()=>new URL(second.url()).hash).toBe(new URL(board(link)).hash);
   // Marks for the last move stay with the device that saw the move; everything else must match.
   const shown=(page:Page)=>page.locator('.match-pilot').locator(plan.board).evaluateAll(all=>all.map(node=>(node.getAttribute('aria-label')??'').replace(/, (last disc|last move|just flipped)/,'')+node.textContent));
   await expect.poll(async()=>(await shown(second)).length).toBeGreaterThan(0);
   await expect.poll(()=>shown(second)).toEqual(await shown(a));
   await guest.reload();
   await expect(guest.locator('.match-players')).toBeVisible();
   await plan.finish(second,guest);
   const finished=(page:Page)=>expect(page.locator('dialog.round-finish[open]')).toBeVisible({timeout:10000});
   for(const page of [a,second,guest])await finished(page);
   await guest.locator('dialog.round-finish[open]').getByRole('button',{name:'Rematch'}).click();
   await expect.poll(()=>new URL(guest.url()).hash).not.toBe(new URL(board(link)).hash);
   for(const page of [a,second])await expect.poll(()=>new URL(page.url()).hash,{timeout:10000}).toBe(new URL(guest.url()).hash);
  });
 });
}

test('C2/G16/I30: results, daily status and computer speed reach another device once',async({browser,baseURL,request})=>{
 await withContexts(browser,baseURL,2,async contexts=>{
  const address=email(),first=await signIn(contexts[0],request,address);
  const total=async(page:Page)=>(await page.locator('.scoreboard strong').allTextContents()).reduce((sum,n)=>sum+Number(n),0);
  await first.goto('/games/tic-tac-toe/');
  await synced(first);
  const open=first.locator('.board .cell:not([aria-disabled])'),result=first.locator('dialog.round-finish[open]');
  while(!await result.isVisible()){
   await open.first().click();
   await expect.poll(async()=>await result.isVisible()||await open.count()>0).toBe(true);
  }
  expect(await total(first)).toBe(1);
  await first.reload();
  await expect(result).toBeVisible();
  const daily=async(page:Page)=>{
   await page.goto('/games/wordle/');
   await synced(page);
   await page.getByRole('button',{name:'Game menu'}).click();
   return page.locator('#game-options .daily-action');
  };
  const today=await daily(first);
  await expect(today).toContainText('Not tried');
  await today.click();
  await expect(await daily(first)).toContainText('Started');
  await first.goto('/');
  await first.getByRole('button',{name:'Settings',exact:true}).click();
  await first.getByRole('button',{name:/Computer speed:/}).click();
  await first.getByRole('listbox',{name:'Computer speed'}).getByRole('option',{name:/^Fast/}).click();
  await expect(first.getByRole('button',{name:/Computer speed: Fast/})).toBeVisible();

  const second=await signIn(contexts[1],request,address);
  await second.goto('/games/tic-tac-toe/');
  await expect.poll(()=>total(second),{timeout:20000}).toBe(1);
  // The finished board arrives without being scored again on either device.
  await expect(second.locator('dialog.round-finish[open]')).toBeVisible();
  await second.reload();await second.waitForTimeout(2000);
  expect(await total(second)).toBe(1);
  await expect(await daily(second)).toContainText('Started',{timeout:20000});
  await second.goto('/');
  await second.getByRole('button',{name:'Settings',exact:true}).click();
  await expect(second.getByRole('button',{name:/Computer speed: Fast/})).toBeVisible({timeout:20000});
  await first.goto('/games/tic-tac-toe/');await synced(first);
  expect(await total(first)).toBe(1);
 });
});
