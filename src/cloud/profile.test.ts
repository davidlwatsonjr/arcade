import { describe, expect, it } from 'vitest';
import { accessibilityKey, mergeProfile, overridesKey, pinsKey, lobbySectionsKey, lobbySectionOrderKey, lastMultiplayerGameKey, readProfile } from './profile';
import { statsKey } from '../lobby/playStats';
import { solitaireHintsKey } from '../games/solitaire/settings';

const phone = '00000000-0000-4000-8000-000000000001';
const desktop = '00000000-0000-4000-8000-000000000002';

describe('profile sync', () => {
  it('combines device counters idempotently and keeps the highest score', () => {
    const a = { settings: {}, devices: { [phone]: { [statsKey]: { chess: 4 } } }, best: 9 };
    const b = { settings: {}, devices: { [desktop]: { [statsKey]: { chess: 2 } } }, best: 21 };
    const result = mergeProfile(a, b, {}, true);
    expect(result.devices).toEqual({ ...a.devices, ...b.devices });
    expect(result.best).toBe(21);
    expect(mergeProfile(result, a, {}, false)).toEqual(result);
    expect(readProfile(JSON.stringify(result))).toEqual(result);
  });

  it('keeps separate preference changes and preserves pin additions and removals', () => {
    const previous = { [pinsKey]: ['chess'], [accessibilityKey]: { contrast: false, screensaver: false } };
    const local = { settings: { [pinsKey]: [], [accessibilityKey]: { contrast: true, screensaver: false } }, devices: {}, best: 0 };
    const remote = { settings: { [pinsKey]: ['chess', 'spades'], [accessibilityKey]: { contrast: false, screensaver: true } }, devices: {}, best: 0 };
    expect(mergeProfile(local, remote, previous, false).settings).toEqual({
      [pinsKey]: ['spades'], [accessibilityKey]: { contrast: true, screensaver: true },
    });
  });

  it('keeps existing account settings while bringing in local-only settings and pins', () => {
    const layout = 'arcade:lobby:layout';
    const local = { settings: { [layout]: 'list', [pinsKey]: ['chess'], [accessibilityKey]: { screensaver: true } }, devices: {}, best: 0 };
    const remote = { settings: { [layout]: 'grid', [pinsKey]: ['spades'] }, devices: {}, best: 0 };
    expect(mergeProfile(local, remote, local.settings, true).settings).toEqual({
      [layout]: 'grid', [pinsKey]: ['chess', 'spades'], [accessibilityKey]: { screensaver: true },
    });
  });
});

it('retains Solitaire hint preference in cloud profile state',()=>{
  const profile=readProfile(JSON.stringify({settings:{[solitaireHintsKey]:true},devices:{},best:0}));
  expect(profile.settings[solitaireHintsKey]).toBe(true);
});

it('merges learning per game independently of other overrides',()=>{
  const profile=(settings:Record<string,unknown>)=>({settings,devices:{},best:0});
  const base={[overridesKey]:{chess:{learning:false,speed:'normal'}}};
  const a=profile({[overridesKey]:{chess:{learning:true,speed:'normal'}}});
  const b=profile({[overridesKey]:{chess:{learning:false,speed:'slow'},spades:{learning:true}}});
  const result=mergeProfile(a,b,base,false);
  expect(readProfile(JSON.stringify(result)).settings[overridesKey]).toEqual({chess:{learning:true,speed:'slow'},spades:{learning:true}});
});

it('syncs independent lobby disclosure preferences and the last selected multiplayer game',()=>{
 const profile=(settings:Record<string,unknown>)=>readProfile(JSON.stringify({settings,devices:{},best:0}));
 const base={[lobbySectionsKey]:{pinned:true,'in-progress':true},[lastMultiplayerGameKey]:'reversi'};
 const local=profile({...base,[lobbySectionsKey]:{pinned:false,'in-progress':true}});
 const remote=profile({...base,[lobbySectionsKey]:{pinned:true,'in-progress':false},[lastMultiplayerGameKey]:'hangman'});
 expect(mergeProfile(local,remote,base,false).settings).toEqual({[lobbySectionsKey]:{pinned:false,'in-progress':false},[lastMultiplayerGameKey]:'hangman'});
});

it('syncs the complete lobby sort preference atomically across devices',()=>{
 const key='arcade:lobby:order';
 const profile=(value:string)=>readProfile(JSON.stringify({settings:{[key]:value},devices:{},best:0}));
 const baseline=profile('most-played');
 const changed=profile('time:asc');
 expect(mergeProfile(baseline,changed,baseline.settings,false).settings[key]).toBe('time:asc');
 expect(mergeProfile(changed,baseline,baseline.settings,false).settings[key]).toBe('time:asc');
});

it('syncs section ordering and resets atomically without changing catalog sort or disclosures',()=>{
 const profile=(value:string[])=>readProfile(JSON.stringify({settings:{[lobbySectionOrderKey]:value,'arcade:lobby:order':'time:asc',[lobbySectionsKey]:{pinned:false}},devices:{},best:0}));
 const defaults=profile(['in-progress','new-improved','pinned']);
 const customized=profile(['pinned','in-progress','new-improved']);
 const empty=readProfile(null);
 expect(mergeProfile(empty,customized,{},true).settings).toEqual(customized.settings);
 expect(mergeProfile(defaults,customized,defaults.settings,false).settings).toEqual(customized.settings);
 expect(mergeProfile(customized,defaults,customized.settings,false).settings).toEqual(defaults.settings);
 expect(mergeProfile(defaults,customized,customized.settings,false).settings).toEqual(defaults.settings);
});
