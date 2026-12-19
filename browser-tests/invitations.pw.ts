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
    await other.getByRole('button',{name:'Join match'}).click();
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
  await expect(picker.getByRole('option')).toHaveCount(5);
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
  await dialog.getByRole('button',{name:'Copy invite link'}).click();
  await expect(dialog.getByRole('button',{name:'Copied'})).toBeVisible();
  expect(await page.evaluate(()=>sessionStorage.getItem('copied'))).toBe(link);
  await dialog.getByRole('button',{name:'Close invitation'}).click();
  const inline=page.locator('.invitation-inline');
  await expect(inline.getByLabel('Invite link')).toHaveValue(link);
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
  await nav.getByRole('button',{name:'Multiplayer Matches',exact:true}).click();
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
