import {answerConfirm,confirmation} from './fixtures/confirm';
import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('create a private match on mobile and join with the link from a second browser',async({browser,baseURL})=>{
  const host=await browser.newContext({baseURL,viewport:{width:360,height:780},serviceWorkers:'block'});
  const guest=await browser.newContext({baseURL,serviceWorkers:'block'});
  const id='12345678-1234-4000-8000-123456789012';
  const token='abc'.repeat(16);
  const game='connect-four';
  const match={id,game,names:['Host'],width:7,seat:1,turn:1,revision:0,updated:Date.now(),outcome:null,board:Array(42).fill(0)};
  try {
    for(const context of [host,guest]) await context.route('**/v1/pilot/matches**',async route=>{
      const req=route.request();
      const body=req.method()==='POST'?req.postDataJSON():null;
      if(body?.type==='join'){
        expect(body.invite).toBe(token);
        expect(body.name).toBe('Guest');
        match.names.push(body.name);
        match.revision++;
      }else if(body) expect(body).toEqual({name:'Host',game});
      await route.fulfill({json:{...match,seat:context===host?1:2,...(body?.game?{invite:token}:{})}});
    });
    const page=await host.newPage();
    await page.goto('/games/connect-four/');
    await page.getByRole('button',{name:'Game menu'}).click();
    await page.getByRole('button',{name:'Play a friend'}).click();
    await page.getByLabel('Nickname').fill('Host');
    await page.getByRole('button',{name:'Create match'}).click();
    const dialog=page.getByRole('dialog',{name:'Invite a friend'});
    await expect(dialog).toBeVisible();
    const link=await dialog.getByLabel('Invite link').inputValue();
    expect(link).toContain('#match='+id+'&invite='+token);
    const other=await guest.newPage();
    await other.goto(link);
    await other.getByLabel('Nickname').fill('Guest');
    // E4: losing connectivity with the invitation open must preserve the join.
    const join=other.getByRole('button',{name:'Join match'});
    await guest.setOffline(true);
    await expect(join).toBeDisabled();
    await expect(other.getByRole('alert')).toHaveText('Reconnect to continue.');
    expect(match.names).toEqual(['Host']);
    await guest.setOffline(false);
    await expect(join).toBeEnabled();
    await expect(other.getByLabel('Nickname')).toHaveValue('Guest');
    await join.click();
    await expect(other).toHaveURL(new RegExp(id+'$'));
    await expect(other.getByText(/Host vs Guest/)).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.invitation-inline')).toHaveCount(0);
    await expect(page.locator('.match-board button').first()).toBeEnabled();
  } finally {await host.close();await guest.close()}
});

test('lobby multiplayer picker creates a match and the same stored link can be shared from game, lobby and drawer',async({page,context})=>{
  await page.setViewportSize({width:320,height:640});
  const id='12345678-1234-4000-8000-123456789013',token='c'.repeat(48);
  let match:Record<string,unknown>|undefined;
  let posts=0;
  await page.route('**/v1/pilot/matches**',async route=>{
    const req=route.request();
    if(req.method()==='POST'){
      posts++;
      expect(req.postDataJSON()).toEqual({game:'reversi',name:'Host'});
      match={id,game:'reversi',names:['Host'],width:8,seat:1,turn:1,revision:0,updated:Date.now(),outcome:null,board:Array(64).fill(0)};
      return route.fulfill({json:{...match,invite:token}});
    }
    return route.fulfill({json:new URL(req.url()).pathname.endsWith('/'+id)?match:match?[match]:[]});
  });
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:(value:string)=>{sessionStorage.setItem('copied',value);return Promise.resolve()}}});
    Object.defineProperty(navigator,'share',{configurable:true,value:({url}:{url:string})=>{sessionStorage.setItem('shared',url);return Promise.resolve()}});
  });
  await page.goto('/');
  const cta=page.getByRole('button',{name:'Play a friend',exact:true});
  await cta.click();
  const picker=page.getByRole('dialog',{name:'Play a friend'});
  await expect(picker).toBeVisible();
  await expect(picker.getByRole('button',{name:'Create match'})).toBeDisabled();
  expect((await new AxeBuilder({page}).include('#create-match-panel').analyze()).violations).toEqual([]);
  await picker.getByRole('button',{name:/Game:/}).click();
  await expect(picker.getByRole('option')).toHaveCount(18);
  await expect(picker.getByRole('option',{name:'Reversi'}).locator('.game-icon')).toHaveCount(1);
  await picker.getByRole('option',{name:'Reversi'}).click();
  await picker.getByLabel('Nickname').fill('Host');
  expect(await picker.evaluate(el=>el.scrollWidth)).toBeLessThanOrEqual((await picker.boundingBox())!.width+1);
  await picker.getByRole('button',{name:'Create match'}).click();
  const dialog=page.getByRole('dialog',{name:'Invite a friend'});
  await expect(dialog).toBeVisible();
  expect((await new AxeBuilder({page}).include('#invite-panel').analyze()).violations).toEqual([]);
  const link=await dialog.getByLabel('Invite link').inputValue();
  expect(link).toContain('/games/reversi/#match='+id+'&invite='+token);
  await expect(page).toHaveURL(new RegExp('/games/reversi/#match='+id+'$'));
  await expect(dialog.getByRole('button',{name:'Copy invite link'})).toHaveCSS('background-color','rgb(168, 134, 244)');
  await dialog.getByRole('button',{name:'Copy invite link'}).click();
  await expect(dialog.getByRole('button',{name:'Copied'})).toBeVisible();
  expect(await page.evaluate(()=>sessionStorage.getItem('copied'))).toBe(link);
  await dialog.getByRole('button',{name:'Close invitation'}).click();
  const inline=page.locator('.invitation-inline');
  await expect(inline.getByLabel('Invite link')).toHaveValue(link);
  await expect(inline.getByRole('button',{name:'Copy invite link'})).toHaveCSS('background-color','rgb(168, 134, 244)');
  await inline.getByRole('button',{name:'Share link'}).click();
  expect(await page.evaluate(()=>sessionStorage.getItem('shared'))).toBe(link);
  await page.reload();
  await expect(inline.getByLabel('Invite link')).toHaveValue(link);
  await page.getByRole('link',{name:'Arcade — return to game library'}).click();
  const lobbyShare=page.getByRole('button',{name:'Share Reversi invitation',exact:true});
  await expect(lobbyShare).toBeVisible();
  await lobbyShare.click();
  await expect(dialog.getByLabel('Invite link')).toHaveValue(link);
  expect((await new AxeBuilder({page}).include('#share-invitation-panel').analyze()).violations).toEqual([]);
  await dialog.getByRole('button',{name:'Close invitation'}).click();
  await expect(lobbyShare).toBeFocused();
  await page.getByRole('button',{name:'Open navigation'}).click();
  const nav=page.getByRole('navigation',{name:'Arcade navigation'});
  await nav.getByRole('button',{name:'In Progress',exact:true}).click();
  await nav.getByRole('button',{name:'Share Reversi invitation',exact:true}).click();
  await expect(dialog.getByLabel('Invite link')).toHaveValue(link);
  await dialog.getByRole('button',{name:'Close invitation'}).click();
  await expect(page.getByRole('button',{name:'Open navigation'})).toBeFocused();
  await cta.click();
  await expect(picker.getByRole('button',{name:/Game:.*Reversi/})).toBeVisible();
  await picker.getByRole('button',{name:'Close play a friend'}).click();
  await page.evaluate(id=>localStorage.removeItem('arcade:invite:'+id),id);
  await lobbyShare.click();
  await expect(dialog.getByText('The link is available in the browser that created the match.')).toBeVisible();
  await expect(dialog.getByLabel('Invite link')).toHaveCount(0);
  await dialog.getByRole('button',{name:'Close invitation'}).click();
  await context.setOffline(true);
  await expect(cta).toBeDisabled();
  await expect(lobbyShare).toBeDisabled();
  expect(posts).toBe(1);
});

test('signed-in creator recovers the original invitation in fresh browsers and all share surfaces',async({browser,baseURL})=>{
  test.skip(process.env.VITE_ARCADE_EMAIL_LINK_ENABLED!=='true','Requires configured Firebase web build.');
  const id='12345678-1234-4000-8000-123456789016';
  let token='d'.repeat(48);
  const match={id,game:'tic-tac-toe',names:['Host'],width:3,seat:1,turn:1,revision:0,updated:Date.now(),created:Date.now(),invitationExpires:Date.now()+172800000,outcome:null,board:Array(9).fill(0)};
  const contexts=await Promise.all([0,1].map(()=>browser.newContext({baseURL,viewport:{width:360,height:780},serviceWorkers:'block'})));
  let pending=false,available=true,recoveries=0,replacing=false;
  try{
    for(const context of contexts){
      const account={localId:'invite-creator',email:'host@example.com',emailVerified:true,displayName:'Host'};
      await context.route('https://identitytoolkit.googleapis.com/**',route=>route.fulfill({json:route.request().url().includes('accounts:lookup')?{users:[account]}:{...account,idToken:'creator-test',refreshToken:'fixture',expiresIn:'3600'}}));
      await context.route('**/v1/saves**',route=>route.fulfill({status:404,json:{error:'save_not_found'}}));
      await context.route('**/v1/pilot/matches**',async route=>{
        const req=route.request(),path=new URL(req.url()).pathname;
        if(path.endsWith('/invitation')){
          expect(req.headers().authorization).toBe('Bearer creator-test');
          expect(req.method()).toBe('POST');
          recoveries++;
          const body=req.postDataJSON();
          if(body.renew){
            expect(body.revision).toBe(match.revision);
            token='e'.repeat(48);match.invitationExpires=Date.now()+172800000;match.revision++;
            return route.fulfill({json:{invite:token,match}});
          }
          if(!available&&!body.replace)return route.fulfill({status:409,json:{error:'The original link is not available here. Open the browser that created it, or replace the invitation link.'}});
          if(body.replace){replacing=true;available=true;}
          return route.fulfill({json:{invite:token}});
        }
        if(req.method()==='POST'){pending=true;return route.fulfill({json:{...match,invite:token}});}
        return route.fulfill({json:path.endsWith('/'+id)?match:pending?[match]:[]});
      });
    }
    async function signIn(context:typeof contexts[number]){
      const page=await context.newPage();
      await page.goto('/auth/email-link/?mode=signIn&oobCode=invite-fixture&apiKey=test');
      await page.getByLabel('Email address').fill('host@example.com');
      await page.getByRole('button',{name:'Continue'}).click();
      await expect(page.getByText('You’re signed in.')).toBeVisible();
      return page;
    }
    const first=await signIn(contexts[0]);await first.goto('/');
    await first.getByRole('button',{name:'Play a friend',exact:true}).click();
    const picker=first.getByRole('dialog',{name:'Play a friend'});
    await picker.getByRole('button',{name:'Create match'}).click();
    const firstDialog=first.getByRole('dialog',{name:'Invite a friend'});
    await expect(firstDialog.getByLabel('Invite link')).toHaveValue(new RegExp('&invite='+token));
    const link=await firstDialog.getByLabel('Invite link').inputValue();
    await expect.poll(()=>first.evaluate(id=>localStorage.getItem('arcade:invite:'+id),id)).toBeNull();
    const second=await signIn(contexts[1]);await second.goto('/');
    expect(await second.evaluate(id=>localStorage.getItem('arcade:invite:'+id),id)).toBeNull();
    const share=second.getByRole('button',{name:'Share Tic-Tac-Toe invitation',exact:true});
    await share.click();
    const dialog=second.getByRole('dialog',{name:'Invite a friend'});
    await expect(dialog.getByLabel('Invite link')).toHaveValue(link);
    await dialog.getByRole('button',{name:'Close invitation'}).click();
    await second.getByRole('button',{name:'Open navigation'}).click();
    const nav=second.getByRole('navigation',{name:'Arcade navigation'});
    await nav.getByRole('button',{name:'In Progress',exact:true}).click();
    await nav.getByRole('button',{name:'Share Tic-Tac-Toe invitation',exact:true}).click();
    await expect(dialog.getByLabel('Invite link')).toHaveValue(link);
    await dialog.getByRole('button',{name:'Close invitation'}).click();
    available=false;
    await share.click();
    await expect(dialog.getByRole('button',{name:'Replace link'})).toBeVisible();
    await expect(dialog.getByLabel('Invite link')).toHaveCount(0);
    await dialog.getByRole('button',{name:'Replace link'}).click();
    await answerConfirm(second,false);
    expect(replacing).toBe(false);
    await dialog.getByRole('button',{name:'Replace link'}).click();
    await answerConfirm(second,true);
    await expect(dialog.getByLabel('Invite link')).toHaveValue(link);
    expect(replacing).toBe(true);
    await dialog.getByRole('button',{name:'Close invitation'}).click();
    await second.goto('/games/tic-tac-toe/#match='+id);
    await expect(second.locator('.invitation-inline').getByLabel('Invite link')).toHaveValue(link);
    expect(recoveries).toBeGreaterThanOrEqual(5);
    match.invitationExpires=Date.now()-1;
    await second.reload();
    const expired=second.locator('.invitation-inline');
    await expect(expired.getByRole('button',{name:'Create new invitation'})).toBeEnabled();
    await expired.getByRole('button',{name:'Create new invitation'}).click();
    await expect(expired.getByLabel('Invite link')).toHaveValue(new RegExp('&invite='+'e'.repeat(48)));
    expect(token).toBe('e'.repeat(48));
    await expect(expired.getByRole('button',{name:'Copy invite link'})).toBeFocused();
    expect(await second.evaluate(id=>localStorage.getItem('arcade:invite:'+id),id)).toBeNull();
  }finally{await Promise.all(contexts.map(context=>context.close()));}
});

test('Play a friend picker uses shared chevron, aligned options and primary action at narrow and wide sizes',async({page})=>{
  await page.goto('/');
  const cta=page.getByRole('button',{name:'Play a friend',exact:true});
  await expect(cta).toBeEnabled();
  const primary=await cta.evaluate(el=>({background:getComputedStyle(el).backgroundColor,color:getComputedStyle(el).color,weight:getComputedStyle(el).fontWeight}));
  await cta.click();
  const dialog=page.getByRole('dialog',{name:'Play a friend'});
  const trigger=dialog.getByRole('button',{name:/Game:/});
  const submit=dialog.getByRole('button',{name:'Create match'});
  const chevron=trigger.locator('svg.disclosure-chevron');
  await expect(chevron).toHaveCount(1);
  await expect(submit).toBeDisabled();
  await expect(submit).toHaveCSS('cursor','not-allowed');
  await dialog.getByLabel('Nickname').fill('Host');
  await expect(submit).toBeEnabled();
  await expect(submit).toHaveCSS('background-color',primary.background);
  await expect(submit).toHaveCSS('color',primary.color);
  await expect(submit).toHaveCSS('font-weight',primary.weight);
  await expect(submit).toHaveCSS('justify-content','center');
  for(const width of [320,768,1366]){
    await page.setViewportSize({width,height:800});
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded','true');
    await expect(dialog.getByRole('option',{selected:true})).toHaveCount(1);
    await expect(dialog.locator('.custom-select__check')).toHaveCount(0);
    const a=(await trigger.boundingBox())!, b=(await dialog.locator('.custom-select__menu').boundingBox())!, c=(await submit.boundingBox())!;
    expect(Math.abs(a.width-b.width)).toBeLessThan(2);
    expect(Math.abs(a.width-c.width)).toBeLessThan(2);
    expect(await dialog.evaluate(el=>el.scrollWidth)).toBeLessThanOrEqual((await dialog.boundingBox())!.width+1);
    expect((await new AxeBuilder({page}).include('#create-match-panel').analyze()).violations).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(trigger).toHaveAttribute('aria-expanded','false');
    await expect(trigger).toBeFocused();
  }
  await dialog.getByRole('button',{name:'Close play a friend'}).click();
  await cta.focus();
  await expect(cta).toBeFocused();
});

test('game picker scrolls an expanded future catalog within the viewport without obscuring create match',async({page})=>{
  await page.setViewportSize({width:360,height:640});
  await page.goto('/');
  await page.getByRole('button',{name:'Play a friend',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Play a friend'});
  const trigger=dialog.getByRole('button',{name:/Game:/});
  const submit=dialog.getByRole('button',{name:'Create match'});
  await dialog.getByLabel('Nickname').fill('Host');
  await trigger.click();
  const list=dialog.getByRole('listbox',{name:'Game'});
  // Grow the real layout's listbox to represent a future larger catalog;
  // current keyboard navigation is separately exercised on React's actual options.
  await list.evaluate(el=>{
    const original=el.querySelector('button')!;
    for(let i=0;i<35;i++){
      const row=original.cloneNode(true) as HTMLButtonElement;
      row.querySelector('.custom-select__option-label')!.textContent='Future multiplayer game '+(i+1);
      row.setAttribute('aria-selected','false');row.tabIndex=-1;
      row.classList.remove('is-selected');el.append(row);
    }
  });
  for(const [width,height] of [[360,640],[320,480],[768,500],[1366,768]]){
    await page.setViewportSize({width,height});
    const bounds=(await dialog.boundingBox())!,action=(await submit.boundingBox())!,options=(await list.boundingBox())!;
    expect(bounds.y).toBeGreaterThanOrEqual(11);
    expect(bounds.y+bounds.height).toBeLessThanOrEqual(height-11);
    expect(action.y+action.height).toBeLessThanOrEqual(bounds.y+bounds.height);
    expect(options.height).toBeGreaterThanOrEqual(44);
    expect(await list.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
    await list.evaluate(el=>{el.scrollTop=el.scrollHeight});
    await expect.poll(()=>list.evaluate(el=>Math.abs(el.scrollHeight-el.clientHeight-el.scrollTop))).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({width:640,height:360});
  await submit.scrollIntoViewIfNeeded();
  const short=(await dialog.boundingBox())!,action=(await submit.boundingBox())!;
  expect(short.y).toBeGreaterThanOrEqual(11);
  expect(short.y+short.height).toBeLessThanOrEqual(349);
  expect(action.y+action.height).toBeLessThanOrEqual(short.y+short.height);
  await page.reload();
  await page.setViewportSize({width:360,height:480});
  await page.getByRole('button',{name:'Play a friend',exact:true}).click();
  await trigger.click();
  await expect(dialog.getByRole('option',{selected:true})).toBeFocused();
  await page.keyboard.press('Home');
  await expect(dialog.getByRole('option').first()).toBeFocused();
  await page.keyboard.press('End');
  await expect(dialog.getByRole('option').last()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(trigger).toHaveAttribute('aria-expanded','false');
  await expect(trigger).toBeFocused();
});

test('expired invitations can be renewed or removed from the lobby and board',async({page,context},testInfo)=>{
  await page.setViewportSize({width:360,height:640});
  const id='12345678-1234-4000-8000-123456789019',oldToken='a'.repeat(48),nextToken='b'.repeat(48);
  const match={id,game:'tic-tac-toe',names:['Host'],width:3,seat:1,turn:1,revision:0,
    updated:Date.now()-172900000,created:Date.now()-172900000,invitationExpires:Date.now()-1000,outcome:null,board:Array(9).fill(0)};
  let removed=false,renewals=0,removals=0;
  await page.addInitScript(({id,oldToken})=>{
    localStorage.setItem('arcade:match-guest','a'.repeat(64));
    if(!sessionStorage.getItem('seeded')){
      localStorage.setItem('arcade:invite:'+id,oldToken);
      sessionStorage.setItem('seeded','1');
    }
  },{id,oldToken});
  await page.route('**/v1/pilot/matches**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    if(req.method()==='POST'){
      const body=req.postDataJSON();
      if(path.endsWith('/invitation')){
        expect(body).toEqual({renew:true,revision:match.revision});renewals++;
        match.invitationExpires=Date.now()+172800000;match.revision++;
        return route.fulfill({json:{invite:nextToken,match}});
      }
      expect(body).toMatchObject({type:'remove',confirmActive:true,revision:match.revision});removals++;removed=true;
      return route.fulfill({json:{...match,outcome:'cancelled',revision:match.revision+1}});
    }
    return route.fulfill({json:path.endsWith('/'+id)?match:removed?[]:[match]});
  });
  await page.goto('/');
  const progress=page.locator('#in-progress');
  await expect(progress.getByText('Invitation expired',{exact:true})).toBeVisible();
  await progress.getByRole('button',{name:'Manage Tic-Tac-Toe invitation'}).click();
  const dialog=page.getByRole('dialog',{name:'Invite a friend'});
  const renew=dialog.getByRole('button',{name:'Create new invitation'});
  const remove=dialog.getByRole('button',{name:'Remove invitation'});
  await expect(renew).toBeEnabled();
  await expect(dialog.getByLabel('Invite link')).toHaveCount(0);
  await context.setOffline(true);
  await expect(renew).toBeDisabled();await expect(remove).toBeDisabled();
  await context.setOffline(false);
  await expect(renew).toBeEnabled();
  expect((await new AxeBuilder({page}).include('#share-invitation-panel').analyze()).violations).toEqual([]);
  for(const [width,height] of [[360,640],[768,1024],[1366,768]]){
    await page.setViewportSize({width,height});
    const bounds=(await dialog.boundingBox())!;
    expect(await dialog.evaluate(el=>el.scrollWidth)).toBeLessThanOrEqual(bounds.width+1);
    for(const button of [renew,remove]){
      const box=(await button.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(bounds.x);
      expect(box.x+box.width).toBeLessThanOrEqual(bounds.x+bounds.width+1);
    }
    await page.screenshot({path:testInfo.outputPath('expired-invitation-'+width+'.png')});
  }
  await renew.click();
  await expect(dialog.getByLabel('Invite link')).toHaveValue(new RegExp('&invite='+nextToken));
  await expect(progress.getByText('Invitation pending',{exact:true})).toBeVisible();
  expect(renewals).toBe(1);
  await dialog.getByRole('button',{name:'Close invitation'}).click();
  // Simulate the second expiry, and check the board management path.
  match.invitationExpires=Date.now()-1;
  await page.goto('/games/tic-tac-toe/#match='+id);
  const inline=page.locator('.invitation-inline');
  await expect(inline.getByText('Invitation expired',{exact:true})).toBeVisible();
  const deleteButton=inline.getByRole('button',{name:'Remove invitation'});
  await deleteButton.click();
  await answerConfirm(page,false);
  expect(removals).toBe(0);
  await deleteButton.click();
  await expect(confirmation(page)).toBeVisible();
  // An answer given after the connection dropped must not start the removal.
  await page.context().setOffline(true);
  await expect(deleteButton).toBeDisabled();
  await answerConfirm(page,true);
  expect(removals).toBe(0);
  await page.context().setOffline(false);
  await deleteButton.click();
  await answerConfirm(page,true);
  await expect(inline).toHaveCount(0);
  await expect(page).toHaveURL(/\/games\/tic-tac-toe\/$/);
  expect(removals).toBe(1);
  expect(await page.evaluate(id=>localStorage.getItem('arcade:invite:'+id),id)).toBeNull();
  await page.goto('/');
  await expect(progress.getByText('Invitation expired')).toHaveCount(0);
});
