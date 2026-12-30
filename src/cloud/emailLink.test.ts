import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from 'firebase/auth';
import { finishArcadeEmailLink, pastedEmailLink } from './emailLink';

const { auth, isLink, makeCredential, link, signIn } = vi.hoisted(() => ({
  auth: { currentUser: null as User | null, authStateReady: vi.fn() },
  isLink: vi.fn(),
  makeCredential: vi.fn(),
  link: vi.fn(),
  signIn: vi.fn(),
}));

vi.mock('./session', () => ({ arcadeAuth: () => auth }));
vi.mock('firebase/auth', () => ({
  EmailAuthProvider: { credentialWithLink: makeCredential },
  isSignInWithEmailLink: isLink,
  linkWithCredential: link,
  signInWithEmailLink: signIn,
  sendSignInLinkToEmail: vi.fn(),
}));

const callback = 'https://arcade.test/auth/email-link/?mode=signIn&oobCode=fixture&apiKey=fixture';

describe('finishArcadeEmailLink', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.currentUser = null;
    isLink.mockReturnValue(true);
  });

  it('links the credential to the active verified Google user', async () => {
    const existing = { uid: 'existing-account', email: 'player@example.com', emailVerified: true } as User;
    auth.currentUser = existing;
    makeCredential.mockReturnValue('fixture-credential');
    expect(await finishArcadeEmailLink('Player@example.com', callback + '&intent=link')).toBe('complete');
    expect(link).toHaveBeenCalledWith(existing, 'fixture-credential');
    expect(signIn).not.toHaveBeenCalled();
  });

  it('declines linking to another or unverified account', async () => {
    auth.currentUser = { email: 'other@example.com', emailVerified: true } as User;
    expect(await finishArcadeEmailLink('player@example.com', callback + '&intent=link')).toBe('wrong-account');
    auth.currentUser = { email: 'player@example.com', emailVerified: false } as User;
    expect(await finishArcadeEmailLink('player@example.com', callback + '&intent=link')).toBe('wrong-account');
    expect(link).not.toHaveBeenCalled();
    expect(signIn).not.toHaveBeenCalled();
  });

  it('does not replace an active session when completing a sign-in link', async () => {
    auth.currentUser = { uid: 'existing-account' } as User;
    expect(await finishArcadeEmailLink('player@example.com', callback)).toBe('already-signed-in');
    expect(signIn).not.toHaveBeenCalled();
  });
});

describe('pastedEmailLink', () => {
  const origin = 'https://arcade.test';
  const expected = origin + '/auth/email-link/?apiKey=fixture&mode=signIn&oobCode=code';
  const firebase = (next: string) => 'https://project.firebaseapp.com/__/auth/action?apiKey=fixture&mode=signIn&oobCode=code&lang=en&continueUrl=' + encodeURIComponent(next);

  beforeEach(() => vi.stubGlobal('location', { origin }));
  afterEach(() => vi.unstubAllGlobals());

  it('accepts the emailed Firebase link, a wrapped link and the copied callback', () => {
    const emailed = firebase(origin + '/auth/email-link/');
    expect(pastedEmailLink(' ' + emailed + '\n')).toBe(expected);
    expect(pastedEmailLink('https://project.firebaseapp.com/__/auth/links?link=' + encodeURIComponent(emailed))).toBe(expected);
    expect(pastedEmailLink(origin + '/auth/email-link/?mode=signIn&oobCode=code&apiKey=fixture')).toBe(expected);
  });

  it('keeps the account-linking purpose from either form', () => {
    expect(pastedEmailLink(firebase(origin + '/auth/email-link/?intent=link'))).toBe(expected + '&intent=link');
    expect(pastedEmailLink(expected + '&intent=link')).toBe(expected + '&intent=link');
  });

  it('rejects text and links without a sign-in code', () => {
    for (const value of ['', 'not a link', origin + '/', origin + '/auth/email-link/?mode=signIn&apiKey=fixture']) {
      expect(pastedEmailLink(value)).toBeNull();
    }
  });
});
