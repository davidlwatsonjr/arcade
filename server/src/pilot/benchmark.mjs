// Run against a fresh LOCAL pilot service; all traffic stays on loopback.
import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
const url='http://127.0.0.1:'+Number(process.env.PORT??8080)+'/matches';
const auth=()=> 'Guest '+randomBytes(32).toString('hex');
async function call(player,path,body,revision){
 const response=await fetch(url+path,{method:body?'POST':'GET',headers:{
  Authorization:player,'Content-Type':'application/json',...(revision!==undefined&&{'If-None-Match':String(revision)})},body:body&&JSON.stringify(body)});
 if(!response.ok)throw Error(await response.text());
 return response.json();
}
for(const rooms of [10,100])for(const delivery of ['poll','subscribe']){
 const observations=await Promise.all(Array.from({length:rooms},async(_,i)=>{
  const a=auth(),b=auth();
  const m=await call(a,'',{game:'tic-tac-toe',name:'A'});
  const path='/'+m.id;
  await call(b,path,{type:'join',invite:m.invite,name:'B'});
  const initial=await call(b,path);
  const watcher=delivery==='subscribe'?call(b,path,undefined,initial.revision):delay(1500).then(()=>call(b,path));
  await delay(i*1200/rooms);
  const start=performance.now();
  await call(a,path,{type:'move',actionId:randomUUID(),revision:initial.revision,target:0});
  const received=await watcher;
  if(received.board[0]!==1)throw Error('Observer missed move');
  return performance.now()-start;
 }));
 observations.sort((a,b)=>a-b);
 console.log({rooms,delivery,p95Ms:Math.round(observations[Math.ceil(.95*rooms)-1])});
}
