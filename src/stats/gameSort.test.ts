import {describe,expect,it} from 'vitest';
import {defaultSort, readLobbySort, writeLobbySort, sortGames, type SortCriterion} from './gameSort';

const games = [
  {name:'Uno',slug:'uno',category:'Cards'},
  {name:'Chess',slug:'chess',category:'Board'},
  {name:'Hearts',slug:'hearts',category:'Cards'},
  {name:'Memory',slug:'memory',category:'Puzzle'},
];
const metrics = {launches:{uno:5,chess:2,hearts:2},time:{chess:60,uno:10,memory:30}};
const names=(criterion:SortCriterion,direction:'asc'|'desc')=>
  sortGames(games,{criterion,direction},metrics).map(g=>g.slug);

describe('game sorting',()=>{
  it('uses the launch count or active seconds independently, with alphabetical ties and zero for absent values',()=>{
    expect(names('launches','desc')).toEqual(['uno','chess','hearts','memory']);
    expect(names('launches','asc')).toEqual(['memory','chess','hearts','uno']);
    expect(names('time','desc')).toEqual(['chess','memory','uno','hearts']);
    expect(names('time','asc')).toEqual(['hearts','uno','memory','chess']);
  });
  it('reverses names and categories, keeping alphabetical ties within each category',()=>{
    expect(names('name','asc')).toEqual(['chess','hearts','memory','uno']);
    expect(names('name','desc')).toEqual(['uno','memory','hearts','chess']);
    expect(names('category','asc')).toEqual(['chess','hearts','uno','memory']);
    expect(names('category','desc')).toEqual(['memory','hearts','uno','chess']);
  });
  it('does not mutate the catalog and treats invalid statistics as zero',()=>{
    expect(sortGames(games,defaultSort('time'),{time:{uno:-1,chess:NaN,hearts:1.5,memory:1}}).map(g=>g.slug))
      .toEqual(['memory','chess','hearts','uno']);
    expect(games.map(g=>g.slug)).toEqual(['uno','chess','hearts','memory']);
  });
  it('preserves legacy preferences and defaults safely for unknown values',()=>{
    expect(readLobbySort('alphabetical')).toEqual(defaultSort('name'));
    expect(readLobbySort('category')).toEqual(defaultSort('category'));
    expect(readLobbySort('most-played')).toEqual(defaultSort('launches'));
    for(const bad of [null,{},'invalid','time:invalid'])expect(readLobbySort(bad)).toEqual(defaultSort('name'));
    for(const criterion of ['name','category','launches','time'] as const){
      for(const direction of ['asc','desc'] as const){
        const sort={criterion,direction};
        expect(readLobbySort(writeLobbySort(sort))).toEqual(sort);
      }
    }
  });
});
