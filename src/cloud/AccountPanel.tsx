import { lazy, useEffect, useRef, useState, type ReactNode } from 'react';
import { GoogleAuthProvider, signInWithPopup, signOut, type User } from 'firebase/auth';
import { arcadeAuth } from './session';
import { emailLinkEnabled } from './config';
import { ProfileIcon } from '../components/ArcadeNavigation';
import DisplayNameEditor from './DisplayNameEditor';
import { keepFocus } from './keepFocus';
import { signInMethod } from './signInMethod';

const EmailLinkForm = emailLinkEnabled ? lazy(() => import('./EmailLinkForm')) : null;

export default function AccountPanel({ user, online, photo, onPhotoError, attention, children }: {
  user: User | null; online:boolean; photo: string | null; onPhotoError: () => void;
  /** A save conflict or a guest import waits for a choice, further down in Cloud Sync. */
  attention: boolean;
  /** Friends and statistics. */
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const statusRef = useRef<HTMLParagraphElement>(null);
  const sessionButton = useRef<HTMLButtonElement>(null);
  const uid = user?.uid;
  const shown = useRef({ uid, busy });
  useEffect(() => {
    const before = shown.current;
    shown.current = { uid, busy };
    if (before.uid !== uid) keepFocus();
    else if (before.busy && !busy) keepFocus(sessionButton.current);
  }, [uid, busy]);

  async function changeSession() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const auth = arcadeAuth();
      if (user) await signOut(auth);
      else await signInWithPopup(auth, new GoogleAuthProvider());
    } catch {
      setError(user ? 'Could not sign out. Please try again.' : 'Could not sign in with Google. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  // Signing in replaces the keyed email form, so its confirmation and focus live here.
  function emailSignedIn() {
    setNotice('You’re signed in.');
    statusRef.current?.focus();
  }

  function review() {
    const heading = document.getElementById('cloud-sync-heading');
    heading?.scrollIntoView({ block: 'start', behavior: 'instant' });
    heading?.focus({ preventScroll: true });
  }

  const session = <button type="button" ref={sessionButton} disabled={busy||!online} title={!online?"Offline — reconnect to change account":undefined} onClick={() => void changeSession()}>
    {user ? busy ? 'Signing out…' : 'Sign out' : busy ? 'Signing in…' : 'Sign in with Google'}
  </button>;
  const email = EmailLinkForm && <EmailLinkForm key={uid ?? 'guest'} user={user} online={online} onSignedIn={emailSignedIn} />;
  return <>
    {user ? <DisplayNameEditor key={user.uid} user={user} online={online} photo={<ProfileIcon signedIn photo={photo} onPhotoError={onPhotoError} />}>
      {user.email && <span className="account-email">{user.email}</span>}
      <span className="account-method">{signInMethod(user.providerData)}</span>
    </DisplayNameEditor> : <p className="account-intro">Sign in to sync your games across devices.</p>}
    {user && attention && <button type="button" className="account-attention" onClick={review}><span aria-hidden="true">!</span>Saved games need attention</button>}
    {user && children}
    <div className={'account-actions' + (user ? '' : ' account-guest')}>
      {user ? <>{email}{session}</> : <>{session}{email}</>}
      <p role="status" ref={statusRef} tabIndex={-1} className={online && busy ? 'sr-only' : undefined}>{!online?'Offline — reconnect to change account':busy ? 'Working…' : error || notice}</p>
    </div>
    {!user && children}
  </>;
}
