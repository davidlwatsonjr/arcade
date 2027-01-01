import type {Card,Color} from './engine.mjs';
export type Action={kind:'play';card:number;color?:Color}|{kind:'draw'}|{kind:'pass'};
/** `drew` is how many cards were drawn, and `cards` their IDs, only for the seat that got them. */
export type Event={seat:1|2;drew?:number;cards?:number[]}&({kind:'play';card:Card;color:Color}|{kind:'draw';passed:boolean}|{kind:'pass'});
/** `last` has everything the latest player did since the turn came to them. */
export type View={turn:1|2;hand:Card[];other:number;stock:number;top:Card;color:Color;drawnId:number|null;last:Event[];result:1|2|null};
