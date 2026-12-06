import { useState } from 'react';
import { useLang, useT } from '../i18n';
import { enablePush, getPushState, mutePush } from '../push';

type Push = ReturnType<typeof usePush>;

// The state is read from the browser on every render (cheap), so the menu also knows about a "notify me" from the duel page.
export function usePush(uid: string | null) {
  const lang = useLang();
  const [, setTick] = useState(0);
  const state = getPushState();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return { state, busy, error, enable: handleEnable, mute: handleMute };

  async function handleEnable() {
    if (!uid) return;
    setBusy(true);
    setError(null);
    try {
      await enablePush(uid, lang);
    } catch (e) {
      setError((e as { code?: string }).code ?? String(e));
    } finally {
      setBusy(false);
      setTick(n => n + 1);
    }
  }

  function handleMute() {
    if (!uid) return;
    setError(null);
    mutePush(uid).catch(() => {}); // offline the token goes once back online
    setTick(n => n + 1);
  }
}

// its own line until notifications were allowed once (then the bell takes over), and where they're blocked
export function PushLine({ push }: { push: Push }) {
  const t = useT();
  const { state, busy, error } = push;
  // allowed but no token (push service down, offline): stays, a tap tries again
  if (state === 'unsupported' || ((state === 'on' || state === 'muted') && !error)) return null;
  if (state === 'denied') return <p className="worth">{t.pushBlocked}</p>;
  return <>
    <button className="btn" onClick={push.enable} disabled={busy}><BellIcon />{t.pushEnable}</button>
    {error && <p className="worth bad">{t.pushFailed(error)}</p>}
  </>;
}

export function PushBell({ push }: { push: Push }) {
  const t = useT();
  const { state, busy } = push;
  if (state !== 'on' && state !== 'muted') return null;
  const on = state === 'on';
  return (
    <button className={on ? 'bell on' : 'bell'} aria-label={t.notifications} aria-pressed={on} title={on ? t.pushIsOn : t.pushIsOff}
      onClick={on ? push.mute : push.enable} disabled={busy}>
      <BellIcon filled={on} off={!on} />
    </button>
  );
}

// the duel page's "notify me", outside the menu
export function PushButton({ uid }: { uid: string }) {
  return <PushLine push={usePush(uid)} />;
}

function BellIcon({ filled, off }: { filled?: boolean; off?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      {off && <path d="M3 3l18 18" />}
    </svg>
  );
}
