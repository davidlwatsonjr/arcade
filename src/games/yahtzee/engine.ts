import {roll as rollWith,type State} from '../../../server/src/yahtzee/engine.mjs';
// The rules are shared with matches, where the server rolls. Solo rolls here.
export {categories,choose,fresh,hold,score,total,upperBonus,upperGoal,upperTotal} from '../../../server/src/yahtzee/engine.mjs';
export type {Card,Category,State} from '../../../server/src/yahtzee/engine.mjs';

export const roll=(s:State,random:()=>number=Math.random):State=>rollWith(s,random);
