import type {Direction,Fleet,Seen} from './engine.mjs';
export type Action={kind:'place';ships:{bow:number;direction:Direction}[]}|{kind:'fire';cell:number};
/** `enemy.ships` is there only once the match is over. */
export type View={turn:1|2;result:1|2|null;ready:[boolean,boolean];own:Fleet|null;enemy:{squares:Seen[];last:number|null;ships?:number[]}|null};
