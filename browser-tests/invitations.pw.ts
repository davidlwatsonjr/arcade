import {test,expect} from '@playwright/test';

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
    await expect(page.locator('.match-board button').first()).toBeEnabled();
  } finally {await host.close();await guest.close()}
});
