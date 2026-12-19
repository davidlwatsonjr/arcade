import {describe,expect,it} from 'vitest';
import {progressEntries} from './progressEntries';
import type {Game} from './organize';
import type {Match} from '../multiplayer/client';
const game=(slug:string):Game=>({slug,name:slug,icon:'',subtitle:'',description:'',category:'Board'});
const ttt=game('tic-tac-toe'), chess=game('chess');
const match=(id:string,overrides:Partial<Match>={}):Match=>({id,game:ttt.slug,board:[],names:['Host','Opponent'],width:3,turn:1,seat:1,revision:1,outcome:null,updated:1,...overrides});

describe('unified resumable entries',()=>{
 it('keeps separate match IDs and solo saves, with actionable matches first and waiting last',()=>{
   const pending=match('pending',{names:['Host'],updated:4}), waiting=match('waiting',{turn:2});
   const rightNow=match('now',{updated:3}), second=match('second',{updated:2});
   const result=progressEntries([chess,ttt],[chess,ttt],[waiting,pending,second,rightNow,match('done',{outcome:'draw'}),match('cancel',{outcome:'cancelled'}),match('unknown',{game:'unknown'})]);
   expect(result.map(entry=>entry.match?.id??entry.game.slug)).toEqual(['now','second','chess','tic-tac-toe','pending','waiting']);
 });
});
