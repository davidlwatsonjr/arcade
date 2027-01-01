import { useEffect, useRef, useState } from 'react';
import type { Game } from '../lobby/organize';
import { DisclosureChevron } from '../components/DisclosureChevron';
import { UnreadDot } from '../components/UnreadDot';
import { MatchGameIcon } from './MatchGameIcon';
import { useConfirm } from '../components/confirm';
import type { User } from 'firebase/auth';
import { requestMatches, type Match } from './client';
import {titles} from './games';
import {ShareInvitationButton} from './Invitation';
import { findRematches, groupMatches, matchStatus, needsMove } from './matchPresentation';

const formatActivity = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function MatchList({ games, matches, onOpen, onNavigate, onRemoved, user, online=true, onShare }: {
  games: readonly Game[];
  matches: readonly Match[];
  onNavigate?: (match:Match) => void;
  onOpen?: (id: string) => void;
  onRemoved?: (id: string) => void;
  user: User | null;
  online?: boolean;
  onShare?:(match:Match,trigger:HTMLElement)=>void;
}) {
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(() => new Set());
  const [removing, setRemoving] = useState<string>();
  const [result, setResult] = useState('');
  const visible = matches.filter(match => !hiddenIds.has(match.id));

  const ask = useConfirm();
  const latest = useRef({ user, online });
  latest.current = { user, online };

  async function remove(match: Match) {
    if(!online)return;
    const active = match.outcome === null;
    if (active) {
      const message = (match.names.length === 1 || match.replacementPending)
        ? 'Cancel this invitation and remove it from your list?'
        : 'Resign and remove this match from your list? Your opponent will see the result.';
      if (!await ask(message, message.startsWith('Cancel') ? 'Remove invitation' : 'Resign and remove')) return;
      if (!latest.current.online || latest.current.user?.uid !== user?.uid) return;
    }

    setRemoving(match.id);
    setResult('');
    try {
      await requestMatches(user, '/' + match.id, {
        type: 'remove',
        actionId: crypto.randomUUID(),
        revision: match.revision,
        confirmActive: active,
      });
      setHiddenIds(previous => new Set(previous).add(match.id));
      onRemoved?.(match.id);
      setResult('Match removed from your list.');
    } catch (error) {
      setResult(error instanceof Error ? error.message : 'Could not remove the match. Try again.');
    } finally {
      setRemoving(undefined);
    }
  }

  const [history, setHistory] = useState<{ source: readonly Match[]; restarted: Set<string | null> }>();
  useEffect(() => {
    let current = true;
    void findRematches(matches).then(restarted => {
      if (current) setHistory({ source: matches, restarted });
    }).catch(() => undefined);
    return () => { current = false; };
  }, [matches]);

  function rows(entries: Match[]) {
    return <ul className="match-list-rows">{entries.map(match => {
      const restarted = history?.source === matches ? history.restarted.has(match.id) : undefined;
      const opponent = match.names[match.seat === 1 ? 1 : 0];
      const activity = new Date(match.updated);
      const unread = match.notifications?.length ?? 0;
      const status = matchStatus(match);
      const content = <>
        <MatchGameIcon games={games} slug={match.game}/>
        <span className="match-list-text">
          <span className="match-list-heading">
            <span className="match-list-card-title">{titles[match.game] ?? match.game}{unread > 0 && <UnreadDot/>}</span>
            <span className="match-list-badge">{status}</span>
          </span>
          <span className="match-list-detail">{opponent ? 'vs ' + opponent : 'Waiting for a player'}</span>
          <span className="match-list-meta">
            <span>Updated <time dateTime={activity.toISOString()}>{formatActivity.format(activity)}</time></span>
            {unread > 0 && <> · <span className="match-unread">{unread} unread</span></>}
            {match.outcome !== null && match.names.length === 2 && restarted !== undefined &&
              <> · <span>{restarted ? 'Rematch started' : 'No rematch yet'}</span></>}
          </span>
        </span>
      </>;
      const removeLabel = 'Remove ' + (titles[match.game] ?? match.game) + (opponent ? ' match with ' + opponent : ' invitation');
      return <li key={match.id} data-turn={needsMove(match)} data-win={match.outcome===match.seat}>
        {onOpen
          ? <button type="button" className="match-list-card" disabled={!online} onClick={() => onOpen(match.id)}>{content}</button>
          : <a className="match-list-card" href={online?'/games/' + match.game + '/#match=' + match.id:undefined} role="link" aria-disabled={!online||undefined} onClick={event=>{
              if(onNavigate&&online&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();onNavigate(match);}
            }}>{content}</a>}
        <div className="match-list-actions">
          {onShare&&<ShareInvitationButton match={match} online={online} onShare={onShare}/>}
          <button type="button" className="match-list-remove" disabled={!online||removing !== undefined}
            title={!online?"Offline — reconnect to remove matches":removeLabel} aria-label={removeLabel} aria-busy={removing === match.id || undefined}
            onClick={() => void remove(match)}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>
          </button>
        </div>
      </li>;
    })}</ul>;
  }

  const groups = groupMatches(visible);
  return <div className="match-list">
    {result && <p role="status">{result}</p>}
    {visible.length === 0 && matches.length > 0 && <p>No matches to display.</p>}
    {(['Your turn', 'Waiting'] as const).map(label => groups[label].length > 0 && <section key={label}>
      <h2 className="match-section-title">{label} ({groups[label].length})</h2>
      {rows(groups[label])}
    </section>)}
    {groups.Finished.length > 0 && <details>
      <summary className="match-section-title">Finished ({groups.Finished.length}){groups.Finished.some(match => match.notifications?.length) && <UnreadDot/>}<DisclosureChevron/></summary>
      {rows(groups.Finished)}
    </details>}
  </div>;
}
