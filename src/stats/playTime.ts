export const playTimeKey='arcade:play-time:v1';
export const idleMs=90_000;
export const checkpointMs=15_000;
export function elapsedPlay(previous:number,now:number,active:boolean,lastInput:number) {
  return active?Math.max(0,Math.min(now, lastInput+idleMs)-previous):0;
}
export function formatPlayTime(seconds:number) {
  if(seconds<60)return seconds+'s';
  const minutes=Math.floor(seconds/60), hours=Math.floor(minutes/60);
  return hours?hours+'h '+minutes%60+'m':minutes+'m'+(seconds%60?' '+seconds%60+'s':'');
}
