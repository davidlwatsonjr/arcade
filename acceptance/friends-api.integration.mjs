// AR-022.3/.4/.5/.6: the Friends HTTP API with real Auth and Firestore emulators.
import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import {randomBytes,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {createApp} from '../server/src/app.js';
import {createFirestoreStore} from '../server/src/firestore-store.js';
import {createSocialProfileStore,createMatchNameResolver} from '../server/src/social-profile.js';
import {createMatchStore} from '../server/src/pilot/firestore.mjs';
import {matchHandler} from '../server/src/pilot/server.mjs';
import {invitationCrypto} from '../server/src/pilot/invitations.mjs';
import {createPushService} from '../server/src/pilot/push.mjs';
import {createFriendsApi} from '../server/src/friends/http.js';
import {createFriendStore} from '../server/src/friends/store.js';
import {createFriendRetention} from '../server/src/friends/retention.js';
import {createDirectInvitations,invitationLifetime} from '../server/src/friends/invitations.js';
import {lookupCrypto} from '../server/src/friends/lookup-crypto.js';
import {pairKey} from '../server/src/friends/relationship.js';
import {advance,movesFor} from '../server/src/checkers/engine.mjs';
import {arrange} from '../server/src/gin-rummy/engine.mjs';
import {registerTestGames,removeTestGames} from '../server/test/fixtures/test-games.mjs';
import {deleteSocialData} from '../server/scripts/delete-social-data.mjs';

const require=createRequire(new URL('../server/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore}=require('firebase-admin/firestore');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099','Only isolated emulator allowed');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8088','Only isolated emulator allowed');

const app=initializeApp({projectId:'demo-arcade-acceptance'},'friends-api-'+randomUUID()),db=getFirestore(app),auth=getAuth(app);
const origin='http://127.0.0.1:4173',secret=randomBytes(32).toString('hex'),delay=600;
let skew=0;
const clock=()=>Date.now()+skew;
const pushes=[],events=[];
const push=createPushService(db,{send:async(message,dryRun)=>{if(!dryRun)pushes.push(message);}},origin);
const profiles=createSocialProfileStore(db),resolveName=createMatchNameResolver(profiles,auth);
const store=createFriendStore(db,{clock}),invitations=createDirectInvitations(db,{clock});
const friends=createFriendsApi({auth,store,invitations,retention:createFriendRetention(db,{clock}),crypto:lookupCrypto(secret),resolveName,push,delay,log:entry=>events.push(entry)});
const pilot=matchHandler(createMatchStore(db),origin,async token=>(await auth.verifyIdToken(token)).uid,push,invitationCrypto(secret),resolveName);
const server=createApp({store:createFirestoreStore(db),socialProfileStore:profiles,friends,pilot,allowedOrigins:[origin],
  verifyToken:token=>auth.verifyIdToken(token),verifyProfileToken:token=>auth.verifyIdToken(token,true)});
let base;
before(async()=>{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+server.address().port;});
after(async()=>{await friends.idle();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await db.terminate();await deleteApp(app);});

async function call(user,path,{method='GET',body,status=200}={}){
  const response=await fetch(base+path,{method,headers:{...(user&&{authorization:user.guest??'Bearer '+user.token}),...(body&&{'content-type':'application/json'})},body:body&&JSON.stringify(body)});
  const data=await response.json();
  assert.equal(response.status,status,method+' '+path+' '+JSON.stringify(data));
  return data;
}
const post=(user,path,body,status)=>call(user,path,{method:'POST',body,status});
async function player(name,discoverable=true,{verified=true,ready=true}={}){
  const email=randomUUID()+'@example.test',password=randomUUID();
  const {uid}=await auth.createUser({email,password,emailVerified:verified});
  const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local-test',{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
  const user={uid,email,name,token:(await response.json()).idToken};
  if(ready){
    await call(user,'/v1/profile/display-name',{method:'PUT',body:{displayName:name,baseRevision:0}});
    await call(user,'/v1/friends/preference',{method:'PUT',body:{discoverable,baseRevision:0}});
  }
  return user;
}
const overview=user=>call(user,'/v1/friends');
const request=async(user,email,id=randomUUID())=>{const receipt=await post(user,'/v1/friends/requests',{id,email});await friends.idle();return receipt;};
async function befriend(a,b){
  await request(a,b.email);
  const received=(await overview(b)).received.find(item=>item.displayName===a.name);
  await post(b,'/v1/friends/actions',{type:'accept',id:received.id});
  return received.id;
}
const invite=(user,friend,game='tic-tac-toe',id=randomUUID(),status=200)=>post(user,'/v1/friends/invitations',{id,friend,game},status).then(()=>id);
const matchesOf=user=>call(user,'/v1/pilot/matches');
const pair=async(a,b)=>(await db.collection('arcadeFriendPairs').doc(pairKey(a.uid,b.uid)).get()).data();
const sealed=async user=>(await db.collection('arcadeFriendSenders').doc(user.uid).collection('receipts').get()).docs.map(doc=>doc.data().submission);
function assertPrivate(value,...users){
  const text=JSON.stringify(value);
  for(const user of users)for(const hidden of [user.uid,user.email])assert.equal(text.includes(hidden),false,'leaked '+hidden);
}

test('61-A/61-E: only verified accounts, and only after an explicit name and discovery choice',async()=>{
  const [fresh,unverified,target]=await Promise.all([player('New',true,{ready:false}),player('Unverified',true,{verified:false,ready:false}),player('Target')]);
  const initial=await overview(fresh);
  assert.deepEqual([initial.ready,initial.preference],[false,{discoverable:false,revision:0}]);
  await post(fresh,'/v1/friends/requests',{id:randomUUID(),email:target.email},409);
  assert.equal((await overview(target)).received.length,0);
  await call(unverified,'/v1/friends',{status:401});
  await call(null,'/v1/friends',{status:401});
  await call({guest:'Guest '+'a'.repeat(64)},'/v1/friends',{status:401});
  // Neither a name nor a choice is enough on its own.
  await call(fresh,'/v1/profile/display-name',{method:'PUT',body:{displayName:'New',baseRevision:0}});
  await post(fresh,'/v1/friends/requests',{id:randomUUID(),email:target.email},409);
  const choiceOnly=await player('Choice',true,{ready:false});
  await call(choiceOnly,'/v1/friends/preference',{method:'PUT',body:{discoverable:true,baseRevision:0}});
  await post(choiceOnly,'/v1/friends/requests',{id:randomUUID(),email:target.email},409);
  await auth.updateUser(choiceOnly.uid,{disabled:true});
  await call(choiceOnly,'/v1/friends',{status:401});
  await call(fresh,'/v1/friends');
  await new Promise(resolve=>setTimeout(resolve,1100)); // revocation has one-second precision
  await auth.revokeRefreshTokens(fresh.uid);
  await call(fresh,'/v1/friends',{status:401});
});

test('61-B: every kind of address gets the same response, Sent row and timing',async t=>{
  const [eligible,hidden,blocker]=await Promise.all([player('Eligible'),player('Hidden',false),player('Blocker')]);
  const unverified=await player('U',true,{verified:false,ready:false});
  const timings={eligible:[],unknown:[]};
  const senders=await Promise.all(Array.from({length:10},(_,i)=>player('Sender '+i)));
  const handle=await befriend(blocker,senders[0]);
  await post(blocker,'/v1/friends/actions',{type:'block',id:handle});
  const kinds={eligible:eligible.email,unknown:randomUUID()+'@example.test',undiscoverable:hidden.email,blocked:blocker.email,unverified:unverified.email};
  const shapes=[];
  for(const email of Object.values(kinds)){
    const receipt=await request(senders[0],email);
    shapes.push(Object.keys(receipt).join());
    assert.deepEqual((await overview(senders[0])).sent.find(item=>item.id===receipt.id),receipt);
  }
  const other=await player('Other'),capped=await player('Capped');
  await db.collection('arcadeFriendRecipients').doc(capped.uid).set({attempts:Array.from({length:10},(_,i)=>Date.now()-i)});
  for(const email of [other.email,capped.email,eligible.email,eligible.email]){ // self, capped, first, repeated
    const receipt=await request(other,email);
    shapes.push(Object.keys(receipt).join());
    assert.deepEqual((await overview(other)).sent.find(item=>item.id===receipt.id),receipt);
  }
  assert.equal((await overview(capped)).received.length,0);
  assert.equal(new Set(shapes).size,1);
  await post(senders[0],'/v1/friends/requests',{id:randomUUID(),email:kinds.unknown},429);
  assert.equal((await overview(eligible)).received.length,2);
  assert.equal((await overview(hidden)).received.length,0);
  assertPrivate(await overview(senders[0]),eligible,hidden,blocker,senders[0]);
  // Interleaved so that emulator warm-up cannot favour either group.
  for(const sender of senders.slice(1))for(const kind of ['eligible','unknown']){
    const started=performance.now();
    await post(sender,'/v1/friends/requests',{id:randomUUID(),email:kind==='eligible'?eligible.email:randomUUID()+'@example.test'});
    timings[kind].push(performance.now()-started);
    await friends.idle();
  }
  const median=list=>list.sort((a,b)=>a-b)[Math.floor(list.length/2)];
  const difference=Math.abs(median(timings.eligible)-median(timings.unknown));
  t.diagnostic('median submission difference '+difference.toFixed(1)+' ms');
  assert.ok(difference<=50,'timing difference '+difference);
  assert.ok(Math.min(...timings.eligible,...timings.unknown)>=delay);
  assert.deepEqual((await sealed(senders[1])),[null,null],'addresses are erased once settled');
});

test('61-C: a crash after acceptance is recovered once from the sealed address',async()=>{
  const [a,b]=await Promise.all([player('Ana'),player('Ben')]);
  const id=randomUUID();
  await store.reserve(a.uid,id,lookupCrypto(secret).seal(a.uid,id,b.email)); // the process stops here
  await overview(a);await friends.idle();
  assert.equal((await overview(b)).received.length,0,'a live attempt is left alone');
  skew=61_000;
  try{
    await Promise.all([overview(a),overview(a)]);await friends.idle();
    const received=(await overview(b)).received;
    assert.equal(received.length,1);assert.equal(received[0].displayName,'Ana');
    assert.deepEqual(await sealed(a),[null]);
    assert.equal(pushes.length,0,'no device opted in');
  }finally{skew=0;}
});

test('61-C: an address is erased after a day even if its sender never returns',async()=>{
  const [a,b]=await Promise.all([player('Ana'),player('Ben')]);
  const seal=id=>store.reserve(a.uid,id,lookupCrypto(secret).seal(a.uid,id,b.email));
  await seal(randomUUID());
  skew=12*3600000;
  try{
    await seal(randomUUID());
    skew=86400000-60000;
    await friends.maintain();
    assert.equal((await sealed(a)).filter(Boolean).length,2);
    skew=86400000+60000;
    await friends.maintain();
    assert.equal((await sealed(a)).filter(Boolean).length,1);
    skew=36*3600000+60000;
    await friends.maintain();
    assert.deepEqual(await sealed(a),[null,null]);
    assert.equal((await db.collection('arcadeFriendSenders').doc(a.uid).get()).data().sealedUntil,null);
  }finally{skew=0;}
});

test('61-F: accept, decline, cancel, remove, block and unblock through the API',async()=>{
  const [a,b,c]=await Promise.all([player('Ana'),player('Ben'),player('Cy')]);
  const sent=await request(a,b.email);
  const {received:[incoming]}=await overview(b);
  for(const stranger of [a,c])await post(stranger,'/v1/friends/actions',{type:'accept',id:incoming.id});
  assert.equal((await pair(a,b)).status,'pending');
  await Promise.all([1,2].map(()=>post(b,'/v1/friends/actions',{type:'accept',id:incoming.id})));
  const [viewA,viewB]=await Promise.all([overview(a),overview(b)]);
  assert.deepEqual(viewA.friends,[{id:incoming.id,displayName:'Ben'}]);
  assert.deepEqual(viewB.friends,[{id:incoming.id,displayName:'Ana'}]);
  assert.equal(viewA.sent.some(item=>item.id===sent.id),false,'an accepted request is no longer pending');
  assertPrivate([viewA,viewB],a,b);
  await post(b,'/v1/friends/actions',{type:'block',id:incoming.id});
  const blockedView=await overview(a);
  assert.deepEqual([blockedView.friends,blockedView.blocked],[[],[]],'a block is not disclosed');
  assert.deepEqual((await overview(b)).blocked,[{id:incoming.id,displayName:'Ana'}]);
  await post(b,'/v1/friends/actions',{type:'unblock',id:incoming.id});
  assert.deepEqual([(await overview(b)).friends,(await overview(b)).blocked],[[],[]]);
  const cancelled=await request(c,b.email);
  await post(c,'/v1/friends/requests/'+cancelled.id+'/cancel',{});
  assert.equal((await overview(b)).received.length,0);
  assert.equal((await overview(c)).sent.length,0);
});

test('62: one ordinary Match per accepted invitation, for every supported game',async()=>{
  const [a,b,c]=await Promise.all([player('Ana'),player('Ben'),player('Cy')]);
  const friend=await befriend(a,b);
  await invite(a,friend,'solitaire',randomUUID(),400);
  await invite(c,friend,'tic-tac-toe',randomUUID(),404);
  const id=await invite(a,friend);
  await invite(a,friend,'tic-tac-toe',id); // retry
  await invite(a,friend,'tic-tac-toe',randomUUID(),409);
  await invite(b,friend,'tic-tac-toe',randomUUID(),409);
  const [viewA,viewB]=await Promise.all([overview(a),overview(b)]);
  assert.deepEqual(viewA.invitations.map(item=>[item.direction,item.displayName]),[['sent','Ben']]);
  assert.deepEqual(viewB.invitations.map(item=>[item.direction,item.displayName,item.game]),[['received','Ana','tic-tac-toe']]);
  assert.equal(viewB.invitations[0].expiresAt-viewB.invitations[0].createdAt,invitationLifetime);
  assertPrivate([viewA,viewB],a,b);
  assert.equal((await matchesOf(a)).length,0,'no Match before acceptance');
  const foreign=await post(c,'/v1/friends/invitations/'+id,{type:'accept'},404);
  assert.deepEqual(await post(c,'/v1/friends/invitations/'+randomUUID(),{type:'accept'},404),foreign);
  await post(a,'/v1/friends/invitations/'+id,{type:'accept'},404);
  const results=await Promise.all([1,2,3].map(()=>post(b,'/v1/friends/invitations/'+id,{type:'accept'})));
  assert.equal(new Set(results.map(result=>result.matchId)).size,1);
  const [[matchA],[matchB]]=await Promise.all([matchesOf(a),matchesOf(b)]);
  assert.equal(matchA.id,results[0].matchId);assert.equal(matchB.id,matchA.id);
  assert.deepEqual(matchA.names,['Ana','Ben']);assert.deepEqual([matchA.seat,matchB.seat],[1,2]);
  assert.deepEqual(matchA.notifications.map(event=>event.type),['joined']);
  assert.equal((await overview(b)).invitations.length,0);
  // The same document shape as a Match joined by link.
  const linked=await post(a,'/v1/pilot/matches',{game:'tic-tac-toe'},201);
  await post(b,'/v1/pilot/matches/'+linked.id,{type:'join',invite:linked.invite});
  const document=async matchId=>(await db.collection('arcadePilotMatches').doc(matchId).get()).data();
  const [direct,byLink]=await Promise.all([document(matchA.id),document(linked.id)]);
  assert.deepEqual(Object.keys(direct).filter(key=>key!=='readThrough').sort(),Object.keys(byLink).filter(key=>key!=='readThrough').sort());
  assert.deepEqual([direct.invite,direct.seats],[null,byLink.seats]);
  // Play to the end and rematch; ending the Friendship leaves the Match alone.
  await post(a,'/v1/friends/actions',{type:'remove',id:friend});
  let match=matchA;
  for(const [user,target] of [[a,0],[b,3],[a,1],[b,4],[a,2]])match=await post(user,'/v1/pilot/matches/'+match.id,{type:'move',target,revision:match.revision,actionId:randomUUID()});
  assert.equal(match.outcome,1);
  assert.deepEqual((await post(b,'/v1/pilot/matches/'+match.id,{type:'rematch'})).names,['Ben','Ana']);
});

test('62-G: every game the server supports can be invited and starts for both players',async()=>{
  const [a,b]=await Promise.all([player('Ana'),player('Ben')]),friend=await befriend(a,b);
  // The client’s own list, so a newly added Game is covered here at once.
  const {multiplayerGames}=await import('../src/multiplayer/games.ts'),games=[...multiplayerGames];
  assert.ok(games.length>=6);
  for(const game of games){
    const id=await invite(a,friend,game);
    const {matchId}=await post(b,'/v1/friends/invitations/'+id,{type:'accept'});
    const [one,two]=await Promise.all([a,b].map(user=>call(user,'/v1/pilot/matches/'+matchId)));
    assert.deepEqual([one.game,one.seat,two.seat,one.outcome],[game,1,2,null]);
  }
  assert.equal((await matchesOf(b)).length,games.length);
});

test('62-A/62-B: ending the friendship, expiry and races never create an unauthorized or second Match',async()=>{
  const [a,b]=await Promise.all([player('Ana'),player('Ben')]);
  let friend=await befriend(a,b);
  const stale=await invite(a,friend);
  await post(a,'/v1/friends/actions',{type:'remove',id:friend});
  assert.deepEqual([(await overview(a)).invitations,(await overview(b)).invitations],[[],[]]);
  await post(b,'/v1/friends/invitations/'+stale,{type:'accept'},404);
  // A later Friendship must not revive it.
  await db.collection('arcadeFriendPairs').doc(pairKey(a.uid,b.uid)).update({cooldownUntil:0});
  friend=await befriend(a,b);
  assert.equal((await overview(b)).invitations.length,0);
  await post(b,'/v1/friends/invitations/'+stale,{type:'accept'},404);
  for(const [user,rival] of [[a,id=>post(a,'/v1/friends/invitations/'+id,{type:'cancel'}).catch(()=>{})],[b,id=>post(b,'/v1/friends/invitations/'+id,{type:'decline'}).catch(()=>{})]]){
    const before=(await matchesOf(user)).length,id=await invite(a,friend,'reversi');
    const accept=fetch(base+'/v1/friends/invitations/'+id,{method:'POST',headers:{authorization:'Bearer '+b.token,'content-type':'application/json'},body:JSON.stringify({type:'accept'})});
    await Promise.all([accept,rival(id)]);
    const created=(await matchesOf(user)).length-before;
    assert.equal(created,(await accept).status===200?1:0);
    assert.equal((await db.collection('arcadeDirectInvitations').doc(id).get()).data().status==='accepted',created===1);
  }
  const late=await invite(a,friend,'hangman');
  skew=invitationLifetime;
  try{
    await post(b,'/v1/friends/invitations/'+late,{type:'accept'},404);
    assert.equal((await overview(b)).invitations.length,0);
    skew=invitationLifetime+7*86400000;
    assert.ok(await invitations.cleanup(a.uid)>=3);
    assert.equal((await db.collection('arcadeDirectInvitations').where('members','array-contains',a.uid).get()).size,0);
  }finally{skew=0;}
  const race=await invite(a,friend,'connect-four');
  const outcome=await Promise.allSettled([post(b,'/v1/friends/invitations/'+race,{type:'accept'}),post(a,'/v1/friends/actions',{type:'block',id:friend})]);
  const started=(await matchesOf(b)).some(match=>match.game==='connect-four');
  assert.equal(started,outcome[0].status==='fulfilled');
});

// Real transactions with the test-only games behind every later two-player game (#187).
test('AR-012: a registered game started through Friends deals, hides, rolls once and accepts both seats at once',async t=>{
  registerTestGames();t.after(removeTestGames);
  const [a,b]=await Promise.all([player('Ana'),player('Ben')]),friend=await befriend(a,b);
  const begin=async game=>'/v1/pilot/matches/'+(await post(b,'/v1/friends/invitations/'+await invite(a,friend,game),{type:'accept'})).matchId;
  const stored=async path=>(await db.collection('arcadePilotMatches').doc(path.split('/').at(-1)).get()).data();
  const act=(user,path,target,revision,status)=>post(user,path,{type:'move',actionId:randomUUID(),revision,target},status);

  const cards=await begin('test-hands'),hands=JSON.parse((await stored(cards)).gameState).hands;
  const views=await Promise.all([a,b].map(user=>call(user,cards)));
  assert.deepEqual(views.map(view=>view.gameView.hand),hands);
  assert.deepEqual(views.map(view=>view.canAct),[true,false]);
  for(const list of await Promise.all([a,b].map(matchesOf)))assert.equal(JSON.stringify(list).includes('secret-'),false);

  const dice=await begin('test-dice'),action={type:'move',actionId:randomUUID(),revision:1,target:{kind:'roll'}};
  const rolls=await Promise.all([1,2,3].map(()=>post(a,dice,action)));
  for(const roll of rolls)assert.deepEqual(roll.gameView.rolls,rolls[0].gameView.rolls);
  assert.equal((await stored(dice)).revision,2);

  // An API without the game refuses the invitation and leaves it pending.
  const kept=await invite(a,friend,'test-hands');
  removeTestGames();
  await post(b,'/v1/friends/invitations/'+kept,{type:'accept'},409);
  registerTestGames();
  await post(b,'/v1/friends/invitations/'+kept,{type:'accept'});

  // Two API instances, so the store's own queue cannot put the actions in order.
  const second=createApp({store:createFirestoreStore(db),socialProfileStore:profiles,pilot:matchHandler(createMatchStore(db),origin,async token=>(await auth.verifyIdToken(token)).uid),
    allowedOrigins:[origin],verifyToken:token=>auth.verifyIdToken(token),verifyProfileToken:token=>auth.verifyIdToken(token,true)});
  await new Promise(resolve=>second.listen(0,'127.0.0.1',resolve));
  t.after(()=>{second.closeAllConnections();return new Promise(resolve=>second.close(resolve));});
  const picks=await begin('test-picks');
  const atOnce=async(target,revision)=>{
    const other=fetch('http://127.0.0.1:'+second.address().port+picks,{method:'POST',headers:{authorization:'Bearer '+b.token,'content-type':'application/json'},
      body:JSON.stringify({type:'move',actionId:randomUUID(),revision,target})});
    await act(a,picks,target,revision);
    assert.equal((await other).status,200);
  };
  await atOnce({kind:'pick',value:2},1);
  await atOnce({kind:'next',round:1},3);
  assert.equal(JSON.parse((await stored(picks)).gameState).round,2);
  await atOnce({kind:'pick',value:2},4);
  assert.deepEqual((await Promise.all([a,b].map(user=>call(user,picks)))).map(view=>[view.outcome,view.finishReason]),[['draw','played'],['draw','played']]);
});

// Plays a match that started through Friends to its end, each account in turn. `choose` picks the next target.
// `hands` is for a game with private cards, where the two views differ and both can start the next round.
// `position` changes the state the match starts from.
async function playedByBoth(game,choose,{hands=false,position}={}){
  const [a,b]=await Promise.all([player('Ana'),player('Ben')]),friend=await befriend(a,b);
  const path='/v1/pilot/matches/'+(await post(b,'/v1/friends/invitations/'+await invite(a,friend,game),{type:'accept'})).matchId;
  const document=db.collection('arcadePilotMatches').doc(path.split('/').at(-1)),stored=async()=>JSON.parse((await document.get()).data().gameState);
  if(position)await document.update({gameState:JSON.stringify(position(await stored()))});
  let seed=5;const random=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
  for(;;){
    const [viewA,viewB]=await Promise.all([a,b].map(user=>call(user,path)));
    if(!hands)assert.deepEqual(viewA.gameView,viewB.gameView);
    if(viewA.outcome!==null){
      assert.deepEqual([viewA,viewB].map(view=>[view.outcome,view.finishReason]),Array(2).fill([viewA.outcome,'played']));
      return;
    }
    if(hands)assert.ok(viewA.canAct||viewB.canAct);else assert.notEqual(viewA.canAct,viewB.canAct);
    const [user,view]=viewA.canAct?[a,viewA.gameView]:[b,viewB.gameView];
    await post(user,path,{type:'move',actionId:randomUUID(),revision:viewA.revision,target:await choose({stored,view,random})});
  }
}
test('AR-012: a Checkers match started through Friends is played to its end by both accounts',()=>playedByBoth('checkers',async({stored,random})=>{
  let game=await stored();
  do{const moves=movesFor(game.board,game.turn,game.forced??undefined);game=advance(game,moves[Math.floor(random()*moves.length)]);}while(game.forced);
  return {kind:'move',path:game.last.path};
}));
test('AR-012: an Ultimate Tic-Tac-Toe match started through Friends is played to its end by both accounts',()=>playedByBoth('ultimate-tic-tac-toe',({view,random})=>{
  const open=view.cells.flatMap((mark,at)=>{
    const board=Math.floor(at/9);
    return mark===null&&view.boards[board]===null&&(view.target===null||view.target===board)?[{kind:'mark',board,cell:at%9}]:[];
  });
  return open[Math.floor(random()*open.length)];
}));
test('AR-012: a Chess match started through Friends is played to its end by both accounts',()=>playedByBoth('chess',({view})=>{
  const [from,to]=[['f2','f3'],['e7','e5'],['g2','g4'],['d8','h4']][view.moves.length];
  return {kind:'move',from,to};
}));
test('AR-012: a Gin Rummy match started through Friends is played to its end by both accounts',()=>playedByBoth('gin-rummy',({view})=>{
  const {phase,round,hand,top,taken}=view;
  if(phase==='round-end')return {kind:'next',round};
  if(phase==='draw')return {kind:'draw',from:top&&arrange([...hand,top]).points<=arrange(hand).points?'discard':'stock'};
  const [best]=hand.filter(({id})=>id!==taken?.id).map(({id})=>({id,left:arrange(hand.filter(card=>card.id!==id)).points})).sort((a,b)=>a.left-b.left);
  return {kind:best.left<=10?'knock':'discard',card:best.id};
// High scores, so that the match ends within a few rounds.
},{hands:true,position:state=>({...state,scores:[70,75]})}));
test('AR-012: a Cribbage match started through Friends is played to its end by both accounts',()=>playedByBoth('cribbage',({view})=>{
  const {phase,round,hand,count}=view;
  if(phase==='round-end')return {kind:'next',round};
  if(phase==='discard')return {kind:'discard',cards:hand.slice(0,2).map(({id})=>id)};
  const card=hand.find(({rank})=>Math.min(rank,10)+count<=31);
  return card?{kind:'peg',card:card.id}:{kind:'go'};
// High scores, so that the match ends within a few hands.
},{hands:true,position:state=>({...state,scores:[95,100]})}));

test('62-D: pending and daily invitations are limited per sender',async()=>{
  const [a,b,c,d]=await Promise.all(['Ana','Ben','Cy','Di'].map(name=>player(name)));
  const [ben,cy,di]=[await befriend(a,b),await befriend(a,c),await befriend(a,d)],games=['tic-tac-toe','connect-four','reversi','hangman','word-tiles'];
  for(const friend of [ben,cy])for(const game of games)await invite(a,friend,game);
  await invite(a,di,'reversi',randomUUID(),429);
  const cancel=id=>post(a,'/v1/friends/invitations/'+id,{type:'cancel'});
  await cancel((await overview(a)).invitations.find(item=>item.friend===ben).id);
  await invite(a,di);
  await invite(a,di,'reversi',randomUUID(),429);
  // Ending a Friendship voids its invitations, so they stop counting at once.
  await post(a,'/v1/friends/actions',{type:'remove',id:cy});
  for(let sent=11;sent<30;sent++)await cancel(await invite(a,di,'reversi'));
  await invite(a,di,'reversi',randomUUID(),429);
});

test('63: opted-in recipients get one generic alert, and nothing for undelivered requests',async()=>{
  const [a,b,hidden]=await Promise.all([player('Ana'),player('Ben'),player('Hidden',false)]);
  for(const user of [a,b,hidden])await post(user,'/v1/pilot/push',{type:'enable',token:'device-token-'+user.uid});
  pushes.length=0;
  const id=randomUUID();
  await request(a,b.email,id);await request(a,b.email,id);await request(a,hidden.email);
  const alert={token:'device-token-'+b.uid,data:{url:origin+'/#friends'},webpush:{headers:{TTL:'3600'}}};
  assert.deepEqual(pushes,[alert]);
  const {received:[incoming]}=await overview(b);
  await post(b,'/v1/friends/actions',{type:'accept',id:incoming.id});
  const invitation=await invite(a,incoming.id);await invite(a,incoming.id,'tic-tac-toe',invitation);await friends.idle();
  assert.deepEqual(pushes,[alert,alert]);
  const {matchId}=await post(b,'/v1/friends/invitations/'+invitation,{type:'accept'});await friends.idle();
  assert.deepEqual(pushes[2].data,{url:origin+'/games/tic-tac-toe/#match='+matchId});
  assert.equal(pushes[2].token,'device-token-'+a.uid);
});

test('64-E: event counts carry no identifiers',()=>{
  assert.deepEqual([...new Set(events.map(entry=>JSON.stringify(entry)))].sort(),
    ['invitation_accepted','invitation_sent','request_accepted','request_sent'].map(action=>JSON.stringify({event:'friends',action})));
});

test('64-B: operator deletion removes one account’s social data and keeps shared Matches',async()=>{
  const [a,b,c]=await Promise.all([player('Ana'),player('Ben'),player('Cy')]);
  const friend=await befriend(a,b),other=await befriend(b,c);
  const {matchId}=await post(b,'/v1/friends/invitations/'+await invite(a,friend),{type:'accept'});
  await invite(a,friend,'reversi');await request(a,c.email);
  await friends.idle();
  assert.deepEqual(await deleteSocialData(db,a.uid),{invitations:2,pairs:2,receipts:2});
  for(const path of ['arcadeSocialProfiles','arcadeFriendPreferences','arcadeFriendSenders','arcadeFriendRecipients'])
    assert.equal((await db.collection(path).doc(a.uid).get()).exists,false);
  await call(a,'/v1/friends',{status:401});
  const view=await overview(b);
  assert.deepEqual([view.friends,view.invitations],[[{id:other,displayName:'Cy'}],[]]);
  assert.equal((await overview(c)).received.length,0);
  assert.equal((await call(b,'/v1/pilot/matches/'+matchId)).id,matchId);
});
