import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomBytes,randomUUID} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {invitationCrypto,reinviteGuest,openReinvitation} from '../src/pilot/invitations.mjs';
import {change,newMatch,view,digest,listMatches,recordMatchEvent} from '../src/pilot/matches.mjs';
import {matchHandler} from '../src/pilot/server.mjs';

const crypto=invitationCrypto(randomBytes(32).toString('hex'));
const action=(m,type,extra={})=>({type,revision:m.revision,actionId:randomUUID(),...extra});
const issue=(m,uid,extra={})=>reinviteGuest(m,uid,{type:'issue',revision:m.revision,confirm:true,...extra},crypto);
function joined(game='tic-tac-toe',host='account-host',guest='guest-old'){
 const m=newMatch(game,host,'Host','original');
 change(m,guest,{type:'join',invite:'original',name:'Original guest'});
 return m;
}

test('host reserves only a guest seat, revokes access, pauses moves, and claims exactly once without altering board/turn',()=>{
 const m=joined();
 change(m,'account-host',action(m,'move',{target:4}));
 const before=structuredClone(m);
 assert.throws(()=>issue(m,'guest-old'),{status:404});
 assert.throws(()=>issue(m,'account-host',{confirm:false}),{status:400});
 assert.throws(()=>issue(m,'account-host',{revision:0}),{status:409});
 issue(m,'account-host');
 const token=openReinvitation(m,crypto);
 assert.deepEqual(m.seats,['account-host',null]);
 assert.deepEqual(m.board,before.board);assert.equal(m.turn,before.turn);
 assert.equal(m.id,before.id);assert.equal(m.revision,before.revision+1);
 assert.equal(m.replacement.invite,digest(token));
 assert.ok(!JSON.stringify(m).includes(token));
 assert.throws(()=>view(m,'guest-old'),{status:404});
 assert.throws(()=>change(m,'guest-old',action(m,'move',{target:0})),{status:404});
 assert.throws(()=>change(m,'account-host',action(m,'move',{target:0})),{status:409});
 assert.throws(()=>change(m,'guest-new',{type:'join',invite:'original',name:'New'}),{status:409});
 assert.throws(()=>change(m,'account-host',{type:'join',invite:token,name:'Host'}),{status:409});
 assert.equal(view(m,'account-host').canReinvite,true);
 assert.equal(view(m,'account-host').replacementPending.seat,2);
 for(const key of ['host','replacement','seatTransfers','invite','closedInvite','invitationCipher','seats'])assert.equal(view(m,'account-host')[key],undefined);
 assert.ok(!JSON.stringify(listMatches([m],'account-host')).includes(m.replacement.cipher));
 reinviteGuest(m,'account-host',{type:'recover'},crypto);
 assert.equal(openReinvitation(m,crypto),token);
 change(m,'guest-new',{type:'join',invite:token,name:'New'});
 assert.deepEqual(m.seats,['account-host','guest-new']);
 assert.equal(m.names[1],'New');assert.deepEqual(m.board,before.board);assert.equal(m.turn,before.turn);
 assert.equal(m.replacement,undefined);assert.equal(view(m,'account-host').lastSeatTransfer.seat,2);
 assert.equal(view(m,'account-host').notifications.at(-1).type,'seat-rejoined');
 assert.throws(()=>change(m,'guest-stranger',{type:'join',invite:token,name:'Stranger'}),{status:404});
 assert.throws(()=>view(m,'guest-old'),{status:404});
 change(m,'guest-new',action(m,'move',{target:0}));assert.equal(m.board[0],2);
});

test('rotation and expiry reject stale links; signed-in seats and ended matches cannot be replaced',()=>{
 const m=joined();issue(m,'account-host');const first=openReinvitation(m,crypto);
 m.replacement.expires=Date.now()-1;
 assert.throws(()=>reinviteGuest(m,'account-host',{type:'recover'},crypto),{status:410});
 assert.throws(()=>change(m,'guest-new',{type:'join',invite:first,name:'New'}),{status:410});
 issue(m,'account-host');const next=openReinvitation(m,crypto);assert.notEqual(next,first);
 assert.throws(()=>change(m,'guest-new',{type:'join',invite:first,name:'New'}),{status:404});
 change(m,'account-new',{type:'join',invite:next,name:'Signed-in replacement'});
 assert.equal(view(m,'account-host').canReinvite,false);
 assert.throws(()=>issue(m,'account-host'),{status:404});
 const finished=joined();change(finished,'account-host',action(finished,'resign'));
 assert.throws(()=>issue(finished,'account-host'),{status:404});
 const cancelled=joined();issue(cancelled,'account-host');const token=openReinvitation(cancelled,crypto);
 change(cancelled,'account-host',action(cancelled,'resign'));
 assert.equal(cancelled.outcome,'cancelled');assert.equal(cancelled.replacement,undefined);
 assert.throws(()=>change(cancelled,'guest-new',{type:'join',invite:token,name:'New'}),{status:404});
});

test('host identity independent of seat order; legacy normal and identifiable rematch host only',()=>{
 const m=joined('reversi','guest-host','guest-old');
 delete m.host;assert.equal(view(m,'guest-host').canReinvite,true);
 m.host='guest-host';m.seats.reverse();m.names.reverse();
 issue(m,'guest-host');
 assert.equal(m.replacement.seat,1);assert.deepEqual(m.seats,[null,'guest-host']);
 change(m,'guest-new',{type:'join',invite:openReinvitation(m,crypto),name:'New'});
 assert.equal(view(m,'guest-new').seat,1);assert.equal(view(m,'guest-host').seat,2);
 delete m.host;delete m.closedInvite;m.events=[];assert.equal(view(m,'guest-host').canReinvite,false);
 recordMatchEvent(m,'guest-host','rematch');assert.equal(view(m,'guest-host').canReinvite,true);
});

test('hidden choices stay seat-private during transfer and after claim',()=>{
 const m=joined('rock-paper-scissors');change(m,'guest-old',action(m,'move',{target:2}));
 issue(m,'account-host');assert.equal(view(m,'account-host').choice,null);assert.equal(view(m,'account-host').revealedChoices,null);
 change(m,'guest-new',{type:'join',invite:openReinvitation(m,crypto),name:'New'});
 assert.equal(view(m,'guest-new').choice,2);assert.equal(view(m,'account-host').choice,null);
 const hang=joined('hangman');change(hang,'account-host',action(hang,'move',{target:'SECRET'}));
 issue(hang,'account-host');change(hang,'guest-new',{type:'join',invite:openReinvitation(hang,crypto),name:'New'});
 assert.equal(view(hang,'guest-new').word,'______');
});

test('HTTP transaction re-invitation is no-store and an outstanding old-guest watch returns 404',async()=>{
 const matches=new Map(),events=new EventEmitter();
 const store={create:m=>matches.set(m.id,structuredClone(m)),get:id=>structuredClone(matches.get(id)),
 list:uid=>[...matches.values()].filter(m=>m.seats.includes(uid)),update:(id,fn)=>{const m=fn(structuredClone(matches.get(id)));matches.set(id,m);events.emit(id,m);return m;},
 watch:(id,next)=>{events.on(id,next);return()=>events.off(id,next);}};
 const server=createServer(matchHandler(store,'http://localhost',undefined,undefined,crypto));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port+'/v1/pilot/matches';
 const call=(path,who,body,headers={})=>fetch(base+path,{method:body?'POST':'GET',headers:{authorization:'Guest '+who.repeat(64),'content-type':'application/json',...headers},body:body?JSON.stringify(body):undefined});
 try{
   const created=await (await call('','a',{game:'tic-tac-toe',name:'Host'})).json(), p='/'+created.id;
   const old=await (await call(p,'b',{type:'join',name:'Old',invite:created.invite})).json();
   assert.equal((await call(p+'/reinvitation','b',{type:'issue',confirm:true,revision:old.revision})).status,404);
   const outstanding=call(p,'b',undefined,{'if-none-match':String(old.revision)});
   for(let i=0;i<100&&!events.listenerCount(created.id);i++)await new Promise(r=>setTimeout(r,5));
   assert.ok(events.listenerCount(created.id)>0);
   const reply=await call(p+'/reinvitation','a',{type:'issue',confirm:true,revision:old.revision});
   assert.equal(reply.status,200);assert.equal(reply.headers.get('cache-control'),'no-store');
   const {invite,match:paused}=await reply.json();assert.ok(paused.replacementPending);assert.equal((await outstanding).status,404);
   assert.deepEqual(await (await call('','b')).json(),[]);
   assert.equal((await call(p,'b')).status,404);
   assert.equal((await call(p+'/reinvitation','b',{type:'recover'})).status,404);
   const recovered=await (await call(p+'/reinvitation','a',{type:'recover'})).json();assert.equal(recovered.invite,invite);
   const joinedAgain=await call(p,'c',{type:'join',name:'New',invite});assert.equal(joinedAgain.status,200);
   assert.equal((await joinedAgain.json()).seat,2);
   assert.equal((await call(p,'d',{type:'join',name:'Wrong',invite})).status,404);
 } finally {await new Promise(r=>server.close(r));}
});
