import { digest, reject } from './matches.mjs';

const games = new Set(['tic-tac-toe', 'connect-four', 'reversi', 'hangman','word-tiles', 'rock-paper-scissors']);
const invalidRegistration = new Set([
  'messaging/registration-token-not-registered', 'messaging/invalid-registration-token',
]);
const deviceAge = 30 * 24 * 60 * 60 * 1000;

export function createPushService(db, messaging, origin) {
  const devices = db.collection('arcadePushDevices');
  const ref = token => devices.doc(digest(token));
  return {
    async configure(uid, { type, token }) {
      if (typeof token !== 'string' || !/^[\w:-]{20,2048}$/.test(token)) {
        reject(400, 'Invalid browser registration.');
      }
      const device = ref(token);
      if (type === 'disable') {
        // The unguessable FCM registration authorizes removal even after sign-out.
        await device.delete();
        return;
      }
      if (type !== 'enable') reject(400, 'Invalid notification preference.');
      try {
        await messaging.send({ token, data: { service: 'arcade' } }, true);
      } catch (error) {
        if (invalidRegistration.has(error.code) || error.code === 'messaging/invalid-argument') {
          reject(400, 'This browser’s notification registration is invalid.');
        }
        console.warn('Arcade push registration check failed', error.code);
        reject(503, 'Browser push is temporarily unavailable.');
      }
      await device.set({ uid, token, updated: Date.now() });
    },
    async notify(match, actor) {
      const event = match.events?.at(-1);
      const opponent = match.seats.find(seat => seat !== actor);
      if (!opponent || !event || event.actor !== actor || !games.has(match.game)) return;
      const subscriptions = await devices.where('uid', '==', opponent).get();
      const url = new URL('/games/' + match.game + '/#match=' + match.id, origin).href;
      await Promise.all(subscriptions.docs.map(async device => {
        const { token, updated } = device.data();
        try {
          if (Date.now() - updated >= deviceAge) return;
          await messaging.send({
            token,
            data: { url },
            webpush: { headers: { TTL: '3600' } },
          });
        } catch (error) {
          if (invalidRegistration.has(error.code)) {
            await device.ref.delete({ lastUpdateTime: device.updateTime });
          } else {
            console.warn('Arcade push delivery failed', error.code);
          }
        }
      }));
    },
  };
}
