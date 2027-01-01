import {fresh, lastMove, options, owner, sow, stores, type State as Rules} from '../../../server/src/mancala/engine.mjs';
// The rules are shared with matches. This file adds the record, the texts and the computer player.
export {lastMove, options, owner, path, stores} from '../../../server/src/mancala/engine.mjs';
export type {Side} from '../../../server/src/mancala/engine.mjs';

/** You are side 0 and the computer is side 1. */
export type State = Rules & {record: [number, number]; message: string};

export const start = (record: [number, number] = [0, 0]): State => ({...fresh(), record, message: 'Your turn — choose a pit on the bottom row.'});

export function move(s: State, from: number): State {
  const next = sow(s, from);
  if (next === s) return s;
  const {winner, turn} = next, record: [number, number] = [...s.record];
  if (winner !== null && winner !== 2) record[winner]++;
  // Older versions show this text.
  const message = winner !== null ? winner === 2 ? 'Draw!' : winner === 0 ? 'You win!' : 'Computer wins!'
    : turn === s.turn ? 'Free turn — play again.' : turn === 0 ? 'Your turn.' : 'Computer is thinking…';
  return {...next, record, message};
}

const count = (seeds: number) => seeds + (seeds === 1 ? ' seed' : ' seeds');
/** Pits count from the left on both sides, so a pit faces the one with the same number. */
const pitNumber = (pit: number) => owner(pit) ? 13 - pit : pit + 1;
export const pitName = (pit: number) => (owner(pit) ? 'Computer pit ' : 'Your pit ') + pitNumber(pit);

/** Such as "You sowed 4 seeds from pit 1 and captured 2 seeds". */
function sowed({from, seeds, captured, end}: NonNullable<ReturnType<typeof lastMove>>) {
  const theirs = owner(from) === 1;
  return `${theirs ? 'Computer' : 'You'} sowed ${count(seeds)} from ${theirs ? 'its ' : ''}pit ${pitNumber(from)}`
    + (end === stores[owner(from)] ? ` and ended in ${theirs ? 'its' : 'your'} store` : captured ? ` and captured ${count(captured)}` : '');
}
/** Says what the last move did and who plays next. */
export function describe(s: State): string {
  const last = lastMove(s), next = s.turn === 0 ? 'Your turn.' : 'Computer’s turn.';
  if (!last) return s.pits.every((seeds, pit) => seeds === start().pits[pit]) ? 'You start. Choose one of your pits in the bottom row.' : next;
  const me = owner(last.from);
  return `${sowed(last)}. ` + (last.end !== stores[me] ? next : me ? 'It plays again.' : 'Play again.');
}

export const result = (s: State) => s.winner === null ? null : s.winner === 2 ? 'Draw' : s.winner ? 'Computer wins' : 'You win!';
/** The last move, the final count, and where the seeds left in the pits went. */
export function resultDetail(s: State) {
  const last = lastMove(s), swept = last?.swept;
  return (last ? `${sowed(last)}. ` : '') + `You have ${s.pits[6]} seeds and the computer has ${s.pits[13]}.`
    + (swept?.[1] ? ` Your pits were empty, so the computer kept its last ${count(swept[1])}.`
      : swept?.[0] ? ` The computer’s pits were empty, so you kept your last ${count(swept[0])}.` : '');
}

export function computer(s: State, random = Math.random): State {
  if (s.turn !== 1 || s.winner !== null) return s;
  const scored = options(s).map(pit => {
    const next = move(s, pit);
    return {next, value: (next.pits[13] - s.pits[13]) * 3 + (next.turn === 1 ? 5 : 0) - (next.pits[6] - s.pits[6]) * 2 + random() * .15};
  });
  return scored.sort((a, b) => b.value - a.value)[0].next;
}
