import { useEffect, useRef, useState } from 'react';
import { useConfirm } from '../components/confirm';
import type { User } from 'firebase/auth';
import { requestMatches, titles, type Match } from './client';
import {ShareInvitationButton} from './Invitation';
import { findRematches, groupMatches, matchStatus, needsMove } from './matchPresentation';

const formatActivity = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function MatchList({ matches, onOpen, onNavigate, onRemoved, user, online=true, onShare }: {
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
      const content = <>
        <span className="match-list-card-title">{titles[match.game] ?? match.game}</span>
        <span className="match-list-badge">{matchStatus(match)}</span>
        <span className="match-list-detail">{opponent ? 'vs ' + opponent : 'Waiting for a player'}</span>
        <span className="match-list-detail">Updated <time dateTime={activity.toISOString()}>{formatActivity.format(activity)}</time></span>
        {unread > 0 && <span className="match-list-detail match-unread">{unread} unread</span>}
        {match.outcome !== null && match.names.length === 2 && restarted !== undefined &&
          <span className="match-list-detail">{restarted ? 'Rematch started' : 'No rematch yet'}</span>}
      </>;
      return <li key={match.id} data-turn={needsMove(match)} data-win={match.outcome===match.seat} data-finished={match.outcome !== null} data-restarted={restarted} data-unread={unread > 0}>
        {onOpen
          ? <button type="button" className="match-list-card" disabled={!online} onClick={() => onOpen(match.id)}>{content}</button>
          : <a className="match-list-card" href={online?'/games/' + match.game + '/#match=' + match.id:undefined} role="link" aria-disabled={!online||undefined} onClick={event=>{
              if(onNavigate&&online&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();onNavigate(match);}
            }}>{content}</a>}
        <div className="match-list-actions">
        {onShare&&<ShareInvitationButton match={match} online={online} onShare={onShare}/>}
        <button type="button" className="access-settings match-list-remove" disabled={!online||removing !== undefined} title={!online?"Offline — reconnect to remove matches":undefined}
          aria-label={'Remove ' + (titles[match.game] ?? match.game) + (opponent ? ' match with ' + opponent : ' invitation')}
          onClick={() => void remove(match)}>
          {removing === match.id ? 'Removing…' : 'Remove'}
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
      <h2>{label} <span>({groups[label].length})</span></h2>
      {rows(groups[label])}
    </section>)}
    {groups.Finished.length > 0 && <details>
      <summary>Finished ({groups.Finished.length})</summary>
      {rows(groups.Finished)}
    </details>}
  </div>;
}
