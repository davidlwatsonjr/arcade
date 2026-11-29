/* Game launches are counted locally; existing saves cannot reliably recover past play counts. */
export const statsKey='arcade:lobby:play-counts:v1';
export type PlayCounts=Record<string,number>;
export function readPlayCounts(storage:Pick<Storage,'getItem'>):PlayCounts{
 try{const value=JSON.parse(storage.getItem(statsKey)||'{}');if(!value||typeof value!=='object'||Array.isArray(value))return {};return Object.fromEntries(Object.entries(value).filter(([slug,n])=>typeof slug==='string'&&typeof n==='number'&&Number.isSafeInteger(n)&&n>=0)) as PlayCounts}catch{return {}}
}
export function recordGameLaunch(slug:string,storage:Pick<Storage,'getItem'|'setItem'>,reload=false):void{
 if(reload||!slug)return;
 try{const counts=readPlayCounts(storage);counts[slug]=Math.min(Number.MAX_SAFE_INTEGER,(counts[slug]||0)+1);storage.setItem(statsKey,JSON.stringify(counts))}catch{}
}
