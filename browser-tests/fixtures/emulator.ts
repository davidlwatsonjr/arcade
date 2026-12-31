// Helpers for the isolated emulator browser job. They never contact production.
import {expect,type APIRequestContext,type BrowserContext} from '@playwright/test';
import {createHash,randomUUID} from 'node:crypto';
const auth='http://127.0.0.1:9099';
const project='demo-arcade-acceptance';
const documents='http://127.0.0.1:8088/v1/projects/'+project+'/databases/(default)/documents/';
export async function routeAuth(context:BrowserContext,request:APIRequestContext){
 // Route real Firebase SDK Auth requests to the local emulator. Never send to Google.
 await context.route('https://identitytoolkit.googleapis.com/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  const result=await request.fetch(auth+'/identitytoolkit.googleapis.com'+url.pathname+url.search,{method:req.method(),data:req.postData()??undefined,headers:{'content-type':'application/json'}});
  await route.fulfill({response:result});
 });
 await context.route('https://securetoken.googleapis.com/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  const result=await request.fetch(auth+'/securetoken.googleapis.com'+url.pathname+url.search,{method:req.method(),data:req.postData()??undefined,headers:{'content-type':'application/x-www-form-urlencoded'}});
  await route.fulfill({response:result});
 });
}
export async function signIn(context:BrowserContext,request:APIRequestContext,email:string){
 await routeAuth(context,request);
 const send=await request.post(auth+'/identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=local-test',{data:{requestType:'EMAIL_SIGNIN',email,continueUrl:'http://127.0.0.1:4173/auth/email-link/',canHandleCodeInApp:true}});
 expect(send.ok()).toBe(true);
 const code=(await emailedCode(request,email))!;
 expect(code).toBeTruthy();
 const page=await context.newPage();
 await page.goto('/auth/email-link/?mode=signIn&oobCode='+encodeURIComponent(code)+'&apiKey=local-test');
 await page.getByLabel('Email address').fill(email);
 await page.getByRole('button',{name:'Continue'}).click();
 await expect(page.getByText('You’re signed in.')).toBeVisible();
 return page;
}

type Fields={fields?:Record<string,{stringValue?:string}>};
async function field(request:APIRequestContext,path:string,name:string){
 // The emulator's owner token bypasses rules; it means nothing outside it.
 const response=await request.get(documents+path,{headers:{authorization:'Bearer owner'}});
 if(response.status()===404)return [];
 expect(response.ok()).toBe(true);
 const body=await response.json() as Fields&{documents?:Fields[]};
 return (body.documents??(body.fields?[body]:[])).map(doc=>doc.fields?.[name]?.stringValue??'');
}
// The account that the server would notify on this device, if any.
export async function pushOwner(request:APIRequestContext,token:string){
 return (await field(request,'arcadePushDevices/'+createHash('sha256').update(token).digest('hex'),'uid'))[0]??null;
}
// Device tokens that the server sent one match's notifications to, in order.
export async function sentPushes(request:APIRequestContext,match:string){
 return (await field(request,'acceptancePushes?pageSize=300&orderBy=order','delivery'))
  .filter(delivery=>delivery.endsWith(' '+match)).map(delivery=>delivery.split(' ')[0]);
}

// Stands in for the browser's push service. Arcade, Firebase Messaging and the
// Arcade API still run their real registration code.
export async function installPushDevice(context:BrowserContext){
 const device=randomUUID();
 let registrations=0;
 await context.route('https://firebaseinstallations.googleapis.com/**',route=>route.fulfill({json:{
  name:'projects/'+project+'/installations/fixture',fid:'c'+'a'.repeat(21),refreshToken:'fixture',
  authToken:{token:'fixture',expiresIn:'604800s'}}}));
 await context.route('https://fcmregistrations.googleapis.com/**',route=>route.fulfill({json:{
  token:route.request().method()==='POST'?device+'-'+ ++registrations:undefined}}));
 await context.addInitScript(()=>{
  Object.defineProperty(Notification,'permission',{configurable:true,value:'granted'});
  Object.defineProperty(Notification,'requestPermission',{configurable:true,value:async()=>'granted'});
  const key='test-push-subscription',scope=new URL('/push-notifications/',location.origin).href;
  const subscription=(id:string)=>({endpoint:'https://push.example.test/'+id,
   getKey:()=>new TextEncoder().encode(id).buffer,
   unsubscribe:async()=>{localStorage.removeItem(key);return true;}});
  const current=()=>{const id=localStorage.getItem(key);return id?subscription(id):null;};
  const registration=Object.create(ServiceWorkerRegistration.prototype,{
   scope:{value:scope},active:{value:{state:'activated'}},installing:{value:null},waiting:{value:null},
   update:{value:async()=>undefined},
   pushManager:{value:{getSubscription:async()=>current(),subscribe:async()=>{
    localStorage.setItem(key,crypto.randomUUID());return current();}}}});
  const sw=navigator.serviceWorker,register=sw.register.bind(sw),get=sw.getRegistration.bind(sw);
  Object.defineProperty(sw,'register',{configurable:true,value:async(url:string,options?:RegistrationOptions)=>
   url==='/arcade-push-sw.js'?registration:register(url,options)});
  Object.defineProperty(sw,'getRegistration',{configurable:true,value:async(url?:string)=>url===scope?registration:get(url)});
 });
}

// The code in the latest sign-in email, as the emulator records it.
export async function emailedCode(request:APIRequestContext,email:string){
 const response=await request.get(auth+'/emulator/v1/projects/'+project+'/oobCodes');
 return (await response.json()).oobCodes.filter((code:{email:string})=>code.email===email).at(-1)?.oobCode as string|undefined;
}
