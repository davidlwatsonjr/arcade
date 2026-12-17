import {expect,it} from 'vitest';
import {onlyClockChanged} from './live';

it('does not treat a Solitaire timer tick as a cloud board change',()=>{
  const key='arcade:solitaire:v1';
  const saved={moves:4,drawCount:3,wins:2,seconds:20};
  const previous=JSON.stringify(saved);
  expect(onlyClockChanged(key,previous,JSON.stringify({...saved,seconds:21}))).toBe(true);
  expect(onlyClockChanged(key,previous,JSON.stringify({...saved,moves:5,seconds:21}))).toBe(false);
  expect(onlyClockChanged(key,previous,JSON.stringify({...saved,drawCount:1,seconds:0}))).toBe(false);
});
