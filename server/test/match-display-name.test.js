import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomBytes,randomUUID} from 'node:crypto';
import {matchHandler} from '../src/pilot/server.mjs';
import {invitationCrypto} from '../src/pilot/invitations.mjs';

test('new account seats use authoritative names; existing names stay snapshots; rematch refreshes both',async()=>{
  const matches=new Map(),names=new Map([['alice','😀'.repeat(32)],['bob','Same']]);
  const store={
    create:m=>matches.set(m.id,structuredClone(m)),get:id=>structuredClone(matches.get(id)),
    update:(id,fn)=>{const m=fn(structuredClone(matches.get(id)));matches.set(id,m);return m;},
    rematch:m=>{if(!matches.has(m.id))matches.set(m.id,m);return matches.get(m.id);}
  };
  const crypto=invitationCrypto(randomBytes(32).toString('hex'));
  const server=createServer(matchHandler(store,'http://localhost',async token=>token,undefined,crypto,async uid=>names.get(uid)??'Player'));
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port+'/v1/pilot/matches';
  async function call(path,auth,body,status=200){
    const r=await fetch(base+path,{method:body?'POST':'GET',headers:{authorization:auth,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
    assert.equal(r.status,status);return r.json();
  }
  const a='Bearer alice',b='Bearer bob',g='Guest '+'a'.repeat(64);
  try{
    const m=await call('',a,{game:'tic-tac-toe',name:'Impersonation'},201),p='/'+m.id;
    assert.deepEqual(m.names,['😀'.repeat(32)]);
    const joined=await call(p,b,{type:'join',invite:m.invite,name:'Spoof'});
    assert.deepEqual(joined.names,['😀'.repeat(32),'Same']);
    names.set('alice','Same');names.set('bob','Same');
    assert.deepEqual((await call(p,a,{type:'join',name:'Changed'})).names,joined.names);
    assert.deepEqual((await call(p,b)).names,joined.names);
    const end=await call(p,a,{type:'resign',revision:joined.revision,actionId:randomUUID()});
    const next=await call(p,a,{type:'rematch'});
    assert.deepEqual(next.names,['Same','Same']);
    names.set('alice','Later');assert.deepEqual((await call(p,b,{type:'rematch'})).names,next.names);
    assert.deepEqual((await call(p,b)).names,end.names);
    const guest=await call('',g,{game:'reversi',name:'Guest'},201);
    const mixed=await call('/'+guest.id,a,{type:'join',invite:guest.invite});
    assert.deepEqual(mixed.names,['Guest','Later']);
  }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
