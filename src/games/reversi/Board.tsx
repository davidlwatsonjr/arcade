import {useEffect, useRef} from 'react';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {cellName, counts, flips, type Side} from './engine';
import './style.css';

/** The board of a solo round or a match, with both counts. Cells that cannot be played stay focusable. */
export function Board({board, turn, last = -1, flipped = [], focus, canPlay, play, players, discs, className = ''}: {
  board: readonly number[];
  turn: Side;
  last?: number;
  flipped?: readonly number[];
  focus: ReturnType<typeof useBoardFocus>;
  canPlay: boolean;
  play: (cell: number) => void;
  /** Names for the counts and for the discs, first player first. */
  players: readonly [string, string];
  discs: readonly [string, string];
  className?: string;
}) {
  const totals = counts(board);
  return <>
    <div className="reversi-counts">{totals.map((total, i) => <span key={i}>
      <span className={'reversi-disc ' + (i ? 'bot' : 'human')} aria-hidden="true" /><span className="reversi-player">{players[i]}</span> <strong>{total}</strong>
    </span>)}</div>
    <div ref={focus.board} className={'ex-reversi ' + className} role="group" aria-label="Reversi board. Use the arrow keys to move between cells.">
      {board.map((disc, i) => {
        const takes = canPlay ? flips(board, i, turn).length : 0;
        const turned = flipped.includes(i);
        return <button type="button" key={i} {...focus.square(i)} data-last={last === i || undefined} data-flipped={turned || undefined}
          aria-disabled={!takes || undefined} onClick={() => {if (takes) play(i);}}
          aria-label={cellName(i).replace('row', 'Row') + ', ' + (disc ? discs[disc === 1 ? 0 : 1] : takes ? `legal move, flips ${takes}` : 'empty')
            + (last === i ? ', last move' : turned ? ', just flipped' : '')}>
          {disc ? <span className={'reversi-disc ' + (disc === 1 ? 'human' : 'bot')} /> : takes ? <i /> : null}
        </button>;
      })}
    </div>
  </>;
}

/** A match's board. It stays in place when a rematch opens, and takes over the focus of the button that opened it. */
export function MatchBoard({id, cells, seat, turn, names, ...board}: {
  id: string; cells: readonly number[]; seat: number; turn: number; names: readonly string[];
  last: number; flipped: readonly number[]; canPlay: boolean; play: (cell: number) => void;
}) {
  const focus = useBoardFocus(19);
  const shown = useRef(id);
  useEffect(() => {
    if (shown.current !== id) focus.restart();
    shown.current = id;
  }, [id]);
  const pair = (mine: string, theirs: (at: number) => string) => [0, 1].map(at => at === seat - 1 ? mine : theirs(at)) as [string, string];
  return <Board {...board} board={cells.map(cell => cell === 2 ? -1 : cell)} turn={turn === 2 ? -1 : 1} focus={focus} className="match-board"
    players={pair('You', at => names[at] ?? 'Opponent')} discs={pair('your disc', () => 'opponent disc')} />;
}
