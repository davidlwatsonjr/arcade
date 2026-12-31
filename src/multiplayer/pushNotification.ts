import {multiplayerGames} from './games';

export const notificationWake = 'arcade:notification-wake';
export const pushBadge = '/notification-badge.png';
export const friendsHash = '#friends';

/** The only places a push may open: one match, or Friends. */
export function matchNotificationUrl(value: unknown, origin: string) {
  if (typeof value !== 'string') return null;
  // Older supported iOS versions have URL but not URL.parse.
  let url: URL;
  try { url = new URL(value, origin); }
  catch { return null; }
  if (url.href === origin + '/' + friendsHash) return url;
  const game = url.pathname.match(/^\/games\/([^/]+)\/$/)?.[1];
  if (url.origin !== origin || url.search || !game || !multiplayerGames.has(game) ||
      !/^#match=[0-9a-f-]{36}$/.test(url.hash)) return null;
  return url;
}

// WebKit can revoke a subscription when a push shows no notification, even if
// Arcade is visible. Chromium user agents also contain AppleWebKit.
export function mustShowEveryPush(userAgent: string) {
  return /AppleWebKit/.test(userAgent) && !/Chrome|Chromium/.test(userAgent);
}

// Shown when a push is unusable, for example a game this worker does not know yet.
export function fallbackNotification(origin: string): NotificationOptions {
  return {
    body: 'There’s an update in Arcade.',
    icon: '/icon-192.png',
    badge: pushBadge,
    tag: 'arcade-update',
    data: origin + '/',
  };
}

export function matchNotification(value: unknown, origin: string): NotificationOptions | null {
  const url = matchNotificationUrl(value, origin);
  if (!url) return null;
  const friends = url.hash === friendsHash;
  return {
    body: friends ? 'You have something new in Friends.' : 'There’s an update in one of your matches.',
    icon: '/icon-192.png',
    badge: pushBadge,
    tag: 'arcade-' + (friends ? 'friends' : url.hash.slice('#match='.length)),
    data: url.href,
  };
}
