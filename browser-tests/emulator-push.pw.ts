import {test,expect,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {installPushDevice,pushOwner,sentPushes,signIn} from './fixtures/emulator';

test.beforeEach(()=>{
 test.skip(process.env.ARCADE_EMULATOR_BROWSER!=='1','Run only in the isolated emulator browser job');
 test.setTimeout(120000);
});
const email=()=>randomUUID()+'@example.test';
const binding=(page:Page)=>page.evaluate(()=>JSON.parse(localStorage.getItem('arcade:push-device')??'null') as {token:string;pending?:true}|null);
async function notificationSettings(page:Page){
 await page.goto('/');
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await page.getByRole('tab',{name:'Gameplay'}).click();
}
async function turnOn(page:Page){
 await notificationSettings(page);
 await page.getByRole('button',{name:'Turn on for this browser'}).click();
 await expect(page.getByRole('button',{name:'Turn off on this browser'})).toBeVisible();
 return (await binding(page))!.token;
}
async function signOut(page:Page){
 await page.goto('/');
 await page.getByRole('button',{name:'Profile',exact:true}).click();
 await page.getByRole('button',{name:'Sign out',exact:true}).click();
 await expect(page.getByRole('button',{name:'Sign In',exact:true})).toBeEnabled();
}

test('F1/F3/F5: every enabled device is notified, and a sign-out moves none of them to the next account',async({browser,baseURL,request})=>{
 const contexts=await Promise.all(Array.from({length:3},()=>browser.newContext({baseURL,serviceWorkers:'block'})));
 const alice=email(),bob=email();
 try{
  await Promise.all(contexts.map(installPushDevice));
  const phone=await signIn(contexts[0],request,alice);
  const tablet=await signIn(contexts[1],request,alice);
  const opponent=await signIn(contexts[2],request,bob);
  const phoneToken=await turnOn(phone),tabletToken=await turnOn(tablet);
  expect(phoneToken).not.toBe(tabletToken);

  await opponent.goto('/games/tic-tac-toe/');
  await opponent.getByRole('button',{name:'Game menu'}).click();
  await opponent.getByRole('button',{name:'Play a friend',exact:true}).click();
  await opponent.getByRole('button',{name:'Create match'}).click();
  const invite=opponent.getByRole('dialog',{name:'Invite a friend'}).getByLabel('Invite link');
  await expect(invite).toHaveValue(/&invite=/);
  await tablet.goto(await invite.inputValue());
  await tablet.getByRole('button',{name:'Join match'}).click();
  await expect(tablet.locator('.match-board')).toBeVisible();
  const match=/match=([0-9a-f-]{36})/.exec(tablet.url())![1],url='/games/tic-tac-toe/#match='+match;
  const move=async(page:Page,cell:number)=>{
   await page.goto('/');await page.goto(url);
   const button=page.locator('.match-board button').nth(cell);
   await button.click();
   await expect(button).toHaveText(/[XO]/);
   await page.goto('/');
  };
  await tablet.goto('/');
  await move(opponent,0);
  await expect.poll(async()=>(await sentPushes(request,match)).sort()).toEqual([phoneToken,tabletToken].sort());

  await signOut(phone);
  await expect.poll(()=>pushOwner(request,phoneToken)).toBeNull();
  expect(await binding(phone)).toBeNull();
  await move(tablet,1);
  await move(opponent,2);
  await expect.poll(async()=>(await sentPushes(request,match)).slice(2)).toEqual([tabletToken]);

  // The same phone now belongs to the opponent's account.
  await signIn(contexts[0],request,bob);
  const reused=await turnOn(phone);
  await move(tablet,3);
  await expect.poll(async()=>(await sentPushes(request,match)).slice(3)).toEqual([reused]);
  await move(opponent,4);
  await expect.poll(async()=>(await sentPushes(request,match)).slice(4)).toEqual([tabletToken]);

  // F3: opting out on one device leaves the other account's device alone.
  await notificationSettings(phone);
  await phone.getByRole('button',{name:'Turn off on this browser'}).click();
  await expect(phone.getByRole('button',{name:'Turn on for this browser'})).toBeEnabled();
  expect(await pushOwner(request,reused)).toBeNull();
  expect(await pushOwner(request,tabletToken)).toMatch(/^account-/);
 }finally{await Promise.all(contexts.map(c=>c.close()));}
});

test('F5: signing out turns a device off even if its enable reply was lost or its first turn-off failed',async({browser,baseURL,request})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block'});
 try{
  await installPushDevice(context);
  const page=await signIn(context,request,email());
  await notificationSettings(page);
  await context.route('**/v1/pilot/push',async route=>{
   if(route.request().method()==='POST')await route.fetch();
   else return route.continue();
   await route.abort();
  });
  await page.getByRole('button',{name:'Turn on for this browser'}).click();
  await expect(page.getByText('Could not update browser notifications.')).toBeVisible();
  await expect(page.getByRole('button',{name:'Turn on for this browser'})).toBeEnabled();
  const saved=await binding(page);
  expect(saved?.pending).toBe(true);
  expect(await pushOwner(request,saved!.token)).toMatch(/^account-/);
  await context.unroute('**/v1/pilot/push');

  let attempts=0;
  await context.route('**/v1/pilot/push',route=>{
   if(route.request().method()==='POST')attempts++;
   return route.abort();
  });
  await signOut(page);
  await expect.poll(()=>attempts).toBeGreaterThan(0);
  expect(await pushOwner(request,saved!.token)).toMatch(/^account-/);
  await context.unroute('**/v1/pilot/push');
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect.poll(()=>pushOwner(request,saved!.token)).toBeNull();
  await expect.poll(()=>binding(page)).toBeNull();
 }finally{await context.close();}
});

test('F5: signing out in another tab while notifications are turning on leaves the device off',async({browser,baseURL,request})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block'});
 try{
  await installPushDevice(context);
  const page=await signIn(context,request,email());
  await notificationSettings(page);
  let token='',release=()=>{};
  const held=new Promise<void>(resolve=>{release=resolve;});
  const types:string[]=[];
  await page.route('**/v1/pilot/push',async route=>{
   if(route.request().method()!=='POST')return route.continue();
   const body=route.request().postDataJSON() as {type:string;token:string};
   types.push(body.type);
   if(body.type==='enable'){token=body.token;await held;}
   await route.continue();
  });
  await page.getByRole('button',{name:'Turn on for this browser'}).click();
  await expect.poll(()=>token).not.toBe('');
  const other=await context.newPage();
  await signOut(other);
  await expect(page.getByRole('button',{name:'Profile',exact:true})).toHaveCount(0);
  release();
  await expect.poll(()=>types).toEqual(['enable','disable']);
  await expect.poll(()=>pushOwner(request,token)).toBeNull();
  await expect.poll(()=>binding(page)).toBeNull();
 }finally{await context.close();}
});
