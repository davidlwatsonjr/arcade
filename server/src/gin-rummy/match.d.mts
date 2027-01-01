import type {Arrangement,Card} from './engine.mjs';
export type Action={kind:'draw';from:'stock'|'discard'}|{kind:'discard'|'knock';card:string}|{kind:'next';round:number};
/** A round that ended, with both hands in seat order as they were scored. A void round has no knocker, winner or points. */
export type Finished={round:number;hands:(Arrangement&{layoffs:Card[]})[];knocker:1|2|null;gin:boolean;undercut:boolean;points:number;winner:1|2|null;last:Turn|null};
/** A finished turn: the card taken from the discard pile, if any, and the discard. */
export type Turn={took:Card|null;gave:Card};
/** `turn` is 0 between rounds, when either player can start the next one. `taken` is public; `drawnId` is only for the seat that drew. */
export type View={round:number;phase:'draw'|'discard'|'round-end';scores:[number,number];turn:0|1|2;hand:Card[];other:number;stock:number;top:Card|null;
  taken:Card|null;drawnId:string|null;last:Turn|null;finished:Finished|null;result:1|2|null};
