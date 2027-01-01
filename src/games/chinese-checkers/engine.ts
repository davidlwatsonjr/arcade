import {byKey, fresh, goalOf, home, isStep, moveChecker, routes, spots, type State as Rules} from '../../../server/src/chinese-checkers/engine.mjs';
// The rules are shared with matches. This file adds the record, the texts and the computer player.
export {arm, byKey, goalOf, home, isStep, key, routes, spots} from '../../../server/src/chinese-checkers/engine.mjs';
export type {Side, Spot, State as Rules} from '../../../server/src/chinese-checkers/engine.mjs';

/** You are side 0 and the computer is side 1. */
export type State = Rules & {record: [number, number]};

export const start = (): State => ({...fresh(), record: [0, 0]});
const names = new Map(spots.map(spot => [spot.key, `row ${spot.x + 9}, hole ${spots.filter(other => other.x === spot.x && other.y <= spot.y).length}`]));
export const place = (hole: string) => names.get(hole)!;

export const destinations = (s: State, from: string) => [...routes(s, from).keys()];

export function move(s: State, from: string, to: string): State {
  const next = moveChecker(s, from, to);
  if (next === s) return s;
  const record: State['record'] = [...s.record];
  if (next.winner !== null) record[next.winner]++;
  return {...next, record};
}

/** The far end of each goal. */
const tips = ([0, 1] as const).map(side => goalOf(side).find(hole => /^-?8,/.test(hole))!);
const distance = (a: string, b: string) => {
  const from = byKey.get(a)!, to = byKey.get(b)!;
  return Math.max(Math.abs(from.x - to.x), Math.abs(from.y - to.y), Math.abs(from.z - to.z));
};
/** What a checker still has to travel, for each side. The square pulls the last ones along. */
const travel = ([0, 1] as const).map(side => new Map(spots.map(({key: hole}) => {
  const steps = distance(hole, tips[side]);
  return [hole, steps + steps * steps * .06];
})));

/** The move that brings a side closest to its goal, counting the best move after it. */
export function bestMove(s: State, random = Math.random): [string, string] | null {
  const side = s.turn, cost = travel[side], ranked: {from: string; to: string; score: number}[] = [];
  for (const from of s.pieces[side]) for (const to of destinations(s, from)) {
    const next = move(s, from, to);
    if (next.winner === side) return [from, to];
    let follow = -Infinity;
    const again: State = {...next, winner: null, turn: side};
    for (const piece of again.pieces[side]) for (const hole of destinations(again, piece)) follow = Math.max(follow, cost.get(piece)! - cost.get(hole)!);
    // The first move counts a little more, so progress is not put off.
    ranked.push({from, to, score: (cost.get(from)! - cost.get(to)!) * 1.1 + follow + random() * .3});
  }
  ranked.sort((a, b) => b.score - a.score);
  // Do not open the way to an immediate loss, if there is another move.
  const safe = ranked.find(({from, to}) => {
    const next = move(s, from, to);
    return next.winner === null && !next.pieces[next.turn].some(piece => destinations(next, piece).some(hole => goalOf(next.turn).includes(hole) && move(next, piece, hole).winner !== null));
  }) ?? ranked[0];
  return safe ? [safe.from, safe.to] : null;
}
export function computerMove(s: State): State {
  const best = s.turn === 1 && s.winner === null && bestMove(s);
  return best ? move(s, ...best) : s;
}

/** What the texts call the other side. */
export type Rival = {
  /** At the start of a sentence, and in the middle of one. */
  name: string; inText: string; its: string;
  /** In the count, on the board, and in the names of holes. */
  short: string; label: string; checker: string; goal: string;
  /** At the start of a sentence about their goal. */
  goalOf: string;
  /** After your move. */
  next: string;
};
export const bot: Rival = {name: 'The computer', inText: 'the computer', its: 'its', short: 'Computer', label: 'Computer’s', checker: 'Computer checker', goal: 'computer’s goal', goalOf: 'Its', next: 'The computer’s turn.'};

/** Why the game ended. */
export function reason(s: Rules, rival = bot): string {
  const own = home(s, s.winner!), rest = 10 - own;
  return s.winner ? `${rival.goalOf} goal is full with ${own} of ${rival.its} checkers${rest ? ` and ${rest} of yours` : ''}.`
    : `Your goal is full with ${own} of your checkers${rest ? ` and ${rest} of ${rival.inText}’s` : ''}.`;
}
/** Such as "You jumped 2 times, from row 9, hole 5 to row 11, hole 7. " */
export const told = ({last}: Rules, rival = bot) => last ? `${last.side ? rival.name : 'You'} ${isStep(last.path) ? 'stepped' : last.path.length === 2 ? 'jumped' : `jumped ${last.path.length - 1} times,`} from ${place(last.path[0])} to ${place(last.path.at(-1)!)}. ` : '';
/** What just happened and what to do next. `tapped` is a hole that could not be used. */
export function statusText(s: Rules, {selected, tapped}: {selected?: string; tapped?: string} = {}, rival = bot): string {
  if (s.winner !== null) return (s.winner ? 'The computer wins. ' : 'You win! ') + reason(s, rival);
  if (tapped && !s.turn) return selected ? `Your checker cannot reach ${place(tapped)}. Choose a marked hole.`
    : s.pieces[0].includes(tapped) ? 'That checker cannot move yet. Select another.' : 'Select one of your checkers first.';
  if (selected) return 'Choose a marked hole: a dot is a step, a diamond is a jump.';
  return told(s, rival) + (s.turn ? rival.next : 'Select one of your checkers.');
}
