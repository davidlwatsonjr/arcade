import type {End,Tile} from './engine.mjs';
export type Action={kind:'play';tile:string;end:End}|{kind:'pass'};
/** `pips` has what each seat had left, once the round was played out. */
export type View={turn:1|2;hand:Tile[];other:number;chain:Tile[];left:number|null;right:number|null;
  last:{seat:1|2;kind:'play';tile:string;end:End}|{seat:1|2;kind:'pass'}|null;result:1|2|'draw'|null;pips?:[number,number]};
