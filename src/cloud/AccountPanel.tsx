import { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup, signOut, type User } from 'firebase/auth';
import { arcadeAuth } from './session';

export default function AccountPanel({ user, online }: { user: User | null; online: boolean }) {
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
      {user.displayName && <p><strong>{user.displayName}</strong></p>}
      {user.email && <p>{user.email}</p>}
      <p>{online ? 'Arcade automatically syncs supported games while you play.' : 'You’re offline. Supported games save on this device and sync when you reconnect.'}</p>
    </> : <p>Sign in to sync your games across devices.</p>}
    <button type="button" disabled={busy} onClick={() => void changeSession()}>
      {user ? 'Sign out' : 'Sign in with Google'}
    </button>
    <p role="status">{busy ? 'Working…' : error}</p>
  </>;
}
