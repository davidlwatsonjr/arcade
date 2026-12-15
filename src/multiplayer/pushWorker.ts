/// <reference lib="webworker" />
import { initializeApp } from 'firebase/app';
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw';
import { firebaseConfig } from '../cloud/config';

const worker = globalThis as unknown as ServiceWorkerGlobalScope;

function matchUrl(value: unknown) {
  if (typeof value !== 'string') return null;
  const url = URL.parse(value, worker.location.origin);
  if (!url || url.origin !== worker.location.origin || url.search ||
    !/^\/games\/(tic-tac-toe|connect-four|reversi|hangman|rock-paper-scissors)\/$/.test(url.pathname) ||
    !/^#match=[0-9a-f-]{36}$/.test(url.hash)) return null;
  return url;
}

worker.addEventListener('notificationclick', event => {
  const url = matchUrl(event.notification.data);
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
  const url = matchUrl(payload.data?.url);
  if (url) await worker.registration.showNotification('Arcade', {
    body: 'There’s an update in one of your matches.',
    icon: '/icon-192.png',
    tag: 'arcade-' + url.hash.slice('#match='.length),
    data: url.href,
  });
});
