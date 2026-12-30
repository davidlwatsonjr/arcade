import {expect,it} from 'vitest';
import {withoutRead} from './useMatchDirectory';
import type {Match} from './client';

const match={id:'a',revision:3,notifications:[{revision:2,type:'joined',at:1},{revision:3,type:'moved',at:2}]} as unknown as Match;

it('hides only updates up to the read position',()=>{
  expect(withoutRead(match,{a:2}).notifications?.map(event=>event.revision)).toEqual([3]);
  expect(withoutRead(match,{a:3}).notifications).toEqual([]);
  expect(match.notifications).toHaveLength(2);
});
it('keeps the same match when nothing was read',()=>{
  expect(withoutRead(match,{})).toBe(match);
  expect(withoutRead(match,{b:9})).toBe(match);
  expect(withoutRead(match,{a:1})).toBe(match);
});
