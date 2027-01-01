import * as rules from '../../../server/src/farkle/engine.mjs';
import {best, choices, goal, worth} from '../../../server/src/farkle/engine.mjs';
// The rules are shared with matches. This file adds the selection, the texts and the computer player.
export {best, goal, points} from '../../../server/src/farkle/engine.mjs';
export type {Side} from '../../../server/src/farkle/engine.mjs';

/** You are side 0 and the computer is side 1. */
export type State = rules.State & {selected: number[]; message: string};
export const start = (): State => ({...rules.fresh(), selected: [], message: `First to ${goal} wins. Roll six dice to start.`});

const count = (n: number) => `${n} point${n === 1 ? '' : 's'}`;
export const diceCount = (n: number) => `${n} ${n === 1 ? 'die' : 'dice'}`;

/** What a player just did. `kept` counts the dice kept so far, and 0 after keeping means all six. */
export function happened({kind, points}: {kind: 'keep' | 'bank' | 'farkle'; points: number}, yours: boolean, name: string, kept = 0): string {
  if (kind === 'keep') return `${yours ? 'Kept' : name + ' kept'} ${count(points)}.` + (kept ? '' : ' Hot dice! All six dice are available again.');
  if (kind === 'bank') return `${yours ? 'You' : name} banked ${count(points)}.`;
  if (yours) return 'Farkle! No dice score, so you ' + (points ? `lose ${count(points)}.` : 'score nothing this turn.');
  return `${name} farkled${points ? ` and lost ${count(points)}` : ''}.`;
}

/** Why the selection does not score. Fixable: these dice need others from the roll. Otherwise: the fewest dice to unselect. */
export function unscored({dice, selected}: State): {dice: number[]; fixable: boolean} | null {
  if (!selected.length || worth(dice, selected)) return null;
  const scoring = choices(dice).filter(choice => worth(dice, choice));
  const extra = scoring.map(choice => selected.filter(i => !choice.includes(i))).sort((a, b) => a.length - b.length)[0] ?? selected;
  if (extra.length) return {dice: [...extra].sort(), fixable: false};
  return {dice: selected.filter(i => ![1, 5].includes(dice[i]) && selected.filter(j => dice[j] === dice[i]).length < 3).sort(), fixable: true};
}
export const selectedPoints = (s: State) => worth(s.dice, s.selected);

export function roll(s: State, random = Math.random): State {
  const next = rules.roll(s, random);
  if (next === s) return s;
  if (next.phase === 'choose') return {...next, selected: []};
  return {...next, selected: [], message: happened({kind: 'farkle', points: next.lost!.points}, !s.turn, 'Computer') + (s.turn ? ' Your turn.' : '')};
}
/** The losing roll, until the next turn starts. An older version can leave one behind, so it must match the turn. */
export const lostRoll = (s: State) => s.lost?.round === s.round && Array.isArray(s.lost.dice) && !s.dice.length && !s.unbanked ? s.lost : null;

export function toggle(s: State, i: number): State {
  if (s.phase !== 'choose' || i < 0 || i >= s.dice.length) return s;
  return {...s, selected: s.selected.includes(i) ? s.selected.filter(j => j !== i) : [...s.selected, i]};
}
export function keep(s: State): State {
  const next = rules.keep(s, s.selected);
  if (next === s) return s;
  return {...next, selected: [], message: happened({kind: 'keep', points: next.unbanked - s.unbanked}, !s.turn, 'Computer', next.kept)
    + (s.turn ? '' : ` Roll ${next.kept ? diceCount(6 - next.kept) : 'them'} or bank ${next.unbanked}.`)};
}
export function bank(s: State): State {
  const next = rules.bank(s);
  if (next === s) return s;
  return {...next, selected: [], message: happened({kind: 'bank', points: s.unbanked}, !s.turn, 'Computer') + ' '
    + (next.winner !== null ? s.turn ? 'Computer wins!' : 'You win!' : s.turn ? 'Your turn.' : 'Computer’s turn.')};
}
export function computer(s: State, random = Math.random): State {
  if (s.turn !== 1 || s.winner !== null) return s;
  if (s.phase === 'roll') return s.unbanked >= 450 ? bank(s) : roll(s, random);
  return keep({...s, selected: best(s.dice)});
}

/** What just happened, or what the selected dice are worth. */
export function describe(s: State): string {
  if (s.phase !== 'choose') return s.message;
  return s.turn ? `Computer rolled ${diceCount(s.dice.length)}.` : choice(s);
}
/** What the selected dice are worth, or why they do not score. */
export function choice(s: State): string {
  const problem = unscored(s);
  if (!problem) return s.selected.length ? `Selected dice score ${count(selectedPoints(s))}.` : 'Choose scoring dice to keep.';
  const names = problem.dice.map(i => i + 1), one = names.length === 1;
  const dice = one ? `Die ${names[0]}` : `Dice ${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return problem.fixable ? `${dice} ${one ? 'needs' : 'need'} more dice to score.` : `${dice} ${one ? 'does' : 'do'} not score. Unselect ${one ? 'it' : 'them'}.`;
}
export const resultDetail = ({score, winner, final}: State, name = 'Computer', inText = 'the computer') =>
  (final ? `${winner ? name : 'You'} banked ${count(final)} to finish. ` : '') + `You have ${count(score[0])} and ${inText} has ${score[1]}.`;
