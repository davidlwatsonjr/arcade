/// <reference lib="webworker" />
import { initializeApp } from 'firebase/app';
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw';
import { firebaseConfig } from '../cloud/config';
import { matchNotification, matchNotificationUrl } from './pushNotification';

const worker = globalThis as unknown as ServiceWorkerGlobalScope;

worker.addEventListener('notificationclick', event => {
  const url = matchNotificationUrl(event.notification.data, worker.location.origin);
  if (!url) return;
  event.stopImmediatePropagation();
  event.notification.close();
  event.waitUntil((async () => {
    const tabs = await worker.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const openMatch = tabs.find(tab => tab.url === url.href);
    if (openMatch) await openMatch.focus();
    else await worker.clients.openWindow(url.href);
  })());
});

const messaging = getMessaging(initializeApp(firebaseConfig));
onBackgroundMessage(messaging, async payload => {
  const options = matchNotification(payload.data?.url, worker.location.origin);
  if (options) await worker.registration.showNotification('Arcade', options);
});
