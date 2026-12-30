import {answerConfirm} from './fixtures/confirm';
import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {randomBytes,randomUUID} from 'node:crypto';
import {newMatch,change,digest,view,listMatches} from '../server/src/pilot/matches.mjs';
import {invitationCrypto,reinviteGuest,openReinvitation} from '../server/src/pilot/invitations.mjs';

test('host re-invites a guest from the live match, revokes old access and restores play in the same seat',async({browser,baseURL})=>{
 const crypto=invitationCrypto(randomBytes(32).toString('hex'));
 const uid=(key:string)=>'guest-'+digest(key.repeat(64));
 const match=newMatch('tic-tac-toe',uid('a'),'Host','original');
 change(match,uid('b'),{type:'join',invite:'original',name:'Lost guest'});
 change(match,uid('a'),{type:'move',target:4,revision:match.revision,actionId:randomUUID()});
 const path='/games/tic-tac-toe/#match='+match.id;
 const contexts=await Promise.all(['a','b','c'].map(()=>browser.newContext({baseURL,viewport:{width:360,height:720},serviceWorkers:'block'})));
 try{
   for(const [i,context] of contexts.entries()){
     await context.addInitScript(key=>localStorage.setItem('arcade:match-guest',key.repeat(64)),['a','b','c'][i]);
     await context.route('**/v1/pilot/matches**',route=>{
       const req=route.request(),url=new URL(req.url()),actor='guest-'+digest(req.headers().authorization.slice(6));
       try{
         if(req.method()==='GET'){
           return route.fulfill({json:url.pathname.endsWith('/matches')?listMatches(match.seats.includes(actor)?[match]:[],actor):view(match,actor)});
         }
         const body=req.postDataJSON();
         if(url.pathname.endsWith('/reinvitation')){
           reinviteGuest(match,actor,body,crypto);
           return route.fulfill({json:{invite:openReinvitation(match,crypto),match:view(match,actor)}});
         }
         change(match,actor,body);
         return route.fulfill({json:view(match,actor)});
       }catch(error:any){return route.fulfill({status:error.status??500,json:{error:error.message}});}
     });
   }
   const host=await contexts[0].newPage(),lost=await contexts[1].newPage(),newGuest=await contexts[2].newPage();
   await host.goto(path);await lost.goto(path);
   await expect(host.locator('.match-board button').nth(4)).toHaveText('X');
   await expect(lost.locator('.match-board button').first()).toBeEnabled();
   await lost.getByRole('button',{name:'Game menu'}).click();
   await expect(lost.getByRole('button',{name:'Re-invite guest',exact:true})).toHaveCount(0);
   await lost.keyboard.press('Escape');
   const issue=async(label='Re-invite guest')=>{
     await host.getByRole('button',{name:'Game menu'}).click();
     await host.locator('#game-options').getByRole('button',{name:label,exact:true}).click();
   };
   await issue();
   await answerConfirm(host,false);
   expect(match.replacement).toBeUndefined();
   await issue();
   await answerConfirm(host,true);
   const modal=host.getByRole('dialog',{name:'Re-invite guest'});
   await expect(modal.getByLabel('Invite link')).toHaveValue(/&invite=[a-f0-9]{48}&rejoin=1$/);
   const first=await modal.getByLabel('Invite link').inputValue();
   expect((await new AxeBuilder({page:host}).include('#invite-panel').analyze()).violations).toEqual([]);
   await expect(lost.locator('.match-board')).toHaveCount(0);
   await expect(lost.getByText('Match unavailable. Ask the host for a new invitation.',{exact:true})).toBeVisible();
   await modal.getByRole('button',{name:'Close invitation'}).click();
   await expect(host.locator('.match-board button').first()).toBeDisabled();
   await expect(host.getByText('Waiting for re-invited guest')).toBeVisible();
   await host.getByRole('link',{name:'Arcade — return to game library'}).click();
   const progress=host.locator('#in-progress');
   await expect(progress.getByText('Invitation pending',{exact:true})).toBeVisible();
   await progress.getByRole('button',{name:'Share Tic-Tac-Toe invitation'}).click();
   await expect(modal.getByLabel('Invite link')).toHaveValue(first);
   await modal.getByRole('button',{name:'Close invitation'}).click();
   await progress.getByRole('link',{name:/Tic-Tac-Toe Invitation pending/}).click();
   match.replacement.expires=Date.now()-1;
   await host.reload();
   const expired=host.locator('.invitation-inline');
   await expect(expired.getByText('Invitation expired',{exact:true})).toBeVisible();
   await expired.getByRole('button',{name:'Create new invitation'}).click();
   await expect(expired.getByLabel('Invite link')).toHaveValue(/&invite=[a-f0-9]{48}&rejoin=1$/);
   await host.getByRole('button',{name:'Game menu'}).click();
   await host.locator('#game-options').getByRole('button',{name:'Share invitation',exact:true}).click();
   await expect(modal.getByLabel('Invite link')).toHaveValue(/&invite=[a-f0-9]{48}&rejoin=1$/);
   const fresh=await modal.getByLabel('Invite link').inputValue();expect(fresh).not.toBe(first);
   await modal.getByRole('button',{name:'Close invitation'}).click();
   await newGuest.goto(first);
   const join=newGuest.getByRole('dialog',{name:'Join match'});
   await join.getByLabel('Nickname').fill('Returning guest');
   await join.getByRole('button',{name:'Join match'}).click();
   await expect(join.getByRole('alert')).toBeVisible();
   await Promise.all([newGuest.waitForEvent('load'),newGuest.goto(fresh)]);
   await join.getByLabel('Nickname').fill('Returning guest');
   await join.getByRole('button',{name:'Join match'}).click();
   await expect(newGuest.locator('.match-board button').nth(4)).toHaveText('X');
   await expect(newGuest.locator('.match-board button').first()).toBeEnabled();
   await expect(newGuest.locator('.match-players')).toHaveText('Host vs Returning guest');
   await expect(host.locator('.match-players')).toHaveText('Host vs Returning guest');
   await newGuest.locator('.match-board button').first().click();
   await expect(host.locator('.match-board button').first()).toHaveText('O');
   await expect(host.locator('.match-board button').nth(1)).toBeEnabled();
   expect(match.seats[1]).toBe(uid('c'));expect(match.replacement).toBeUndefined();
   expect(await host.evaluate(id=>localStorage.getItem('arcade:invite:'+id),match.id)).toBeNull();
   await expect(lost.locator('.match-board')).toHaveCount(0);
 }finally{await Promise.all(contexts.map(ctx=>ctx.close()));}
});
