import games from '../game-catalog.json';
import {
  EmailAuthProvider, isSignInWithEmailLink, linkWithCredential, sendSignInLinkToEmail,
  signInWithEmailLink, type User,
} from 'firebase/auth';
import { arcadeAuth } from './session';

const route = '/auth/email-link/';
const storedEmailKey = 'arcade:email-link';
export type EmailLinkPurpose = 'sign-in' | 'link';

export function emailLinkPurpose(url: string): EmailLinkPurpose {
  return new URL(url).searchParams.get('intent') === 'link' ? 'link' : 'sign-in';
}

// A copied link is either Arcade's callback or the Firebase link from the email,
// which nests the callback in continueUrl and may itself be nested in link.
export function pastedEmailLink(value: string): string | null {
  try {
    let link = new URL(value.trim());
    const nested = link.searchParams.get('link');
    if (nested) link = new URL(nested);
    const callback = new URL(route, location.origin);
    for (const name of ['apiKey', 'mode', 'oobCode']) {
      const part = link.searchParams.get(name);
      if (!part) return null;
      callback.searchParams.set(name, part);
    }
    const continueUrl = link.searchParams.get('continueUrl');
    if (emailLinkPurpose(continueUrl ?? link.href) === 'link') callback.searchParams.set('intent', 'link');
    return callback.href;
  } catch { return null; }
}

export function rememberedLinkEmail(purpose: EmailLinkPurpose) {
  try { return localStorage.getItem(storedEmailKey + ':' + purpose) ?? ''; }
  catch { return ''; }
}

// Only carry a known game and optional match ID through Firebase.
// Invitation credentials and addresses must never be copied into the return URL.
export function returnToGame(url: string) {
  const query = new URL(url).searchParams;
  const game = games.find(g => g.slug === query.get('game'));
  if (!game) return '/';
  const id = query.get('match') ?? '';
  return '/games/' + game.slug + '/' + (/^[0-9a-f-]{36}$/.test(id) ? '#match=' + id : '');
}

export async function sendArcadeEmailLink(email: string, purpose: EmailLinkPurpose) {
  const address = email.trim();
  const auth = arcadeAuth();
  const url = new URL(route, location.origin);
  const game = games.find(g => location.pathname.replace(/\/$/, '') === '/games/' + g.slug);
  if (game) {
    url.searchParams.set('game', game.slug);
    const hash = new URLSearchParams(location.hash.slice(1));
    const match = hash.get('match') ?? '';
    if (!hash.has('invite') && /^[0-9a-f-]{36}$/.test(match)) url.searchParams.set('match',match);
  }
  if (purpose === 'link') {
    if (!canLinkEmail(auth.currentUser, address)) throw new Error('Account unavailable');
    url.searchParams.set('intent', 'link');
  }

  await sendSignInLinkToEmail(auth, address, { url: url.href, handleCodeInApp: true });
  try { localStorage.setItem(storedEmailKey + ':' + purpose, address); }
  catch { /* The completion form can ask for the address again. */ }
}

export function canLinkEmail(user: User | null, email: string): user is User {
  return Boolean(user?.emailVerified && user.email &&
    user.email.toLowerCase() === email.trim().toLowerCase());
}

export async function finishArcadeEmailLink(email: string, url: string) {
  const auth = arcadeAuth();
  const purpose = emailLinkPurpose(url);
  const address = email.trim();
  if (!isSignInWithEmailLink(auth, url)) return 'invalid';
  await auth.authStateReady();
  if (purpose === 'link') {
    if (!canLinkEmail(auth.currentUser, address)) return 'wrong-account';
    await linkWithCredential(auth.currentUser, EmailAuthProvider.credentialWithLink(address, url));
  } else {
    if (auth.currentUser) return 'already-signed-in';
    await signInWithEmailLink(auth, address, url);
  }
  try { localStorage.removeItem(storedEmailKey + ':' + purpose); }
  catch { /* Local storage is optional for the email-link flow. */ }
  return 'complete';
}

export function emailLinkError(error: unknown, fallback: string) {
  const code = (error as { code?: string } | null)?.code;
  switch (code) {
    case 'auth/invalid-action-code':
    case 'auth/expired-action-code':
      return 'This link expired or was already used. Request a new sign-in link.';
    case 'auth/invalid-email':
    case 'auth/invalid-credential':
      return 'Enter the email address that received the link, or request a new link.';
    case 'auth/credential-already-in-use':
    case 'auth/email-already-in-use':
    case 'auth/account-exists-with-different-credential':
      return 'This email belongs to an existing account. Sign in with your original method and add the link from Profile.';
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
      return 'There have been too many requests. Please try again later.';
    default:
      return fallback;
  }
}
