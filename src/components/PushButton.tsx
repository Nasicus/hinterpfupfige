import { useState } from 'react';
import { useLang, useT } from '../i18n';
import { enablePush, getPushState } from '../push';

// gone once notifications work, and where the browser can't do them
export function PushButton({ uid }: { uid: string }) {
  const t = useT();
  const lang = useLang();
  const [state, setState] = useState(getPushState);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // allowed but no token (push service down, offline): stays, a tap tries again
  if (state === 'unsupported' || (state === 'on' && !error)) return null;
  if (state === 'denied') return <p className="worth">{t.pushBlocked}</p>;
  return <>
    <button className="btn" onClick={handleEnable} disabled={busy}><BellIcon />{t.pushEnable}</button>
    {error && <p className="worth bad">{t.pushFailed(error)}</p>}
  </>;

  async function handleEnable() {
    setBusy(true);
    setError(null);
    try {
      await enablePush(uid, lang);
    } catch (e) {
      setError((e as { code?: string }).code ?? String(e));
    } finally {
      setBusy(false);
      setState(getPushState());
    }
  }
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}
