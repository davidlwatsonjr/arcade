import {expect,test} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const sections=['Pinned Games','In Progress','All Games'];
const match=(id:string,overrides={})=>({id,game:'tic-tac-toe',board:Array(9).fill(0),
  names:['Host','Rival'],width:3,turn:1,seat:1,revision:1,outcome:null,updated:1797090000000,...overrides});

test('drawer disclosures start collapsed, use shared catalog filters and fit touch and keyboard navigation',async({page})=>{
  await page.route('**/v1/pilot/matches**',route=>route.fulfill({json:[]}));
  await page.goto('/');
  const trigger=page.getByRole('button',{name:'Open navigation'});
  const nav=page.getByRole('navigation',{name:'Arcade navigation'});
  await expect(page.getByRole('button',{name:'Sign In',exact:true})).toBeVisible();
  for(const viewport of [{width:360,height:640},{width:768,height:1024},{width:1280,height:800}]){
    await page.setViewportSize(viewport);
    await trigger.click();
    for(const name of sections){
      const button=nav.getByRole('button',{name,exact:true});
      await expect(button).toHaveAttribute('aria-expanded','false');
      const id=await button.getAttribute('aria-controls');
      await expect(page.locator('#'+id)).toBeHidden();
      await expect(button.locator('svg.navigation-icon')).toBeVisible();
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    const all=nav.getByRole('button',{name:'All Games',exact:true});
    await all.focus();
    await page.keyboard.press('Enter');
    await expect(all).toHaveAttribute('aria-expanded','true');
    const gameList=nav.locator('#nav-all-games .nav-game-list');
    await expect(gameList.getByRole('link')).toHaveCount(32);
    await expect(gameList.locator('.nav-game-icon')).toHaveCount(32);
    expect(await nav.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    const snake=gameList.getByRole('link',{name:'Snake',exact:true});
    await snake.focus();
    await expect(snake).toBeFocused();
    await expect(page.locator('body')).toHaveCSS('position','fixed');
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  }
  await page.getByRole('group',{name:'Filter All Games'}).getByRole('button',{name:'Board',exact:true}).click();
  await page.getByRole('searchbox',{name:'Search games',exact:true}).fill('strategy');
  const lobbyLinks=await page.locator('#all-games .game-card-link').evaluateAll(links=>links.map(link=>link.getAttribute('href')));
  expect(lobbyLinks.length).toBeGreaterThan(0);
  await trigger.click();
  await nav.getByRole('button',{name:'All Games',exact:true}).click();
  const list=nav.locator('#nav-all-games .nav-game-list');
  expect(await list.getByRole('link').evaluateAll(links=>links.map(link=>link.getAttribute('href')))).toEqual(lobbyLinks);
  const search=nav.getByRole('searchbox',{name:'Search all games'});
  await expect(search).toHaveValue('strategy');
  await search.fill('no-such-game');
  await expect(nav.getByText('No games match your search.')).toBeVisible();
  await search.fill('chess');
  await expect(list.getByRole('link',{name:'Chess',exact:true})).toBeVisible();
  expect((await new AxeBuilder({page}).include('#navigation-panel').analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('searchbox',{name:'Search games',exact:true})).toHaveValue('chess');
});

test('pinned and in-progress links update from storage, resume the game, and work offline',async({page,context})=>{
  await page.route('**/v1/pilot/matches**',route=>route.fulfill({json:[]}));
  await page.goto('/');
  const trigger=page.getByRole('button',{name:'Open navigation'});
  const nav=page.getByRole('navigation',{name:'Arcade navigation'});
  await expect(page.getByRole('button',{name:'Sign In',exact:true})).toBeVisible();
  await trigger.click();
  await nav.getByRole('button',{name:'Pinned Games',exact:true}).click();
  await expect(nav.getByText('No pinned games yet.')).toBeVisible();
  await nav.getByRole('button',{name:'In Progress',exact:true}).click();
  await expect(nav.getByText('No games in progress.')).toBeVisible();
  await page.keyboard.press('Escape');
  const card=page.locator('#all-games').getByRole('button',{name:'Pin Tic-Tac-Toe',exact:true});
  await card.click();
  await trigger.click();
  await nav.getByRole('button',{name:'Pinned Games',exact:true}).click();
  await nav.locator('#nav-pinned').getByRole('link',{name:'Tic-Tac-Toe',exact:true}).click();
  await expect(page).toHaveURL(/\/games\/tic-tac-toe\/$/);
  await page.locator('.cell').nth(4).click();
  await expect(page.locator('.cell.computer')).toHaveCount(1);
  const board=await page.locator('.cell').allTextContents();
  await trigger.click();
  await nav.getByRole('button',{name:'In Progress',exact:true}).click();
  await expect(nav.locator('#nav-progress').getByRole('link',{name:'Tic-Tac-Toe',exact:true})).toBeVisible();
  await nav.locator('#nav-progress').getByRole('link',{name:'Tic-Tac-Toe',exact:true}).click();
  await expect(nav).toBeHidden();
  expect(await page.locator('.cell').allTextContents()).toEqual(board);
  // Cross-tab storage events update the visible drawer without reopening it.
  await trigger.click();
  await nav.getByRole('button',{name:'Pinned Games',exact:true}).click();
  const other=await context.newPage();
  await other.goto('/');
  await other.evaluate(()=>localStorage.setItem('arcade:lobby:pins',JSON.stringify(['memory'])));
  await expect(nav.locator('#nav-pinned').getByRole('link',{name:'Memory',exact:true})).toBeVisible();
  await expect(nav.locator('#nav-pinned').getByRole('link',{name:'Tic-Tac-Toe',exact:true})).toHaveCount(0);
  await other.close();
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await expect(nav.getByRole('button',{name:'My matches',exact:true})).toBeDisabled();
  await nav.getByRole('button',{name:'In Progress',exact:true}).click();
  await expect(nav.locator('#nav-progress').getByRole('link',{name:'Tic-Tac-Toe',exact:true})).toBeVisible();
  await nav.locator('#nav-pinned').getByRole('link',{name:'Memory',exact:true}).click();
  await expect(page.getByRole('group',{name:'Memory board'})).toBeVisible();
  await context.setOffline(false);
});

test('sidebar and lobby share match status and removed matches; same-game links open the selected match',async({page})=>{
  const first='00000000-0000-4000-8000-000000000001';
  const second='00000000-0000-4000-8000-000000000002';
  const third='00000000-0000-4000-8000-000000000003';
  await page.addInitScript(()=>localStorage.setItem('arcade:match-guest','a'.repeat(64)));
  let matches=[match(first,{names:['Host','First rival'],notifications:[{revision:1,type:'moved',at:1797090000000}]}),
    match(second,{names:['Host','Second rival'],turn:2}),match(third,{outcome:'draw',names:['Host','Finished rival']})];
  await page.route('**/v1/pilot/matches**',route=>{
    const id=new URL(route.request().url()).pathname.split('/matches/')[1];
    if(route.request().method()==='POST'&&route.request().postDataJSON().type==='remove'){
      const removed=matches.find(m=>m.id===id);
      matches=matches.filter(m=>m.id!==id);
      return route.fulfill({json:removed});
    }
    return route.fulfill({json:id?matches.find(m=>m.id===id):matches});
  });
  await page.goto('/');
  const progress=page.locator('#in-progress');
  await expect(progress.getByRole('link',{name:/Tic-Tac-Toe Your turn vs First rival/})).toBeVisible();
  await expect(progress.getByText('Finished rival',{exact:false})).toHaveCount(0);
  await page.getByRole('button',{name:'Open navigation'}).click();
  const nav=page.getByRole('navigation',{name:'Arcade navigation'});
  await nav.getByRole('button',{name:'My matches',exact:true}).click();
  const lobby=page.getByRole('dialog',{name:'My matches'});
  await lobby.getByText('Finished (1)',{exact:true}).click();
  await lobby.getByRole('button',{name:/Remove Tic-Tac-Toe match with Finished rival/}).click();
  await expect(lobby.getByText('Match removed from your list.')).toBeVisible();
  await lobby.getByRole('button',{name:'Close matches'}).click();
  await page.getByRole('button',{name:'Open navigation'}).click();
  await nav.getByRole('button',{name:'In Progress',exact:true}).click();
  await expect(nav.getByRole('link',{name:/Tic-Tac-Toe.*First rival.*Your turn.*1 unread/})).toBeVisible();
  await expect(nav.getByRole('link',{name:/Tic-Tac-Toe.*Second rival.*Waiting for opponent/})).toBeVisible();
  await expect(nav.getByText('Finished rival',{exact:false})).toHaveCount(0);
  await nav.getByRole('link',{name:/Tic-Tac-Toe.*First rival/}).click();
  await expect(page).toHaveURL(new RegExp(first+'$'));
  await expect(page.locator('.match-board')).toBeVisible();
  await page.getByRole('button',{name:'Open navigation'}).click();
  await nav.getByRole('button',{name:'In Progress',exact:true}).click();
  await nav.getByRole('link',{name:/Tic-Tac-Toe.*Second rival/}).click();
  await expect(page).toHaveURL(new RegExp(second+'$'));
  await expect(page.locator('.match-board')).toBeVisible();
  await expect(page.locator('.match-pilot')).toHaveAttribute('data-match-turn','waiting');
  await page.getByRole('button',{name:'Open navigation'}).click();
  await nav.getByRole('button',{name:'All Games',exact:true}).click();
  await nav.getByRole('searchbox',{name:'Search all games'}).fill('Tic-Tac-Toe');
  await nav.locator('#nav-all-games').getByRole('link',{name:'Tic-Tac-Toe',exact:true}).click();
  await expect(page).toHaveURL(/\/games\/tic-tac-toe\/$/);
  await expect(page.locator('[data-solo-game]')).toBeVisible();
});

test('signed-in drawer uses account pins and progress, not guest data',async({page})=>{
  test.skip(process.env.VITE_ARCADE_EMAIL_LINK_ENABLED!=='true','Requires configured Firebase web build.');
  const account={localId:'sidebar-fixture',email:'test@example.com',emailVerified:true};
  await page.addInitScript(()=>{
    if(localStorage.getItem('sidebar-fixture-seeded'))return;
    localStorage.setItem('sidebar-fixture-seeded','true');
    localStorage.setItem('arcade:lobby:pins',JSON.stringify(['memory']));
    localStorage.setItem('arcade.tictactoe.board.v1',JSON.stringify(['X',null,null,null,'O',null,null,null,null]));
    localStorage.setItem('arcade:account:sidebar-fixture:profile-preferences',JSON.stringify({settings:{'arcade:lobby:pins':['hangman']},devices:{},best:0}));
    localStorage.setItem('arcade:account:sidebar-fixture:arcade:ultimate-ttt:v1',JSON.stringify({moves:3,winner:null}));
  });
  await page.route('https://identitytoolkit.googleapis.com/**',route=>route.fulfill({json:
    route.request().url().includes('accounts:lookup')?{users:[account]}:{...account,idToken:'local-test',refreshToken:'fixture',expiresIn:'3600'}}));
  await page.route('**/v1/saves**',route=>route.fulfill({status:404,json:{error:'save_not_found'}}));
  await page.route('**/v1/pilot/matches**',route=>route.fulfill({json:[]}));
  await page.goto('/auth/email-link/?mode=signIn&oobCode=fixture&apiKey=test');
  await page.getByLabel('Email address').fill(account.email);
  await page.getByRole('button',{name:'Continue'}).click();
  await expect(page.getByText('You’re signed in.')).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('banner').getByRole('button',{name:'Profile',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Open navigation'}).click();
  const nav=page.getByRole('navigation',{name:'Arcade navigation'});
  await nav.getByRole('button',{name:'Pinned Games',exact:true}).click();
  await expect(nav.locator('#nav-pinned').getByRole('link',{name:'Hangman',exact:true})).toBeVisible();
  await expect(nav.locator('#nav-pinned').getByRole('link',{name:'Memory',exact:true})).toHaveCount(0);
  await nav.getByRole('button',{name:'In Progress',exact:true}).click();
  await expect(nav.locator('#nav-progress').getByRole('link',{name:'Ultimate Tic-Tac-Toe',exact:true})).toBeVisible();
  await expect(nav.locator('#nav-progress').getByRole('link',{name:'Tic-Tac-Toe',exact:true})).toHaveCount(0);
});
