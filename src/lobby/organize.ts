export type Game={name:string,slug:string,icon:string,subtitle:string,description:string,category:string};
export type Order='alphabetical'|'category'|'most-played';export type Layout='grid'|'list';export type Group={title:string,games:Game[]};
export function organize(games:Game[],pinned:string[],order:Order,progress:string[]=[],counts:Record<string,number>={}):Group[]{
 const pins=new Set(pinned),current=new Set(progress),sorted=[...games].sort((a,b)=>a.name.localeCompare(b.name));
 const all=order==='category'?[...sorted].sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name)):order==='most-played'?[...sorted].sort((a,b)=>(counts[b.slug]||0)-(counts[a.slug]||0)||a.name.localeCompare(b.name)):sorted;
 return [
  {title:'Pinned',games:sorted.filter(g=>pins.has(g.slug))},
  {title:'In Progress',games:sorted.filter(g=>current.has(g.slug))},
  {title:'All Games',games:all}
 ];
}
export function togglePin(pinned:string[],slug:string):string[]{return pinned.includes(slug)?pinned.filter(p=>p!==slug):[...pinned,slug]}
