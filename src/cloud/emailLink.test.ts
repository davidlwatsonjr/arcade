import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from 'firebase/auth';
import { finishArcadeEmailLink } from './emailLink';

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
