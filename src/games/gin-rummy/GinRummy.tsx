import {useEffect, useState} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {LearningTip} from '../../learning/Learning';
import {hasGameInProgress} from '../../lobby/progress';
import {GameSetupChoice} from '../../settings/GameSettings';
import {arrange, computer, deadwoodAfter, discardCard, draw, gameWinner, label, nextRound, start, statusText, winningScore, type State} from './engine';
import {GinTable, Shown, useHandOrder} from './GinTable';
import './style.css';

function tip(s: State) {
  if (s.phase === 'round-end') return gameWinner(s) === null ? 'Review both deadwood totals before the next round.' : 'Review both deadwood totals before a new game.';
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
  const [s, set] = usePersistentState<State>('arcade:gin-rummy:v1', start);
  const [order, setOrder] = useHandOrder();
  const [selectedId, setSelectedId] = useState<string>();
  const over = s.phase === 'round-end', phase = s.turn === 0 && s.phase !== 'round-end' ? s.phase : undefined, choosing = phase === 'discard';
  const piles = useBoardFocus(0), winner = gameWinner(s);
  const wins = (side: number, what: string) => side ? `Computer wins the ${what}!` : `You win the ${what}!`;
  const standing = `You ${s.scores[0]} · Computer ${s.scores[1]}`;
  function deal(next: (s: State) => State) {
    set(next);
    piles.restart();
  }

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
    <div className="arc-message" aria-live={over ? 'off' : 'polite'}>{statusText(s, selectedId)}{winner !== null && ' ' + wins(winner, 'game')}</div>
    {over && winner === null && <GameAction result={s.winner === null ? 'No points' : wins(s.winner, 'round')} victory={s.winner === 0}
      detail={`${s.message} First to ${winningScore}: ${standing}.`} className="play arc-action" onClick={() => deal(nextRound)}>Next round</GameAction>}
    <GameAction inProgress={hasGameInProgress('gin-rummy', s)} result={winner !== null && wins(winner, 'game')} victory={winner === 0}
      detail={`${s.message} Final scores: ${standing}.`} className="play arc-action" onClick={() => deal(() => start())}>New game</GameAction>
    <div className="arc-score">Round {s.round} · Your score {s.scores[0]} · Computer {s.scores[1]} · First to {winningScore}</div>
  </main>;
}
