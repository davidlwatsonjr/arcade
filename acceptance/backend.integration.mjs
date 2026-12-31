// Real HTTP API, Authentication and Firestore transactions; never use production.
import './friends.integration.mjs';
import './friends-api.integration.mjs';
import assert from 'node:assert/strict';
import {test,before,after} from 'node:test';
import {randomUUID,randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {createApp} from '../server/src/app.js';
import {createFirestoreStore} from '../server/src/firestore-store.js';
import {createSocialProfileStore,createMatchNameResolver} from '../server/src/social-profile.js';
import {createMatchStore} from '../server/src/pilot/firestore.mjs';
import {matchHandler} from '../server/src/pilot/server.mjs';
import {invitationCrypto} from '../server/src/pilot/invitations.mjs';
import {captures} from '../server/src/pilot/reversi.mjs';
import {spiderHistory} from '../src/cloud/fixtures/spider-history.ts';
const require=createRequire(new URL('../server/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore}=require('firebase-admin/firestore');
const projectId='demo-arcade-acceptance';
for(const [key,value] of Object.entries({FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8088'})){
 if(process.env[key]!==value)throw Error('Refusing non-local emulator: '+key);
}
if(process.env.GCLOUD_PROJECT && process.env.GCLOUD_PROJECT!==projectId)throw Error('Unexpected emulator project');
let app,db,server,base,alice,bob,other;
const guest=()=> 'Guest '+randomBytes(32).toString('hex');
async function account(){
 const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local-test',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:randomUUID()+'@example.test',password:randomUUID(),returnSecureToken:true})});
 assert.equal(response.status,200);
 return 'Bearer '+(await response.json()).idToken;
}
async function call(path,identity,{method='GET',body,status=200,headers={}}={}){
 const res=await fetch(base+path,{method,headers:{authorization:identity,'content-type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(25000)});
 assert.equal(res.status,status,method+' '+path);
 return res.json();
}
const post=(path,identity,body,status=200)=>call(path,identity,{method:'POST',body,status});
const matches='/v1/pilot/matches';
before(async()=>{
 app=initializeApp({projectId});db=getFirestore(app);
 const verifyToken=token=>getAuth(app).verifyIdToken(token);
 const pilot=matchHandler(createMatchStore(db),'http://127.0.0.1:4173',async token=>(await verifyToken(token)).uid,undefined,invitationCrypto(randomBytes(32).toString('hex')),createMatchNameResolver(createSocialProfileStore(db),getAuth(app)));
 server=createApp({verifyToken,store:createFirestoreStore(db),socialProfileStore:createSocialProfileStore(db),verifyProfileToken:token=>getAuth(app).verifyIdToken(token,true),pilot,allowedOrigins:['http://127.0.0.1:4173']});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 base='http://127.0.0.1:'+server.address().port;
 [alice,bob,other]=await Promise.all([account(),account(),account()]);
});
after(async()=>{
 if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
 if(db)await db.terminate();
 if(app)await deleteApp(app);
});
test('A1/A5/A6/A7: authenticated saves use real optimistic transactions and isolate accounts',async()=>{
 const path='/v1/saves/game-tic-tac-toe';
 const save=(value,baseRevision,identity=alice,status=200)=>call(path,identity,{method:'PUT',body:{value:{json:JSON.stringify(value)},baseRevision},status});
 await save(['X'],0);
 await call(path,bob,{status:404});
 assert.equal((await call(path,alice)).revision,1);
 const attempts=await Promise.all([['X','O'],['X',null,'O']].map(value=>fetch(base+path,{method:'PUT',headers:{authorization:alice,'content-type':'application/json'},body:JSON.stringify({value:{json:JSON.stringify(value)},baseRevision:1})})));
 assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);
 const winner=await call(path,alice);
 assert.equal(winner.revision,2);
 await save(['stale'],1,alice,409);
 assert.deepEqual(await call(path,alice),winner);
 await save(['resolved'],2);
 assert.equal((await call(path,alice)).value.json,'["resolved"]');
 await call(path,alice,{method:'DELETE',body:{baseRevision:3}});
 await call(path,alice,{status:404});
});
test('A1/A5/A7: full Spider history fits Firestore and remains account-scoped',async()=>{
 const path='/v1/saves/game-spider-solitaire';
 const value={schemaVersion:1,storageKey:'arcade:spider:v1',json:JSON.stringify(spiderHistory())};
 assert.equal(JSON.parse(value.json).undo.length,150);
 await call(path,alice,{method:'PUT',body:{value,baseRevision:0}});
 assert.deepEqual((await call(path,alice)).value,value);
 await call(path,bob,{status:404});
 await call(path,alice,{method:'PUT',body:{value,baseRevision:0},status:409});
 assert.deepEqual((await call(path,alice)).value,value);
});
for(const game of ['tic-tac-toe','connect-four','reversi','hangman','rock-paper-scissors','word-tiles']){
 test('D1-D5/E2/G15: '+game+' authenticated lifecycle, privacy, watch and rematch',async()=>{
  const created=await post(matches,alice,{game,name:'Host'},201);
  const path=matches+'/'+created.id;
  assert.equal((await post(path+'/invitation',alice,{})).invite,created.invite);
  await post(path+'/invitation',other,{},404);
  let state=await post(path,bob,{type:'join',invite:created.invite,name:'Opponent'});
  await call(path,other,{status:404});
  await post(path,other,{type:'join',invite:created.invite,name:'Intruder'},409);
  const move=async(identity,target)=>{
   const action={type:'move',actionId:randomUUID(),revision:state.revision,target};
   state=await post(path,identity,action);
   const repeated=await post(path,identity,action);
   assert.equal(repeated.revision,state.revision);
  };
  const initial=(await call(path,bob)).revision;
  const watch=call(path,bob,{headers:{'if-none-match':String(initial)}});
  const first=game==='word-tiles'?{kind:'pass'}:game==='hangman'?'CAT NAP':game==='reversi'?19:0;
  await move(alice,first);
  const updated=await watch;assert.ok(updated.revision>initial);
  if(game==='hangman'){
   assert.equal(updated.word,'___ ___');
   assert.equal(updated.secretWord,undefined);
   for(const letter of 'CATNP')await move(bob,letter);
  }else if(game==='word-tiles'){
   assert.equal(updated.tileState,undefined);assert.equal(updated.wordTiles.bag,undefined);assert.equal(updated.wordTiles.racks,undefined);
   assert.equal(updated.wordTiles.rack.length,7);
   for(let i=0;i<5;i++)await move(i%2?alice:bob,{kind:'pass'});
  }else if(game==='rock-paper-scissors'){
   assert.equal(updated.revealedChoices,null);
   assert.equal(updated.choice,null);
   await move(bob,1);
  }else if(game==='reversi'){
   while(state.outcome===null){
    const seat=state.turn,target=state.board.findIndex((_,i)=>captures(state.board,i,seat).length);
    assert.ok(target>=0);await move(seat===1?alice:bob,target);
   }
  }else{
   for(const [i,target] of (game==='tic-tac-toe'?[3,1,4,2]:[1,0,1,0,1,0]).entries())await move(i%2?alice:bob,target);
  }
  assert.notEqual(state.outcome,null);
  assert.equal((await call(path,alice)).outcome,(await call(path,bob)).outcome);
  const [a,b]=await Promise.all([post(path,alice,{type:'rematch'}),post(path,bob,{type:'rematch'})]);
  assert.equal(a.id,b.id);assert.notEqual(a.id,created.id);assert.equal(a.outcome,null);
  assert.ok((await call(matches,alice)).some(m=>m.id===created.id));
 });
}
test('G18: authenticated host revokes guest, recovers original seat and blocks stale guest',async()=>{
 const old=guest(),fresh=guest();
 const created=await post(matches,alice,{game:'tic-tac-toe',name:'Host'},201);
 const path=matches+'/'+created.id;
 let state=await post(path,old,{type:'join',invite:created.invite,name:'Guest'});
 state=await post(path,alice,{type:'move',target:4,revision:state.revision,actionId:randomUUID()});
 const watch=call(path,old,{headers:{'if-none-match':String(state.revision)},status:404});
 const issued=await post(path+'/reinvitation',alice,{type:'issue',confirm:true,revision:state.revision});
 await watch;
 await call(path,old,{status:404});
 const joined=await post(path,fresh,{type:'join',invite:issued.invite,name:'Recovered'});
 assert.equal(joined.id,created.id);assert.equal(joined.board[4],1);
 await post(path,guest(),{type:'join',invite:issued.invite,name:'Intruder'},404);
});

test('G15: expired account and guest invitations renew atomically without duplicating matches',async()=>{
 for(const host of [alice,guest()]){
  const created=await post(matches,host,{game:'tic-tac-toe',name:'Host'},201);
  const path=matches+'/'+created.id;
  // Age only this isolated emulator fixture; the public API still enforces expiry.
  await db.collection('arcadePilotMatches').doc(created.id).update({created:Date.now()-172900000});
  await post(path+'/invitation',other,{renew:true,revision:0},404);
  const joiner=guest();
  await post(path,joiner,{type:'join',invite:created.invite,name:'Guest'},410);
  const results=await Promise.all([0,1].map(()=>fetch(base+path+'/invitation',{method:'POST',headers:{authorization:host,'content-type':'application/json'},body:JSON.stringify({renew:true,revision:0})})));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const renewed=await results.find(r=>r.status===200).json();
  assert.equal(renewed.match.id,created.id);assert.equal(renewed.match.revision,1);
  assert.notEqual(renewed.invite,created.invite);
  const publicMatch=await call(path,host);
  assert.equal(publicMatch.invite,undefined);assert.equal(publicMatch.invitationCipher,undefined);
  assert.equal(publicMatch.invitationExpires,renewed.match.invitationExpires);
  if(host===alice)assert.equal((await post(path+'/invitation',host,{})).invite,renewed.invite);
  else await post(path+'/invitation',host,{},404);
  await post(path,joiner,{type:'join',invite:created.invite,name:'Guest'},404);
  await post(path,joiner,{type:'join',invite:renewed.invite,name:'Guest'});
  await post(path+'/invitation',host,{renew:true,revision:2},404);
 }
});

test('AR-022.1: display names use UID-scoped transactions independent of saves',async()=>{
 const path='/v1/profile/display-name';
 const put=(identity,displayName,baseRevision,status=200)=>call(path,identity,{method:'PUT',body:{displayName,baseRevision},status});
 assert.deepEqual(await call(path,alice),{displayName:'Player',revision:0});
 assert.deepEqual(await call(path,bob),{displayName:'Player',revision:0});
 await call(path,guest(),{status:401});
 assert.deepEqual(await put(alice,'  María  李 ',0),{displayName:'María 李',revision:1});
 assert.deepEqual(await put(bob,'María 李',0),{displayName:'María 李',revision:1});
 const changes=await Promise.all(['First','Second'].map(displayName=>fetch(base+path,{method:'PUT',headers:{authorization:alice,'content-type':'application/json'},body:JSON.stringify({displayName,baseRevision:1})})));
 assert.deepEqual(changes.map(r=>r.status).sort(),[200,409]);
 const selected=await call(path,alice);assert.equal(selected.revision,2);
 await put(alice,'Stale',1,409);
 assert.deepEqual(await call(path,alice),selected);
 assert.equal((await call(path,bob)).displayName,'María 李');
 assert.deepEqual(await call(path,other),{displayName:'Player',revision:0});
 const saves=await call('/v1/saves',alice);assert.ok(!saves.saves.some(save=>save.key.includes('display-name')));
 await call(path+'/other',other,{status:404});
});

test('AR-022.1: isolated Auth emulator Google/email-link identity in both orders',async()=>{
 const authBase='http://127.0.0.1:9099';
 const authPost=async(endpoint,body)=>{
  const response=await fetch(authBase+'/identitytoolkit.googleapis.com/v1/accounts:'+endpoint+'?key=local-test',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  assert.equal(response.status,200,endpoint);
  return response.json();
 };
 const google=(email,sub,verified=true)=>authPost('signInWithIdp',{
  requestUri:'http://127.0.0.1:4173/',returnSecureToken:true,returnIdpCredential:true,
  postBody:new URLSearchParams({providerId:'google.com',id_token:JSON.stringify({sub,email,email_verified:verified,name:'Google Person'})}).toString(),
 });
 const emailLink=async(email,idToken)=>{
  await authPost('sendOobCode',{requestType:'EMAIL_SIGNIN',email,continueUrl:'http://127.0.0.1:4173/auth/email-link/',canHandleCodeInApp:true});
  const codes=await (await fetch(authBase+'/emulator/v1/projects/'+projectId+'/oobCodes')).json();
  const code=codes.oobCodes.filter(c=>c.email===email).at(-1)?.oobCode;
  assert.ok(code);
  return authPost('signInWithEmailLink',{email,oobCode:code,...(idToken?{idToken}:{})});
 };
 const path='/v1/profile/display-name',name='Chosen Arcade name';
 for(const googleFirst of [true,false]){
  const email=randomUUID()+'@example.test',sub=randomUUID();
  const first=googleFirst?await google(email,sub):await emailLink(email);
  const firstIdentity='Bearer '+first.idToken;
  assert.deepEqual(await call(path,firstIdentity),{displayName:googleFirst?'Google Person':'Player',revision:0});
  const defaultMatch=await post(matches,firstIdentity,{game:'tic-tac-toe',name:'Spoof'},201);
  assert.deepEqual(defaultMatch.names,[googleFirst?'Google Person':'Player']);
  await call(path,firstIdentity,{method:'PUT',body:{displayName:name,baseRevision:0}});
  const second=googleFirst?await emailLink(email,first.idToken):await google(email,sub);
  assert.equal(second.localId,first.localId);
  assert.deepEqual(await call(path,'Bearer '+second.idToken),{displayName:name,revision:1});
  const ambiguous=await google(email,randomUUID(),false);
  assert.ok(ambiguous.needConfirmation||ambiguous.errorMessage);
  assert.equal(ambiguous.idToken,undefined);
  await getAuth(app).updateUser(first.localId,{disabled:true});
  await call(path,'Bearer '+second.idToken,{status:401});
 }
});

test('AR-022.2: authoritative Match names, snapshots, replacement and concurrent rematch',async()=>{
 const [host,joiner]=await Promise.all([account(),account()]);
 const profile='/v1/profile/display-name';
 const rename=(identity,displayName,baseRevision)=>call(profile,identity,{method:'PUT',body:{displayName,baseRevision}});
 await rename(host,'María 李',0);await rename(joiner,'María 李',0);
 const created=await post(matches,host,{game:'tic-tac-toe',name:'Spoof'},201),path=matches+'/'+created.id;
 assert.deepEqual(created.names,['María 李']);
 const joined=await post(path,joiner,{type:'join',invite:created.invite,name:'Spoof'});
 assert.deepEqual(joined.names,['María 李','María 李']);
 await rename(host,'New host',1);await rename(joiner,'New joiner',1);
 await call(path,other,{status:404});
 assert.deepEqual((await post(path,joiner,{type:'join',name:'Spoof'})).names,joined.names);
 const done=await post(path,host,{type:'resign',revision:joined.revision,actionId:randomUUID()});
 const [a,b]=await Promise.all([post(path,host,{type:'rematch'}),post(path,joiner,{type:'rematch'})]);
 assert.equal(a.id,b.id);assert.deepEqual(a.names,['New joiner','New host']);assert.deepEqual(b.names,a.names);
 assert.deepEqual((await call(path,host)).names,done.names);
 const mixed=await post(matches,host,{game:'tic-tac-toe'},201),mixedPath=matches+'/'+mixed.id;
 const oldGuest=guest();
 const initial=await post(mixedPath,oldGuest,{type:'join',invite:mixed.invite,name:'Guest'});
 const issued=await post(mixedPath+'/reinvitation',host,{type:'issue',confirm:true,revision:initial.revision});
 const replacement=await post(mixedPath,joiner,{type:'join',invite:issued.invite,name:'Spoof'});
 assert.deepEqual(replacement.names,['New host','New joiner']);
 await call(mixedPath,oldGuest,{status:404});
 const fallback=await post(matches,await account(),{game:'tic-tac-toe',name:'Spoof'},201);
 assert.deepEqual(fallback.names,['Player']);
});
