import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { configurePush } from './client';
import { isAppleMobile, isInstalledApp } from '../platform';

const publicKey = import.meta.env.VITE_ARCADE_PUSH_PUBLIC_KEY;
const key = 'arcade:push-device';
// pending: the server was asked to enable this device but has not confirmed it.
type Binding = { owner: string | null; token: string; checked: number; pending?: true };
const recheck = 24 * 60 * 60 * 1000;

function readBinding(): Binding | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); }
  catch { return null; }
}

const pushScope = '/push-notifications/';

async function currentRegistration() {
  const scope = new URL(pushScope, location.origin).href;
  const registration = await navigator.serviceWorker.getRegistration(scope);
  return registration?.scope === scope ? registration : undefined;
}

// Without this, turning notifications back on reuses the same browser
// subscription, even one the push service no longer delivers to.
async function dropSubscription() {
  try {
    const subscription = await (await currentRegistration())?.pushManager.getSubscription();
    await subscription?.unsubscribe();
  } catch { /* The server binding is already gone, so opting out still holds. */ }
}

async function getRegistration() {
  const [{ getApp }, sdk] = await Promise.all([import('firebase/app'), import('firebase/messaging')]);
  if (!await sdk.isSupported()) throw new Error('Browser push is unavailable in this browser.');
  const registration = await navigator.serviceWorker.register('/arcade-push-sw.js', { scope: pushScope });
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
  const [ownerChanges, setOwnerChanges] = useState(0);
  const available = Boolean(publicKey && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window);
  // iOS and iPadOS only offer push to Home Screen web apps.
  const needsInstall = Boolean(publicKey) && !available && isAppleMobile() && !isInstalledApp();
  const enabled = available && binding?.owner === owner && !binding.pending && Notification.permission === 'granted';

  async function update(turnOn: boolean, explicit: boolean) {
    if (operation.current || !online || checking) return;
    operation.current = true;
    setBusy(true);
    if (explicit) setMessage('');
    let requested: Binding | undefined;
    try {
      const previous = readBinding();
      if (!turnOn) {
        if (previous) await configurePush(user, 'disable', previous.token);
        localStorage.removeItem(key);
        await dropSubscription();
        setBinding(null);
        if (!explicit && previous && previous.owner !== owner) {
          setMessage('Notifications turned off because you signed in or out. Turn them on again to keep getting match updates.');
        }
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
      const sameDevice = previous?.token === token && previous.owner === owner;
      if (previous && !sameDevice) await configurePush(user, 'disable', previous.token);
      const next: Binding = { owner, token, checked: Date.now() };
      // The server can enable this device without the reply arriving. Record it
      // first, so signing in or out still turns the device off.
      requested = { ...next, pending: true };
      if (!sameDevice) localStorage.setItem(key, JSON.stringify(requested));
      await configurePush(user, 'enable', token);
      if (currentOwner.current !== owner) return;
      localStorage.setItem(key, JSON.stringify(next));
      setBinding(next);
    } catch {
      if (explicit) setMessage('Could not update browser notifications. Try again while online.');
    } finally {
      operation.current = false;
      setBusy(false);
      // Reconciliation was skipped if the owner changed during this operation.
      if (currentOwner.current !== owner) {
        // Another tab may have turned this device off before the server enabled it.
        if (requested) localStorage.setItem(key, JSON.stringify(requested));
        setOwnerChanges(count => count + 1);
      }
    }
  }

  useEffect(() => {
    if (!available || !online || checking) return;
    function reconcile() {
      const previous = readBinding();
      setBinding(previous);
      if (!previous) return;
      if (previous.owner !== owner || Notification.permission !== 'granted') void update(false, false);
      else if (previous.pending) return;
      else if (Date.now() - previous.checked >= recheck) void update(true, false);
      else if (!workerChecked.current) {
        // The push worker has its own scope; normal Arcade page navigations
        // do not necessarily refresh it. Check once per page without rotating tokens.
        workerChecked.current = true;
        void currentRegistration().then(async registration => {
          if (!registration) return;
          // The browser can revoke a subscription without telling the page.
          // An opt-out or account change during this check must still win.
          const revoked = !await registration.pushManager.getSubscription();
          const current = readBinding();
          if (revoked && current?.token === previous.token && current.owner === currentOwner.current) await update(true, false);
          await registration.update();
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
  }, [available, owner, online, checking, ownerChanges]);

  return { available, needsInstall, enabled, busy, message, toggle: () => void update(!enabled, true) };
}
