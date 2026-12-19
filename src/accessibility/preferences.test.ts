import {describe,it,expect,vi} from 'vitest';import {defaults,normalize,delay,computerDelay} from './preferences';describe('accessibility preferences',()=>{it('keeps existing palette preferences',()=>expect(normalize(null,true).palette).toBe('friendly'));it('normalizes invalid values',()=>expect(normalize({palette:'bad',speed:'bad'})).toEqual(defaults));it('preserves other disabled preferences and ignores the retired dragging flag',()=>{const value=normalize({drag:false,timers:false,announcements:false});expect(value).toMatchObject({timers:false,announcements:false});expect(value).not.toHaveProperty('drag')});it('scales computer delay',()=>{expect(delay(400,'slow')).toBe(1000);expect(delay(400,'fast')).toBe(200)})});
it('ignores retired text and control sizing preferences',()=>{for(const flag of [true,false])expect(normalize({largeText:flag,largeTargets:flag})).toEqual(defaults)});

it('uses global pacing for all games even when a legacy override exists',()=>{
  vi.stubGlobal('document',{documentElement:{dataset:{gameSpeed:'fast',activeGame:'chess'}}});
  vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify({chess:{speed:'slow'}})});
  vi.spyOn(Math,'random').mockReturnValue(0);
  try{expect(computerDelay(400)).toBe(285);expect(computerDelay(1000,'trick')).toBe(500);}
  finally{vi.restoreAllMocks();vi.unstubAllGlobals();}
});
