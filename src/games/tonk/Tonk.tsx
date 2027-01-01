import {useEffect, useState} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {WinningScore} from '../../components/WinningScore';
import {usePersistentState} from '../../hooks/usePersistentState';
import {LearningTip} from '../../learning/Learning';
import {hasGameInProgress} from '../../lobby/progress';
import {computerStep, discardCard, draw, fresh, gameWinner, knock, layoff, meld, newGame, newRound, targetOf, targets, type State} from './engine';
import {TonkTable} from './TonkTable';

function tip(s: State, validMeld: boolean) {
  if (gameWinner(s) !== null) return null;
  if (s.phase === 'round-end') return 'Review the remaining hand totals before starting a new round.';
  if (s.turn) return null;
  if (s.phase === 'draw') return 'Draw from stock or take the visible discard if it helps form a set or same-suit run.';
  return validMeld ? 'Lay down your selected meld. This removes points from your hand.'
    : 'Look for a set of equal ranks or a same-suit run of at least three cards. Otherwise discard an unneeded high-value card.';
}

const rival = {name: 'Computer', inText: 'the computer'};

export function Tonk({onBack: _}: {onBack: () => void}) {
  const [s, set] = usePersistentState<State>('arcade:tonk:v1', fresh);
  const over = s.phase === 'round-end', yours = s.turn === 0 && !over;
  const target = targetOf(s), winner = gameWinner(s);
  // A natural Tonk can end a round at the deal, so every deal needs a result of its own.
  const [games, setGames] = useState(0), deal = `${games}-${s.round}`;

  useEffect(() => {
    if (s.turn !== 1 || over) return;
    const timer = setTimeout(() => set(computerStep), computerDelay(490));
    return () => clearTimeout(timer);
  }, [s, set]);

  function act(step: (s: State) => State) {
    set(old => old === s ? step(old) : old);
  }
  function restart(to = target) {
    set(newGame(to));
    setGames(count => count + 1);
  }
  const wins = (side: number | null, what: string) => side ? `Computer wins the ${what}!` : `You win the ${what}!`;
  const standing = `You ${s.scores[0]} · Computer ${s.scores[1]}`;

  return <main className="arc-game arc-wide tonk-game">
    {s.turn === 1 && !over && <span aria-hidden="true"><Thinking /></span>}
    <WinningScore targets={targets} target={target} scores={s.scores} restart={restart} change={to => set(old => ({...old, target: to}))} />
    <TonkTable game={{hand: s.hands[0], other: s.hands[1].length, stock: s.deck.length, top: s.discard.at(-1), melds: s.melds, drawnId: s.drawnId, locked: s.drawnDiscardId, shown: over ? s.hands[1] : undefined}}
      step={yours ? s.phase === 'draw' ? 'draw' : 'action' : null} over={over} ready={yours} position={s} rival={rival} knockRisk="The opponent wins double if their total is equal or lower."
      on={{draw: from => act(old => draw(old, from)), meld: ids => act(old => meld(old, ids)), layoff: (id, side, index) => act(old => layoff(old, id, side, index)), discard: id => act(old => discardCard(old, id)), knock: () => act(knock)}}
      tip={validMeld => <LearningTip tip={() => tip(s, validMeld)} />}>
      {note => <>
        <div className="arc-message" aria-live={over ? 'off' : 'polite'}>{note || s.message + (winner === null ? '' : ' ' + wins(winner, 'game'))}</div>
        {winner === null && <GameAction key={'round-' + deal} inProgress={hasGameInProgress('tonk', {...s, scores: [0, 0]})} result={over && wins(s.winner, 'round')} victory={s.winner === 0}
          detail={`${s.message} First to ${target}: ${standing}.`} className="play arc-action" onClick={() => set(newRound)}>New round</GameAction>}
        <GameAction key={'game-' + deal} inProgress={hasGameInProgress('tonk', s)} result={winner !== null && wins(winner, 'game')} victory={winner === 0}
          detail={`${s.message} Final scores: ${standing}.`} className="play arc-action" onClick={() => restart()}>New game</GameAction>
        <div className="arc-score">Round {s.round} · Your points {s.scores[0]} · Computer points {s.scores[1]} · First to {target}</div>
      </>}
    </TonkTable>
  </main>;
}
