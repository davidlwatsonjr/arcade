import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {randomBytes} from 'node:crypto';
import {expect, type Browser, type BrowserContext, type Page} from '@playwright/test';
import {createMatchStore} from '../../server/src/pilot/firestore.mjs';
import {invitationCrypto} from '../../server/src/pilot/invitations.mjs';
import {matchHandler} from '../../server/src/pilot/server.mjs';
import {memoryFirestore} from '../../server/test/fixtures/memory-firestore.mjs';

const collection = 'arcadePilotMatches';
type Seat = {context: BrowserContext; page: Page};
export type Table = {
  /** Two guests in separate browsers, the host first. */
  host: Page; guest: Page; hostContext: BrowserContext; guestContext: BrowserContext;
  id: string;
  /** What the API has stored now. */
  stored: (id?: string) => any;
  /** Replaces what the API has stored for this match, such as a rematch with a deal of its own. */
  store: (match: any) => void;
  /** Everything the API sent to each seat. */
  sent: {host: string[]; guest: string[]};
  /** One more browser with a guest of its own, or with the host's or guest's identity. */
  visitor: (as?: 'host' | 'guest') => Promise<Seat>;
  /** Creates and joins one more match between the two. */
  another: () => Promise<string>;
};

/** What screen readers are told on the match page from now on, in order. */
export async function announcements(page: Page) {
  await page.evaluate(() => {
    const root = document.querySelector('.match-pilot')!, heard: string[] = (window as any).heard = [], read = new Map<Element, string>();
    const look = (announce: boolean, replaced: Node[] = []) => {
      const regions = [...root.querySelectorAll('[role=status]')].filter(el => !el.closest('dialog:not([open])'));
      for (const el of regions) {
        const text = el.textContent!;
        if (announce && text && (text !== read.get(el) || replaced.some(node => el.contains(node))) && el.getAttribute('aria-live') !== 'off') heard.push(text);
        read.set(el, text);
      }
      for (const el of read.keys()) if (!regions.includes(el)) read.delete(el);
    };
    look(false);
    // The same text in a new element is announced again.
    new MutationObserver(records => look(true, records.flatMap(record => [...record.addedNodes]))).observe(root, {childList: true, subtree: true, characterData: true});
  });
  return () => page.evaluate(() => (window as any).heard.splice(0) as string[]);
}

/** Delays React's rendering by several frames, as on a busy device. React schedules it with a message port. */
export const slowRendering = (page: Page) => page.evaluate(() => {
  const post = MessagePort.prototype.postMessage;
  MessagePort.prototype.postMessage = function (this: MessagePort, ...message: any[]) {setTimeout(() => (post as any).apply(this, message), 100);};
});

/** Plays one match of a later game in two browsers against the real API handler, with its data in memory.
 * `position` changes the game state both players start from, and `acting` says whose turn that is if it is not the opening one. */
export async function twoPlayers(browser: Browser, baseURL: string | undefined, game: string, run: (table: Table) => Promise<void>,
  {position, acting, size = [360, 640], names = ['Host', 'Guest']}: {position?: (state: any) => any; acting?: number; size?: readonly number[]; names?: readonly [string, string]} = {}) {
  const db = memoryFirestore(), contexts: BrowserContext[] = [], sent = {host: [] as string[], guest: [] as string[]};
  const server = createServer(matchHandler(createMatchStore(db) as any, 'http://localhost', undefined, undefined, invitationCrypto(randomBytes(32).toString('hex'))));
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
  const api = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/pilot`;
  const keys = {host: 'a'.repeat(64), guest: 'b'.repeat(64)};
  let visitors = 0;
  async function seat(as?: 'host' | 'guest'): Promise<Seat> {
    const context = await browser.newContext({baseURL, serviceWorkers: 'block', viewport: {width: size[0], height: size[1]}});
    contexts.push(context);
    await context.addInitScript(key => localStorage.setItem('arcade:match-guest', key), as ? keys[as] : String(++visitors).repeat(64));
    await context.route('**/v1/pilot/**', async route => {
      const request = route.request(), {origin: _, ...headers} = request.headers();
      try {
        const response = await fetch(api + new URL(request.url()).pathname.split('/v1/pilot')[1], {method: request.method(), body: request.postData() ?? undefined,
          headers: {authorization: headers.authorization, 'content-type': 'application/json', ...(headers['if-none-match'] && {'if-none-match': headers['if-none-match']})}});
        const body = await response.text();
        if (as) sent[as].push(body);
        await route.fulfill({status: response.status, contentType: 'application/json', body});
      } catch {await route.abort().catch(() => {});} // the page or the test has ended
    });
    return {context, page: await context.newPage()};
  }
  async function call(as: 'host' | 'guest', path: string, body: object) {
    const response = await fetch(api + path, {method: 'POST', headers: {authorization: 'Guest ' + keys[as]}, body: JSON.stringify(body)});
    expect(response.status).toBeLessThan(300);
    return response.json();
  }
  async function another(): Promise<string> {
    const {id, invite} = await call('host', '/matches', {game, name: names[0]});
    await call('guest', '/matches/' + id, {type: 'join', name: names[1], invite});
    // A deal can end a match at once, such as a natural Tonk.
    return db.stored(collection, id).outcome === null ? id as string : another();
  }
  try {
    const id = await another();
    if (position) {
      const {bothActing, ...match} = db.stored(collection, id);
      db.store(collection, id, {...match, ...(acting ? {turn: acting} : bothActing && {bothActing}), gameState: JSON.stringify(position(JSON.parse(match.gameState)))});
    }
    const [host, guest] = await Promise.all((['host', 'guest'] as const).map(async as => {
      const made = await seat(as);
      await made.page.goto(`/games/${game}/#match=${id}`);
      await expect(made.page.locator('.match-players')).toHaveText(names.join(' vs '));
      return made;
    }));
    await run({host: host.page, guest: guest.page, hostContext: host.context, guestContext: guest.context, id,
      stored: (which = id) => db.stored(collection, which), store: match => db.store(collection, match.id, match), sent, visitor: seat, another});
  } finally {
    await Promise.all(contexts.map(context => context.close()));
    await new Promise<void>(resolve => {server.close(() => resolve()); server.closeAllConnections();});
  }
}
