// The rules of Farkle, shared by the solo game and matches. Every roll takes its random source from the caller.
export const goal = 10000;
export const fresh = () => ({ score: [0, 0], turn: 0, dice: [], kept: 0, unbanked: 0, phase: 'roll', winner: null, round: 1 });

export function points(dice) {
  if (!dice.length) return 0;
  const counts = Array.from({ length: 7 }, (_, face) => dice.filter(die => die === face).length);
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
export const worth = (dice, chosen) => points(chosen.map(i => dice[i]));
export const choices = dice => Array.from({ length: (1 << dice.length) - 1 }, (_, n) => dice.flatMap((_, i) => (n + 1) & (1 << i) ? [i] : []));
export function best(dice) {
  let found = [];
  for (const choice of choices(dice)) if (worth(dice, choice) > worth(dice, found)) found = choice;
  return found;
}

export function roll(s, random) {
  if (s.phase !== 'roll' || s.winner !== null) return s;
  const dice = Array.from({ length: 6 - s.kept }, () => Math.floor(random() * 6) + 1);
  if (best(dice).length) return { ...s, dice, phase: 'choose', lost: undefined };
  const round = s.round + 1;
  return { ...s, turn: 1 - s.turn, dice: [], kept: 0, unbanked: 0, round, lost: { side: s.turn, dice, points: s.unbanked, round } };
}
export function keep(s, chosen) {
  if (s.phase !== 'choose' || chosen.some(i => !(i in s.dice)) || new Set(chosen).size !== chosen.length) return s;
  const earned = worth(s.dice, chosen);
  if (!earned) return s;
  // All six dice kept: six new ones.
  return { ...s, kept: (s.kept + chosen.length) % 6, dice: [], unbanked: s.unbanked + earned, phase: 'roll' };
}
export function bank(s) {
  if (s.phase !== 'roll' || !s.unbanked) return s;
  const score = [...s.score];
  score[s.turn] += s.unbanked;
  const next = { ...s, score, unbanked: 0, kept: 0, dice: [], round: s.round + 1 };
  return score[s.turn] >= goal ? { ...next, winner: s.turn, phase: 'done', final: s.unbanked } : { ...next, turn: 1 - s.turn };
}
