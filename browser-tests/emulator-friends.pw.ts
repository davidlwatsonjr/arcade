import {test,expect,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {installPushDevice,sentPushes,signIn} from './fixtures/emulator';

test.beforeEach(()=>{
 test.skip(process.env.ARCADE_EMULATOR_BROWSER!=='1','Run only in the isolated emulator browser job');
 test.setTimeout(120000);
});
const panel=(page:Page)=>page.getByRole('dialog',{name:'Friends',exact:true});
const status=(page:Page)=>panel(page).locator('.friend-status');
async function open(page:Page){await page.goto('/');await page.goto('/#friends');await expect(panel(page)).toBeVisible();}
async function setUp(page:Page,name:string,choice:RegExp){
 await open(page);
 await expect(panel(page).getByLabel('Display name')).toBeEnabled();
 await panel(page).getByLabel('Display name').fill(name);
 await panel(page).getByRole('radio',{name:choice}).check();
 await panel(page).getByRole('button',{name:'Save and continue'}).click();
 await expect(panel(page).getByLabel('Their Arcade sign-in email')).toBeEnabled();
}
async function request(page:Page,email:string){
 await panel(page).getByLabel('Their Arcade sign-in email').fill(email);
 await panel(page).getByRole('button',{name:'Send request'}).click();
 await expect(status(page)).toContainText('Request sent.');
}

test('AR-022: request, accept, invite, play and remove between real accounts',async({browser,baseURL,request:http})=>{
 const contexts=await Promise.all([360,1280,768].map(width=>browser.newContext({baseURL,serviceWorkers:'block',viewport:{width,height:800}})));
 const emails=Array.from({length:3},()=>randomUUID()+'@example.test');
 try{
  await installPushDevice(contexts[1]);
  const [ana,ben,cy]=await Promise.all(contexts.map((context,index)=>signIn(context,http,emails[index])));
  await Promise.all([setUp(ana,'Ana',/^No one/),setUp(ben,'Ben',/^People who know/),setUp(cy,'Cy',/^No one/)]);
  // Ben opts in to notifications on this device.
  await ben.goto('/');
  await ben.getByRole('button',{name:'Settings',exact:true}).click();
  await ben.getByRole('tab',{name:'Gameplay'}).click();
  await ben.getByRole('button',{name:'Turn on for this browser'}).click();
  await expect(ben.getByRole('button',{name:'Turn off on this browser'})).toBeVisible();

  // The sender sees the same thing for a player who opted out and one who did not.
  await request(ana,emails[2]);
  await request(ana,emails[1]);
  await expect(panel(ana).getByRole('region',{name:'Waiting for an answer'}).getByRole('listitem')).toHaveCount(2);
  await open(cy);
  await expect(panel(cy).getByText('No friends yet.')).toBeVisible();
  await expect(panel(cy).getByRole('region',{name:'Friend requests'})).toHaveCount(0);
  await open(ben);
  await panel(ben).getByRole('button',{name:'Accept Ana'}).click();
  await expect(status(ben)).toHaveText('Ana is now a friend.');
  await open(ana);
  await expect(panel(ana).getByRole('region',{name:'Your friends'})).toContainText('Ben');

  await panel(ana).getByRole('button',{name:'Play Ben'}).click();
  const play=ana.getByRole('dialog',{name:'Play a friend'});
  await play.getByRole('button',{name:/^Game/}).click();
  await play.getByRole('option',{name:'Tic-Tac-Toe',exact:true}).click();
  await play.getByRole('button',{name:'Send invitation'}).click();
  await expect(play.getByRole('status')).toContainText('invitation sent to Ben');
  await play.getByRole('button',{name:'Done'}).click();
  await expect.poll(async()=>(await sentPushes(http,'friends')).length).toBe(2);

  await open(ben);
  await panel(ben).getByRole('button',{name:'Accept Tic-Tac-Toe invitation from Ana'}).click();
  await expect(ben.locator('.match-board')).toBeVisible();
  await expect(ben.getByRole('heading',{name:'Ana vs Ben'})).toBeVisible();
  await ana.goto('/');
  await ana.getByRole('main').getByRole('link',{name:/Tic-Tac-Toe.*Ben/}).first().click();
  for(const [page,cell] of [[ana,0],[ben,3],[ana,1],[ben,4],[ana,2]] as const){
   const square=page.locator('.match-board button').nth(cell);
   await expect(square).toBeEnabled({timeout:20000});
   await square.click();
   await expect(square).toHaveText(/[XO]/);
  }
  await ben.getByRole('button',{name:'Rematch'}).first().click();
  await expect(ben.getByRole('heading',{name:'Ben vs Ana'})).toBeVisible();

  // Removing the friend cancels open invitations but not the rematch.
  await open(ana);
  await panel(ana).getByRole('button',{name:'Remove Ben'}).click();
  await ana.getByRole('alertdialog').getByRole('button',{name:'Remove',exact:true}).click();
  await expect(status(ana)).toHaveText('Ben was removed.');
  await open(ben);
  await expect(panel(ben).getByText('No friends yet.')).toBeVisible();
  await ben.goto('/');
  await expect(ben.getByRole('main').getByRole('link',{name:/Tic-Tac-Toe.*Ana/}).first()).toBeVisible();
 }finally{await Promise.all(contexts.map(context=>context.close()));}
});

test('AR-022: switching accounts in one browser shows only the current player’s friends',async({browser,baseURL,request:http})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block'});
 const [one,two]=[randomUUID()+'@example.test',randomUUID()+'@example.test'];
 try{
  let page=await signIn(context,http,one);
  await setUp(page,'One',/^People who know/);
  await request(page,two);
  await page.goto('/');
  await page.getByRole('banner').getByRole('button',{name:'Profile',exact:true}).click();
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await expect(page.getByRole('banner').getByRole('button',{name:'Sign In',exact:true})).toBeEnabled();
  page=await signIn(context,http,two);
  await open(page);
  await expect(panel(page).getByRole('button',{name:'Save and continue'})).toBeVisible();
  await expect(panel(page).getByText(two)).toHaveCount(0);
  await expect(panel(page).getByRole('region',{name:'Waiting for an answer'})).toHaveCount(0);
 }finally{await context.close();}
});
