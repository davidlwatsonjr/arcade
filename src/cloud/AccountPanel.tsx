import { lazy, Suspense, useRef, useState } from 'react';
import { GoogleAuthProvider, signInWithPopup, signOut, type User } from 'firebase/auth';
import { arcadeAuth } from './session';
import { emailLinkEnabled } from './config';
import DisplayNameEditor from './DisplayNameEditor';

const EmailLinkForm = emailLinkEnabled ? lazy(() => import('./EmailLinkForm')) : null;

export default function AccountPanel({ user, online }: { user: User | null; online:boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const statusRef = useRef<HTMLParagraphElement>(null);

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

  return <>
    {user ? <>
      <DisplayNameEditor key={user.uid} user={user} online={online} />
      {user.email && <p>{user.email}</p>}
    </> : <p>Sign in to sync your games across devices.</p>}
    <button type="button" disabled={busy||!online} title={!online?"Offline — reconnect to change account":undefined} onClick={() => void changeSession()}>
      {user ? 'Sign out' : 'Sign in with Google'}
    </button>
    {EmailLinkForm && <Suspense fallback={null}><EmailLinkForm key={user?.uid ?? 'guest'} user={user} online={online} onSignedIn={emailSignedIn} /></Suspense>}
    <p role="status" ref={statusRef} tabIndex={-1}>{!online?'Offline — reconnect to change account':busy ? 'Working…' : error || notice}</p>
  </>;
}
