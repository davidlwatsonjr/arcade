import {multiplayerGames} from './games';

export const notificationWake = 'arcade:notification-wake';
export const pushBadge = '/notification-badge.png';

export function matchNotificationUrl(value: unknown, origin: string) {
  if (typeof value !== 'string') return null;
  const url = URL.parse(value, origin);
  const game = url?.pathname.match(/^\/games\/([^/]+)\/$/)?.[1];
  if (!url || url.origin !== origin || url.search || !game || !multiplayerGames.has(game) ||
      !/^#match=[0-9a-f-]{36}$/.test(url.hash)) return null;
  return url;
}

export function matchNotification(value: unknown, origin: string): NotificationOptions | null {
  const url = matchNotificationUrl(value, origin);
  return url ? {
    body: 'There’s an update in one of your matches.',
    icon: '/icon-192.png',
    badge: pushBadge,
    tag: 'arcade-' + url.hash.slice('#match='.length),
    data: url.href,
  } : null;
}
