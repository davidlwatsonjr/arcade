import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/app', () => ({ initializeApp: vi.fn() }));
vi.mock('firebase/messaging/sw', () => ({ getMessaging: vi.fn(), onBackgroundMessage: vi.fn() }));

const origin = 'https://arcade.example';
const webkit = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const chrome = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const url = origin + '/games/reversi/#match=12345678-1234-4000-8000-123456789012';

async function startWorker(userAgent: string) {
  const handlers = new Map<string, (event: unknown) => void>();
  const showNotification = vi.fn(async () => undefined);
  const openWindow = vi.fn(async () => null);
  vi.resetModules();
  vi.stubGlobal('navigator', { userAgent });
  vi.stubGlobal('location', { origin });
  vi.stubGlobal('registration', { showNotification });
  vi.stubGlobal('clients', { matchAll: async () => [], openWindow });
  vi.stubGlobal('addEventListener', (type: string, handler: (event: unknown) => void) => handlers.set(type, handler));
  await import('./pushWorker');
  return { handlers, showNotification, openWindow };
}

describe('push worker', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows exactly one notification for every WebKit push and keeps Firebase from handling it', async () => {
    const { handlers, showNotification } = await startWorker(webkit);
    const push = (data: unknown) => {
      const event = { data, waitUntil: vi.fn(), stopImmediatePropagation: vi.fn() };
      handlers.get('push')!(event);
      expect(event.stopImmediatePropagation).toHaveBeenCalledOnce();
      expect(event.waitUntil).toHaveBeenCalledOnce();
    };
    push({ json: () => ({ data: { url } }) });
    expect(showNotification).toHaveBeenLastCalledWith('Arcade', expect.objectContaining({ data: url }));
    push({ json: () => ({ data: { url: 'https://elsewhere.example/' } }) });
    expect(showNotification).toHaveBeenLastCalledWith('Arcade', expect.objectContaining({ data: origin + '/' }));
    push({ json: () => { throw new SyntaxError(); } });
    push(null);
    expect(showNotification).toHaveBeenCalledTimes(4);
  });

  it('leaves other browsers to Firebase', async () => {
    expect((await startWorker(chrome)).handlers.has('push')).toBe(false);
  });

  it.each([[url, url], [origin + '/', origin + '/'], ['https://elsewhere.example/', null]])('opens only Arcade destinations: %s', async (data, opened) => {
    const { handlers, openWindow } = await startWorker(webkit);
    let work: Promise<unknown> | undefined;
    handlers.get('notificationclick')!({
      notification: { data, close: vi.fn() }, stopImmediatePropagation: vi.fn(),
      waitUntil: (task: Promise<unknown>) => { work = task; },
    });
    await work;
    if (opened) expect(openWindow).toHaveBeenCalledWith(opened);
    else expect(openWindow).not.toHaveBeenCalled();
  });
});
