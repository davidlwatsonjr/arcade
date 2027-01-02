import {test,expect,type BrowserContext,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.skip(process.env.VITE_ARCADE_EMAIL_LINK_ENABLED!=='true','Requires configured Firebase web build');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8X0AAAAASUVORK5CYII=','base64');
const photoUrl='https://avatar.example.com/profile.png';
const longName='Benedikta-Alexandrina Wolfeschle',longEmail='a.very.long.unbroken.address.for.testing@subdomain.example.test';
type Player={id?:string;name?:string;email?:string;providers?:string[];photo?:'shown'|'broken';friends?:number};

/** Signs a made-up player in. `player` can be changed afterwards to sign in as someone else. */
async function account(context:BrowserContext,player:Player={}){
 const user=()=>({localId:player.id??'profile-player',email:player.email??'fixture@example.test',emailVerified:true,...(player.photo?{photoUrl}:{}),
  providerUserInfo:(player.providers??[]).map(providerId=>({providerId,rawId:'1',email:player.email??'fixture@example.test'}))});
 const state={name:player.name??'Google Person',nameDelay:0,nameFails:false};
 await context.route('https://identitytoolkit.googleapis.com/**',route=>route.fulfill({json:route.request().url().includes('accounts:lookup')?{users:[user()]}:{...user(),idToken:'local-test',refreshToken:'fixture',expiresIn:'3600'}}));
 await context.route(photoUrl,route=>player.photo==='broken'?route.fulfill({status:404}):route.fulfill({contentType:'image/png',body:png}));
 await context.route('**/v1/saves**',route=>{
  if(new URL(route.request().url()).pathname==='/v1/saves')return route.fulfill({json:{saves:[]}});
  if(route.request().method()==='GET')return route.fulfill({status:404,json:{error:'save_not_found'}});
  const {baseRevision,value}=route.request().postDataJSON();
  return route.fulfill({json:{value,revision:baseRevision+1}});
 });
 await context.route('**/v1/pilot/**',route=>route.fulfill({json:[]}));
 await context.route('**/v1/friends**',route=>route.fulfill({json:{ready:true,preference:{discoverable:true,revision:1},friends:[],blocked:[],sent:[],invitations:[],truncated:false,
  received:Array.from({length:player.friends??0},(_,i)=>({id:'00000000-0000-4000-8000-00000000000'+i,displayName:'Friend '+i}))}}));
 await context.route('**/v1/profile/display-name',async route=>{
  if(state.nameDelay)await new Promise(done=>setTimeout(done,state.nameDelay));
  if(state.nameFails&&route.request().method()==='PUT')return route.fulfill({status:500,json:{error:'internal_error'}});
  if(route.request().method()==='PUT')state.name=route.request().postDataJSON().displayName;
  return route.fulfill({json:{displayName:state.name,revision:1}});
 });
 const page=await context.newPage();
 await signIn(page,user().email);
 await page.goto('/');
 return {page,state};
}
async function signIn(page:Page,email:string){
 await page.goto('/auth/email-link/?mode=signIn&oobCode=fixture&apiKey=test');
 await page.getByLabel('Email address').fill(email);
 await page.getByRole('button',{name:'Continue'}).click();
 await expect(page.getByText('You’re signed in.')).toBeVisible();
}
const trigger=(page:Page)=>page.locator('#account-trigger');
const panel=(page:Page)=>page.locator('#account-panel');
const identity=(page:Page)=>panel(page).getByRole('region',{name:'Arcade display name'});
async function open(page:Page,name='Google Person'){
 await trigger(page).click();
 await expect(identity(page).getByText(name,{exact:true})).toBeVisible();
}
async function audit(page:Page){
 const result=await new AxeBuilder({page}).include('#account-panel').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
 expect(result.violations).toEqual([]);
 await fits(page);
}
/** Nothing is cut off or overlaps, and every control can be tapped. */
async function fits(page:Page){
 const body=panel(page).locator('.settings-dialog-body');
 expect(await body.evaluate(node=>[node,...node.querySelectorAll('*')].filter(item=>item.scrollWidth>item.clientWidth+1&&getComputedStyle(item).display!=='inline'&&!item.matches('.sr-only')).map(item=>item.className))).toEqual([]);
 const edge=(await body.boundingBox())!,boxes=[];
 for(const button of await body.getByRole('button').all()){
  const box=(await button.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.x).toBeGreaterThanOrEqual(edge.x);
  expect(box.x+box.width).toBeLessThanOrEqual(edge.x+edge.width);
  boxes.push(box);
 }
 // Neighbors are at least 8px apart, beside or below each other.
 for(const [i,a] of boxes.entries())for(const b of boxes.slice(i+1))
  expect(Math.max(b.x-a.x-a.width,a.x-b.x-b.width,b.y-a.y-a.height,a.y-b.y-b.height)).toBeGreaterThanOrEqual(7.5);
}
async function capture(page:Page,name:string){
 const directory=process.env.ARCADE_PROFILE_VISUAL_DIR;
 if(directory)await page.screenshot({path:directory+'/'+name+'.png'});
}

for(const [photo,icon] of [['shown','img.profile-avatar'],['broken','svg[data-profile-state="signed-in"]'],[undefined,'svg[data-profile-state="signed-in"]']] as const)
test('Profile shows who is signed in: '+(photo??'no')+' photo',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:360,height:640}});
 try{
  const {page}=await account(context,{photo,providers:['google.com']});
  await open(page);
  const frame=identity(page).locator('.account-photo');
  await expect(frame.locator(icon)).toBeVisible();
  const box=(await frame.boundingBox())!;
  expect([box.width,box.height]).toEqual([56,56]);
  if(photo==='shown'){
   await expect(frame.locator(icon)).toHaveAttribute('alt','');
   await expect(frame.locator(icon)).toHaveAttribute('referrerpolicy','no-referrer');
  }
  await expect(identity(page)).toContainText('fixture@example.test');
  await expect(identity(page)).toContainText('Signed in with Google');
  await capture(page,'photo-'+(photo??'none'));
 }finally{await context.close();}
});

for(const [providers,text] of [[['password'],'Signed in with email'],[['google.com','password'],'Google and email sign-in'],[[],'Signed in']] as const)
test('Profile says how the player signed in: '+text,async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block'});
 try{
  // A photo or a Gmail address proves nothing about the sign-in.
  const {page}=await account(context,{photo:'shown',email:'fixture@gmail.com',providers:[...providers]});
  await open(page);
  await expect(identity(page).getByText(text,{exact:true})).toBeVisible();
  await expect(panel(page).getByRole('button',{name:'Add email sign-in'})).toHaveCount(text==='Signed in'?1:0);
 }finally{await context.close();}
});

test('Profile fits every screen with long names, enlarged text and high contrast',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:320,height:640},reducedMotion:'reduce'});
 try{
  const {page}=await account(context,{name:longName,email:longEmail,providers:['google.com'],friends:2});
  await open(page,longName);
  const friends=panel(page).getByRole('button',{name:'Friends · 2 waiting'}),statistics=panel(page).getByRole('button',{name:'View statistics'});
  for(const [width,height] of [[320,640],[360,640],[768,1024],[1024,768],[1280,900]]){
   await page.setViewportSize({width,height});
   await audit(page);
   const [a,b]=[(await friends.boundingBox())!,(await statistics.boundingBox())!];
   expect(Math.abs(a.width-b.width)).toBeLessThanOrEqual(1);
   expect(a.height).toBe(b.height);
   if(width>=768)expect(a.y).toBe(b.y);
   await capture(page,'signed-in-'+width);
  }
  // Identity, then navigation, account, cloud saves and privacy.
  const order=await panel(page).locator('.account-identity,.account-links,.account-actions,.auto-save,.account-privacy-link').evaluateAll(all=>all.map(node=>node.classList[0]));
  expect(order).toEqual(['account-identity','account-links','account-actions','auto-save','account-privacy-link']);
  await page.setViewportSize({width:320,height:640});
  await page.emulateMedia({forcedColors:'active'});
  await capture(page,'forced-colors');
  await page.emulateMedia({forcedColors:'none'});
  await page.evaluate(()=>document.documentElement.classList.add('accessible-colors'));
  await audit(page);
  await page.addStyleTag({content:'html{font-size:200%!important}'});
  await fits(page);
  await capture(page,'enlarged');
 }finally{await context.close();}
});

test('short labels sit side by side on a phone, and loading does not move the controls',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:360,height:640}});
 try{
  const {page,state}=await account(context,{name:'Maximiliana Featherstonehaugh-Li',providers:['google.com']});
  state.nameDelay=800;
  await trigger(page).click();
  await expect(identity(page).getByText('Loading name…')).toBeVisible();
  const controls=panel(page).locator('.settings-dialog-body button');
  const places=()=>controls.evaluateAll(all=>all.map(node=>[node.textContent,Math.round(node.getBoundingClientRect().top),Math.round(node.getBoundingClientRect().left)]));
  const before=await places();
  await expect(identity(page).getByText('Maximiliana')).toBeVisible();
  expect(await places()).toEqual(before);
  const top=async(name:string)=>(await panel(page).getByRole('button',{name}).boundingBox())!.y;
  expect(await top('Friends')).toBe(await top('View statistics'));
  await fits(page);
 }finally{await context.close();}
});

test('closing Friends or Statistics returns the focus to where it was opened',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:360,height:640}});
 try{
  const {page}=await account(context);
  const close:Record<string,(name:string)=>Promise<void>>={
   Escape:()=>page.keyboard.press('Escape'),
   X:name=>page.getByRole('button',{name:'Close '+name.toLowerCase()}).click(),
   footer:name=>page.getByRole('dialog',{name}).getByRole('button',{name:'Close',exact:true}).click(),
   backdrop:()=>page.mouse.click(2,2),
   Back:async()=>{await page.goBack();},
  };
  for(const [name,button] of [['Friends','Friends'],['Statistics','View statistics']]){
   for(const way of Object.keys(close)){
    await open(page);
    await panel(page).getByRole('button',{name:button}).click();
    await expect(page.getByRole('dialog',{name,exact:true})).toBeVisible();
    await close[way](name);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(trigger(page),name+' closed by '+way).toBeFocused();
   }
   await page.getByRole('button',{name:'Open navigation'}).click();
   await page.getByRole('dialog',{name:'Arcade'}).getByRole('button',{name,exact:true}).click();
   await expect(page.getByRole('dialog',{name,exact:true})).toBeVisible();
   await page.keyboard.press('Escape');
   await expect(page.locator('#navigation-trigger'),name+' from the drawer').toBeFocused();
  }
  for(const way of Object.keys(close)){
   await open(page);
   await close[way]('Profile');
   await expect(panel(page)).toHaveCount(0);
   await expect(trigger(page),'Profile closed by '+way).toBeFocused();
  }
 }finally{await context.close();}
});

test('editing the name and signing out keep the focus in the dialog',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:360,height:640}});
 try{
  const player:Player={id:'first',photo:'shown',providers:['google.com']};
  const {page,state}=await account(context,player);
  await open(page);
  const edit=identity(page).getByRole('button',{name:'Edit display name'});
  await edit.press('Enter');
  const field=identity(page).getByLabel('Display name');
  await field.fill('New name');
  state.nameFails=true;
  await identity(page).getByRole('button',{name:'Save'}).press('Enter');
  await expect(identity(page).getByRole('status')).toContainText('Could not confirm the save');
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('New name');
  await identity(page).getByRole('button',{name:'Cancel'}).press('Enter');
  await expect(edit).toBeFocused();
  const signOut=panel(page).getByRole('button',{name:'Sign out'});
  await signOut.press('Enter');
  await expect(page.getByRole('dialog',{name:'Sign In'}).getByRole('heading',{name:'Sign In'})).toBeFocused();
  // Nothing of the account stays behind for a guest or for the next player.
  await expect(panel(page)).not.toContainText(/Google Person|fixture@|Signed in/);
  await expect(panel(page).locator('.account-photo')).toHaveCount(0);
  Object.assign(player,{id:'second',email:'second@example.test',photo:undefined,providers:['password']});
  state.name='Second Person';
  await signIn(page,'second@example.test');
  await page.goto('/');
  await open(page,'Second Person');
  await expect(identity(page)).toContainText('second@example.test');
  await expect(identity(page)).toContainText('Signed in with email');
  await expect(identity(page).locator('img')).toHaveCount(0);
 }finally{await context.close();}
});

test('offline keeps the identity and Statistics, and explains what is unavailable',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:320,height:640}});
 try{
  const {page}=await account(context,{providers:['google.com']});
  await open(page);
  await context.setOffline(true);
  await expect(panel(page).getByRole('button',{name:'Friends'})).toBeDisabled();
  await expect(panel(page).getByRole('button',{name:'Friends'})).toHaveAttribute('title','Offline — reconnect to see friends');
  await expect(panel(page).getByRole('button',{name:'Sign out'})).toBeDisabled();
  await expect(identity(page)).toContainText('Google Person');
  await audit(page);
  await capture(page,'offline');
  await panel(page).getByRole('button',{name:'View statistics'}).click();
  await expect(page.getByRole('dialog',{name:'Statistics'})).toBeVisible();
 }finally{await context.close();}
});

test('a guest import is announced at the top and leads to its choice',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:360,height:640}});
 try{
  await context.addInitScript(()=>{if(!localStorage.getItem('arcade.tictactoe.board.v1'))localStorage.setItem('arcade.tictactoe.board.v1','{}');});
  const {page}=await account(context,{providers:['google.com']});
  await open(page);
  const notice=panel(page).getByRole('button',{name:'Saved games need attention'});
  await expect(notice).toBeInViewport({ratio:1});
  await audit(page);
  await capture(page,'attention');
  await notice.press('Enter');
  await expect(panel(page).getByRole('heading',{name:'Cloud Sync'})).toBeFocused();
  await expect(panel(page).getByRole('button',{name:'Add guest games'})).toBeInViewport({ratio:1});
  await panel(page).getByRole('button',{name:'Skip'}).click();
  await expect(notice).toHaveCount(0);
 }finally{await context.close();}
});

test('Sign In uses the same layout for guests',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:320,height:640}});
 try{
  const page=await context.newPage();
  await page.goto('/#sign-in');
  await expect(panel(page).getByRole('button',{name:'Email me a sign-in link'})).toBeVisible();
  for(const [width,height] of [[320,640],[768,1024],[1280,900]]){
   await page.setViewportSize({width,height});
   await audit(page);
   const widths=await panel(page).locator('.settings-dialog-body button').evaluateAll(all=>all.map(node=>node.getBoundingClientRect().width));
   expect(new Set(widths).size).toBe(1);
   await capture(page,'guest-'+width);
  }
  await expect(panel(page).getByRole('button',{name:'Friends'})).toHaveCount(0);
  await expect(panel(page).getByRole('group',{name:'Sign In content'})).toHaveAttribute('tabindex','0');
 }finally{await context.close();}
});
