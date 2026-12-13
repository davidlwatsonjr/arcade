import './emailLink.css';
import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { emailLinkError, sendArcadeEmailLink } from './emailLink';

export default function EmailLinkForm({ user }: { user: User | null }) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setStatus('');
    try {
      await sendArcadeEmailLink(user?.email ?? email, user ? 'link' : 'sign-in');
      setStatus('Check your email for the link.');
    } catch (error) {
      setStatus(emailLinkError(error, 'Could not send a sign-in link. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  if (user && (!user.emailVerified || !user.email || user.providerData.some(provider => provider.providerId === 'password'))) return null;
  return <form className="email-link-form" onSubmit={event => void send(event)}>
    {!user && <label className="email-link-field">Email address <input type="email" required autoComplete="email"
      value={email} onChange={event => setEmail(event.target.value)} /></label>}
    <p><button type="submit" disabled={busy}>{busy ? 'Sending…' : user ? 'Add email sign-in' : 'Email me a sign-in link'}</button></p>
    <p role="status">{status}</p>
  </form>;
}
