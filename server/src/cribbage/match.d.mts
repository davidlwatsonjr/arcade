import type {Card,Item,Side,Step} from './engine.mjs';
export type Action={kind:'discard';cards:string[]}|{kind:'peg';card:string}|{kind:'go'}|{kind:'next';round:number};
/** A hand that was played out. `hands` has what was counted, in order: the non-dealer's cards, the dealer's, then the crib. `news` is its last turn. */
export type Finished={round:number;dealer:1|2;starter:Card;hands:{side:Side;cards:Card[];items:Item[]}[];events:(Item&{side:Side})[];news:Step[]};
/** Seats count from 1, and sides in steps and events from 0. `turn` is 0 while both can act. `kept` and `given` are this seat's own four and two cards. */
export type View={round:number;phase:'discard'|'peg'|'round-end'|'match-end';scores:[number,number];dealer:1|2;turn:0|1|2;hand:Card[];other:number;kept:Card[];given:Card[];
  starter:Card|null;count:number;sequence:Card[];shown:Card[]|null;events:(Item&{side:Side})[];news:Step[];finished:Finished|null;result:1|2|null};
