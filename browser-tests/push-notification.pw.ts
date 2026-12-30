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
        return {scope,pushManager:{getSubscription:async()=>({})},update:async()=>{sessionStorage.setItem('push-worker-updates',String(Number(sessionStorage.getItem('push-worker-updates')??0)+1));}};
      }
      return real(scope);
    }});
  });
  const posts:{url:string;body:unknown}[]=[];
  await page.route('**/v1/pilot/**',route=>{
    if(route.request().method()!=='GET')posts.push({url:route.request().url(),body:route.request().postDataJSON()});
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
  // F4: a permission change while away from Arcade revokes the token on focus.
  await page.evaluate(()=>{
    Object.defineProperty(Notification,'permission',{configurable:true,value:'denied'});
    Object.defineProperty(Notification,'requestPermission',{configurable:true,value:async()=> 'denied'});
    window.dispatchEvent(new Event('focus'));
  });
  const enable=page.getByRole('button',{name:'Turn on for this browser'});
  await expect(enable).toBeEnabled();
  await expect.poll(()=>page.evaluate(()=>localStorage.getItem('arcade:push-device'))).toBeNull();
  expect(posts).toHaveLength(1);
  expect(posts[0].url).toContain('/push');
  expect(posts[0].body).toEqual({type:'disable',token:'fixture'});
  await enable.click();
  await expect(page.getByText('Notifications are blocked. You can allow them in your browser settings.')).toBeVisible();
  expect(posts).toHaveLength(1);
});

for(const outcome of ['succeeds','fails'] as const){
 test('turning notifications off drops the browser subscription when unsubscribing '+outcome,async({page,request})=>{
  test.skip(!(await request.get('/arcade-push-sw.js')).ok(),'Requires production-configured push worker build');
  await page.addInitScript(fails=>{
    if(!sessionStorage.getItem('seeded')){
      sessionStorage.setItem('seeded','1');
      localStorage.setItem('arcade:push-device',JSON.stringify({owner:null,token:'fixture',checked:Date.now()}));
    }
    Object.defineProperty(Notification,'permission',{configurable:true,value:'granted'});
    const sw=navigator.serviceWorker,real=sw.getRegistration.bind(sw);
    const subscription={unsubscribe:async()=>{
      sessionStorage.setItem('unsubscribed',String(Number(sessionStorage.getItem('unsubscribed')??0)+1));
      if(fails)throw Error('Subscription is gone');
      return true;
    }};
    Object.defineProperty(sw,'getRegistration',{configurable:true,value:async(scope?:string)=>
      scope===new URL('/push-notifications/',location.origin).href
        ?{scope,update:async()=>undefined,pushManager:{getSubscription:async()=>subscription}}:real(scope)});
  },outcome==='fails');
  const posts:unknown[]=[];
  await page.route('**/v1/pilot/**',route=>{
    if(route.request().method()!=='GET')posts.push(route.request().postDataJSON());
    return route.fulfill({json:[]});
  });
  await page.goto('/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('tab',{name:'Gameplay'}).click();
  await page.getByRole('button',{name:'Turn off on this browser'}).click();
  await expect(page.getByRole('button',{name:'Turn on for this browser'})).toBeEnabled();
  expect(posts).toEqual([{type:'disable',token:'fixture'}]);
  expect(await page.evaluate(()=>[sessionStorage.getItem('unsubscribed'),localStorage.getItem('arcade:push-device')])).toEqual(['1',null]);
 });
}

test('a sign-in or sign-out explains why notifications turned off',async({page,request})=>{
  test.skip(!(await request.get('/arcade-push-sw.js')).ok(),'Requires production-configured push worker build');
  await page.addInitScript(()=>{
    if(!sessionStorage.getItem('seeded')){
      sessionStorage.setItem('seeded','1');
      localStorage.setItem('arcade:push-device',JSON.stringify({owner:'previous-account',token:'fixture',checked:Date.now()}));
    }
    Object.defineProperty(Notification,'permission',{configurable:true,value:'granted'});
  });
  await page.route('**/v1/pilot/**',route=>route.fulfill({json:[]}));
  await page.goto('/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('tab',{name:'Gameplay'}).click();
  await expect(page.getByText('Notifications turned off because you signed in or out.')).toBeVisible();
  await expect(page.getByRole('button',{name:'Turn on for this browser'})).toBeEnabled();
});

for(const optOut of [false,true]){
 test('a revoked subscription '+(optOut?'stays off after opting out during the check':'registers again'),async({page,request})=>{
  test.skip(!(await request.get('/arcade-push-sw.js')).ok(),'Requires production-configured push worker build');
  await page.addInitScript(()=>{
    localStorage.setItem('arcade:push-device',JSON.stringify({owner:null,token:'fixture',checked:Date.now()}));
    Object.defineProperty(Notification,'permission',{configurable:true,value:'granted'});
    const sw=navigator.serviceWorker,real=sw.getRegistration.bind(sw);
    const state=window as unknown as {finishCheck?:()=>void;registrations:number};
    state.registrations=0;
    const check=new Promise<null>(resolve=>{state.finishCheck=()=>resolve(null);});
    Object.defineProperty(sw,'getRegistration',{configurable:true,value:async(scope?:string)=>
      scope===new URL('/push-notifications/',location.origin).href
        ?{scope,update:async()=>undefined,pushManager:{getSubscription:()=>check}}:real(scope)});
    const register=sw.register.bind(sw);
    Object.defineProperty(sw,'register',{configurable:true,value:async(url:string,options?:RegistrationOptions)=>{
      if(url!=='/arcade-push-sw.js')return register(url,options);
      state.registrations++;
      throw Error('Registration stops here');
    }});
  });
  await page.goto('/');
  await page.evaluate(off=>{
    if(off)localStorage.removeItem('arcade:push-device');
    (window as unknown as {finishCheck:()=>void}).finishCheck();
  },optOut);
  const registrations=()=>page.evaluate(()=>(window as unknown as {registrations:number}).registrations);
  if(optOut){await page.waitForTimeout(1000);expect(await registrations()).toBe(0);}
  else await expect.poll(registrations).toBe(1);
 });
}
