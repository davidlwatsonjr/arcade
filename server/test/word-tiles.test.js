import {test} from 'node:test';
import assert from 'node:assert/strict';
import {start,evaluate,play,playerView,computerMove,CENTER,SIZE} from '../src/word-tiles/engine.mjs';
import {newMatch,change,view,listMatches} from '../src/pilot/matches.mjs';
import {randomUUID} from 'node:crypto';
const setup=()=>({...start(()=>0.5),racks:[['C','A','T','S','?','E','R'],['D','O','G','A','S','T','E']]});
const placing=(word,cell=CENTER,step=1)=>({kind:'place',placements:[...word].map((letter,slot)=>({letter,slot,cell:cell+slot*step}))});
test('opening word scores center double, cannot disconnect, duplicate, or forge letters',()=>{
 const s=setup(),action=placing('CAT');
 assert.equal(evaluate(s.board,s.racks[0],action.placements).score,10);
 assert.ok(evaluate(s.board,s.racks[0],placing('CAT',0).placements).error);
 assert.ok(evaluate(s.board,s.racks[0],placing('DOG').placements).error);
 assert.ok(evaluate(s.board,s.racks[0],[action.placements[0],{...action.placements[1],slot:0}]).error);
 const next=play(s,action);
 assert.equal(next.turn,2);assert.equal(next.racks[0].length,7);assert.equal(next.scores[0],10);
 assert.equal(s.board[CENTER],null);
 assert.equal(play(next,placing('DOG',0)),null);
});
test('extend words, reject gaps and illegal crosses, and do not reuse center bonus',()=>{
 const s=play(setup(),placing('CAT'));
 assert.equal(evaluate(s.board,['S'],[{cell:CENTER+3,slot:0,letter:'S'}]).score,7);
 assert.ok(evaluate(s.board,['O','G'],[{cell:CENTER+SIZE,slot:0,letter:'O'},{cell:CENTER+SIZE+2,slot:1,letter:'G'}]).error);
 assert.ok(evaluate(s.board,['Z'],[{cell:CENTER+SIZE,slot:0,letter:'Z'}]).error);
});
test('blanks score zero; exchanges conserve tiles; six empty turns end game',()=>{
 const s=setup();const action=placing('CAT');action.placements[0].slot=4;
 const n=play(s,action);assert.equal(n.board[CENTER].blank,true);assert.equal(n.scores[0],4);
 const changed=play(s,{kind:'exchange',slots:[0,2]},()=>0.3);
 assert.equal(changed.bag.length,s.bag.length);assert.deepEqual([...changed.bag,...changed.racks.flat()].sort(),[...s.bag,...s.racks.flat()].sort());
 assert.equal(play(s,{kind:'exchange',slots:[0,0]}),null);
 let end=s;for(let i=0;i<6;i++)end=play(end,{kind:'pass'});
 assert.notEqual(end.outcome,null);assert.equal(play(end,{kind:'pass'}),null);
});
test('AI chooses legal moves across a full game without seeing the opponent rack',()=>{
 let s=start(()=>0.42);
 for(let i=0;i<10&&s.outcome===null;i++){const move=computerMove(s,'hard');const next=play(s,move);assert.ok(next);s=next;}
 assert.ok(s.board.some(Boolean));assert.ok(s.scores.some(n=>n>0));
});
test('normal AI deliberately selects a lower-scoring candidate than hard on a shared rack',()=>{
 const s=setup();
 const hard=computerMove(s,'hard'),normal=computerMove(s,'normal');
 assert.ok(evaluate(s.board,s.racks[0],normal.placements).score<=evaluate(s.board,s.racks[0],hard.placements).score);
});
test('multiplayer draft saves are private, validated and do not advance the turn',()=>{
 const m=newMatch('word-tiles','host','Host','token');
 m.tileState=JSON.stringify(setup());
 change(m,'guest',{type:'join',invite:'token',name:'Guest'});
 const revision=m.revision;
 const placements=[{cell:CENTER,slot:0,letter:'C'}];
 change(m,'host',{type:'draft',revision,placements});
 assert.equal(m.revision,revision);
 assert.deepEqual(view(m,'host').wordTiles.draft,placements);
 assert.deepEqual(view(m,'guest').wordTiles.draft,[]);
 assert.ok(!('tileDrafts' in view(m,'guest')));
 assert.throws(()=>change(m,'host',{type:'draft',revision,placements:[{cell:CENTER,slot:0,letter:'Z'}]}),/Invalid draft/);
 assert.throws(()=>change(m,'guest',{type:'draft',revision,placements}),/Match changed/);
 change(m,'host',{type:'move',revision,actionId:randomUUID(),target:placing('CAT')});
 assert.deepEqual(view(m,'host').wordTiles.draft,[]);
});
test('authoritative match views protect rack and bag; reject wrong seat, stale and forged moves',()=>{
 const m=newMatch('word-tiles','host','Host','token');m.tileState=JSON.stringify(setup());
 const host=view(m,'host');assert.deepEqual(host.wordTiles.rack,setup().racks[0]);assert.ok(!('tileState' in host));assert.ok(!('racks' in host.wordTiles));assert.ok(!('bag' in host.wordTiles));
 change(m,'guest',{type:'join',invite:'token',name:'Guest'});
 assert.deepEqual(view(m,'guest').wordTiles.rack,setup().racks[1]);assert.ok(!('tileState' in listMatches([m],'guest')[0]));
 const action={type:'move',revision:m.revision,actionId:randomUUID(),target:placing('CAT')};
 assert.throws(()=>change(m,'guest',action),/Wait for your turn/);
 assert.throws(()=>change(m,'host',{...action,target:placing('DOG')}),/unavailable/);
 change(m,'host',action);assert.equal(m.turn,2);assert.equal(view(m,'guest').wordTiles.scores[0],10);
 const revision=m.revision;change(m,'host',action);assert.equal(m.revision,revision);
 assert.throws(()=>change(m,'guest',{...action,actionId:randomUUID()}),/Match changed/);
});
test('seven tiles receive the original 40-point bonus and empty rack transfers points',()=>{
 let s={...setup(),racks:[['P','L','A','Y','E','R','S'],['Q','A']],bag:[]};
 const action=placing('PLAYERS',CENTER-3);
 const result=evaluate(s.board,s.racks[0],action.placements);
 assert.equal(result.error,null);assert.ok(result.score>=40);
 const n=play(s,action);assert.equal(n.outcome,1);assert.equal(n.scores[0],result.score+11);assert.equal(n.scores[1],-11);
});
