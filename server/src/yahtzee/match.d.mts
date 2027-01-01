import type {Card,Category} from './engine.mjs';
export type Action={kind:'roll';held:boolean[]}|{kind:'score';category:Category};
export type View={turn:1|2;dice:number[];held:boolean[];rolls:number;cards:[Card,Card];last:{seat:1|2;category:Category;dice:number[]}|null;result:1|2|'draw'|null};
