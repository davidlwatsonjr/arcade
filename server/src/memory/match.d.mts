export type Action={kind:'flip';tile:number};
/** `tiles` has the symbol of each tile that is face up, and null for the others. */
export type View={turn:1|2;tiles:(number|null)[];open:number[];pairs:[number[],number[]];last:{seat:1|2;tiles:[number,number];pair:boolean}|null;result:1|2|'draw'|null};
