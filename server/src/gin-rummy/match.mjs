import { hasExactly } from '../pilot/action-shape.mjs';
import { arrange, deal, discardCard, draw } from './engine.mjs';

// A Gin Rummy match: rounds until a player has 100 points. Each turn is {kind: 'draw', from} and then
// {kind: 'discard', card} or {kind: 'knock', card}; {kind: 'next', round} deals the next round.
// The table counts seats from 0. `finished` is the latest round that ended, with both hands as they were scored and its last turn.
const winningScore = 100;
const over = state => state.phase === 'round-end';

function finishedRound({ round, hands, knock, winner, last }) {
  const shown = hands.map((hand, side) => ({ layoffs: [], ...!knock ? arrange(hand) : knock.side === side ? knock.knocker : knock.defender }));
  return { round, hands: shown, knocker: knock ? knock.side + 1 : null, gin: knock?.gin ?? false, undercut: knock?.undercut ?? false,
    points: knock?.points ?? 0, winner: knock ? winner + 1 : null, last };
}

const outcome = state => over(state) && state.winner !== null && state.scores[state.winner] >= winningScore ? state.winner + 1 : null;

export const ginRummy = {
  create(random) {
    const starter = Math.floor(random() * 2);
    return { ...deal([0, 0], 1, starter, random), starter, finished: null };
  },
  valid: action => hasExactly(action, 'kind', 'from') && action.kind === 'draw' && ['stock', 'discard'].includes(action.from) ||
    hasExactly(action, 'kind', 'card') && ['discard', 'knock'].includes(action.kind) && typeof action.card === 'string' ||
    hasExactly(action, 'kind', 'round') && action.kind === 'next' && Number.isInteger(action.round) && action.round > 0,
  play(state, seat, action, random) {
    if (action.kind === 'next') {
      if (!over(state) || action.round !== state.round) return null;
      const starter = 1 - state.starter;
      return { ...deal(state.scores, state.round + 1, starter, random), starter, finished: state.finished };
    }
    if (action.kind === 'draw') return draw(state, action.from);
    const next = discardCard(state, action.card, action.kind === 'knock');
    return next && over(next) ? { ...next, finished: finishedRound(next) } : next;
  },
  toAct: state => over(state) ? [1, 2] : [state.turn + 1],
  outcome,
  // The card taken from the discard pile is public. A card from the stock is only in its owner's view.
  view(state, seat) {
    const { round, phase, scores, finished, last, takenId, drawnId } = state, own = state.turn === seat - 1;
    return { round, phase, scores, turn: over(state) ? 0 : state.turn + 1, hand: state.hands[seat - 1], other: state.hands[2 - seat].length,
      stock: state.stock.length, top: state.discard.at(-1) ?? null, taken: state.hands[state.turn].find(({ id }) => id === takenId) ?? null,
      drawnId: own && drawnId || null, last: last ?? null, finished, result: outcome(state) };
  },
};
