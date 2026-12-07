import { useEffect, useRef, useState, type FormEvent } from 'react';
import { forgetLinkEmail, getLinkEmail, isEmailLink, isStandalone, sendEmailLink, signInWithEmailLink, signInWithGoogle, takeOpenedEmailLink } from '../account';
import { removePush } from '../push';
import { PushBell, PushLine, usePush } from './PushButton';
import { setName, signOutAccount, useAccount, useName } from '../firebase';
import { LangSelect, useLang, useT } from '../i18n';

type EmailStep =
  | { step: 'enter' }
  | { step: 'sent'; email: string } // until signed in, also after a reload: the home-screen app takes the link pasted
  | { step: 'confirm'; link: string } // the link opened where the address it went to isn't known: asked, so a link someone else sent can't sign you in to their account
  | { step: 'busy' };

// The name, guest or account (Google or e-mail link), push and language. Shown before sign-in too (and prerendered), so the language
// is always reachable; the account parts wait for the uid. A guest's duels come along when signing in, also into a
// Google account that already plays elsewhere (account.ts).
export function AccountMenu() {
  const t = useT();
  const lang = useLang();
  const { uid, email } = useAccount();
  const name = useName();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [merging, setMerging] = useState(false);
  const [emailStep, setEmailStep] = useState<EmailStep | null>(() => {
    const sentTo = getLinkEmail();
    return sentTo ? { step: 'sent', email: sentTo } : null;
  });
  const [emailError, setEmailError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [editing, setEditing] = useState<string | null>(null); // the draft while changing the name
  const ref = useRef<HTMLDivElement>(null);
  const push = usePush(uid);

  // the link from the e-mail lands on the start page, where this menu is
  useEffect(() => {
    const link = takeOpenedEmailLink();
    if (!link) return;
    setOpen(true);
    const sentTo = getLinkEmail();
    if (sentTo) finishEmailLink(sentTo, link);
    else setEmailStep({ step: 'confirm', link });
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) handleToggle(); };
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') handleToggle(); };
    document.addEventListener('pointerdown', handleDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handleDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const head = editing !== null
    ? (
      <form className="row" onSubmit={handleSaveName}>
        <input value={editing} onChange={e => setEditing(e.target.value)} maxLength={24} aria-label={t.nickPlaceholder} autoFocus
          onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setEditing(null); } }} />
        <button className="btn" disabled={!editing.trim()}>{t.ok}</button>
      </form>
    )
    : (
      <div className="acct-head">
        {name
          ? <span><b>{name}</b> <button className="linkbtn" onClick={() => setEditing(name)}>{t.changeName}</button></span>
          : <button className="linkbtn" onClick={() => setEditing('')}>{t.chooseName}</button>}
        {uid && <small>{email ?? t.guest}</small>}
      </div>
    );

  return (
    <div className="acct" ref={ref}>
      <button className={email !== null ? 'avatar google' : 'avatar'} aria-label={t.account} aria-expanded={open} onClick={handleToggle}>
        {name ? [...name][0].toUpperCase() : <PersonIcon />}
      </button>
      {open && (
        <div className="acct-panel">
          <div className="acct-top">{head}{uid && editing === null && <PushBell push={push} />}</div>
          {uid && (
            <div className="acct-sec">
              {email === null && <>
                {/* not disabled while busy: closing the popup only rejects after ~8 s, and a second click cancels the first popup */}
                <button className="btn" onClick={handleSignIn} disabled={merging} title={t.accountPitch}><GoogleG />{t.signInGoogle}</button>
                {merging && <p className="worth">{t.merging}</p>}
                {error && <p className="worth bad">{t.googleFailed(error)}</p>}
                {renderEmail()}
              </>}
              <PushLine push={push} />
            </div>
          )}
          <div className="acct-sec"><LangSelect /></div>
          {email !== null && <div className="acct-sec"><button className="linkbtn" onClick={handleSignOut}>{t.signOut}</button></div>}
        </div>
      )}
    </div>
  );

  function renderEmail() {
    const err = emailError && <p className="worth bad">{emailError}</p>;
    if (!emailStep) return <button className="btn" onClick={() => setEmailStep({ step: 'enter' })} title={t.accountPitch}><MailIcon />{t.signInEmail}</button>;
    if (emailStep.step === 'busy') return <p className="worth">{t.signingIn}</p>;
    if (emailStep.step === 'sent') return <>
      <p className="worth">{t.linkSent(emailStep.email)} {!isStandalone() && t.openLinkHere} <button className="linkbtn" onClick={() => setEmailStep({ step: 'enter' })}>{t.sendAgain}</button></p>
      {isStandalone() && <>
        <p className="worth">{t.pasteLinkNote}</p>
        <input type="url" placeholder={t.pasteLink} aria-label={t.pasteLink} onChange={e => handlePaste(emailStep.email, e.target.value)} />
      </>}
      {err}
    </>;
    return <form className="email-form" onSubmit={handleEmailSubmit}>
      {emailStep.step === 'confirm' && <p className="worth">{t.confirmEmail}</p>}
      <div className="row">
        <input name="email" type="email" required autoFocus autoComplete="email" placeholder={t.emailPlaceholder} aria-label={t.emailPlaceholder} />
        <button className="btn" disabled={sending}>{emailStep.step === 'confirm' ? t.ok : t.sendLink}</button>
      </div>
      {err}
    </form>;
  }

  async function handleEmailSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const address = new FormData(e.currentTarget).get('email') as string;
    if (emailStep?.step === 'confirm') return finishEmailLink(address, emailStep.link);
    setEmailError(null);
    setSending(true);
    try {
      await sendEmailLink(address, lang);
      setEmailStep({ step: 'sent', email: address });
    } catch (err) {
      setEmailError(t.emailFailed((err as { code?: string }).code ?? String(err)));
    } finally {
      setSending(false);
    }
  }

  // tapping the link instead opens Safari, whose address no longer has the code: copying that one is the likely mistake
  function handlePaste(sentTo: string, value: string) {
    const link = value.trim();
    if (isEmailLink(link)) finishEmailLink(sentTo, link);
    else setEmailError(link ? t.notTheLink : null);
  }

  async function finishEmailLink(address: string, link: string) {
    setEmailError(null);
    setEmailStep({ step: 'busy' });
    try {
      await signInWithEmailLink(address, link);
      setEmailStep(null);
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'auth/invalid-email') { // checked before the link is used up: the right address still works
        setEmailError(t.linkOtherEmail);
        setEmailStep({ step: 'confirm', link });
        return;
      }
      const usedUp = code === 'auth/invalid-action-code' || code === 'auth/expired-action-code';
      if (usedUp) forgetLinkEmail();
      setEmailError(usedUp ? t.linkUsedUp : t.emailFailed(code ?? String(err)));
      setEmailStep({ step: 'enter' });
    }
  }

  // a half-typed name doesn't come back (and pop up the phone keyboard) on the next open
  function handleToggle() {
    setOpen(o => !o);
    setEditing(null);
  }

  function handleSaveName(e: FormEvent) {
    e.preventDefault();
    if (!editing?.trim()) return;
    setName(editing);
    setEditing(null);
  }

  async function handleSignOut() {
    // before signing out: afterwards the delete isn't allowed anymore (offline, this waits until back online)
    await removePush(uid!).catch(() => {});
    await signOutAccount();
  }

  async function handleSignIn() {
    setError(null);
    try {
      await signInWithGoogle(() => setMerging(true));
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') setError(code ?? String(e));
    } finally {
      setMerging(false);
    }
  }
}

function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
      <circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6z" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 6.5 8.5 7 8.5-7" />
    </svg>
  );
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
