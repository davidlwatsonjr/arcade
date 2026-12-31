export const choices = ['Rock', 'Paper', 'Scissors'] as const;
const beats = ['Rock crushes Scissors', 'Paper covers Rock', 'Scissors cut Paper'];

export const result = (yours: number, theirs: number) =>
  yours === theirs ? 'draws' : (yours - theirs + 3) % 3 === 1 ? 'wins' : 'losses';
/** Why the round ended as it did. */
export const reason = (yours: number, theirs: number) =>
  yours === theirs ? `Both chose ${choices[yours]}` : beats[result(yours, theirs) === 'wins' ? yours : theirs];
