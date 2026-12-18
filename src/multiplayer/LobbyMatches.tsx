import { needsMove } from './matchPresentation';
import { useEffect } from 'react';
import type { User } from 'firebase/auth';
import type {MatchDirectory} from './useMatchDirectory';
import './pilot.css';

import { MatchList } from './MatchList';
import { MatchNotifications } from './MatchNotifications';

export default function LobbyMatches({user, open, setOpen, directory}: {
  user: User | null; open: boolean; setOpen: (open: boolean) => void; directory: MatchDirectory;
}) {
  useEffect(()=>{
    if(location.hash==='#multiplayer-matches')requestAnimationFrame(()=>document.getElementById('multiplayer-matches')?.scrollIntoView());
  },[]);
  const {matches,error,remove}=directory;
  const unread = matches?.reduce((count, match) => count + (match.notifications?.length ?? 0), 0) ?? 0;
  const yourTurn = matches?.filter(needsMove).length ?? 0;

  return (
    <section id="multiplayer-matches" className="lobby-matches" aria-label="Online multiplayer">
      <button className="access-settings" type="button" aria-expanded={open} aria-controls="lobby-matches"
        onClick={() => setOpen(!open)}>
        Multiplayer matches
        {yourTurn > 0 && <span className="lobby-match-count"> · {yourTurn} your turn</span>}
        {unread > 0 && <span className="lobby-match-count"> · {unread} unread</span>}
      </button>
      <div id="lobby-matches" hidden={!open}>
        {error && <p role="status">Couldn’t load multiplayer matches. Retrying…</p>}
        {!matches && !error && <p role="status">Loading matches…</p>}
        {matches?.length === 0 && !error && <p>
          Start a match with Play a friend in <a href="/games/tic-tac-toe/">Tic-Tac-Toe</a>,{' '}
          <a href="/games/connect-four/">Connect Four</a>, <a href="/games/reversi/">Reversi</a>, <a href="/games/hangman/">Hangman</a>, or <a href="/games/rock-paper-scissors/">Rock, Paper, Scissors</a>.
        </p>}
        {matches && <>
          <MatchNotifications matches={matches} />
          <MatchList matches={matches} user={user} onRemoved={remove} />
        </>}
      </div>
    </section>
  );
}
