import {test,expect,type BrowserContext,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {randomUUID} from 'node:crypto';

test.skip(process.env.VITE_ARCADE_EMAIL_LINK_ENABLED!=='true','Requires configured Firebase web build');
const now=Date.now(),hour=3600000;
const people=(...names:string[])=>names.map(displayName=>({id:randomUUID(),displayName}));
const full=()=>({ready:true,preference:{discoverable:true,revision:1},friends:people('Benedikta-Alexandrina Wolfeschlegel','Cy'),received:people('Dara'),blocked:people('Eve'),truncated:false,
 sent:[{id:randomUUID(),createdAt:now,expiresAt:now+30*24*hour}],
 invitations:[{id:randomUUID(),game:'word-tiles',direction:'received',friend:'f',displayName:'Cy',createdAt:now,expiresAt:now+48*hour},
  {id:randomUUID(),game:'reversi',direction:'sent',friend:'f',displayName:'Benedikta-Alexandrina Wolfeschlegel',createdAt:now,expiresAt:now+48*hour}]});
const fresh=()=>({...full(),ready:false,preference:{discoverable:false,revision:0},friends:[],received:[],blocked:[],sent:[],invitations:[]});
type Call={method:string;path:string;body:any};
type Answer={status?:number;json:object}|undefined;

async function account(context:BrowserContext,view:()=>object,answer:(call:Call)=>Answer=()=>undefined){
 const calls:Call[]=[];
 const user={localId:'friends-player',email:'fixture@example.test',emailVerified:true};
 await context.route('https://identitytoolkit.googleapis.com/**',route=>route.fulfill({json:route.request().url().includes('accounts:lookup')?{users:[user]}:{...user,idToken:'local-test',refreshToken:'fixture',expiresIn:'3600'}}));
 await context.route('**/v1/saves**',route=>{
  if(new URL(route.request().url()).pathname==='/v1/saves')return route.fulfill({json:{saves:[]}});
  if(route.request().method()==='GET')return route.fulfill({status:404,json:{error:'save_not_found'}});
  const {baseRevision,value}=route.request().postDataJSON();
  return route.fulfill({json:{value,revision:baseRevision+1}});
 });
 await context.route('**/v1/pilot/**',route=>route.fulfill({json:[]}));
 await context.route('**/v1/profile/display-name',route=>route.fulfill({json:{displayName:route.request().postDataJSON()?.displayName??'Google Person',revision:route.request().method()==='PUT'?1:0}}));
 await context.route('**/v1/friends**',route=>{
  const call={method:route.request().method(),path:new URL(route.request().url()).pathname.slice('/v1/friends'.length),body:route.request().postDataJSON()};
  if(call.method!=='GET')calls.push(call);
  const result=answer(call)??{json:call.method==='GET'?view():{ok:true}};
  return route.fulfill(result);
 });
 const page=await context.newPage();
 await page.goto('/auth/email-link/?mode=signIn&oobCode=fixture&apiKey=test');
 await page.getByLabel('Email address').fill(user.email);
 await page.getByRole('button',{name:'Continue'}).click();
 await expect(page.getByText('You’re signed in.')).toBeVisible();
 return {page,calls};
}
const dialog=(page:Page)=>page.getByRole('dialog',{name:'Friends',exact:true});
async function audit(page:Page,selector='#friends-panel',panel=dialog(page)){
 const result=await new AxeBuilder({page}).include(selector).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
 expect(result.violations).toEqual([]);
 expect(await panel.evaluate(node=>[...node.querySelectorAll('*')].filter(item=>item.scrollWidth>item.clientWidth+1&&getComputedStyle(item).display!=='inline'&&getComputedStyle(item).overflowX!=='visible').length)).toBe(0);
 const edge=(await panel.boundingBox())!;
 for(const control of await panel.getByRole('button').all()){
  const box=(await control.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.x+box.width).toBeLessThanOrEqual(edge.x+edge.width);
 }
}
async function capture(page:Page,name:string){
 const directory=process.env.ARCADE_FRIENDS_VISUAL_DIR;
 if(directory)await page.screenshot({path:directory+'/'+name+'.png'});
}

test('Friends stays readable, reachable and accessible on phone, tablet and desktop',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:320,height:640},reducedMotion:'reduce'});
 try{
  const {page}=await account(context,full);
  await page.goto('/#friends');
  await expect(dialog(page).getByRole('region',{name:'Direct match invitations'})).toContainText('Word Tiles');
  for(const [width,height] of [[320,640],[360,640],[768,1024],[1024,768],[1280,900]]){
   await page.setViewportSize({width,height});
   await audit(page);
   await capture(page,'lists-'+width);
  }
  // Closing drops the route, so a reload does not reopen the dialog.
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  expect(new URL(page.url()).hash).toBe('');
  // The drawer marks what the player can answer, and nothing else.
  const trigger=page.getByRole('button',{name:'Open navigation'});
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-description','2 waiting in Friends');
  await page.setViewportSize({width:320,height:640});
  await trigger.press('Enter');
  await capture(page,'drawer');
  await page.getByRole('button',{name:'Friends'}).press('Enter');
  await expect(dialog(page).getByRole('heading',{name:'Friends',exact:true})).toBeFocused();
  // A notification can reuse the window and change only the hash.
  await page.keyboard.press('Escape');
  await page.evaluate(()=>{location.hash='#friends';});
  await expect(dialog(page)).toBeVisible();
 }finally{await context.close();}
});

test('first use asks for a name and an explicit discovery choice before anything social',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:360,height:640}});
 let ready=false;
 try{
  const {page,calls}=await account(context,()=>ready?{...fresh(),ready:true}:fresh(),call=>{if(call.path==='/preference')ready=true;return undefined;});
  await page.goto('/');
  await page.getByRole('banner').getByRole('button',{name:'Profile',exact:true}).click();
  await page.getByRole('button',{name:'Friends',exact:true}).click();
  let conflict=true;
  await page.route('**/v1/profile/display-name',route=>{
   if(route.request().method()!=='PUT'||!conflict)return route.fallback();
   conflict=false;
   return route.fulfill({status:409,json:{error:'revision_conflict'}});
  });
  const panel=dialog(page),save=panel.getByRole('button',{name:'Save and continue'});
  await expect(panel.getByLabel('Display name')).toHaveValue('Google Person');
  await expect(panel.getByRole('radio',{checked:true})).toHaveCount(0);
  await expect(save).toBeDisabled();
  await expect(panel.getByLabel('Their Arcade sign-in email')).toHaveCount(0);
  await audit(page);
  await capture(page,'setup');
  await panel.getByRole('radio',{name:/^No one/}).check();
  await panel.getByLabel('Display name').fill('Typed name');
  await save.click();
  await expect(panel.getByRole('alert')).toContainText('changed on another device');
  await expect(panel.getByLabel('Display name')).toHaveValue('Typed name');
  await save.click();
  await expect(panel.getByText('No friends yet.')).toBeVisible();
  expect(calls).toEqual([{method:'PUT',path:'/preference',body:{discoverable:false,baseRevision:0}}]);
  await audit(page);
  await capture(page,'empty');
 }finally{await context.close();}
});

test('requests retry safely, hide the outcome, and confirm removing or blocking',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:768,height:1024}});
 const view=full();
 let failing=true;
 try{
  const {page,calls}=await account(context,()=>view,call=>{
   if(call.path!=='/requests')return undefined;
   if(failing){failing=false;return {status:500,json:{error:'internal_error'}};}
   view.sent.unshift({id:call.body.id,createdAt:now,expiresAt:now+hour});
   return {json:view.sent[0]};
  });
  await page.goto('/#friends');
  const panel=dialog(page),status=panel.locator('.friend-status');
  await panel.getByLabel('Their Arcade sign-in email').fill('someone@example.test');
  await page.keyboard.press('Enter');
  await expect(status).toHaveText('Couldn’t reach Friends. Try again.');
  await expect(status).toBeFocused();
  await panel.getByRole('button',{name:'Send request'}).click();
  await expect(status).toContainText('If someone@example.test accepts requests');
  expect(calls).toHaveLength(2);
  expect(calls[0].body).toEqual(calls[1].body);
  await expect(panel.getByRole('button',{name:'Cancel request to someone@example.test'})).toBeVisible();
  // The request was withdrawn meanwhile, so accepting it must not claim a friend.
  await panel.getByRole('button',{name:'Accept Dara'}).click();
  await expect(status).toHaveText('That’s no longer available.');
  calls.length=0;
  await panel.getByRole('button',{name:'Remove Cy'}).click();
  const confirm=page.getByRole('alertdialog');
  await expect(confirm).toContainText('Current matches continue');
  await confirm.getByRole('button',{name:'Cancel',exact:true}).click();
  expect(calls).toEqual([]);
  await panel.getByRole('button',{name:'Block Cy'}).click();
  await confirm.getByRole('button',{name:'Block',exact:true}).click();
  await expect(status).toHaveText('Cy is blocked.');
  expect(calls).toEqual([{method:'POST',path:'/actions',body:{type:'block',id:view.friends[1].id}}]);
  // Offline keeps what is known, but nothing can be changed.
  await context.setOffline(true);
  await expect(panel.getByText('Offline — reconnect to use Friends.')).toBeVisible();
  for(const name of ['Play Cy','Accept Dara','Send request'])await expect(panel.getByRole('button',{name})).toBeDisabled();
  // After a reload the address is gone: it was only ever in memory.
  await context.setOffline(false);
  await page.reload();
  await expect(panel.getByRole('region',{name:'Waiting for an answer'})).toBeVisible();
  await expect(panel.getByText('someone@example.test')).toHaveCount(0);
 }finally{await context.close();}
});

test('Play a friend offers a friend or a link',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:360,height:640}});
 const view=full();
 try{
  const {page,calls}=await account(context,()=>view);
  await page.goto('/#friends');
  await dialog(page).getByRole('button',{name:'Play Cy'}).click();
  const play=page.getByRole('dialog',{name:'Play a friend'});
  await expect(play.getByRole('button',{name:/Play with/})).toContainText('Cy');
  await capture(page,'play');
  await play.getByRole('button',{name:'Send invitation'}).click();
  await expect(play.getByRole('status')).toContainText('invitation sent to Cy');
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({method:'POST',path:'/invitations',body:{friend:view.friends[1].id}});
  await play.getByRole('button',{name:'Done'}).click();
  await page.locator('#play-friend-trigger').click();
  await expect(play.getByRole('button',{name:/Play with/})).toContainText('Anyone with a link');
  await expect(play.getByRole('button',{name:'Create match'})).toBeEnabled();
  await page.goto('/games/reversi/');
  await page.getByRole('button',{name:'Game menu'}).click();
  await page.getByRole('button',{name:'Play a friend',exact:true}).click();
  await page.getByRole('button',{name:'Invite someone from Friends'}).click();
  await expect(play.getByRole('button',{name:/^Game/})).toContainText('Reversi');
  // Nobody is picked for the player.
  await expect(play.getByRole('button',{name:/Play with/})).toContainText('Choose a friend');
  await expect(play.getByRole('button',{name:'Send invitation'})).toBeDisabled();
  await play.getByRole('button',{name:/Play with/}).click();
  await play.getByRole('option',{name:'Cy'}).click();
  await expect(play.getByRole('button',{name:'Send invitation'})).toBeEnabled();
  await audit(page,'#create-match-panel',play);
 }finally{await context.close();}
});

test('signed-out, switched-off and signed-out-elsewhere states never show another account’s friends',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block'});
 let off=false;
 try{
  const guest=await context.newPage();
  await guest.goto('/#friends');
  await expect(dialog(guest).getByText('Sign in to add friends')).toBeVisible();
  await audit(guest);
  await dialog(guest).getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(guest.getByRole('dialog',{name:'Sign In'})).toBeVisible();
  await guest.close();
  const {page}=await account(context,full,()=>off?{status:404,json:{error:'not_found'}}:undefined);
  await page.goto('/#friends');
  await expect(dialog(page).getByText('Dara')).toBeVisible();
  const other=await context.newPage();
  await other.goto('/');
  await other.getByRole('banner').getByRole('button',{name:'Profile',exact:true}).click();
  await other.getByRole('button',{name:'Sign out',exact:true}).click();
  await expect(dialog(page).getByText('Sign in to add friends')).toBeVisible();
  await expect(dialog(page).getByText('Dara')).toHaveCount(0);
  await context.close();
  const second=await browser.newContext({baseURL,serviceWorkers:'block'});
  off=true;
  try{
   const {page}=await account(second,full,()=>({status:404,json:{error:'not_found'}}));
   await page.goto('/#friends');
   await expect(dialog(page).getByText('Friends is currently unavailable.')).toBeVisible();
   await expect(dialog(page).getByRole('button',{name:'Send request'})).toHaveCount(0);
   await page.keyboard.press('Escape');
   await expect(page.locator('#play-friend-trigger')).toBeEnabled();
  }finally{await second.close();}
 }finally{await context.close();}
});

/** Each list row: its text, its answers in order, and Remove and Block at the far edge. */
async function rowLayout(page:Page){
 return dialog(page).locator('.friend-rows>li').evaluateAll(rows=>rows.map(row=>{
  const box=(node:Element)=>{const {left,right,top,bottom}=node.getBoundingClientRect();return {left,right,top,bottom};};
  return {text:box(row.querySelector('.match-list-text')!),edge:box(row).right,guard:Boolean(row.querySelector('.friend-guard')),
   buttons:[...row.querySelectorAll('button')].map(button=>({label:button.textContent!,primary:button.classList.contains('play'),guarded:Boolean(button.closest('.friend-guard')),...box(button)}))};
 }));
}

test('every row keeps one order, with Remove and Block apart from the answer',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:360,height:640}});
 try{
  const {page}=await account(context,full);
  await page.goto('/#friends');
  await expect(dialog(page).getByText('Dara')).toBeVisible();
  const check=async()=>{
   const rows=await rowLayout(page);
   expect(rows.map(row=>row.buttons.map(button=>button.label))).toEqual([['Accept','Decline'],['Accept','Decline','Block'],['Play','Remove','Block'],['Play','Remove','Block'],['Cancel'],['Cancel'],['Unblock']]);
   for(const {text,edge,buttons} of rows){
    expect(buttons.filter(button=>button.primary).map(button=>button.label)).toEqual(buttons.length>1?[buttons[0].label]:[]);
    // Beside the text, or all of them below it.
    expect(new Set(buttons.map(button=>button.top>=text.bottom-1)).size).toBe(1);
    for(const [i,a] of buttons.entries()){
     expect(a.bottom-a.top).toBeGreaterThanOrEqual(44);
     for(const b of buttons.slice(i+1)){
      const gap=Math.max(b.left-a.right,b.top-a.bottom);
      expect(gap).toBeGreaterThanOrEqual(7.5);
      if(a.top===b.top&&a.guarded!==b.guarded)expect(gap).toBeGreaterThanOrEqual(15);
     }
    }
    if(buttons.at(-1)!.guarded)expect(edge-buttons.at(-1)!.right).toBeLessThanOrEqual(14);
   }
   return rows;
  };
  for(const [width,height] of [[320,640],[360,640],[768,1024],[1280,900]]){
   await page.setViewportSize({width,height});
   const rows=await check();
   if(width>=768)expect(rows.every(({text,buttons})=>buttons[0].top<text.bottom)).toBe(true);
  }
  // A time stays with its AM or PM.
  for(const detail of await dialog(page).locator('.match-list-detail').allTextContents())expect(detail).not.toMatch(/\d (AM|PM)/);
  await page.setViewportSize({width:320,height:640});
  await page.evaluate(()=>document.documentElement.classList.add('accessible-colors'));
  await audit(page);
  await page.addStyleTag({content:'html{font-size:200%!important}'});
  await check();
  await audit(page);
  await capture(page,'enlarged');
 }finally{await context.close();}
});

test('forms explain themselves before the button and send once',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:360,height:640}});
 let ready=false,answer=()=>{};
 try{
  const {page,calls}=await account(context,()=>ready?{...fresh(),ready:true}:fresh(),call=>{if(call.path==='/preference')ready=true;return undefined;});
  await page.goto('/#friends');
  const panel=dialog(page),width=async(target:ReturnType<Page['locator']>)=>Math.round((await target.boundingBox())!.width);
  const save=panel.getByRole('button',{name:'Save and continue'});
  await expect(panel.getByLabel('Display name')).toHaveValue('Google Person');
  expect(await width(save)).toBe(await width(panel.getByLabel('Display name')));
  // Unavailable also shows in the outline, not only in the color.
  await expect(save).toHaveCSS('border-top-style','dashed');
  // The far end of the row works as well as the circle.
  const row=panel.locator('.friend-discovery label').filter({hasText:'No one'});
  await row.scrollIntoViewIfNeeded();
  const box=(await row.boundingBox())!;
  await page.mouse.click(box.x+box.width-4,box.y+box.height-4);
  await expect(panel.getByRole('radio',{name:/^No one/})).toBeChecked();
  await expect(save).not.toHaveCSS('border-top-style','dashed');
  await save.click();
  const field=panel.getByLabel('Their Arcade sign-in email'),send=panel.getByRole('button',{name:/^Send/});
  await expect(field).toHaveAccessibleDescription(/They see your display name, not your email/);
  const top=async(target:ReturnType<Page['locator']>)=>(await target.boundingBox())!.y;
  const note=panel.locator('#friend-add-note');
  expect(await top(field)).toBeLessThan(await top(note));
  expect(await top(note)).toBeLessThan(await top(send));
  expect(await width(send)).toBe(await width(field));
  await audit(page);
  calls.length=0;
  await page.route('**/v1/friends/requests',async route=>{await new Promise<void>(done=>{answer=done;});return route.fallback();});
  await field.fill('someone@example.test');
  await field.press('Enter');
  await expect(panel.locator('.friend-status')).toHaveText('Sending request…');
  await expect(send).toBeDisabled();
  await page.keyboard.press('Enter');
  answer();
  await expect(panel.locator('.friend-status')).toContainText('Request sent.');
  expect(calls).toHaveLength(1);
 }finally{await context.close();}
});

test('only the content scrolls, and a result far up the list comes into view',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:360,height:640}});
 try{
  const view={...full(),friends:people(...Array.from({length:12},(_,i)=>'Friend '+(i+1)))};
  const {page}=await account(context,()=>view);
  await page.goto('/#friends');
  const panel=dialog(page);
  await expect(panel.locator('.settings-dialog-header')).toHaveCSS('border-bottom-width','1px');
  await panel.getByRole('button',{name:'Unblock Eve'}).click();
  await expect(panel.locator('.friend-status')).toContainText('Eve is unblocked');
  await expect(panel.locator('.friend-status')).toBeFocused();
  await expect(panel.locator('.friend-status')).toBeInViewport({ratio:1});
  // An on-screen keyboard leaves about this much.
  await page.setViewportSize({width:360,height:330});
  const field=panel.getByLabel('Their Arcade sign-in email');
  await field.click();
  await expect(field).toBeInViewport({ratio:1});
  for(const part of [panel.getByRole('heading',{name:'Friends',exact:true}),panel.getByRole('button',{name:'Close friends'}),panel.getByRole('button',{name:'Close',exact:true})])await expect(part).toBeInViewport({ratio:1});
  await capture(page,'keyboard');
 }finally{await context.close();}
});

test('a failed load offers Retry, and every way out closes only Friends',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:360,height:640}});
 let failing=true;
 try{
  const {page}=await account(context,full,call=>failing&&call.method==='GET'?{status:500,json:{error:'internal_error'}}:undefined);
  await page.goto('/#friends');
  await expect(dialog(page).getByRole('button',{name:'Retry'})).toBeVisible();
  await audit(page);
  failing=false;
  await dialog(page).getByRole('button',{name:'Retry'}).click();
  await expect(dialog(page).getByText('Dara')).toBeVisible();
  const ways=[()=>page.keyboard.press('Escape'),()=>dialog(page).getByRole('button',{name:'Close friends'}).click(),()=>dialog(page).getByRole('button',{name:'Close',exact:true}).click(),()=>page.mouse.click(2,2),()=>page.goBack()];
  for(const close of ways){
   if(!await dialog(page).count()){
    await page.getByRole('button',{name:'Open navigation'}).click();
    await page.getByRole('dialog',{name:'Arcade'}).getByRole('button',{name:/^Friends/}).click();
   }
   await expect(dialog(page)).toBeVisible();
   await close();
   await expect(page.getByRole('dialog')).toHaveCount(0);
   await expect(page.getByRole('heading',{name:/Pick a game/})).toBeVisible();
  }
 }finally{await context.close();}
});
