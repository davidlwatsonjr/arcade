import { useEffect, useState } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut,
  type User,
} from 'firebase/auth';
import { cloudSaves, readSave, saveStorageKey, type SaveMetadata } from './saves';

import { firebaseConfig, apiUrl } from './config';
import './style.css';

export default function CloudSaves({ games, inGame }: { games: { slug: string; name: string }[]; inGame: boolean }) {
  const [auth] = useState(() => getAuth(initializeApp(firebaseConfig, 'arcade-cloud')));
  const [user, setUser] = useState<User | null>();
  const [saves, setSaves] = useState<SaveMetadata[]>();
  const [slug, setSlug] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<'backup' | 'restore'>();
  const storageKey = saveStorageKey(slug);
  const cloudSave = saves?.find(save => save.key === 'game-' + slug);

  useEffect(() => onAuthStateChanged(auth, current => {
    setUser(current);
    setSaves(undefined);
    setPending(undefined);
  }), [auth]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    setPending(undefined);
    try {
      await action();
    } catch (error) {
      setMessage(error instanceof Error && !('code' in error)
        ? error.message
        : 'Google sign-in or cloud saves are unavailable. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    if (!user || !apiUrl) return;
    const result = await cloudSaves(apiUrl, () => user.getIdToken()).list();
    if (auth.currentUser?.uid === user.uid) {
      setSaves(result.saves);
      setMessage('Cloud saves refreshed.');
    }
  }

  async function transfer(action: 'backup' | 'restore') {
    if (!user || !apiUrl || !storageKey) return;
    const api = cloudSaves(apiUrl, () => user.getIdToken());
    const local = localStorage.getItem(storageKey);
    if (action === 'backup') {
      if (local === null) throw new Error('Play this game on this device to create a local save first.');
      const saved = await api.put(slug, cloudSave?.revision ?? 0, storageKey, local);
      if (auth.currentUser?.uid !== user.uid) return;
      setSaves(current => [...(current ?? []).filter(save => save.key !== saved.key), saved]);
      setMessage('Game backed up to your Google account.');
      return;
    }
    const saved = await api.get(slug);
    if (auth.currentUser?.uid !== user.uid) return;
    if (saved.revision !== cloudSave?.revision || localStorage.getItem(storageKey) !== local) {
      throw new Error('The save changed while restoring. Refresh cloud saves and try again.');
    }
    localStorage.setItem(storageKey, readSave(saved.value, storageKey));
    setMessage('Game restored on this device. Open the game to continue.');
  }

  return (
    <section className="cloud-saves" aria-label="Cloud saves">
      <h2>Cloud saves</h2>
      <p>Back up a game and restore it on another device with the same Google account.</p>
      <fieldset disabled={busy || user === undefined}>
        {user ? (
          <>
            <div className="cloud-save-actions">
              {!inGame && <button type="button" onClick={() => void run(refresh)}>Refresh cloud saves</button>}
              <button type="button" onClick={() => void run(async () => {
                await signOut(auth);
                setMessage('Signed out.');
              })}>Sign out</button>
            </div>
            {inGame ? <p>Manage backups and restores in the <a href="/#sign-in">lobby</a>.</p> : <>
              <label>
                Game
                <select value={slug} onChange={event => {
                  setSlug(event.target.value);
                  setPending(undefined);
                }}>
                  <option value="">Choose a game</option>
                  {games.filter(game => saveStorageKey(game.slug)).map(game => (
                    <option key={game.slug} value={game.slug}>{game.name}</option>
                  ))}
                </select>
              </label>
              {saves && slug && <p>{cloudSave
                ? 'Cloud backup from ' + new Date(cloudSave.updatedAt).toLocaleString()
                : 'No cloud backup for this game.'}</p>}
              <div className="cloud-save-actions">
                <button type="button" disabled={!storageKey || !saves} onClick={() => cloudSave
                  ? setPending('backup')
                  : void run(() => transfer('backup'))}>Back up game</button>
                <button type="button" disabled={!cloudSave}
                  onClick={() => setPending('restore')}>Restore game</button>
              </div>
              {pending && (
                <div className="cloud-save-actions">
                  <p>{pending === 'backup'
                    ? 'Replace the cloud backup with this device’s game?'
                    : 'Replace this device’s game with the cloud backup?'}</p>
                  <button type="button" onClick={() => void run(() => transfer(pending))}>Confirm</button>
                  <button type="button" onClick={() => setPending(undefined)}>Cancel</button>
                </div>
              )}
            </>}
          </>
        ) : (
          <button type="button" onClick={() => void run(async () => {
            await signInWithPopup(auth, new GoogleAuthProvider());
            setMessage(inGame ? 'Signed in.' : 'Signed in. Refresh cloud saves to see your backups.');
          })}>Sign in with Google</button>
        )}
      </fieldset>
      <p role="status">{busy ? 'Working…' : message}</p>
    </section>
  );
}
