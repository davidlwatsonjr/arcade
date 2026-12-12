import { useEffect, useState } from 'react';
import { titles, type Match } from './client';
import { findRematches, groupMatches, matchStatus } from './matchPresentation';

const formatActivity = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function MatchList({ matches, onOpen }: { matches: readonly Match[]; onOpen?: (id: string) => void }) {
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
      const content = <>
        <span className="match-list-card-title">{titles[match.game] ?? match.game}</span>
        <span className="match-list-badge">{matchStatus(match)}</span>
        <span className="match-list-detail">{opponent ? 'vs ' + opponent : 'Waiting for a player'}</span>
        <span className="match-list-detail">Updated <time dateTime={activity.toISOString()}>{formatActivity.format(activity)}</time></span>
        {match.outcome !== null && match.names.length === 2 && restarted !== undefined &&
          <span className="match-list-detail">{restarted ? 'Rematch started' : 'No rematch yet'}</span>}
      </>;
      return <li key={match.id} data-finished={match.outcome !== null} data-restarted={restarted}>
        {onOpen
          ? <button type="button" className="match-list-card" onClick={() => onOpen(match.id)}>{content}</button>
          : <a className="match-list-card" href={'/games/' + match.game + '/#match=' + match.id}>{content}</a>}
      </li>;
    })}</ul>;
  }

  const groups = groupMatches(matches);
  return <div className="match-list">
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
