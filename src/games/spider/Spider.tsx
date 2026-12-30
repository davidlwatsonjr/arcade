import {useConfirm} from '../../components/confirm';
import { useState } from 'react';
import { GameSetupChoice } from '../../settings/GameSettings';
import { spiderTip } from '../../learning/stackHints';
import { LearningTip } from '../../learning/Learning';
import { GameAction, SoloAction } from '../../components/GameFeedback';
import { spokenCard } from '../../accessibility/cardSpeech';
import { usePersistentState } from '../../hooks/usePersistentState';
import { useCardDrag } from '../../hooks/useCardDrag';
import {
  fresh, move, deal, undo, movable, label, symbol, canMove, canDeal,
  finished, legalMoves, openingPosition, replay, resign,
  type State, type Mode, type Card
} from './engine';
import './style.css';

type Source = { col: number; offset: number };

function Face({ card }: { card: Card }) {
  return <span aria-hidden="true" className={'spider-face ' + (card.suit === 'H' || card.suit === 'D' ? 'red' : '')}>
    <span className="spider-rank">{label(card.rank)}<span>{symbol(card.suit)}</span></span>
    <b>{symbol(card.suit)}</b>
  </span>;
}

function stackOffset(pile: Card[], end: number) {
  const visible = pile.slice(0, end).filter(c => c.up).length;
  return `calc(${end - visible} * var(--spider-down-step) + ${visible} * var(--spider-up-step))`;
}

export function Spider({ onBack: _onBack }: { onBack: () => void }) {const ask=useConfirm();
  const [s, set] = usePersistentState<State>('arcade:spider:v1', () => fresh());
  const [selected, select] = useState<Source | null>(null);
  const [hintIndex, setHintIndex] = useState(-1);
  const ended = finished(s);
  const moves = legalMoves(s);
  const dealAvailable = canDeal(s);
  const stuck = !ended && !moves.length && !dealAvailable;
  const hintCount = moves.length + Number(dealAvailable);
  const hintChoice = hintIndex >= 0 && hintCount ? hintIndex % hintCount : -1;
  const hintMove = hintChoice >= 0 ? moves[hintChoice] : undefined;
  const hintDeal = dealAvailable && hintChoice === moves.length;
  const selectedSource = selected && !ended && movable(s.tableau[selected.col], selected.offset) ? selected : null;
  const rows = s.stock.length / 10;
  const hasDestination = selectedSource && moves.some(m => m.col === selectedSource.col && m.offset === selectedSource.offset);
  function clear() { select(null); setHintIndex(-1); }
  const drag = useCardDrag<Source>((src, target) => {
    set(x => move(x, src.col, src.offset, Number(target)));
    clear();
  });
  function tap(col: number, offset?: number) {
    if (ended) return;
    setHintIndex(-1);
    if (selectedSource) {
      if (selectedSource.col === col && selectedSource.offset === offset) { select(null); return; }
      const next = move(s, selectedSource.col, selectedSource.offset, col);
      if (next !== s) { set(next); clear(); return; }
    }
    select(offset !== undefined && movable(s.tableau[col], offset) ? { col, offset } : null);
  }
  async function reset(mode: Mode) {
    if (s.moves && !ended && !await ask('Replace this game? Current progress will be lost.', 'New game')) return;
    set(x => fresh(mode, x.wins));
    clear();
  }
  async function restart() {
    if (s.moves && !ended && !await ask('Replay this deal? Current progress will be lost.', 'Replay deal')) return;
    set(replay);
    clear();
  }
  async function giveUp() {
    if (!await ask('Resign this game? You can review the board or start another deal.', 'Resign')) return;
    set(resign);
    clear();
  }
  const message = s.completed === 8 ? 'All eight runs completed!' : s.resigned ? 'You resigned this game.' :
    stuck ? (s.undo.length ? 'No legal moves remain. Undo to try another path, or resign.' : 'No legal moves remain. Resign or start a new deal.') :
    hintMove ? `Hint: Move ${spokenCard(s.tableau[hintMove.col][hintMove.offset].rank, s.tableau[hintMove.col][hintMove.offset].suit)} from column ${hintMove.col + 1} to column ${hintMove.to + 1}.` :
    hintDeal ? 'Hint: Deal a new row of cards.' :
    selectedSource ? (hasDestination ? 'Choose a highlighted destination.' : 'No legal destination for this stack. Select another.') :
    rows > 0 && !dealAvailable ? 'Fill every empty column before dealing.' :
    'Select or drag a suited descending stack.';
  return <main className="arc-game arc-wide spider-game">
    <GameSetupChoice label="Suit count" value={s.mode} options={([1, 2, 4] as Mode[]).map(value => ({ value, label: value + ' suit' + (value === 1 ? '' : 's') }))} onChange={reset}/>
    <section className="spider-table" aria-label="Spider Solitaire table">
      <div className="spider-table-header">
        <div className="spider-progress">
          <div className="spider-progress-line"><strong>Runs <span>{s.completed}/8</span></strong><span>{s.mode} suit{s.mode === 1 ? '' : 's'}</span></div>
          <div className="spider-runs" role="group" aria-label={s.completed + ' of 8 runs completed'}>
            {Array.from({ length: 8 }, (_, i) => <span key={i} aria-hidden="true" className={i < s.completed ? 'complete' : ''}>{i < s.completed ? '✓' : '♠'}</span>)}
          </div>
        </div>
        <div className="spider-moves"><strong>{s.moves}</strong><span>Moves</span></div>
      </div>
      <div className="stack-board spider-board" role="group" aria-label="Tableau">
        {s.tableau.map((pile, col) => {
          const target = !!selectedSource && canMove(s, selectedSource.col, selectedSource.offset, col);
          const suggested = hintMove?.to === col;
          const top = stackOffset(pile, Math.max(0, pile.length - 1));
          return <div className={'stack-column spider-column' + (target ? ' is-target' : '') + (suggested ? ' hint-target' : '')} key={col}
            {...drag.target(String(col), !ended)} style={{ minHeight: `calc(${top} + var(--spider-card-height))` }}>
            <span className="spider-column-number" aria-hidden="true">{col + 1}</span>
            {pile.length === 0 && <button type="button" className="stack-empty spider-empty" onClick={() => tap(col)} disabled={ended} aria-label={'Column ' + (col + 1) + ', empty'}>+</button>}
            {pile.map((card, i) => {
              const chosen = selectedSource?.col === col && i >= selectedSource.offset;
              const hinted = hintMove?.col === col && i >= hintMove.offset;
              const destination = i === pile.length - 1 && (target || suggested);
              return <button type="button" key={card.id} style={{ top: stackOffset(pile, i) }}
                className={'stack-card spider-card' + (!card.up ? ' down' : '') + (chosen ? ' chosen' : '') + (hinted ? ' hinted' : '') + (destination ? ' destination' : '')}
                {...drag.source({ col, offset: i }, !ended && movable(pile, i))}
                disabled={!card.up || ended} onClick={() => tap(col, i)}
                aria-pressed={card.up && !ended ? chosen : undefined}
                aria-label={card.up ? `${label(card.rank)}${symbol(card.suit)}, ${spokenCard(card.rank, card.suit)}, column ${col + 1}${destination ? ', destination' : ''}` : 'Face down'}>
                {card.up ? <Face card={card}/> : <span className="spider-back" aria-hidden="true"/>}
              </button>;
            })}
          </div>;
        })}
      </div>
      <div className="stack-tools stack-play-actions spider-actions">
        <button onClick={() => { set(undo); clear(); }} disabled={!s.undo.length || ended}><span aria-hidden="true">↶</span> Undo</button>
        <button onClick={() => { select(null); setHintIndex(i => i + 1); }} disabled={ended || stuck}><span aria-hidden="true">✧</span> Hint</button>
        <button className={'spider-deal' + (hintDeal ? ' hinted' : '')} onClick={() => { set(deal); clear(); }} disabled={!dealAvailable} aria-label={`Deal ${rows} row${rows === 1 ? '' : 's'} remaining`}>
          <span className="spider-stock-icon" aria-hidden="true"/> Deal <span className="spider-stock-count">{rows}</span>
        </button>
      </div>
    </section>
    <div className={'arc-message spider-message' + (stuck ? ' stuck' : '')} aria-live="polite">{message}</div>
    <LearningTip tip={() => spiderTip(s, selectedSource)}/>
    <GameAction result={s.completed === 8 ? 'You win!' : s.resigned ? 'Game resigned' : null}
      detail={`${s.completed} of 8 runs completed · ${s.moves} moves`} victory={s.completed === 8} className="play arc-action" onClick={() => reset(s.mode)}>New deal</GameAction>
    <SoloAction className="end-match" onClick={restart} disabled={!openingPosition(s)}
      title={!openingPosition(s) ? 'The original layout is not available in this older save.' : undefined}>Replay this deal</SoloAction>
    <SoloAction className="end-match" onClick={giveUp} disabled={ended}>Resign</SoloAction>
    <div className="arc-score">Wins {s.wins}</div>
  </main>;
}
