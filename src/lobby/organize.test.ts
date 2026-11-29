import {describe,it,expect} from 'vitest';import {organize,togglePin,type Game} from './organize';
const games:Game[]=[{name:'Uno',slug:'uno',category:'Cards',icon:'U',subtitle:'',description:''},{name:'Chess',slug:'chess',category:'Board',icon:'C',subtitle:'',description:''},{name:'Hearts',slug:'hearts',category:'Cards',icon:'H',subtitle:'',description:''}];
describe('Lobby',()=>{
 it('always has pinned, in-progress and all games sections',()=>expect(organize(games,[],'alphabetical').map(g=>g.title)).toEqual(['Pinned','In Progress','All Games']));
 it('keeps pinned and in-progress games in All Games',()=>{const groups=organize(games,['uno'],'alphabetical',['uno','chess']);expect(groups[0].games.map(g=>g.slug)).toEqual(['uno']);expect(groups[1].games.map(g=>g.slug)).toEqual(['chess','uno']);expect(groups[2].games.map(g=>g.slug)).toEqual(['chess','hearts','uno'])});
 it('orders All Games by category when selected',()=>expect(organize(games,['uno'],'category')[2].games.map(g=>g.slug)).toEqual(['chess','hearts','uno']));
 it('ranks most-played first with alphabetical ties',()=>expect(organize(games,[],'most-played',[],{uno:5,chess:2,hearts:2})[2].games.map(g=>g.slug)).toEqual(['uno','chess','hearts']));
 it('toggles a pin',()=>expect(togglePin(togglePin([],'uno'),'uno')).toEqual([]));
 it('ignores stale pins',()=>expect(organize(games,['missing'],'alphabetical')[0].games).toHaveLength(0));
});
