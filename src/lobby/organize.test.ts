import {defaultSort} from '../stats/gameSort';
import {describe,it,expect} from 'vitest';import {organize,togglePin,type Game} from './organize';
const games:Game[]=[{name:'Uno',slug:'uno',category:'Cards',icon:'U',subtitle:'',description:''},{name:'Chess',slug:'chess',category:'Board',icon:'C',subtitle:'',description:''},{name:'Hearts',slug:'hearts',category:'Cards',icon:'H',subtitle:'',description:''}];
describe('Lobby',()=>{
 it('always has pinned, in-progress and all games sections',()=>expect(organize(games,[],defaultSort('name')).map(g=>g.title)).toEqual(['In Progress','Pinned','All Games']));
 it('keeps pinned and in-progress games in All Games',()=>{const groups=organize(games,['uno'],defaultSort('name'),['uno','chess']);expect(groups[1].games.map(g=>g.slug)).toEqual(['uno']);expect(groups[0].games.map(g=>g.slug)).toEqual(['chess','uno']);expect(groups[2].games.map(g=>g.slug)).toEqual(['chess','hearts','uno'])});
 it('orders All Games by category when selected',()=>expect(organize(games,['uno'],defaultSort('category'))[2].games.map(g=>g.slug)).toEqual(['chess','hearts','uno']));
 it('ranks launches first with alphabetical ties',()=>expect(organize(games,[],defaultSort('launches'),[],{launches:{uno:5,chess:2,hearts:2}})[2].games.map(g=>g.slug)).toEqual(['uno','chess','hearts']));
 it('sorts only All Games by time in either direction, including zeros',()=>{
   const metrics={time:{uno:100,chess:20},launches:{hearts:20}};
   const groups=organize(games,['uno','hearts'],{criterion:'time',direction:'asc'},['uno','chess'],metrics);
   expect(groups.map(g=>g.games.map(g=>g.slug))).toEqual([['chess','uno'],['hearts','uno'],['hearts','chess','uno']]);
   expect(organize(games,[],defaultSort('time'),[],metrics)[2].games.map(g=>g.slug)).toEqual(['uno','chess','hearts']);
 });
 it('toggles a pin',()=>expect(togglePin(togglePin([],'uno'),'uno')).toEqual([]));
 it('ignores stale pins',()=>expect(organize(games,['missing'],defaultSort('name'))[1].games).toHaveLength(0));
});
