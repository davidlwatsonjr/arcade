import { lazy, Suspense, useState } from 'react';
import { GoogleAuthProvider, signInWithPopup, signOut, type User } from 'firebase/auth';
import { arcadeAuth } from './session';
import { emailLinkEnabled } from './config';
import DisplayNameEditor from './DisplayNameEditor';

const EmailLinkForm = emailLinkEnabled ? lazy(() => import('./EmailLinkForm')) : null;

export default function AccountPanel({ user, online }: { user: User | null; online:boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function changeSession() {
    setBusy(true);
    setError('');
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

  return <>
    {user ? <>
      <DisplayNameEditor key={user.uid} user={user} online={online} />
      {user.email && <p>{user.email}</p>}
    </> : <p>Sign in to sync your games across devices.</p>}
    <button type="button" disabled={busy||!online} title={!online?"Offline — reconnect to change account":undefined} onClick={() => void changeSession()}>
      {user ? 'Sign out' : 'Sign in with Google'}
    </button>
    {EmailLinkForm && <Suspense fallback={null}><EmailLinkForm key={user?.uid ?? 'guest'} user={user} online={online} /></Suspense>}
    <p role="status">{!online?'Offline — reconnect to change account':busy ? 'Working…' : error}</p>
  </>;
}
