/// <reference lib="webworker" />
import { initializeApp } from 'firebase/app';
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw';
import { firebaseConfig } from '../cloud/config';
import { fallbackNotification, matchNotification, matchNotificationUrl, mustShowEveryPush, notificationWake } from './pushNotification';

const worker = globalThis as unknown as ServiceWorkerGlobalScope;

worker.addEventListener('notificationclick', event => {
  const { origin } = worker.location;
  const { data } = event.notification;
  const url = data === origin + '/' ? new URL(data) : matchNotificationUrl(data, origin);
  if (!url) return;
  event.stopImmediatePropagation();
  event.notification.close();
  event.waitUntil((async () => {
    const tabs = await worker.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const openMatch = tabs.find(tab => tab.url === url.href);
    if (openMatch) {
      // The OS can focus an already-visible PWA without a visibility change.
      openMatch.postMessage({type:notificationWake,url:url.href});
      await openMatch.focus();
    } else {
      const opened=await worker.clients.openWindow(url.href);
      // Android may reuse an installed app window rather than creating a new one.
      opened?.postMessage({type:notificationWake,url:url.href});
    }
  })());
});

if (mustShowEveryPush(worker.navigator.userAgent)) {
  // Registered before Firebase, whose own handler stays silent while Arcade is visible.
  worker.addEventListener('push', event => {
    event.stopImmediatePropagation();
    const { origin } = worker.location;
    let target: unknown;
    try { target = event.data?.json()?.data?.url; }
    catch { /* The fallback below still satisfies WebKit. */ }
    event.waitUntil(worker.registration.showNotification(
      'Arcade', matchNotification(target, origin) ?? fallbackNotification(origin),
    ));
  });
}

const messaging = getMessaging(initializeApp(firebaseConfig));
onBackgroundMessage(messaging, async payload => {
  const options = matchNotification(payload.data?.url, worker.location.origin);
  if (options) await worker.registration.showNotification('Arcade', options);
});
