import {describe,expect,it} from 'vitest';
import {elapsedPlay,formatPlayTime,playTimeKey} from './playTime';
import {mergeProfile,readProfile} from '../cloud/profile';
describe('Active play statistics',()=>{
 it('counts active intervals up to, but not beyond, the idle cutoff',()=>{
  expect(elapsedPlay(89_500,90_500,true,0)).toBe(500);
  expect(elapsedPlay(90_000,91_000,true,0)).toBe(0);
  expect(elapsedPlay(0,1000,false,0)).toBe(0);
  expect(formatPlayTime(3662)).toBe('1h 1m');
 });
 it('merges distinct device counters without double-counting repeat syncs',()=>{
  const a={settings:{},devices:{'00000000-0000-4000-8000-000000000001':{[playTimeKey]:{memory:60}}},best:0};
  const b={settings:{},devices:{'00000000-0000-4000-8000-000000000002':{[playTimeKey]:{memory:90}}},best:0};
  const merged=mergeProfile(a,b,{},false);
  expect(readProfile(JSON.stringify(merged))).toEqual(merged);
  expect(mergeProfile(merged,a,{},false)).toEqual(merged);
  expect(Object.values(merged.devices).reduce((n,d)=>n+d[playTimeKey].memory,0)).toBe(150);
 });
});
