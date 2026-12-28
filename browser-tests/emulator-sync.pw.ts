import {test,expect,type BrowserContext,type APIRequestContext} from '@playwright/test';
import {randomUUID} from 'node:crypto';
const auth='http://127.0.0.1:9099';
const project='demo-arcade-acceptance';
async function signIn(context:BrowserContext,request:APIRequestContext,email:string){
 // Route real Firebase SDK Auth requests to the local emulator. Never send to Google.
 await context.route('https://identitytoolkit.googleapis.com/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  const result=await request.fetch(auth+'/identitytoolkit.googleapis.com'+url.pathname+url.search,{method:req.method(),data:req.postData()??undefined,headers:{'content-type':'application/json'}});
  await route.fulfill({response:result});
 });
 await context.route('https://securetoken.googleapis.com/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  const result=await request.fetch(auth+'/securetoken.googleapis.com'+url.pathname+url.search,{method:req.method(),data:req.postData()??undefined,headers:{'content-type':'application/x-www-form-urlencoded'}});
  await route.fulfill({response:result});
 });
 const send=await request.post(auth+'/identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=local-test',{data:{requestType:'EMAIL_SIGNIN',email,continueUrl:'http://127.0.0.1:4173/auth/email-link/',canHandleCodeInApp:true}});
 expect(send.ok()).toBe(true);
 const list=await request.get(auth+'/emulator/v1/projects/'+project+'/oobCodes');
 expect(list.ok()).toBe(true);
 const codes=(await list.json()).oobCodes.filter((code:{email:string})=>code.email===email);
 const code=codes.at(-1)?.oobCode;
 expect(code).toBeTruthy();
 const page=await context.newPage();
 await page.goto('/auth/email-link/?mode=signIn&oobCode='+encodeURIComponent(code)+'&apiKey=local-test');
 await page.getByLabel('Email address').fill(email);
 await page.getByRole('button',{name:'Continue'}).click();
 await expect(page.getByText('You’re signed in.')).toBeVisible();
 return page;
}
test('A1/A5/A6/A7: real emulator devices sync, resolve offline divergence and isolate accounts',async({browser,baseURL,request})=>{
 test.skip(process.env.ARCADE_EMULATOR_BROWSER!=='1','Run only in the isolated emulator browser job');
 test.setTimeout(120000);
 const contexts=await Promise.all(Array.from({length:3},()=>browser.newContext({baseURL,serviceWorkers:'block'})));
 const email=randomUUID()+'@example.test';
 try{
  const first=await signIn(contexts[0],request,email);
  const second=await signIn(contexts[1],request,email);
  const stranger=await signIn(contexts[2],request,randomUUID()+'@example.test');
  for(const p of [first,second,stranger]){
   await p.goto('/games/tic-tac-toe/');
   await expect(p.locator('.live-save')).toHaveText('Synced',{timeout:15000});
  }
  await first.locator('.cell:enabled').first().click();
  await expect(first.locator('.cell.computer')).toHaveCount(1);
  await expect(second.locator('.cell.computer')).toHaveCount(1,{timeout:20000});
  expect(await second.locator('.cell').allTextContents()).toEqual(await first.locator('.cell').allTextContents());
  await expect(stranger.locator('.cell.human')).toHaveCount(0);
  await second.reload();
  await expect(second.locator('.cell.human')).toHaveCount(1);
  await expect(second.locator('.live-save')).toHaveText('Synced');
  await expect(first.locator('.live-save')).toHaveText('Synced');
  // Diverge through actual offline gameplay and a separate online turn.
  await contexts[0].setOffline(true);
  await expect(first.locator('.live-save')).toHaveAttribute('data-sync','offline');
  await first.locator('.cell:enabled').first().click();
  await expect(first.locator('.cell.computer')).toHaveCount(2);
  const offlineBoard=await first.locator('.cell').allTextContents();
  await second.locator('.cell:enabled').last().click();
  await expect(second.locator('.cell.computer')).toHaveCount(2);
  await expect(second.locator('.live-save')).toHaveText('Synced',{timeout:15000});
  expect(await second.locator('.cell').allTextContents()).not.toEqual(offlineBoard);
  await contexts[0].setOffline(false);
  await expect(first.locator('.live-save')).toHaveAttribute('data-sync','conflict',{timeout:20000});
  expect(await first.locator('.cell').allTextContents()).toEqual(offlineBoard);
  await first.getByRole('banner').getByRole('button',{name:'Profile',exact:true}).click();
  await first.getByRole('button',{name:'Keep this device’s game'}).click();
  await expect(first.locator('.live-save')).toHaveText('Synced',{timeout:20000});
  await expect.poll(()=>second.locator('.cell').allTextContents(),{timeout:20000}).toEqual(offlineBoard);
  await expect(second.locator('.live-save')).toHaveText('Synced');
  await expect(stranger.locator('.cell.human')).toHaveCount(0);
 }finally{await Promise.all(contexts.map(c=>c.close()));}
});

test('AR-022.1: edit a display name, reconcile conflicts and isolate other accounts',async({browser,baseURL,request})=>{
 test.skip(process.env.ARCADE_EMULATOR_BROWSER!=='1','Run only in the isolated emulator browser job');
 test.setTimeout(120000);
 const contexts=await Promise.all([360,1280,768].map(width=>browser.newContext({baseURL,serviceWorkers:'block',viewport:{width,height:800}})));
 const email=randomUUID()+'@example.test';
 try{
  const first=await signIn(contexts[0],request,email),second=await signIn(contexts[1],request,email),other=await signIn(contexts[2],request,randomUUID()+'@example.test');
  const open=async(page:typeof first)=>{
   await page.goto('/');
   await page.getByRole('button',{name:'Profile',exact:true}).click();
   await expect(page.getByRole('button',{name:'Edit display name'})).toBeEnabled();
  };
  const editor=(page:typeof first)=>page.getByRole('region',{name:'Arcade display name'});
  await open(first);await open(second);await open(other);
  await expect(editor(first).getByText('Player',{exact:true})).toBeVisible();
  await editor(first).getByRole('button',{name:'Edit display name'}).click();
  await editor(second).getByRole('button',{name:'Edit display name'}).click();
  await editor(first).getByLabel('Display name').fill('  María  李  ');
  await editor(first).getByRole('button',{name:'Save',exact:true}).click();
  await expect(editor(first).getByText('María 李',{exact:true})).toBeVisible();
  await editor(second).getByLabel('Display name').fill('Stale edit');
  await editor(second).getByRole('button',{name:'Save',exact:true}).click();
  await expect(editor(second).getByRole('status')).toContainText('changed on another device');
  await editor(second).getByRole('button',{name:'Refresh display name'}).click();
  await expect(editor(second).getByText('María 李',{exact:true})).toBeVisible();
  await expect(editor(other).getByText('Player',{exact:true})).toBeVisible();
  await contexts[0].setOffline(true);
  await expect(editor(first).getByRole('button',{name:'Edit display name'})).toBeDisabled();
  await expect(editor(first).getByRole('status')).toContainText('Offline');
  await contexts[0].setOffline(false);
  await expect(editor(first).getByRole('button',{name:'Edit display name'})).toBeEnabled();
  await editor(first).getByRole('button',{name:'Edit display name'}).click();
  await editor(first).getByLabel('Display name').fill('Bad@name');
  await editor(first).getByRole('button',{name:'Save',exact:true}).click();
  await expect(editor(first).getByRole('status')).toContainText('without email addresses');
  await editor(first).getByRole('button',{name:'Cancel'}).click();
  await expect(editor(first).getByText('María 李',{exact:true})).toBeVisible();
  await first.getByRole('button',{name:'Sign out',exact:true}).click();
  await expect(editor(first)).toHaveCount(0);
 }finally{await Promise.all(contexts.map(c=>c.close()));}
});

test('AR-022.2: account display names preview and appear on new Match seats',async({browser,baseURL,request})=>{
 test.skip(process.env.ARCADE_EMULATOR_BROWSER!=='1','Run only in the isolated emulator browser job');
 test.setTimeout(120000);
 const contexts=await Promise.all([360,1280].map(width=>browser.newContext({baseURL,serviceWorkers:'block',viewport:{width,height:800}})));
 try{
  const host=await signIn(contexts[0],request,randomUUID()+'@example.test');
  const other=await signIn(contexts[1],request,randomUUID()+'@example.test');
  for(const [page,name] of [[host,'María 李'],[other,'Friend Name']] as const){
   await page.goto('/');
   await page.getByRole('button',{name:'Profile',exact:true}).click();
   await page.getByRole('button',{name:'Edit display name'}).click();
   await page.getByLabel('Display name',{exact:true}).fill(name);
   await page.getByRole('region',{name:'Arcade display name'}).getByRole('button',{name:'Save',exact:true}).click();
   await expect(page.getByRole('region',{name:'Arcade display name'}).getByText(name,{exact:true})).toBeVisible();
   await page.getByRole('button',{name:'Close profile',exact:true}).click();
  }
  await host.getByRole('button',{name:'Play a friend',exact:true}).click();
  const picker=host.getByRole('dialog',{name:'Play a friend'});
  await expect(picker.getByText('María 李',{exact:true})).toBeVisible();
  await picker.getByRole('button',{name:'Create match'}).click();
  const invite=host.getByRole('dialog',{name:'Invite a friend'}).getByLabel('Invite link');
  await expect(invite).toHaveValue(/&invite=/);
  await other.goto(await invite.inputValue());
  const join=other.getByRole('dialog',{name:'Join match'});
  await expect(join.getByText('Friend Name',{exact:true})).toBeVisible();
  await join.getByRole('button',{name:'Join match'}).click();
  await expect(other.locator('.match-players')).toHaveText('María 李 vs Friend Name');
  await expect(host.locator('.match-players')).toHaveText('María 李 vs Friend Name');
 }finally{await Promise.all(contexts.map(c=>c.close()));}
});
