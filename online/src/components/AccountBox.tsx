import type { OAuthCredential } from 'firebase/auth';
import { useState } from 'react';
import { getName, linkGoogle, signOutGoogle, switchToGoogle } from '../firebase';
import { useT } from '../i18n';

// guest → Google keeps the duels; a Google account with duels of its own asks first, if this guest has duels to lose
export function AccountBox({ email, guestDuels }: { email: string | null; guestDuels: number }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [pendingSwitch, setPendingSwitch] = useState<OAuthCredential | null>(null);
  const [error, setError] = useState<string | null>(null);
  const name = getName();

  if (email !== null) {
    return <p className="worth">{t.signedInAs(email)} <button className="linkbtn" onClick={signOutGoogle}>{t.signOut}</button></p>;
  }
  if (pendingSwitch) {
    return (
      <div className="card account">
        <p className="worth">{t.switchPrompt}</p>
        <div className="actions">
          <button className="btn primary" onClick={() => handleSwitch(pendingSwitch)} disabled={busy}>{t.switchAccount}</button>
          <button className="btn ghost" onClick={() => setPendingSwitch(null)}>{t.cancel}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="account">
      <p className="worth">{t.accountGuest(name)} {t.accountPitch}</p>
      {/* not disabled while busy: closing the popup only rejects after ~8 s, and a second click cancels the first popup */}
      <button className="btn" onClick={handleSignIn}><GoogleG />{t.signInGoogle}</button>
      {error && <p className="worth bad">{t.googleFailed(error)}</p>}
    </div>
  );

  async function handleSignIn() {
    setError(null);
    try {
      const existing = await linkGoogle();
      if (existing && guestDuels === 0) await switchToGoogle(existing);
      else if (existing) setPendingSwitch(existing);
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') setError(code ?? String(e));
    }
  }

  async function handleSwitch(cred: OAuthCredential) {
    setBusy(true);
    try {
      await switchToGoogle(cred);
    } catch (e) {
      setError((e as { code?: string }).code ?? String(e));
    } finally {
      setPendingSwitch(null);
      setBusy(false);
    }
  }
}

function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.6C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.6C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A12 12 0 0 1 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}
