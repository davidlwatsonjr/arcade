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
