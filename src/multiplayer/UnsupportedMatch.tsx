import {useEffect, useState} from 'react';
import {replaceModalRoute} from '../modal-history.js';
import './pilot.css';

export const linksToMatch = () => new URLSearchParams(location.hash.slice(1)).has('match');

/**
 * A match link for a game this version cannot play yet. The address keeps the
 * link, so the match opens after the update instead of solo play opening now.
 */
export function UnsupportedMatch({name, online, onMatch}: {name: string; online: boolean; onMatch: (active: boolean) => void}) {
  const [link, setLink] = useState(() => linksToMatch() ? location.hash : '');
  const shown = Boolean(link);
  useEffect(() => {
    // A link can change only the fragment of a page that is already open.
    const follow = () => {
      if (linksToMatch() || !location.hash) setLink(linksToMatch() ? location.hash : '');
      // "Skip to main content" also changes the fragment. Put the match link back for the update.
      else if (link) replaceModalRoute(null, '', location.pathname + link);
    };
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, [link]);
  useEffect(() => { onMatch(shown); }, [shown, onMatch]);
  if (!shown) return null;
  return <section className="match-pilot match-unsupported" aria-labelledby="match-unsupported-title">
    <h2 id="match-unsupported-title">Update Arcade to open this match</h2>
    <p role="status">{online
      ? `This version can’t open ${name} matches yet. Your link will work after the update.`
      : 'Offline. Reconnect to update Arcade.'}</p>
    <div className="match-unsupported-actions">
      <button type="button" className="play" disabled={!online} title={online ? undefined : 'Offline — reconnect to update Arcade'}
        onClick={() => location.reload()}>Check for update</button>
      <button type="button" onClick={() => {
        replaceModalRoute(null, '', location.pathname);
        setLink('');
        document.getElementById('game-menu')?.focus({preventScroll: true});
      }}>Play solo</button>
    </div>
  </section>;
}
