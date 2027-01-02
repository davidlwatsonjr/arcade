import {isTypedPlay} from '../games/typedPlay';
import { pollMs, staleMs, type LiveStatus } from './live';
import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { arcadeAuth } from './session';
import { apiUrl } from './config';
import './style.css';
import { cloudSaves, readSave, saveStorageKey, SaveMissing, SaveConflict } from './saves';
import { accountKey, cloudVersion, rememberCloud, saveChanged, saveRestored, type CloudVersion } from './local';
import { saveAction } from './reconcile';
import { mergeProfile, profileChanged, profileKey, readProfile, lobbySectionOrderKey, readSectionOrderState, rememberSectionOrder } from './profile';

type Game = { slug: string; name: string };
type SyncStatus = 'syncing' | 'up-to-date' | 'retrying';
type Conflict = { game: Game; local: string; remote: CloudVersion };

export default function AutoSave({ games, activeSlug, onLive, onAccount, onRestore, onProfileChecked, panel, onAttention, online }: {
  online: boolean;
  panel: HTMLDivElement | null;
  onAttention: (needed: boolean) => void;
  games: Game[];
  activeSlug?: string;
  onLive: (status: LiveStatus) => void;
  onAccount: (user: User | null) => void;
  onRestore: () => void;
  onProfileChecked: (uid:string) => void;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<SyncStatus>('syncing');
  const [syncedCount, setSyncedCount] = useState(0);
  const [importNeeded, setImportNeeded] = useState(false);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const wake = useRef<() => void>(() => {});
  const choice = useRef<{ conflict: Conflict; keepLocal: boolean } | null>(null);

  useEffect(() => onAuthStateChanged(arcadeAuth(), current => {
    choice.current = null;
    setImportNeeded(false);
    setConflicts([]);
    setStatus('syncing');
    setSyncedCount(0);
    setUser(current);
    onAccount(current);
  }), [onAccount]);

  useEffect(() => {
    if (!user || !apiUrl || !online) return;
    const uid = user.uid;
    const api = cloudSaves(apiUrl, () => user.getIdToken());
    const importKey = accountKey(uid, 'import-decision');
    const hasGuestSaves = games.some(game => {
      const key = saveStorageKey(game.slug);
      return key && localStorage.getItem(key) !== null;
    });
    setImportNeeded(!localStorage.getItem(importKey) && hasGuestSaves);

    const profileLocation = accountKey(uid, profileKey);
    let refreshProfile = true;
    let stopped = false;
    let lastCheck = 0;
    let locked = false;
    let failedOpen = false;
    const visible = () => !document.hidden && !document.querySelector('.arcade-screensaver[open], [data-solo-game][hidden]');
    const automatic = () => Boolean(document.querySelector('[data-solo-game] :is(.turn-pulse,[data-resolving="true"])'));
    let running = false;
    let queued = false;
    let timer: ReturnType<typeof setTimeout>;
    const current = () => !stopped && navigator.onLine && arcadeAuth().currentUser?.uid === uid;
    const schedule = (delay = activeSlug ? 300 : 2000) => {
      clearTimeout(timer);
      timer = setTimeout(() => void sync(), delay);
    };

    async function syncProfile(listed?: Map<string, number>) {
      const known = cloudVersion(uid, profileKey);
      const initial = localStorage.getItem(profileLocation);
      const initialOrder = readSectionOrderState(uid);
      const dirty = initial !== known.json || Boolean(initialOrder && (initialOrder.pending ||
        JSON.stringify(initialOrder.order) !== JSON.stringify(readProfile(initial).settings[lobbySectionOrderKey])));
      const remoteChanged = listed && (listed.get(profileKey) ?? 0) !== known.revision;
      if (!dirty && !(listed ? remoteChanged : refreshProfile)) return;
      refreshProfile = false;
      let revision = 0;
      let remoteJson: string | null = null;
      try {
        const entry = await api.getEntry(profileKey);
        revision = entry.revision;
        remoteJson = readSave(entry.value, profileKey);
      } catch (error) {
        if (!(error instanceof SaveMissing)) throw error;
      }
      if (!current()) return;
      if (cloudVersion(uid, profileKey).json !== known.json ||
          cloudVersion(uid, profileKey).revision !== known.revision) throw new SaveConflict();
      // A delayed read must never move an acknowledged revision backwards.
      if(revision>0&&revision<known.revision)throw new SaveConflict();
      const snapshot = localStorage.getItem(profileLocation);
      const local = readProfile(snapshot);
      const remote = readProfile(remoteJson);
      const order = readSectionOrderState(uid);
      if(order)local.settings[lobbySectionOrderKey]=order.order;
      const baseline = known.json ? readProfile(known.json).settings :
        JSON.parse(localStorage.getItem(accountKey(uid, profileKey + ':initial')) ?? '{}');
      const merged = mergeProfile(local, remote, baseline, known.revision === 0);
      // A pending explicit edit wins even if a legacy client rewrote the local
      // snapshot or the last cloud baseline. Otherwise accept the remote order,
      // retaining the confirmed local copy when a legacy client omits the key.
      if(order)merged.settings[lobbySectionOrderKey]=order.pending?order.order:
        (remote.settings[lobbySectionOrderKey]??order.order);
      const mergedJson = JSON.stringify(merged);
      const shouldUpload = mergedJson !== JSON.stringify(remote);
      if (shouldUpload) {
        const saved = await api.putEntry(profileKey, revision, profileKey, mergedJson);
        if (!current()) return;
        if (cloudVersion(uid, profileKey).json !== known.json ||
            cloudVersion(uid, profileKey).revision !== known.revision) throw new SaveConflict();
        revision = saved.revision;
      }
      const latest = localStorage.getItem(profileLocation);
      const nextProfile = latest === snapshot ? readProfile(mergedJson) :
        mergeProfile(readProfile(latest), merged, local.settings, false);
      const latestOrder=readSectionOrderState(uid);
      let orderChanged=false;
      // Only acknowledge the edit included in this request. A newer move may
      // have happened during the PUT, even if another tab erased the profile key.
      if(latestOrder?.pending && latestOrder.pending!==order?.pending){
        nextProfile.settings[lobbySectionOrderKey]=latestOrder.order;
      }else if(merged.settings[lobbySectionOrderKey]!==undefined){
        nextProfile.settings[lobbySectionOrderKey]=merged.settings[lobbySectionOrderKey];
        orderChanged=rememberSectionOrder(uid,merged.settings[lobbySectionOrderKey],null);
      }
      const next=JSON.stringify(nextProfile);
      const profileUpdated=next !== latest && Boolean(revision || latest !== null);
      if(profileUpdated)localStorage.setItem(profileLocation,next);
      rememberCloud(uid, profileKey, { revision, json: revision || snapshot !== null ? mergedJson : null });
      if(profileUpdated||orderChanged)window.dispatchEvent(new Event(profileChanged));
      if (next !== mergedJson) queued = true;
    }

    async function sync(background = false) {
      if (!current()) return;
      if (running) { queued = true; return; }
      running = true;
      const found: Conflict[] = [];
      let failed = false;
      let raced = false;
      try {
        if (!background) setStatus('syncing');
        let cloudRevisions: Map<string, number> | undefined;
        if (!activeSlug) {
          try {
            const { saves } = await api.list();
            cloudRevisions = new Map(saves.map(save => [save.key, save.revision]));
          } catch {
            failed = true;
          }
        }
        if (!current()) return;
        try {
          await syncProfile(cloudRevisions);
        } catch (error) {
          refreshProfile = true;
          if (error instanceof SaveConflict) raced = true;
          else failed = true;
        } finally {
          if(current()) onProfileChecked(uid);
        }
        for (const game of games) {
          if (!current()) return;
          const key = saveStorageKey(game.slug);
          if (!key) continue;
          // Publish a complete turn. Another device must not independently roll,
          // draw, or choose an AI move from an intermediate position.
          if (game.slug === activeSlug && automatic() && !choice.current) {
            queued = true;
            continue;
          }
          const location = accountKey(uid, key);
          const local = localStorage.getItem(location);
          const baseline = cloudVersion(uid, key);
          const localChanged = local !== null && local !== baseline.json;
          const listedRevision = cloudRevisions?.get('game-' + game.slug);
          const cloudChanged = cloudRevisions !== undefined &&
            (listedRevision ?? 0) !== baseline.revision;
          const localMissing = local === null && listedRevision !== undefined;
          if (game.slug !== activeSlug && !localChanged && !cloudChanged && !localMissing) continue;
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
            if (game.slug === activeSlug && automatic() && !choice.current) {
              queued = true;
              continue;
            }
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
              }
              rememberCloud(uid, key, remote);
              if (action === 'download') window.dispatchEvent(new Event(saveRestored));
            }
          } catch (error) {
            if (error instanceof SaveConflict) raced = true;
            else failed = true;
          }
        }
        setSyncedCount(games.filter(game => {
          const key = saveStorageKey(game.slug);
          if (!key) return false;
          const local = localStorage.getItem(accountKey(uid, key));
          const confirmed = cloudVersion(uid, key);
          return local !== null && confirmed.revision > 0 && local === confirmed.json;
        }).length);
      } catch {
        failed = true;
      } finally {
        running = false;
        if (current()) {
          setConflicts(found);
          failedOpen = failed;
          locked = found.some(entry => entry.game.slug === activeSlug);
          if (!failed && !raced && !queued) lastCheck = Date.now();
          onLive(locked ? 'conflict' : failed ? 'retrying' : raced || queued ? 'saving' : 'current');
          setStatus(raced || queued ? 'syncing' : failed ? 'retrying' : 'up-to-date');
          if (raced || queued || failed) schedule(raced || queued ? (activeSlug ? 500 : 2000) : 30_000);
          else if (activeSlug && !locked) timer = setTimeout(poll, pollMs);
          queued = false;
        }
      }
    }

    function poll() {
      if (!current()) return;
      if (visible()) void sync(true);
      else timer = setTimeout(poll, pollMs);
    }
    const changed = () => {
      if (!locked) onLive('saving');
      setStatus('syncing');
      if (running) queued = true;
      else schedule();
    };
    const resume = () => {
      if (activeSlug && !locked && Date.now() - lastCheck > staleMs) onLive('checking');
      refreshProfile = true;
      setStatus('syncing');
      schedule(0);
    };
    const onStorage = (event: StorageEvent) => {
      const activeKey = activeSlug && saveStorageKey(activeSlug);
      if (activeKey && event.key === accountKey(uid, activeKey)) onRestore();
      if (event.key === null || event.key === profileLocation || games.some(game => {
        const key = saveStorageKey(game.slug);
        return key && event.key === accountKey(uid, key);
      })) changed();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') resume();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) resume();
    };
    // After a suspended tab, check before accepting input. Never replay a
    // stale tap against a board that may have changed underneath it.
    const guard = (event: Event) => {
      if (!activeSlug || !current() || !visible() || !(event.target instanceof Element)) return;
      if (!event.target.closest('[data-solo-game], #game-options .solo-options, #game-options .game-setup-options') && !(event.type === 'keydown' && event.target === document.body) && !isTypedPlay(activeSlug, event)) return;
      if (event.target.closest('dialog') || (event instanceof KeyboardEvent && ['Tab','Escape'].includes(event.key))) return;
      if (locked || (Date.now() - lastCheck > staleMs && !automatic() && !failedOpen)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!locked) resume();
      }
    };
    const inputs = ['pointerdown','click','keydown'] as const;
    if (activeSlug) inputs.forEach(type => window.addEventListener(type, guard, true));
    wake.current = resume;
    window.addEventListener(saveChanged, changed);
    window.addEventListener('focus', resume);
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('storage', onStorage);
    resume();
    return () => {
      stopped = true;
      inputs.forEach(type => window.removeEventListener(type, guard, true));
      clearTimeout(timer);
      window.removeEventListener(saveChanged, changed);
      window.removeEventListener('focus', resume);
      window.removeEventListener('pageshow', onPageShow);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('storage', onStorage);
    };
  }, [activeSlug, games, onRestore, onLive, onProfileChecked, user, online]);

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
  const syncMessage = !online ? 'Offline. Progress saves on this device.' :
    needsAttention ? 'Action needed' :
    status === 'syncing' ? 'Syncing…' :
    status === 'retrying' ? 'Cloud sync will retry automatically.' :
    syncedCount > 0 ? `Up to date. ${syncedCount} ${syncedCount === 1 ? 'game' : 'games'} on this device synced.` :
    'Up to date. No synced game saves on this device.';

  return createPortal(
    <section className="auto-save" aria-labelledby="cloud-sync-heading">
      <h3 id="cloud-sync-heading" tabIndex={-1}>Cloud Sync</h3>
      <p role="status">{syncMessage}</p>
      {importNeeded && (
        <div>
          <p>Add guest games from this device to your account? Your existing account saves are kept.</p>
          <button type="button" disabled={!online} onClick={() => chooseImport(true)}>Add guest games</button>
          <button type="button" disabled={!online} onClick={() => chooseImport(false)}>Skip</button>
        </div>
      )}
      {conflicts.map(conflict => (
        <div key={conflict.game.slug}>
          <p>{conflict.game.name} has different saves on this device and in the cloud.</p>
          <button type="button" disabled={!online} onClick={() => {
            choice.current = { conflict, keepLocal: true };
            wake.current();
          }}>Keep this device’s game</button>
          <button type="button" disabled={!online} onClick={() => {
            choice.current = { conflict, keepLocal: false };
            wake.current();
          }}>Use cloud save</button>
        </div>
      ))}
    </section>, panel
  );
}
