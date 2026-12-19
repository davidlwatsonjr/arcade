import {expect,test} from '@playwright/test';

test('an enabled device refreshes only its dedicated push worker without re-subscribing',async({page,request})=>{
  const worker=await request.get('/arcade-push-sw.js');
  test.skip(!worker.ok(),'Requires production-configured push worker build');
  const source=await worker.text();
  expect(source).toContain('/notification-badge.png');
  expect(source).toContain('arcade:notification-wake');
  const badge=await request.get('/notification-badge.png');
  expect(badge.ok()).toBe(true);
  expect(badge.headers()['content-type']).toContain('image/png');
  const png=await badge.body();
  expect([png.readUInt32BE(16),png.readUInt32BE(20),png[25]]).toEqual([96,96,6]);

  await page.addInitScript(()=>{
    localStorage.setItem('arcade:push-device',JSON.stringify({owner:null,token:'fixture',checked:Date.now()}));
    Object.defineProperty(Notification,'permission',{configurable:true,value:'granted'});
    const sw=navigator.serviceWorker;
    const real=sw.getRegistration.bind(sw);
    Object.defineProperty(sw,'getRegistration',{configurable:true,value:async (scope?:string)=>{
      if(scope===new URL('/push-notifications/',location.origin).href){
        return {scope,update:async()=>{sessionStorage.setItem('push-worker-updates',String(Number(sessionStorage.getItem('push-worker-updates')??0)+1));}};
      }
      return real(scope);
    }});
  });
  const posts:string[]=[];
  await page.route('**/v1/pilot/**',route=>{
    if(route.request().method()!=='GET')posts.push(route.request().url());
    return route.fulfill({json:[]});
  });
  await page.goto('/');
  await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('push-worker-updates'))).toBe('1');
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('tab',{name:'Gameplay'}).click();
  await expect(page.getByRole('button',{name:'Turn off on this browser'})).toBeVisible();
  expect(await page.evaluate(()=>sessionStorage.getItem('push-worker-updates'))).toBe('1');
  expect(posts).toEqual([]);
});
