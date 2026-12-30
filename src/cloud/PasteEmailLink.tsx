import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { emailLinkError, emailLinkPurpose, finishArcadeEmailLink, pastedEmailLink, rememberedLinkEmail } from './emailLink';

// iOS opens emailed links in the browser, whose session the installed app cannot share.
export default function PasteEmailLink({ user, email, online, onSignedIn }: { user: User | null; email: string; online: boolean; onSignedIn: () => void }) {
  const [link, setLink] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function finish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!online || busy) return;
    const url = pastedEmailLink(link);
    if (!url) {
      setStatus('That isn’t an Arcade email link. Copy the whole link from your email.');
      return;
    }
    const address = user?.email || email.trim() || rememberedLinkEmail(emailLinkPurpose(url));
    if (!address) {
      setStatus('Enter the email address that received the link above.');
      return;
    }
    setBusy(true);
    setStatus('');
    try {
      const result = await finishArcadeEmailLink(address, url);
      if (result === 'complete') {
        setLink('');
        if (user) setStatus('Email sign-in has been added to your account.');
        else onSignedIn();
      }
      if (result === 'invalid') setStatus('This link is invalid. Request a new link.');
      if (result === 'wrong-account') setStatus('Sign in with the account that requested this link, then paste it again.');
      if (result === 'already-signed-in') setStatus('You’re already signed in. Request a link with Add email sign-in instead.');
    } catch (error) {
      setStatus(emailLinkError(error, 'Could not complete email sign-in. Check your connection and try again.'));
    } finally {
      setBusy(false);
    }
  }

  return <form className="email-link-form" onSubmit={event => void finish(event)}>
    <p>The email link opens in your browser, not this app. Copy the link and paste it here.</p>
    <label className="email-link-field">Link from your email <input type="text" inputMode="url" autoComplete="off"
      autoCapitalize="none" spellCheck={false} required value={link} onChange={event => setLink(event.target.value)} /></label>
    <p><button type="submit" disabled={busy || !online} title={!online ? 'Offline — reconnect to sign in' : undefined}>
      {busy ? 'Working…' : user ? 'Add with pasted link' : 'Sign in with pasted link'}</button></p>
    <p role="status">{status}</p>
  </form>;
}
