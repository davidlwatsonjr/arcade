import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { configurePush } from './client';
import { isAppleMobile, isInstalledApp } from '../platform';

const publicKey = import.meta.env.VITE_ARCADE_PUSH_PUBLIC_KEY;
const key = 'arcade:push-device';
type Binding = { owner: string | null; token: string; checked: number };
const recheck = 24 * 60 * 60 * 1000;

function readBinding(): Binding | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); }
  catch { return null; }
}

async function getRegistration() {
  const [{ getApp }, sdk] = await Promise.all([import('firebase/app'), import('firebase/messaging')]);
  if (!await sdk.isSupported()) throw new Error('Browser push is unavailable in this browser.');
  const registration = await navigator.serviceWorker.register('/arcade-push-sw.js', { scope: '/push-notifications/' });
  const worker = registration.installing ?? registration.waiting;
  if (!registration.active && worker) {
    await new Promise<void>((resolve, reject) => {
      const finish = (error?: Error) => {
        clearTimeout(timeout);
        worker.removeEventListener('statechange', check);
        if (error) reject(error); else resolve();
      };
      function check() {
        if (worker?.state === 'activated') finish();
        if (worker?.state === 'redundant') finish(new Error('Browser push could not start.'));
      }
      const timeout = setTimeout(() => finish(new Error('Browser push could not start.')), 8000);
      worker.addEventListener('statechange', check);
      check();
    });
  }
  return sdk.getToken(sdk.getMessaging(getApp('arcade-cloud')), { vapidKey: publicKey, serviceWorkerRegistration: registration });
}

export function useBrowserPush(user: User | null, online: boolean, checking: boolean) {
  const owner = user?.uid ?? null;
  const currentOwner = useRef(owner);
  currentOwner.current = owner;
  const operation = useRef(false);
  const workerChecked = useRef(false);
  const [binding, setBinding] = useState(readBinding);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const available = Boolean(publicKey && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window);
  // iOS and iPadOS only offer push to Home Screen web apps.
  const needsInstall = Boolean(publicKey) && !available && isAppleMobile() && !isInstalledApp();
  const enabled = available && binding?.owner === owner && Notification.permission === 'granted';

  async function update(turnOn: boolean, explicit: boolean) {
    if (operation.current || !online || checking) return;
    operation.current = true;
    setBusy(true);
    if (explicit) setMessage('');
    try {
      const previous = readBinding();
      if (!turnOn) {
        if (previous) await configurePush(user, 'disable', previous.token);
        localStorage.removeItem(key);
        setBinding(null);
        return;
      }
      if (explicit) {
        const permission = await Notification.requestPermission().catch(() => Notification.permission);
        if (permission !== 'granted') {
          setMessage(permission === 'denied'
            ? 'Notifications are blocked. You can allow them in your browser settings.'
            : 'Browser notifications are off.');
          return;
        }
      }
      const token = await getRegistration();
      if (previous && previous.token !== token) await configurePush(user, 'disable', previous.token);
      await configurePush(user, 'enable', token);
      if (currentOwner.current !== owner) {
        await configurePush(user, 'disable', token);
        return;
      }
      const next = { owner, token, checked: Date.now() };
      localStorage.setItem(key, JSON.stringify(next));
      setBinding(next);
    } catch {
      if (explicit) setMessage('Could not update browser notifications. Try again while online.');
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!available || !online || checking) return;
    function reconcile() {
      const previous = readBinding();
      setBinding(previous);
      if (!previous) return;
      if (previous.owner !== owner || Notification.permission !== 'granted') void update(false, false);
      else if (Date.now() - previous.checked >= recheck) void update(true, false);
      else if (!workerChecked.current) {
        // The push worker has its own scope; normal Arcade page navigations
        // do not necessarily refresh it. Check once per page without rotating tokens.
        workerChecked.current = true;
        const scope = new URL('/push-notifications/', location.origin).href;
        void navigator.serviceWorker.getRegistration(scope).then(registration => {
          if (registration?.scope === scope) return registration.update();
        }).catch(() => undefined);
      }
    }
    reconcile();
    window.addEventListener('focus', reconcile);
    window.addEventListener('storage', reconcile);
    return () => {
      window.removeEventListener('focus', reconcile);
      window.removeEventListener('storage', reconcile);
    };
  }, [available, owner, online, checking]);

  return { available, needsInstall, enabled, busy, message, toggle: () => void update(!enabled, true) };
}
