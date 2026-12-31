import {useEffect, useRef} from 'react';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {landingRow, winningCells, type Grid} from './engine';
import './style.css';

let presses = 0;
/** A new element each time, so screen readers also announce a second press on the same column. */
export const fullColumn = (column: number) => <span key={++presses}>Column {column + 1} is full. Choose another.</span>;

/** The board of a solo round or a match. Each column is one button, so a single tap anywhere in it drops a disc. */
export function Board({board, last, focus, canPlay, play, full, names, className = ''}: {
  board: Grid;
  last: number;
  focus: ReturnType<typeof useBoardFocus>;
  canPlay: boolean;
  play: (column: number) => void;
  /** Called instead of `play` for a column without room. */
  full: (column: number) => void;
  names: readonly [string, string];
  className?: string;
}) {
  const won = winningCells(board);
  return <div ref={focus.board} className={'connect-grid ' + className} role="group"
    aria-label="Connect Four board. Use the left and right arrow keys to choose a column.">
    {board[0].map((_, column) => {
      const landing = landingRow(board, column);
      const discs = board.flatMap((row, r) => row[column] ? [`Row ${r + 1}: ${names[row[column] - 1]}`
        + (last === r * 7 + column ? ', last disc' : '') + (won.has(r * 7 + column) ? ', winning four' : '')] : []);
      return <button type="button" key={column} {...focus.square(column)} className="connect-column"
        aria-disabled={!canPlay || landing < 0 || undefined}
        aria-label={[`Column ${column + 1}`, landing < 0 ? 'Full' : `Next disc lands in row ${landing + 1}`, ...discs].join('. ')}
        onClick={() => {if (canPlay) (landing < 0 ? full : play)(column);}}>
        {board.map((row, r) => <span key={r} data-last={last === r * 7 + column || undefined}
          className={'connect-cell p' + row[column] + (r === landing ? ' landing' : '') + (won.has(r * 7 + column) ? ' won' : '')}><span/></span>)}
      </button>;
    })}
  </div>;
}

/** A match's board. It stays in place when a rematch opens, and takes over the focus of the button that opened it. */
export function MatchBoard({id, cells, ...board}: {
  id: string; cells: readonly number[]; last: number; canPlay: boolean; play: (column: number) => void; full: (column: number) => void;
}) {
  const focus = useBoardFocus(3);
  const shown = useRef(id);
  useEffect(() => {
    if (shown.current !== id) focus.restart();
    shown.current = id;
  }, [id]);
  const rows = Array.from({length: 6}, (_, r) => cells.slice(r * 7, r * 7 + 7)) as Grid;
  return <Board {...board} board={rows} focus={focus} names={['first player disc', 'second player disc']} className="match-board" />;
}
