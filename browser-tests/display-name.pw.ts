import {test,expect,type BrowserContext} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('Profile display name validates, saves, handles a stale edit, and stays contained on narrow screens',async({browser,baseURL})=>{
 test.skip(process.env.VITE_ARCADE_EMAIL_LINK_ENABLED!=='true','Requires configured Firebase web build');
 let saved={displayName:'Google Person',revision:0};
 const contexts:BrowserContext[]=await Promise.all([320,1280].map(width=>browser.newContext({baseURL,serviceWorkers:'block',viewport:{width,height:760}})));
 try{
  const pages=await Promise.all(contexts.map(async context=>{
   const page=await context.newPage();
   // Older browsers can sign in and sync saves but lack AbortSignal.any.
   const legacy=context===contexts[0];
   if(legacy)await page.addInitScript(()=>Object.defineProperty(AbortSignal,'any',{value:undefined}));
   let unavailable=legacy;
   const account={localId:'display-name-player',email:'fixture@example.test',emailVerified:true};
   await page.route('https://identitytoolkit.googleapis.com/**',route=>route.fulfill({json:route.request().url().includes('accounts:lookup')?{users:[account]}:{...account,idToken:'local-test',refreshToken:'fixture',expiresIn:'3600'}}));
   await page.route('**/v1/saves**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/v1/saves')return route.fulfill({json:{saves:[]}});
    if(route.request().method()==='GET')return route.fulfill({status:404,json:{error:'save_not_found'}});
    const {baseRevision,value}=route.request().postDataJSON();
    return route.fulfill({json:{value,revision:baseRevision+1}});
   });
   await page.route('**/v1/pilot/**',route=>route.fulfill({json:[]}));
   await page.route('**/v1/profile/display-name',async route=>{
    if(unavailable)return route.fulfill({status:503,json:{error:'service_unavailable'}});
    if(route.request().method()==='PUT'){
     const {baseRevision,displayName}=route.request().postDataJSON();
     if(baseRevision!==saved.revision)return route.fulfill({status:409,json:{error:'revision_conflict'}});
     if(displayName.includes('@'))return route.fulfill({status:400,json:{error:'invalid_display_name'}});
     saved={displayName:displayName.trim(),revision:baseRevision+1};
    }
    return route.fulfill({json:saved});
   });
   await page.goto('/auth/email-link/?mode=signIn&oobCode=fixture&apiKey=test');
   await page.getByLabel('Email address').fill(account.email);
   await page.getByRole('button',{name:'Continue'}).click();
   await expect(page.getByText('You’re signed in.')).toBeVisible();
   await page.goto('/');
   await page.getByRole('banner').getByRole('button',{name:'Profile',exact:true}).click();
   const edit=page.getByRole('button',{name:'Edit display name'});
   if(legacy){
    await expect(page.getByText('Display name unavailable. Try again.')).toBeVisible();
    await expect(edit).toBeDisabled();
    unavailable=false;
    await page.getByRole('button',{name:'Retry display name'}).click();
   }
   await expect(edit).toBeEnabled();
   return page;
  }));
  const [first,second]=pages;
  const editor=(page:typeof first)=>page.getByRole('region',{name:'Arcade display name'});
  for(const page of pages)await editor(page).getByRole('button',{name:'Edit display name'}).click();
  const field=editor(first).getByLabel('Display name');
  for(const page of pages){
    const result=await new AxeBuilder({page}).include('.display-name-editor').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    expect(result.violations).toEqual([]);
  }
  if(process.env.ARCADE_DISPLAY_NAME_VISUAL_DIR){
    for(const width of [320,768,1280]){
      await first.setViewportSize({width,height:760});
      await first.getByRole('dialog',{name:'Profile'}).screenshot({path:process.env.ARCADE_DISPLAY_NAME_VISUAL_DIR+'/profile-'+width+'.png'});
    }
    await first.setViewportSize({width:320,height:760});
  }
  await expect(field).toHaveValue('Google Person');
  await expect(field).toBeFocused();
  const box=(await field.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.x+box.width).toBeLessThanOrEqual(320);
  await field.fill('wrong@example.test');
  await editor(first).getByRole('button',{name:'Save',exact:true}).click();
  await expect(editor(first).getByRole('status')).toContainText('without email addresses');
  await field.fill('  María 李  ');
  await editor(first).getByRole('button',{name:'Save',exact:true}).click();
  await expect(editor(first).getByText('María 李',{exact:true})).toBeVisible();
  await expect(editor(first).getByRole('button',{name:'Edit display name'})).toBeFocused();
  await editor(second).getByLabel('Display name').fill('Stale');
  await editor(second).getByRole('button',{name:'Save',exact:true}).click();
  await expect(editor(second).getByRole('status')).toContainText('changed on another device');
  await editor(second).getByRole('button',{name:'Refresh display name'}).click();
  await expect(editor(second).getByText('María 李',{exact:true})).toBeVisible();
  await contexts[0].setOffline(true);
  await expect(editor(first).getByRole('button',{name:'Edit display name'})).toBeDisabled();
  await expect(editor(first).getByRole('status')).toContainText('Offline');
  await contexts[0].setOffline(false);
  await first.getByRole('button',{name:'Sign out',exact:true}).click();
  await expect(editor(first)).toHaveCount(0);
 }finally{await Promise.all(contexts.map(context=>context.close()));}
});
