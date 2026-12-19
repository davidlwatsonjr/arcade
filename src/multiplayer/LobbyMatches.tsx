import {hasMatchIdentity} from './client';
import { needsMove } from './matchPresentation';
import { useEffect } from 'react';
import type { User } from 'firebase/auth';
import type {MatchDirectory} from './useMatchDirectory';
import './pilot.css';
import {LobbySection} from '../lobby/LobbySection';

import { MatchList } from './MatchList';
import { MatchNotifications } from './MatchNotifications';

export default function LobbyMatches({user, open, setOpen, directory, online, checking}: {
  user: User | null; open: boolean; setOpen: (open: boolean) => void; directory: MatchDirectory; online:boolean; checking:boolean;
}) {
  useEffect(()=>{
    if(location.hash==='#multiplayer-matches')requestAnimationFrame(()=>document.getElementById('multiplayer-matches')?.scrollIntoView());
  },[]);
  const {matches,error,remove}=directory;
  const unavailable=!online||checking;
  const reason=!online?"Offline — reconnect to see matches":"Checking sign-in status…";
  const unread = matches?.reduce((count, match) => count + (match.notifications?.length ?? 0), 0) ?? 0;
  const yourTurn = matches?.filter(needsMove).length ?? 0;

  return (
    <LobbySection title="Multiplayer matches" id="multiplayer-matches" contentId="lobby-matches" icon="players"
      count={checking?undefined:matches?.length??(!hasMatchIdentity(user)?0:undefined)} open={open} onToggle={()=>setOpen(!open)} disabled={unavailable}
      reason={unavailable?reason:undefined} summaryLabel={yourTurn+" your turn, "+unread+" unread"} summary={<span className="lobby-match-summary" aria-hidden="true">{!online?'Offline':checking?'Checking…':yourTurn||unread?<>{yourTurn>0&&<span>{yourTurn} your turn</span>}{unread>0&&<span>{unread} unread</span>}</>:null}</span>}>
        {!online?<p role="status">Offline — reconnect to see matches.</p>:checking?<p role="status">Checking sign-in status…</p>:error && <p role="status">Couldn’t load multiplayer matches. Retrying…</p>}
        {!unavailable && !matches && !error && <p role="status">Loading matches…</p>}
        {!unavailable && matches?.length === 0 && !error && <p>
          Start a match with Play a friend in <a href="/games/tic-tac-toe/">Tic-Tac-Toe</a>,{' '}
          <a href="/games/connect-four/">Connect Four</a>, <a href="/games/reversi/">Reversi</a>, <a href="/games/hangman/">Hangman</a>, or <a href="/games/rock-paper-scissors/">Rock, Paper, Scissors</a>.
        </p>}
        {!checking && matches && <>
          <MatchNotifications matches={matches} online={online} />
          <MatchList matches={matches} user={user} onRemoved={remove} online={online} />
        </>}
      </LobbySection>
  );
}
