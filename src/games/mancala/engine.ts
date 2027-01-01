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

/** What the texts call the other side. */
export type Rival = {name: string; its: string; again: string; /** In the middle of a sentence. */ inText: string; /** After your move. */ next: string};
const bot: Rival = {name: 'Computer', its: 'its', again: 'It plays again.', inText: 'the computer', next: 'Computer’s turn.'};

const count = (seeds: number) => seeds + (seeds === 1 ? ' seed' : ' seeds');
/** Pits count from the left on both sides, so a pit faces the one with the same number. */
export const pitNumber = (pit: number) => owner(pit) ? 13 - pit : pit + 1;
export const pitName = (pit: number, rival = bot.name) => (owner(pit) ? rival : 'Your') + ' pit ' + pitNumber(pit);

/** Such as "You sowed 4 seeds from pit 1 and captured 2 seeds". */
function sowed({from, seeds, captured, end}: NonNullable<ReturnType<typeof lastMove>>, rival: Rival) {
  const theirs = owner(from) === 1;
  return `${theirs ? rival.name : 'You'} sowed ${count(seeds)} from ${theirs ? rival.its + ' ' : ''}pit ${pitNumber(from)}`
    + (end === stores[owner(from)] ? ` and ended in ${theirs ? rival.its : 'your'} store` : captured ? ` and captured ${count(captured)}` : '');
}
/** Says what the last move did and who plays next. */
export function describe(s: Rules, rival = bot): string {
  const last = lastMove(s), next = s.turn === 0 ? 'Your turn.' : rival.next;
  if (!last) return s.turn === 0 && s.pits.every((seeds, pit) => seeds === fresh().pits[pit]) ? 'You start. Choose one of your pits in the bottom row.' : next;
  const me = owner(last.from);
  return `${sowed(last, rival)}. ` + (last.end !== stores[me] ? next : me ? rival.again : 'Play again.');
}

export const result = (s: State) => s.winner === null ? null : s.winner === 2 ? 'Draw' : s.winner ? 'Computer wins' : 'You win!';
/** The last move, the final count, and where the seeds left in the pits went. */
export function resultDetail(s: Rules, rival = bot) {
  const last = lastMove(s), swept = last?.swept, {its, inText} = rival;
  return (last ? `${sowed(last, rival)}. ` : '') + `You have ${s.pits[6]} seeds and ${inText} has ${s.pits[13]}.`
    + (swept?.[1] ? ` Your pits were empty, so ${inText} kept ${its} last ${count(swept[1])}.`
      : swept?.[0] ? ` ${inText[0].toUpperCase() + inText.slice(1)}’s pits were empty, so you kept your last ${count(swept[0])}.` : '');
}

export function computer(s: State, random = Math.random): State {
  if (s.turn !== 1 || s.winner !== null) return s;
  const scored = options(s).map(pit => {
    const next = move(s, pit);
    return {next, value: (next.pits[13] - s.pits[13]) * 3 + (next.turn === 1 ? 5 : 0) - (next.pits[6] - s.pits[6]) * 2 + random() * .15};
  });
  return scored.sort((a, b) => b.value - a.value)[0].next;
}
