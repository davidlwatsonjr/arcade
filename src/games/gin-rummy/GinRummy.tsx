import {useEffect, useState} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {useConfirm} from '../../components/confirm';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {LearningTip} from '../../learning/Learning';
import {GameSetupChoice} from '../../settings/GameSettings';
import {arrange, computer, deadwoodAfter, discardCard, draw, label, start, statusText, type State} from './engine';
import {GinTable, Shown, useHandOrder} from './GinTable';
import './style.css';

function tip(s: State) {
  if (s.phase === 'round-end') return 'Review both deadwood totals before the next round.';
  if (s.turn === 1) return null;
  if (s.phase === 'draw') return 'Check the top discard for a set or same-suit run with your cards. Otherwise draw from the stock.';
  const [best] = s.hands[0].filter(card => card.id !== s.takenId).map(card => ({card, left: deadwoodAfter(s, card.id)})).sort((a, b) => a.left - b.left);
  if (!best) return 'Choose a legal discard.';
  return `Consider discarding ${label(best.card.rank)}${best.card.suit}. This leaves ${best.left} deadwood points. `
    + (best.left <= 10 ? 'You can also consider knocking.' : 'Keep working toward ten or fewer deadwood points.');
}

/** Both hands after the round, split the way they were scored. */
function shown({knock, hands}: State, side: 0 | 1) {
  if (!knock) return {...arrange(hands[side]), layoffs: []};
  return knock.side === side ? {...knock.knocker, layoffs: []} : knock.defender;
}

export function GinRummy({onBack}: {onBack: () => void}) {
  const ask = useConfirm();
  const [s, set] = usePersistentState<State>('arcade:gin-rummy:v1', start);
  const [order, setOrder] = useHandOrder();
  const [selectedId, setSelectedId] = useState<string>();
  const over = s.phase === 'round-end', phase = s.turn === 0 && s.phase !== 'round-end' ? s.phase : undefined, choosing = phase === 'discard';
  const piles = useBoardFocus(0);

  useEffect(() => {
    if (s.turn !== 1 || over) return;
    const timer = setTimeout(() => set(computer), computerDelay(450));
    return () => clearTimeout(timer);
  }, [s, set]);
  useEffect(() => {if (!choosing) setSelectedId(undefined);}, [choosing]);

  return <main className="arc-game arc-wide gin-game"><LearningTip tip={() => tip(s)} />
    <GameSetupChoice label="Hand order" value={order} options={[{value: 'melds', label: 'Melds together'}, {value: 'rank', label: 'By rank'}]} onChange={setOrder} />
    {over ? <div className="ex-card-table"><Shown name="Computer" hand={shown(s, 1)} /><Shown name="You" hand={shown(s, 0)} /></div>
      : <GinTable opponent="Computer" playing={s.turn === 1 && <span aria-hidden="true"><Thinking /></span>} other={s.hands[1].length} hand={s.hands[0]}
        stock={s.stock.length} top={s.discard.at(-1)} phase={phase} takenId={s.takenId} drawnId={s.drawnId} piles={piles} order={order}
        selectedId={selectedId} onSelect={setSelectedId} onDraw={source => set(s => s.turn === 0 ? draw(s, source) : s)}
        onDiscard={(id, knock) => {set(s => s.turn === 0 ? discardCard(s, id, knock) : s); setSelectedId(undefined);}} />}
    <div className="arc-message" aria-live={over ? 'off' : 'polite'}>{statusText(s, selectedId)}</div>
    {over && <GameAction result={s.winner === 0 ? 'You win!' : s.winner === 1 ? 'Computer wins' : 'No points'} victory={s.winner === 0} detail={s.message}
      className="play arc-action" onClick={() => {set(s => start(s.scores, s.round + 1)); piles.restart();}}>Next round</GameAction>}
    <div className="arc-score">Round {s.round} · Your score {s.scores[0]} · Computer {s.scores[1]}</div>
    <GameAction className="arc-secondary" onClick={async () => {if (await ask('Reset Gin Rummy match?', 'Reset match')) set(start());}}>Reset match</GameAction>
  </main>;
}
