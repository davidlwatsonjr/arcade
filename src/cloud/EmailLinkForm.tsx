import './emailLink.css';
import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { emailLinkError, sendArcadeEmailLink } from './emailLink';
import PasteEmailLink from './PasteEmailLink';
import { isAppleMobile, isInstalledApp } from '../platform';

export default function EmailLinkForm({ user, online, onSignedIn }: { user: User | null; online:boolean; onSignedIn:()=>void }) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!online||busy)return;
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
  return <><form className="email-link-form" onSubmit={event => void send(event)}>
    {!user && <label className="email-link-field">Email address <input type="email" required autoComplete="email"
      value={email} onChange={event => setEmail(event.target.value)} /></label>}
    <p><button type="submit" disabled={busy||!online} title={!online?"Offline — reconnect to send email":undefined}>{busy ? 'Sending…' : user ? 'Add email sign-in' : 'Email me a sign-in link'}</button></p>
    <p role="status">{status}</p>
  </form>
  {isAppleMobile() && isInstalledApp() && <PasteEmailLink user={user} email={email} online={online} onSignedIn={onSignedIn} />}</>;
}
