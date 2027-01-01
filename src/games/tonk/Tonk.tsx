import {useEffect} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {useConfirm} from '../../components/confirm';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {usePersistentState} from '../../hooks/usePersistentState';
import {LearningTip} from '../../learning/Learning';
import {hasGameInProgress} from '../../lobby/progress';
import {computerStep, discardCard, draw, fresh, knock, layoff, meld, newRound, type State} from './engine';
import {TonkTable} from './TonkTable';

function tip(s: State, validMeld: boolean) {
  if (s.phase === 'round-end') return 'Review the remaining hand totals before starting a new round.';
  if (s.turn) return null;
  if (s.phase === 'draw') return 'Draw from stock or take the visible discard if it helps form a set or same-suit run.';
  return validMeld ? 'Lay down your selected meld. This removes points from your hand.'
    : 'Look for a set of equal ranks or a same-suit run of at least three cards. Otherwise discard an unneeded high-value card.';
}

const rival = {name: 'Computer', inText: 'the computer'};

export function Tonk({onBack: _}: {onBack: () => void}) {
  const confirm = useConfirm();
  const [s, set] = usePersistentState<State>('arcade:tonk:v1', fresh);
  const over = s.phase === 'round-end', yours = s.turn === 0 && !over;

  useEffect(() => {
    if (s.turn !== 1 || over) return;
    const timer = setTimeout(() => set(computerStep), computerDelay(490));
    return () => clearTimeout(timer);
  }, [s, set]);

  function act(step: (s: State) => State) {
    set(old => old === s ? step(old) : old);
  }
  const title = s.winner ? 'Computer wins' : 'You win!';

  return <main className="arc-game arc-wide tonk-game">
    {s.turn === 1 && !over && <span aria-hidden="true"><Thinking /></span>}
    <TonkTable game={{hand: s.hands[0], other: s.hands[1].length, stock: s.deck.length, top: s.discard.at(-1), melds: s.melds, drawnId: s.drawnId, locked: s.drawnDiscardId, shown: over ? s.hands[1] : undefined}}
      step={yours ? s.phase === 'draw' ? 'draw' : 'action' : null} over={over} ready={yours} position={s} rival={rival} knockRisk="The opponent wins double if their total is equal or lower."
      on={{draw: from => act(old => draw(old, from)), meld: ids => act(old => meld(old, ids)), layoff: (id, side, index) => act(old => layoff(old, id, side, index)), discard: id => act(old => discardCard(old, id)), knock: () => act(knock)}}
      tip={validMeld => <LearningTip tip={() => tip(s, validMeld)} />}>
      {note => <>
        <div className="arc-message" aria-live={over ? 'off' : 'polite'}>{note || s.message}</div>
        <GameAction key={s.round} inProgress={hasGameInProgress('tonk', s)} result={over && title} victory={s.winner === 0} detail={over ? s.message : undefined} className="play arc-action" onClick={() => set(newRound)}>New round</GameAction>
        <div className="arc-score">Round {s.round} · Your points {s.scores[0]} · Computer points {s.scores[1]}</div>
        <GameAction className="arc-secondary" onClick={async () => {if (await confirm('Reset Tonk game and cumulative points?', 'Reset game')) set(fresh());}}>Reset game and scores</GameAction>
      </>}
    </TonkTable>
  </main>;
}
