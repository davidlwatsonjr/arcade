import {useEffect, useRef} from 'react';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {cellName, winningLines, type Board as Cells} from './logic';
import './style.css';

/** The board of a solo round or a match. A cell that cannot be played stays focusable, so a move never drops the focus. */
export function Board({cells, last, focus, canPlay, play, className = ''}: {
  cells: Cells;
  last: number;
  focus: ReturnType<typeof useBoardFocus>;
  canPlay: boolean;
  play: (cell: number) => void;
  className?: string;
}) {
  const lines = winningLines(cells);
  const won = new Set(lines.flat());
  return <div ref={focus.board} className={'board ttt-board ' + className} role="group"
    aria-label="Tic-Tac-Toe board. Use the arrow keys to move between cells.">
    {cells.map((cell, i) => {
      const open = canPlay && !cell;
      return <button type="button" key={i} {...focus.square(i)} data-last={last === i || undefined}
        className={'cell' + (cell === 'X' ? ' human' : cell === 'O' ? ' computer' : '') + (won.has(i) ? ' won' : '')}
        aria-label={cellName(i, cell) + (last === i ? ', last move' : '') + (won.has(i) ? ', winning line' : '')}
        aria-disabled={!open || undefined} onClick={() => {if (open) play(i);}}>{cell}</button>;
    })}
    {lines.length > 0 && <svg className="ttt-strike" viewBox="0 0 3 3" aria-hidden="true">
      {lines.map(([from, , to]) => <line key={from + '-' + to}
        x1={from % 3 + .5} y1={Math.floor(from / 3) + .5} x2={to % 3 + .5} y2={Math.floor(to / 3) + .5} />)}
    </svg>}
  </div>;
}

const marks = [null, 'X', 'O'] as const;
/** A match's board. It stays in place when a rematch opens, and takes over the focus of the button that opened it. */
export function MatchBoard({id, cells, ...board}: {
  id: string; cells: readonly number[]; last: number; canPlay: boolean; play: (cell: number) => void;
}) {
  const focus = useBoardFocus(0);
  const shown = useRef(id);
  useEffect(() => {
    if (shown.current !== id) focus.restart();
    shown.current = id;
  }, [id]);
  return <Board {...board} cells={cells.map(cell => marks[cell])} focus={focus} className="match-board" />;
}
