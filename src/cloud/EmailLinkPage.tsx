import { Modal } from '../components/Modal';
import './emailLink.css';
import { useState, type FormEvent } from 'react';
import { isSignInWithEmailLink } from 'firebase/auth';
import { arcadeAuth } from './session';
import { isAppleMobile, isInstalledApp } from '../platform';
import { returnToGame, emailLinkError, emailLinkPurpose, finishArcadeEmailLink, rememberedLinkEmail } from './emailLink';

export default function EmailLinkPage({ url }: { url: string }) {
  const purpose = emailLinkPurpose(url);
  const [email, setEmail] = useState(() => rememberedLinkEmail(purpose));
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const valid = isSignInWithEmailLink(arcadeAuth(), url);

  async function finish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFeedback('');
    try {
      const result = await finishArcadeEmailLink(email, url);
      if (result === 'complete') setComplete(true);
      if (result === 'invalid') setFeedback('This link is invalid. Request a new link from Arcade.');
      if (result === 'wrong-account') setFeedback('Sign into Arcade with the Google account that requested this link, then reopen your email link.');
      if (result === 'already-signed-in') setFeedback('You already have an active Arcade account in this browser. Sign out first if you want to switch, then reopen your email link.');
    } catch (error) {
      setFeedback(emailLinkError(error, 'Could not complete email sign-in. Check your connection and try again.'));
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopyStatus('Link copied. Open Arcade from your Home Screen, go to ' + (purpose === 'link' ? 'Profile' : 'Sign In') + ' and paste it there.');
    } catch {
      setCopyStatus('Could not copy the link. Touch and hold the link in your email to copy it.');
    }
  }

  const destination = returnToGame(url);
  return <main className="shell">
    <Modal id="email-confirm" title={purpose === 'link' ? 'Add email sign-in' : 'Sign in to Arcade'}
      closeLabel="Close email sign-in" dismissDisabled={busy} footerLabel={complete||!valid?"Close":undefined} onClose={() => {if(!busy) location.replace(destination)}}>
    <div className="settings-dialog-body">

    {complete ? <p role="status">{purpose === 'link' ? 'Email sign-in has been added to your account.' : 'You’re signed in.'}</p>
      : valid ? <form className="email-link-form" onSubmit={event => void finish(event)}>
        <p>Confirm the address that received the link.</p>
        <label className="email-link-field">Email address <input type="email" autoComplete="email" required value={email}
          onChange={event => setEmail(event.target.value)} disabled={busy} /></label>
        {' '}<button className="play" disabled={busy}>{busy ? 'Working…' : 'Continue'}</button>
        {feedback && <p role="alert">{feedback}</p>}
        {isAppleMobile() && !isInstalledApp() && <>
          <p>Using Arcade from your Home Screen? Copy this link and paste it there instead of continuing here.</p>
          <p><button type="button" disabled={busy} onClick={() => void copyLink()}>Copy link for the app</button></p>
          <p role="status">{copyStatus}</p>
        </>}
      </form> : <p>This sign-in link is invalid or missing. Request another link from Arcade.</p>}
    {complete ? <a href={destination} className="play">{destination==='/'?'Back to Arcade':'Return to game'}</a>
      : <p><a href="/#sign-in">Other sign-in options</a></p>}
    </div>
    </Modal>
  </main>;
}
