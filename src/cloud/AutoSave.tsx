import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { arcadeAuth } from './session';
import { apiUrl } from './config';
import './style.css';
import { cloudSaves, readSave, saveStorageKey, SaveMissing, SaveConflict } from './saves';
import { accountKey, cloudVersion, rememberCloud, saveChanged, type CloudVersion } from './local';
import { saveAction } from './reconcile';

type Game = { slug: string; name: string };
type Conflict = { game: Game; local: string; remote: CloudVersion };

export default function AutoSave({ games, activeSlug, onAccount, onRestore, panel, onAttention }: {
  panel: HTMLDivElement | null;
  onAttention: (needed: boolean) => void;
  games: Game[];
  activeSlug?: string;
  onAccount: (user: User | null) => void;
  onRestore: () => void;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState('');
  const [importNeeded, setImportNeeded] = useState(false);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const wake = useRef<() => void>(() => {});
  const choice = useRef<{ conflict: Conflict; keepLocal: boolean } | null>(null);

  useEffect(() => onAuthStateChanged(arcadeAuth(), current => {
    choice.current = null;
    setImportNeeded(false);
    setConflicts([]);
    setStatus('');
    setUser(current);
    onAccount(current);
  }), [onAccount]);

  useEffect(() => {
    if (!user || !apiUrl) return;
    const uid = user.uid;
    const api = cloudSaves(apiUrl, () => user.getIdToken());
    const importKey = accountKey(uid, 'import-decision');
    const hasGuestSaves = games.some(game => {
      const key = saveStorageKey(game.slug);
      return key && localStorage.getItem(key) !== null;
    });
    setImportNeeded(!localStorage.getItem(importKey) && hasGuestSaves);

    let stopped = false;
    let running = false;
    let queued = false;
    let timer: ReturnType<typeof setTimeout>;
    const current = () => !stopped && arcadeAuth().currentUser?.uid === uid;
    const schedule = (delay = 2000) => {
      clearTimeout(timer);
      timer = setTimeout(() => void sync(), delay);
    };

    async function sync() {
      if (!current()) return;
      if (running) { queued = true; return; }
      running = true;
      const found: Conflict[] = [];
      let failed = false;
      let raced = false;
      try {
        setStatus('Saving…');
        for (const game of games) {
          if (!current()) return;
          const key = saveStorageKey(game.slug);
          if (!key) continue;
          const location = accountKey(uid, key);
          const local = localStorage.getItem(location);
          const baseline = cloudVersion(uid, key);
          if (game.slug !== activeSlug && (local === null || local === baseline.json)) continue;
          try {
            let remote: CloudVersion;
            try {
              const entry = await api.get(game.slug);
              remote = { revision: entry.revision, json: readSave(entry.value, key) };
            } catch (error) {
              if (!(error instanceof SaveMissing)) throw error;
              remote = { revision: 0, json: null };
            }
            if (!current()) return;
            const latestBaseline = cloudVersion(uid, key);
            if (localStorage.getItem(location) !== local || latestBaseline.revision !== baseline.revision ||
                latestBaseline.json !== baseline.json) {
              raced = true;
              continue;
            }
            let action = saveAction(local, baseline, remote);
            const decision = choice.current;
            if (decision?.conflict.game.slug === game.slug) {
              choice.current = null;
              if (decision.conflict.local === local && decision.conflict.remote.revision === remote.revision &&
                  decision.conflict.remote.json === remote.json) {
                action = decision.keepLocal ? 'upload' : 'download';
              }
            }
            if (action === 'conflict' && local !== null) {
              found.push({ game, local, remote });
              continue;
            }
            if (action === 'upload' && local !== null) {
              const result = await api.put(game.slug, remote.revision, key, local);
              if (!current()) return;
              rememberCloud(uid, key, { revision: result.revision, json: local });
            } else {
              if (action === 'download') {
                if (remote.json === null) localStorage.removeItem(location);
                else localStorage.setItem(location, remote.json);
                if (game.slug === activeSlug) onRestore();
                window.dispatchEvent(new Event(saveChanged));
              }
              rememberCloud(uid, key, remote);
            }
          } catch (error) {
            if (error instanceof SaveConflict) raced = true;
            else failed = true;
          }
        }
      } catch {
        failed = true;
      } finally {
        running = false;
        if (current()) {
          setConflicts(found);
          setStatus(found.length ? 'Choose which save to keep' :
            failed ? 'Saved on this device' : raced || queued ? 'Saving…' : 'Saved to cloud');
          if (raced || queued || failed) schedule(raced || queued ? 2000 : 30_000);
          queued = false;
        }
      }
    }

    const changed = () => schedule();
    const resume = () => schedule(0);
    const onStorage = (event: StorageEvent) => {
      const activeKey = activeSlug && saveStorageKey(activeSlug);
      if (activeKey && event.key === accountKey(uid, activeKey)) onRestore();
      changed();
    };
    wake.current = resume;
    window.addEventListener(saveChanged, changed);
    window.addEventListener('online', resume);
    window.addEventListener('focus', resume);
    window.addEventListener('storage', onStorage);
    resume();
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener(saveChanged, changed);
      window.removeEventListener('online', resume);
      window.removeEventListener('focus', resume);
      window.removeEventListener('storage', onStorage);
    };
  }, [activeSlug, games, onRestore, user]);

  function chooseImport(importGames: boolean) {
    if (!user) return;
    if (importGames) {
      for (const game of games) {
        const key = saveStorageKey(game.slug);
        if (!key) continue;
        const guest = localStorage.getItem(key);
        const location = accountKey(user.uid, key);
        if (guest !== null && localStorage.getItem(location) === null) {
          localStorage.setItem(location, guest);
        }
      }
      onRestore();
    }
    localStorage.setItem(accountKey(user.uid, 'import-decision'), 'done');
    panel?.closest('[role=dialog]')?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    setImportNeeded(false);
    window.dispatchEvent(new Event(saveChanged));
    wake.current();
  }

  const needsAttention = !!user && (importNeeded || conflicts.length > 0);
  useEffect(() => onAttention(needsAttention), [needsAttention, onAttention]);

  if (!user || !panel) return null;
  return createPortal(
    <section className="auto-save" aria-label="Cloud autosave">
      <h3>Saved games</h3>
      {status && activeSlug && saveStorageKey(activeSlug) && <p role="status">{status}</p>}
      {importNeeded && (
        <div>
          <p>Add guest games from this device to your account? Your existing account saves are kept.</p>
          <button type="button" onClick={() => chooseImport(true)}>Add guest games</button>
          <button type="button" onClick={() => chooseImport(false)}>Skip</button>
        </div>
      )}
      {conflicts.map(conflict => (
        <div key={conflict.game.slug}>
          <p>{conflict.game.name} has different saves on this device and in the cloud.</p>
          <button type="button" onClick={() => {
            choice.current = { conflict, keepLocal: true };
            wake.current();
          }}>Keep this device’s game</button>
          <button type="button" onClick={() => {
            choice.current = { conflict, keepLocal: false };
            wake.current();
          }}>Use cloud save</button>
        </div>
      ))}
    </section>, panel
  );
}
