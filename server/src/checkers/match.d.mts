import type {Board, Drawn, Square} from './engine.mjs';
export type Action={kind:'move';path:Square[]};
export type View={board:Board;turn:1|2;result:1|2|'draw'|null;drawn?:Drawn;last?:{seat:1|2;path:Square[];captured:Square[]}};
