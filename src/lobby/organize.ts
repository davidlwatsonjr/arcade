import {defaultSort, sortGames, type GameSort, type GameMetrics} from '../stats/gameSort';
export type Game={name:string,slug:string,icon:string,subtitle:string,description:string,category:string};
export type Layout='grid'|'list';export type Group={title:string,games:Game[]};
export function organize(games:Game[],pinned:string[],sort:GameSort,progress:string[]=[],metrics:GameMetrics={}):Group[]{
 const pins=new Set(pinned),current=new Set(progress),sorted=sortGames(games,defaultSort('name'));
 return [
  {title:'In Progress',games:sorted.filter(g=>current.has(g.slug))},
  {title:'Pinned',games:sorted.filter(g=>pins.has(g.slug))},
  {title:'All Games',games:sortGames(games,sort,metrics)}
 ];
}
export function togglePin(pinned:string[],slug:string):string[]{return pinned.includes(slug)?pinned.filter(p=>p!==slug):[...pinned,slug]}
