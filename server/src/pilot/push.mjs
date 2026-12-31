import { digest, reject, rematchId } from './matches.mjs';

const games = new Set(['tic-tac-toe', 'connect-four', 'reversi', 'hangman','word-tiles', 'rock-paper-scissors']);
const invalidRegistration = new Set([
  'messaging/registration-token-not-registered', 'messaging/invalid-registration-token',
]);
const deviceAge = 30 * 24 * 60 * 60 * 1000;
// An open match renews its watch at least every 20 seconds. A finished match
// stops renewing, but its screen still opens a rematch by itself.
const watchAge = 25 * 1000;
const finishedWatchAge = 2 * 60 * 1000;
const readWait = 2500;
const rematchReadWait = 4000;
const lookupWait = 500;

export function createPushService(db, messaging, origin) {
  const devices = db.collection('arcadePushDevices');
  const ref = token => devices.doc(digest(token));
  // The last match each player had open. This only decides whether to wait for
  // a read: a wrong or missing entry can delay a push, never drop one.
  const watches = db.collection('arcadeMatchWatches');
  const watchRef = uid => watches.doc(digest(uid));
  async function readWaitMs(uid, match) {
    let timer;
    try {
      // A slow lookup must not use up the time needed to deliver the push.
      const snapshot = await Promise.race([
        watchRef(uid).get(),
        new Promise(resolve => { timer = setTimeout(resolve, lookupWait); }),
      ]);
      const watch = snapshot?.data();
      if (!watch) return 0;
      const age = Date.now() - watch.at;
      if (watch.match === match.id && age < watchAge) return readWait;
      if (age < finishedWatchAge && rematchId(watch.match) === match.id) return rematchReadWait;
    } catch (error) {
      console.warn('Arcade match watch lookup failed', error.code);
    } finally {
      clearTimeout(timer);
    }
    return 0;
  }
  const currentDevices = snapshot => snapshot.docs.filter(device => Date.now() - device.data().updated < deviceAge);
  async function deliver(current, url) {
    await Promise.all(current.map(async device => {
      const { token } = device.data();
      try {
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
  }
  return {
    // A fixed destination: the payload never says who, which game or what kind.
    async social(uid) {
      await deliver(currentDevices(await devices.where('uid', '==', uid).get()), new URL('/#friends', origin).href);
    },
    async watching(uid, id) {
      try {
        await watchRef(uid).set({ match: id, at: Date.now() });
      } catch (error) {
        console.warn('Arcade match watch failed', error.code);
      }
    },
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
    // waitForRead(uid, ms) resolves true once that player has read this update.
    async notify(match, actor, waitForRead) {
      const event = match.events?.at(-1);
      const opponent = match.seats.find(seat => seat !== actor);
      if (!opponent || !event || event.actor !== actor || !games.has(match.game)) return;
      const [subscriptions, wait] = await Promise.all([
        devices.where('uid', '==', opponent).get(),
        waitForRead ? readWaitMs(opponent, match) : 0,
      ]);
      const current = currentDevices(subscriptions);
      if (!current.length) return;
      if (wait) {
        if (await waitForRead(opponent, wait)) return;
        // They left, so later moves should not wait for them. Never hold the push for this.
        void watchRef(opponent).delete().catch(error =>
          console.warn('Arcade match watch removal failed', error.code));
      }
      const url = new URL('/games/' + match.game + '/#match=' + match.id, origin).href;
      await deliver(current, url);
    },
  };
}
