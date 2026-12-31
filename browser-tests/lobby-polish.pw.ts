import {expect,test} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import catalogGames from '../src/game-catalog.json' with {type:'json'};
import {recentGames} from '../src/lobby/recent';

test('empty personal sections are hidden and populated disclosures persist across reload and disappearance',async({page})=>{
 const match={id:'pending',game:'tic-tac-toe',names:['Host'],width:3,seat:1,turn:1,revision:0,updated:Date.now(),outcome:null,board:Array(9).fill(0)};
 let matches:unknown[]=[];
 await page.addInitScript(()=>localStorage.setItem('arcade:match-guest','a'.repeat(64)));
 await page.route('**/v1/pilot/matches**',route=>route.fulfill({json:matches}));
 await page.goto('/');
 await expect(page.locator('#account-trigger')).toBeEnabled();
 await expect(page.locator('#main-content .stat')).toHaveCount(0);
 const library=page.getByRole('region',{name:'Game library'});
 const sections=['Pinned','In Progress'];
 for(const name of sections)await expect(library.getByRole('region',{name,exact:true})).toHaveCount(0);
 const catalog=library.getByRole('region',{name:'All Games'});
 await expect(catalog.getByRole('button',{name:'Play a friend',exact:true})).toBeEnabled();
 await catalog.getByRole('button',{name:'Pin Chess',exact:true}).click();
 await page.evaluate(()=>localStorage.setItem('arcade:ultimate-ttt:v1',JSON.stringify({moves:3,winner:null})));
 matches=[match];
 await page.reload();
 for(const name of sections){
   const button=library.getByRole('button',{name,exact:true});
   await expect(button).toHaveAttribute('aria-expanded','true');
   await button.focus();await page.keyboard.press('Enter');
   await expect(button).toHaveAttribute('aria-expanded','false');
   await expect(button).toBeFocused();
 }
 await page.getByRole('button',{name:/List$/}).click();
 await page.getByRole('button',{name:/Sort All Games by:/}).click();
 await page.getByRole('option',{name:'Category',exact:true}).click();
 await page.reload();
 for(const name of sections)await expect(library.getByRole('button',{name,exact:true})).toHaveAttribute('aria-expanded','false');
 await expect(page.getByRole('button',{name:/List$/})).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('button',{name:/Sort All Games by: Category/})).toBeVisible();
 await expect(page.getByRole('button',{name:/Order: A–Z/})).toBeVisible();
 await page.getByRole('button',{name:/Sort All Games by:/}).click();
 await expect(page.getByRole('option',{name:'Category',exact:true})).toHaveAttribute('aria-selected','true');
 await page.keyboard.press('Escape');
 await catalog.getByRole('button',{name:'Unpin Chess',exact:true}).click();
 await expect(library.getByRole('region',{name:'Pinned',exact:true})).toHaveCount(0);
 await catalog.getByRole('button',{name:'Pin Chess',exact:true}).click();
 await expect(library.getByRole('button',{name:'Pinned',exact:true})).toHaveAttribute('aria-expanded','false');
 await expect(catalog.getByRole('link',{name:'Play Wordle'})).toBeVisible();
 await page.goto('/#multiplayer-matches');
 await page.reload();
 const history=page.getByRole('dialog',{name:'My matches'});
 await expect(history).toBeVisible();
 await expect(history.getByRole('link',{name:/Tic-Tac-Toe Invitation pending/})).toBeVisible();
 await history.getByRole('button',{name:'Close matches'}).click();
 await expect(library.getByRole('button',{name:'In Progress',exact:true})).toHaveAttribute('aria-expanded','false');
 await expect(library.getByRole('region',{name:'Multiplayer matches',exact:true})).toHaveCount(0);
 for(const width of [320,360,768,1366]){
   await page.setViewportSize({width,height:800});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
});

test('Wordle uses the same compact tile symbol in lobby, game and sidebar',async({page})=>{
 await page.goto('/');
 const icon=page.getByRole('region',{name:'All Games'}).locator('.game-card').filter({has:page.getByRole('heading',{name:'Wordle',exact:true})}).locator('.game-icon');
 await expect(icon.locator('.wordle-glyph i')).toHaveCount(6);
 await page.getByRole('region',{name:'All Games'}).getByRole('link',{name:'Play Wordle'}).click();
 await expect(page.locator('.game-title .wordle-glyph i')).toHaveCount(6);
 await page.getByRole('button',{name:'Open navigation'}).click();
 const nav=page.getByRole('navigation',{name:'Arcade navigation'});
 await nav.getByRole('button',{name:'All Games',exact:true}).click();
 await nav.getByRole('searchbox').fill('wordle');
 await expect(nav.getByRole('link',{name:'Wordle',exact:true}).locator('.wordle-glyph i')).toHaveCount(6);
});

test('signed-in section order syncs without disturbing local lobby disclosures',async({page})=>{
 test.skip(process.env.VITE_ARCADE_EMAIL_LINK_ENABLED!=='true','Requires configured Firebase web build');
 const account={localId:'disclosures-fixture',email:'test@example.com',emailVerified:true};
 const profileKey='arcade:account:'+account.localId+':profile-preferences';
 const sectionKey='arcade:lobby:sections';
 const orderKey='arcade:lobby:section-order';
 const customOrder=['pinned','in-progress','new-improved'];
 const defaultOrder=['in-progress','new-improved','pinned'];
 const legacySections={'in-progress':true,'multiplayer-matches':true,pinned:true};
 const profile=(sections:Record<string,boolean>,order=customOrder)=>({settings:{'arcade:lobby:pins':['chess'],[sectionKey]:sections,[orderKey]:order},devices:{},best:0});
 let remote={revision:1,value:{schemaVersion:1,storageKey:'profile-preferences',json:JSON.stringify(profile(legacySections))}};
 const gameSave={revision:1,value:{schemaVersion:1,storageKey:'arcade:ultimate-ttt:v1',json:JSON.stringify({moves:3,winner:null})}};
 const match={id:'pending',game:'tic-tac-toe',names:['Host'],width:3,seat:1,turn:1,revision:0,updated:Date.now(),outcome:null,board:Array(9).fill(0)};
 await page.route('https://identitytoolkit.googleapis.com/**',route=>route.fulfill({json:
   route.request().url().includes('accounts:lookup')?{users:[account]}:{...account,idToken:'local-test',refreshToken:'fixture',expiresIn:'3600'}}));
 await page.route('**/v1/pilot/matches**',route=>route.fulfill({json:[match]}));
 await page.route('**/v1/saves',route=>route.fulfill({json:{saves:[{key:'profile-preferences',revision:remote.revision},{key:'game-ultimate-tic-tac-toe',revision:1}]}}));
 let holdRead:Promise<void>|undefined;
 let readStarted=false;
 await page.route('**/v1/saves/**',async route=>{
   if(route.request().url().endsWith('/game-ultimate-tic-tac-toe'))return route.fulfill({json:gameSave});
   if(!route.request().url().endsWith('/profile-preferences'))return route.fulfill({status:404,json:{error:'save_not_found'}});
   if(route.request().method()==='PUT'){
     const {baseRevision,value}=route.request().postDataJSON();
     if(baseRevision!==remote.revision)return route.fulfill({status:409,json:{}});
     remote={revision:baseRevision+1,value};
   } else if(holdRead){readStarted=true;await holdRead;}
   return route.fulfill({json:remote});
 });
 await page.goto('/auth/email-link/?mode=signIn&oobCode=fixture&apiKey=test');
 await page.getByLabel('Email address').fill(account.email);
 await page.getByRole('button',{name:'Continue'}).click();
 await expect(page.getByText('You’re signed in.')).toBeVisible();
 await page.goto('/');
 const library=page.getByRole('region',{name:'Game library'});
 const names=['Pinned','In Progress'];
 const buttons=names.map(name=>library.getByRole('button',{name,exact:true}));
 const personalOrder=()=>library.locator('.lobby-group').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('aria-label')).filter(title=>title==='Pinned'||title==='In Progress'));
 await expect.poll(personalOrder).toEqual(['Pinned','In Progress']);
 for(const button of buttons)await expect(button).toHaveAttribute('aria-expanded','true');
 let releaseRead!:()=>void;
 holdRead=new Promise<void>(resolve=>{releaseRead=resolve});
 // A different browser saves its order and stale open preferences.
 remote={...remote,revision:remote.revision+1,value:{...remote.value,json:JSON.stringify(profile(legacySections,defaultOrder))}};
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect.poll(()=>readStarted).toBe(true);
 for(const button of buttons){
   await button.click();
   await expect(button).toHaveAttribute('aria-expanded','false');
 }
 const delayedRevision=remote.revision;
 releaseRead();
 await expect.poll(()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key+':cloud')??'{}').revision,profileKey)).toBeGreaterThanOrEqual(delayedRevision);
 await expect.poll(personalOrder).toEqual(['In Progress','Pinned']);
 for(const button of buttons)await expect(button).toHaveAttribute('aria-expanded','false');
 // Also simulate the shared profile being rewritten by an old app tab.
 await page.evaluate(({key,json})=>{
   localStorage.setItem(key,json);
   window.dispatchEvent(new StorageEvent('storage',{key,newValue:json}));
 },{key:profileKey,json:JSON.stringify(profile(legacySections,defaultOrder))});
 for(const button of buttons)await expect(button).toHaveAttribute('aria-expanded','false');
 await page.reload();
 for(const button of buttons)await expect(button).toHaveAttribute('aria-expanded','false');
 await buttons[0].click();
 await expect(buttons[0]).toHaveAttribute('aria-expanded','true');
 await page.reload();
 await expect(buttons[0]).toHaveAttribute('aria-expanded','true');
 for(const button of buttons.slice(1))await expect(button).toHaveAttribute('aria-expanded','false');
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await page.getByRole('tab',{name:'Lobby',exact:true}).click();
 const move=page.getByRole('button',{name:'Move Pinned up'});
 await move.click();
 await move.click();
 await expect.poll(()=>JSON.parse(remote.value.json).settings[orderKey]).toEqual(customOrder);
 await page.keyboard.press('Escape');
 await expect.poll(personalOrder).toEqual(['Pinned','In Progress']);
 await page.reload();
 await expect.poll(personalOrder).toEqual(['Pinned','In Progress']);
 await expect(buttons[0]).toHaveAttribute('aria-expanded','true');
 await expect(buttons[1]).toHaveAttribute('aria-expanded','false');
});

test('recent games use compact single rows and independent All Games controls',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-12-31T12:00:00Z'));
 await page.addInitScript(()=>{
   localStorage.setItem('arcade:lobby:pins',JSON.stringify(['chess','uno','memory','snake','wordle']));
   localStorage.setItem('arcade:ultimate-ttt:v1',JSON.stringify({moves:3,winner:null}));
 });
 await page.goto('/');
 const library=page.getByRole('region',{name:'Game library'});
 const recent=library.getByRole('region',{name:'New & Improved'});
 const catalog=library.getByRole('region',{name:'All Games'});
 const pinned=library.getByRole('region',{name:'Pinned'});
 await expect(recent).toBeVisible();
 await expect(library.locator('.lobby-group')).toHaveCount(4);
 expect(await library.locator('.lobby-group').evaluateAll(sections=>sections.map(s=>s.getAttribute('aria-label')))).toEqual(['In Progress','New & Improved','Pinned','All Games']);
 const recentTitles=await recent.locator('h3').allTextContents();
 // The curated list changes with each release; the unit tests cover its order.
 const highlights=recentGames(catalogGames,Date.parse('2026-12-31T12:00:00Z'));
 expect(recentTitles).toEqual(highlights.map(({game})=>game.name));
 const [firstRecent,lastRecent]=[recentTitles[0],recentTitles.at(-1)!];
 await expect(recent.getByText('New',{exact:true})).toHaveCount(highlights.filter(({kind})=>kind==='New').length);
 await expect(recent.getByText('Improved',{exact:true})).toHaveCount(highlights.filter(({kind})=>kind==='Improved').length);
 await expect(catalog.getByRole('group',{name:'Sort All Games'})).toBeVisible();
 await expect(library.locator('.lobby-toolbar .game-sort-controls')).toHaveCount(0);
 for(const width of [320,360,390,768,1366]){
   await page.setViewportSize({width,height:800});
   for(const region of [recent,pinned,library.getByRole('region',{name:'In Progress'})]){
     const rail=region.locator('.lobby-rail');
     const geometry=await rail.evaluate(el=>({width:el.clientWidth,scrollWidth:el.scrollWidth,rows:[...el.querySelectorAll('.game-card')].map(card=>card.getBoundingClientRect().top)}));
     expect(new Set(geometry.rows).size).toBe(1);
     if(width===360||width===390){
       if(region===recent||region===pinned)expect(geometry.scrollWidth).toBeGreaterThan(geometry.width);
     }
   }
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
   if(width===360||width===390){
     const rail=recent.locator('.lobby-rail');
     await recent.getByRole('link',{name:'Play '+firstRecent}).focus();
     await rail.evaluate(el=>el.scrollLeft=0);
     // Two whole cards, with part of the third showing that the row scrolls.
     const third=await rail.evaluate(el=>{
       const cards=[...el.querySelectorAll('.game-card')].map(card=>card.getBoundingClientRect()),edge=el.getBoundingClientRect().right;
       return {twoFit:cards[1].right<=edge+1,thirdPeeks:cards[2].left<edge&&cards[2].right>edge};
     });
     expect(third).toEqual({twoFit:true,thirdPeeks:true});
     await recent.getByRole('link',{name:'Play '+lastRecent}).focus();
     await expect.poll(()=>rail.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
   }
 }
 await expect(catalog.locator('.lobby-rail')).toHaveCount(0);
 const search=catalog.getByRole('searchbox');
 const initialWidth=(await search.boundingBox())!.width;
 await search.fill('chess');
 await expect(catalog.getByRole('heading',{name:'Chess',exact:true})).toBeVisible();
 expect((await search.boundingBox())!.width).toBe(initialWidth);
 await expect(recent.locator('h3')).toHaveCount(recentTitles.length);
 await catalog.getByRole('button',{name:'Clear search'}).click();
 await expect(search).toBeFocused();
 await expect(search).toHaveValue('');
 await expect(catalog.getByRole('button',{name:'Clear search'})).toHaveCount(0);
 await page.getByRole('button',{name:/List$/}).click();
 await expect(recent.locator('.list-layout')).toBeVisible();
 await expect(recent.locator('.lobby-rail')).toHaveCount(0);
 await page.getByRole('button',{name:'Open navigation'}).click();
 const nav=page.getByRole('navigation',{name:'Arcade navigation'});
 await expect(nav.locator('.nav-disclosure .nav-section-label')).toHaveText(['In Progress','New & Improved','Pinned','All Games']);
 await nav.getByRole('button',{name:'New & Improved'}).click();
 expect(await nav.locator('#nav-new-improved a').evaluateAll(links=>links.map(a=>a.getAttribute('href')))).toEqual(await recent.locator('.game-card-link').evaluateAll(links=>links.map(a=>a.getAttribute('href'))));
 await expect(nav.locator('#nav-new-improved').getByRole('link',{name:'Word Tiles'})).toBeVisible();
 await nav.getByRole('button',{name:'All Games',exact:true}).click();
 const drawerSearch=nav.getByRole('searchbox');
 await drawerSearch.fill('chess');
 await nav.getByRole('button',{name:'Clear search',exact:true}).click();
 await expect(drawerSearch).toHaveValue('');
 await expect(drawerSearch).toBeFocused();
 await page.keyboard.press('Escape');
 await page.clock.setFixedTime(new Date('2027-02-01T00:00:00Z'));
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect(recent).toHaveCount(0);
 await page.getByRole('button',{name:'Open navigation'}).click();
 await expect(nav.getByRole('button',{name:'New & Improved'})).toHaveCount(0);
});

test('release history uses the Arcade palette and programmatic destinations do not gain outlines',async({page})=>{
 await page.emulateMedia({colorScheme:'light'});
 await page.goto('/');
 const whatsNew=page.getByRole('contentinfo').getByRole('button',{name:"What's New"});
 await expect(whatsNew).toHaveCSS('color',await page.getByRole('link',{name:'Privacy Policy',exact:true}).evaluate(el=>getComputedStyle(el).color));
 await whatsNew.click();
 const dialog=page.getByRole('dialog',{name:"What's New"});
 await expect(dialog).toHaveCSS('background-color','rgb(40, 35, 59)');
 await expect(dialog).toHaveCSS('color','rgb(244, 237, 255)');
 await expect(page.locator('html')).toHaveCSS('overflow','hidden');
 await page.keyboard.press('Escape');
 await expect(whatsNew).toBeFocused();
 await page.getByRole('button',{name:'Settings'}).click();
 const title=page.getByRole('heading',{name:'Settings',exact:true});
 await expect(title).toBeFocused();
 await expect(title).toHaveCSS('outline-style','none');
 await page.keyboard.press('Tab');
 const close=page.getByRole('button',{name:'Close settings'});
 await expect(close).toBeFocused();
 await expect(close).toHaveCSS('outline-style','solid');
 await page.keyboard.press('Escape');
 await page.locator('#main-content').focus();
 await expect(page.locator('#main-content')).toHaveCSS('outline-style','none');
});

test('customizes the lobby and drawer section order, retains focus and disclosures, and resets',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-12-31T12:00:00Z'));
 await page.addInitScript(()=>{
   localStorage.setItem('arcade:lobby:pins',JSON.stringify(['chess']));
   localStorage.setItem('arcade:ultimate-ttt:v1',JSON.stringify({moves:3,winner:null}));
 });
 await page.goto('/');
 const library=page.getByRole('region',{name:'Game library'});
 const sections=library.locator('.lobby-group');
 const defaultOrder=['In Progress','New & Improved','Pinned','All Games'];
 const customOrder=['Pinned','In Progress','New & Improved','All Games'];
 const sectionOrder=()=>sections.evaluateAll(nodes=>nodes.map(node=>node.getAttribute('aria-label')));
 await expect.poll(sectionOrder).toEqual(defaultOrder);
 await library.getByRole('button',{name:'Pinned',exact:true}).click();
 const openSettings=async()=>{
   await page.getByRole('button',{name:'Settings',exact:true}).click();
   await page.getByRole('tab',{name:'Lobby',exact:true}).click();
 };
 await openSettings();
 const dialog=page.getByRole('dialog',{name:'Settings'});
 const list=dialog.getByRole('list',{name:'Lobby section order'});
 const titles=list.locator('li > span');
 await expect(titles).toHaveText(defaultOrder);
 await expect(dialog.getByRole('button',{name:'Move In Progress up'})).toBeDisabled();
 await expect(dialog.getByRole('button',{name:'Move Pinned down'})).toBeDisabled();
 await expect(dialog.getByRole('button',{name:/Move All Games/})).toHaveCount(0);
 const up=dialog.getByRole('button',{name:'Move Pinned up'});
 await up.focus();
 await page.keyboard.press('Enter');
 await expect(titles).toHaveText(['In Progress','Pinned','New & Improved','All Games']);
 await expect(up).toBeFocused();
 await page.keyboard.press('Enter');
 await expect(titles).toHaveText(customOrder);
 await expect(up).toBeFocused();
 await expect(up).toBeDisabled();
 for(const width of [320,360,768,1366]){
   await page.setViewportSize({width,height:640});
   const body=dialog.locator('.settings-dialog-body');
   expect(await body.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
   const target=(await dialog.getByRole('button',{name:'Move Pinned down'}).boundingBox())!;
   expect(target.width).toBeGreaterThanOrEqual(44);
   expect(target.height).toBeGreaterThanOrEqual(44);
 }
 const audit=await new AxeBuilder({page}).include('.lobby-order-settings').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
 expect(audit.violations).toEqual([]);
 await page.keyboard.press('Escape');
 await expect.poll(sectionOrder).toEqual(customOrder);
 await expect(library.getByRole('button',{name:'Pinned',exact:true})).toHaveAttribute('aria-expanded','false');
 await page.reload();
 await expect.poll(sectionOrder).toEqual(customOrder);
 await expect(library.getByRole('button',{name:'Pinned',exact:true})).toHaveAttribute('aria-expanded','false');
 await page.getByRole('button',{name:'Open navigation'}).click();
 const nav=page.getByRole('navigation',{name:'Arcade navigation'});
 await expect(nav.locator('.nav-disclosure .nav-section-label')).toHaveText(customOrder);
 await page.keyboard.press('Escape');
 await page.clock.setFixedTime(new Date('2027-02-01T00:00:00Z'));
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect.poll(sectionOrder).toEqual(['Pinned','In Progress','All Games']);
 await openSettings();
 await expect(titles).toHaveText(customOrder);
 await dialog.getByRole('button',{name:'Reset to Default'}).click();
 await expect(titles).toHaveText(defaultOrder);
 await expect(dialog.getByRole('button',{name:'Reset to Default'})).toBeDisabled();
 await page.keyboard.press('Escape');
 await page.clock.setFixedTime(new Date('2026-12-31T12:00:00Z'));
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect.poll(sectionOrder).toEqual(defaultOrder);
 await page.reload();
 await expect.poll(sectionOrder).toEqual(defaultOrder);
 await expect(library.getByRole('button',{name:'Pinned',exact:true})).toHaveAttribute('aria-expanded','false');
});

test('the newest section order survives an in-flight save and a legacy profile rewrite',async({page})=>{
 test.skip(process.env.VITE_ARCADE_EMAIL_LINK_ENABLED!=='true','Requires configured Firebase web build');
 const account={localId:'order-race-fixture',email:'fixture@example.com',emailVerified:true};
 const accountProfile='arcade:account:'+account.localId+':profile-preferences';
 const orderKey='arcade:lobby:section-order';
 const legacyProfile={settings:{'arcade:lobby:pins':['chess']},devices:{},best:0};
 let remote={revision:1,value:{schemaVersion:1,storageKey:'profile-preferences',json:JSON.stringify(legacyProfile)}};
 let releasePut!:()=>void;
 const delayedPut=new Promise<void>(resolve=>{releasePut=resolve});
 let hold=false,writeStarted=false;
 let staleRead:typeof remote|undefined,staleReadServed=false;
 await page.route('https://identitytoolkit.googleapis.com/**',route=>route.fulfill({json:
   route.request().url().includes('accounts:lookup')?{users:[account]}:{...account,idToken:'local-test',refreshToken:'fixture',expiresIn:'3600'}}));
 await page.route('**/v1/pilot/matches**',route=>route.fulfill({json:[]}));
 await page.route('**/v1/saves',route=>route.fulfill({json:{saves:[{key:'profile-preferences',revision:remote.revision}]}}));
 await page.route('**/v1/saves/**',async route=>{
   if(!route.request().url().endsWith('/profile-preferences'))return route.fulfill({status:404,json:{error:'save_not_found'}});
   if(route.request().method()==='PUT'){
     const {baseRevision,value}=route.request().postDataJSON();
     if(baseRevision!==remote.revision)return route.fulfill({status:409,json:{}});
     remote={revision:baseRevision+1,value};
     if(hold){hold=false;writeStarted=true;await delayedPut;}
   }else if(staleRead){
     const entry=staleRead;staleRead=undefined;staleReadServed=true;
     return route.fulfill({json:entry});
   }
   return route.fulfill({json:remote});
 });
 await page.goto('/auth/email-link/?mode=signIn&oobCode=fixture&apiKey=test');
 await page.getByLabel('Email address').fill(account.email);
 await page.getByRole('button',{name:'Continue'}).click();
 await expect(page.getByText('You’re signed in.')).toBeVisible();
 await page.goto('/');
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await page.getByRole('tab',{name:'Lobby',exact:true}).click();
 const move=page.getByRole('button',{name:'Move Pinned up'});
 const titles=page.getByRole('list',{name:'Lobby section order'}).locator('li > span');
 await expect(move).toBeEnabled();
 await expect.poll(()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key+':cloud')??'{}').revision,accountProfile)).toBe(1);
 hold=true;
 await move.click();
 await expect.poll(()=>writeStarted).toBe(true);
 await move.click();
 const custom=['Pinned','In Progress','New & Improved','All Games'];
 await expect(titles).toHaveText(custom);
 // A pre-customization tab can rewrite the shared profile while the previous
 // edit's cloud acknowledgement is outstanding; it does not know the new key.
 await page.evaluate(({key,json})=>{
   localStorage.setItem(key,json);
   window.dispatchEvent(new StorageEvent('storage',{key,newValue:json}));
 },{key:accountProfile,json:JSON.stringify(legacyProfile)});
 try{
   await expect(titles).toHaveText(custom,{timeout:1500});
 }finally{releasePut();}
 await expect.poll(()=>JSON.parse(remote.value.json).settings[orderKey],{timeout:10000}).toEqual(['pinned','in-progress','new-improved']);
 await expect.poll(()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key+':cloud')??'{}').revision,accountProfile)).toBe(remote.revision);
 await expect(titles).toHaveText(custom);
 // A later write by an older client omits the setting but adds a valid unrelated
 // preference. A delayed stale GET must not roll back the acknowledged order.
 staleRead={...remote,revision:remote.revision-1,value:{...remote.value,json:JSON.stringify(legacyProfile)}};
 remote={...remote,revision:remote.revision+1,value:{...remote.value,json:JSON.stringify({...legacyProfile,settings:{...legacyProfile.settings,'arcade:lobby:layout':'list'}})}};
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect.poll(()=>staleReadServed).toBe(true);
 await expect(titles).toHaveText(custom);
 await expect.poll(()=>JSON.parse(remote.value.json).settings[orderKey],{timeout:10000}).toEqual(['pinned','in-progress','new-improved']);
 expect(JSON.parse(remote.value.json).settings['arcade:lobby:layout']).toBe('list');
 await expect(titles).toHaveText(custom);
 await page.reload();
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await page.getByRole('tab',{name:'Lobby',exact:true}).click();
 await expect(titles).toHaveText(custom);
});

test('Settings offers all four dismissal paths without closing from a drag out',async({page})=>{
  await page.goto('/');
  const opener=page.getByRole('button',{name:'Settings',exact:true});
  const modal=page.getByRole('dialog',{name:'Settings',exact:true});
  for(const method of ['icon','footer','escape','backdrop']){
    await opener.click();
    await expect(modal).toBeVisible();
    if(method==='icon') await modal.getByRole('button',{name:'Close settings',exact:true}).click();
    else if(method==='footer') await modal.getByRole('button',{name:'Done',exact:true}).click();
    else if(method==='escape') await page.keyboard.press('Escape');
    else {
      const bounds=(await modal.boundingBox())!;
      await page.mouse.move(bounds.x+bounds.width/2,bounds.y+20);await page.mouse.down();
      await page.mouse.move(2,2);await page.mouse.up();
      await expect(modal).toBeVisible();
      await page.mouse.click(2,2);
    }
    await expect(modal).toBeHidden();
    await expect(opener).toBeFocused();
  }
});
