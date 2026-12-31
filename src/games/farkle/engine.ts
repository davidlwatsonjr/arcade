export type Side = 0 | 1;
export type State = {
  score: [number, number]; turn: Side; dice: number[]; kept: number; selected: number[]; unbanked: number;
  phase: 'roll' | 'choose' | 'done'; winner: Side | null; message: string; round: number;
  /** The roll that just ended a turn, and the points it cost. It belongs to the turn numbered `round`. */
  lost?: {side: Side; dice: number[]; points: number; round: number};
  /** The points banked by the winning turn. */
  final?: number;
};
export const goal = 10000;
export const start = (): State => ({score: [0, 0], turn: 0, dice: [], kept: 0, selected: [], unbanked: 0, phase: 'roll', winner: null,
  message: `First to ${goal} wins. Roll six dice to start.`, round: 1});

const count = (n: number) => `${n} point${n === 1 ? '' : 's'}`;
export const diceCount = (n: number) => `${n} ${n === 1 ? 'die' : 'dice'}`;

export function points(dice: number[]): number {
  if (!dice.length) return 0;
  const counts = Array.from({length: 7}, (_, face) => dice.filter(die => die === face).length);
  if (dice.length === 6) {
    if (counts.slice(1).every(n => n === 1)) return 1500;
    if (counts.filter(n => n === 2).length === 3) return 1500;
    if (counts.filter(n => n === 3).length === 2) return 2500;
  }
  let sum = 0;
  for (let face = 1; face <= 6; face++) {
    const n = counts[face];
    if (n < 3) continue;
    sum += n === 3 ? (face === 1 ? 1000 : face * 100) : n === 4 ? 1000 : n === 5 ? 2000 : 3000;
    counts[face] = 0;
  }
  sum += counts[1] * 100 + counts[5] * 50;
  return [2, 3, 4, 6].some(face => counts[face]) ? 0 : sum;
}
const worth = (dice: number[], chosen: number[]) => points(chosen.map(i => dice[i]));
/** Every way to choose at least one die, as positions. */
const choices = (dice: number[]) => Array.from({length: (1 << dice.length) - 1}, (_, n) => dice.flatMap((_, i) => (n + 1) & (1 << i) ? [i] : []));
/** The highest-scoring choice, or none when no die scores. */
export function best(dice: number[]): number[] {
  let found: number[] = [];
  for (const choice of choices(dice)) if (worth(dice, choice) > worth(dice, found)) found = choice;
  return found;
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
  if (s.phase !== 'roll' || s.winner !== null) return s;
  const dice = Array.from({length: 6 - s.kept}, () => Math.floor(random() * 6) + 1);
  if (best(dice).length) return {...s, dice, selected: [], phase: 'choose', lost: undefined};
  const round = s.round + 1, points = s.unbanked;
  return {...s, turn: (1 - s.turn) as Side, dice: [], selected: [], kept: 0, unbanked: 0, round, lost: {side: s.turn, dice, points, round},
    message: s.turn ? `Computer farkled${points ? ` and lost ${count(points)}` : ''}. Your turn.`
      : 'Farkle! No dice score, so you ' + (points ? `lose ${count(points)}.` : 'score nothing this turn.')};
}
/** The losing roll, until the next turn starts. An older version can leave one behind, so it must match the turn. */
export const lostRoll = (s: State) => s.lost?.round === s.round && Array.isArray(s.lost.dice) && !s.dice.length && !s.unbanked ? s.lost : null;

export function toggle(s: State, i: number): State {
  if (s.phase !== 'choose' || i < 0 || i >= s.dice.length) return s;
  return {...s, selected: s.selected.includes(i) ? s.selected.filter(j => j !== i) : [...s.selected, i]};
}
export function keep(s: State): State {
  const earned = selectedPoints(s);
  if (s.phase !== 'choose' || !earned) return s;
  const used = s.kept + s.selected.length, hot = used === 6, unbanked = s.unbanked + earned;
  return {...s, kept: hot ? 0 : used, dice: [], selected: [], unbanked, phase: 'roll',
    message: `${s.turn ? 'Computer kept' : 'Kept'} ${count(earned)}.` + (hot ? ' Hot dice! All six dice are available again.' : '')
      + (s.turn ? '' : ` Roll ${hot ? 'them' : diceCount(6 - used)} or bank ${unbanked}.`)};
}
export function bank(s: State): State {
  if (s.phase !== 'roll' || !s.unbanked) return s;
  const score: [number, number] = [...s.score];
  score[s.turn] += s.unbanked;
  const won = score[s.turn] >= goal;
  const next = {...s, score, unbanked: 0, kept: 0, dice: [], selected: [], round: s.round + 1};
  const message = `${s.turn ? 'Computer' : 'You'} banked ${count(s.unbanked)}. `;
  return won ? {...next, winner: s.turn, phase: 'done', final: s.unbanked, message: message + (s.turn ? 'Computer wins!' : 'You win!')}
    : {...next, turn: (1 - s.turn) as Side, message: message + (s.turn ? 'Your turn.' : 'Computer’s turn.')};
}
export function computer(s: State, random = Math.random): State {
  if (s.turn !== 1 || s.winner !== null) return s;
  if (s.phase === 'roll') return s.unbanked >= 450 ? bank(s) : roll(s, random);
  return keep({...s, selected: best(s.dice)});
}

/** What just happened, or what the selected dice are worth. */
export function describe(s: State): string {
  if (s.phase !== 'choose') return s.message;
  if (s.turn) return `Computer rolled ${diceCount(s.dice.length)}.`;
  const problem = unscored(s);
  if (!problem) return s.selected.length ? `Selected dice score ${count(selectedPoints(s))}.` : 'Choose scoring dice to keep.';
  const names = problem.dice.map(i => i + 1), one = names.length === 1;
  const dice = one ? `Die ${names[0]}` : `Dice ${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return problem.fixable ? `${dice} ${one ? 'needs' : 'need'} more dice to score.` : `${dice} ${one ? 'does' : 'do'} not score. Unselect ${one ? 'it' : 'them'}.`;
}
export const resultDetail = ({score, winner, final}: State) =>
  (final ? `${winner ? 'Computer' : 'You'} banked ${count(final)} to finish. ` : '') + `You have ${count(score[0])} and the computer has ${score[1]}.`;
