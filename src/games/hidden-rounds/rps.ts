export const choices = ['Rock', 'Paper', 'Scissors'] as const;
const beats = ['Rock crushes Scissors', 'Paper covers Rock', 'Scissors cut Paper'];

export const result = (yours: number, theirs: number) =>
  yours === theirs ? 'draws' : (yours - theirs + 3) % 3 === 1 ? 'wins' : 'losses';
/** Why the round ended as it did. */
export const reason = (yours: number, theirs: number) =>
  yours === theirs ? `Both chose ${choices[yours]}` : beats[result(yours, theirs) === 'wins' ? yours : theirs];

export type Play = {player: number; computer: number};
export const seriesLengths = [3, 5, 7] as const;
/** Won rounds only, yours first. A draw is played again. */
export type Series = {length: typeof seriesLengths[number]; wins: [number, number]};
export type Solo = {
  round?: Play;
  score: {wins: number; losses: number; draws: number};
  /** Your locked choice, with the computer's, so that every device finishes the round the same way. */
  pending?: Play;
  /** Without it, every round stands alone. */
  series?: Series;
};

export const winsNeeded = (length: number) => Math.ceil(length / 2);
/** 0 for you, 1 for the computer, null while the series is open. */
export function seriesWinner({length, wins}: Series): 0 | 1 | null {
  const at = wins.findIndex(won => won >= winsNeeded(length));
  return at < 0 ? null : at as 0 | 1;
}
/** A series that someone has won a round of, without a winner. */
export const seriesStarted = (series?: Series) => !!series && series.wins.some(Boolean) && seriesWinner(series) === null;

export function lock(saved: Solo, play: Play): Solo {
  const {score, pending, series} = saved;
  return pending || series && seriesWinner(series) !== null ? saved : {score, ...series && {series}, pending: play};
}
/** Ends the round and counts it everywhere at once, so it cannot count twice. */
export function reveal(saved: Solo): Solo {
  const {pending, score, series} = saved;
  if (!pending) return saved;
  const outcome = result(pending.player, pending.computer);
  const won = (side: number) => Number(outcome === (side ? 'losses' : 'wins'));
  return {
    round: pending, score: {...score, [outcome]: score[outcome] + 1},
    ...series && {series: {...series, wins: [series.wins[0] + won(0), series.wins[1] + won(1)]}},
  };
}
/** Clears the last round. The series goes on. */
export const nextRound = ({score, series}: Solo): Solo => ({score, ...series && {series}});
/** Starts a series at 0 to 0, or independent rounds without a length. The overall record stays. */
export const newSeries = ({score}: Solo, length?: Series['length']): Solo => ({score, ...length && {series: {length, wins: [0, 0]}}});
