import {describe,it,expect} from 'vitest';import {readPlayCounts,recordGameLaunch,statsKey} from './playStats';
describe('local play counts',()=>{function store(){const values=new Map<string,string>();return {getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value)}}}
it('counts game launches without requiring login',()=>{const storage=store();recordGameLaunch('chess',storage);recordGameLaunch('chess',storage);recordGameLaunch('uno',storage);expect(readPlayCounts(storage)).toEqual({chess:2,uno:1})});
it('does not count a refresh',()=>{const storage=store();recordGameLaunch('chess',storage,true);expect(readPlayCounts(storage)).toEqual({})});
it('ignores corrupt or invalid counts',()=>{const storage=store();storage.setItem(statsKey,JSON.stringify({chess:-1,uno:2,snake:'3'}));expect(readPlayCounts(storage)).toEqual({uno:2})})});
